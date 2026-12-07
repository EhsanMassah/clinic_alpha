/**
 * Staff endpoints for appointments, availability and messages.
 *
 *   GET  staff/overview                               counts for Today
 *   GET  staff/appointments?from&to&status            appointments.read
 *   GET  staff/appointments/:id                       appointments.read (+ patients.read for contact details)
 *   POST staff/appointments/:id/confirm               appointments.manage  { version, note? }
 *   POST staff/appointments/:id/cancel                appointments.manage  { version, reason, notify }
 *   POST staff/appointments/:id/outcome               appointments.manage  { version, outcome }
 *   GET  staff/availability                           availability.manage
 *   POST staff/availability                           availability.manage  { weeklyHours, minNoticeMinutes, horizonDays, bufferMinutes, stepMinutes }
 *   POST staff/availability/days-off                  availability.manage  { date, label }
 *   POST staff/availability/days-off/:id/delete       availability.manage
 *   POST staff/practitioners                          settings.manage      { displayName, professionalBody?, registrationNumber? }
 *   POST staff/messages/:id/retry                     communications.manage
 */
import { getPool, withTransaction } from '../db'
import { ApiError, text, type Ctx } from '../http'
import { audit } from '../audit'
import { now } from '../clock'
import { requireStaff } from '../staff-session'
import { WEEKDAYS, isDate, sanitizeSettings, todayInLondon, londonToUtc, addDays, weekdayOf, toMinutes } from '../../../src/booking/schedule'
import { loadSettings } from '../booking/schedule-store'
import { cancelAppointment, confirmAppointment, recordOutcome } from '../booking/appointments'
import { dispatch } from '../booking/outbox'

const UUID = '([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})'
const versionOf = (body: Record<string, unknown>) => {
  if (!Number.isInteger(body.version)) throw new ApiError(400, 'invalid_input', 'Reload the page and try again.')
  return body.version as number
}

async function activePractitioner() {
  return (await getPool().query(`select id, display_name as "displayName", professional_body as "professionalBody", registration_number as "registrationNumber" from practitioners where active order by created_at limit 1`)).rows[0] ?? null
}

/** Future active appointments that fall outside the given hours or on days off. */
async function conflicts(practitionerId: string) {
  const settings = await loadSettings(getPool(), practitionerId)
  if (!settings) return []
  const rows = (
    await getPool().query(
      `select id, reference, to_char(starts_at at time zone 'Europe/London', 'YYYY-MM-DD') d, to_char(starts_at at time zone 'Europe/London', 'HH24:MI') t, duration_minutes m
       from appointments where practitioner_id = $1 and status in ('awaiting_confirmation', 'confirmed') and starts_at > $2 order by starts_at`,
      [practitionerId, now()]
    )
  ).rows
  return rows
    .filter((r) => {
      if (settings.blockedDates.includes(r.d)) return true
      const start = toMinutes(r.t)
      return !settings.weeklyHours[weekdayOf(r.d)].some((h) => start >= toMinutes(h.start) && start + r.m <= toMinutes(h.end))
    })
    .map((r) => ({ id: r.id, reference: r.reference, date: r.d, time: r.t }))
}

export const staffBookingRoutes = [
  {
    method: 'GET',
    path: /^staff\/overview$/,
    async handler(ctx: Ctx) {
      const staff = await requireStaff(ctx)
      const today = todayInLondon(now())
      const from = londonToUtc(today, '00:00')
      const to = londonToUtc(addDays(today, 1), '00:00')
      const counts = (
        await getPool().query(
          `select
             (select count(*)::int from appointments where status = 'awaiting_confirmation') as "awaitingConfirmation",
             (select count(*)::int from appointments where status in ('awaiting_confirmation', 'confirmed') and starts_at >= $1 and starts_at < $2) as "today",
             (select count(*)::int from notification_outbox where status = 'failed') as "failedMessages"`,
          [from, to]
        )
      ).rows[0]
      return { ...counts, canSeeAppointments: staff.capabilities.has('appointments.read'), practitionerConfigured: Boolean(await activePractitioner()) }
    },
  },
  {
    method: 'GET',
    path: /^staff\/appointments$/,
    async handler(ctx: Ctx) {
      const staff = await requireStaff(ctx, 'appointments.read')
      const from = isDate(ctx.query.from) ? ctx.query.from : addDays(todayInLondon(now()), -1)
      const to = isDate(ctx.query.to) ? ctx.query.to : addDays(from, 60)
      const status = /^[a-z_]{3,30}$/.test(ctx.query.status ?? '') ? ctx.query.status : null
      const rows = (
        await getPool().query(
          `select a.id, a.reference, a.starts_at as "startsAt", a.ends_at as "endsAt", a.status, a.version, a.source, s.name as service,
                  a.modality, a.price_pence as "pricePence", p.full_name as "patientName"
           from appointments a join services s on s.id = a.service_id join patients p on p.id = a.patient_id
           where a.starts_at >= $1 and a.starts_at < $2 and ($3::text is null or a.status = $3)
           order by a.starts_at limit 500`,
          [londonToUtc(from, '00:00'), londonToUtc(addDays(to, 1), '00:00'), status]
        )
      ).rows
      if (!staff.capabilities.has('patients.read')) rows.forEach((r) => delete r.patientName)
      return { from, to, appointments: rows }
    },
  },
  {
    method: 'GET',
    path: new RegExp(`^staff/appointments/${UUID}$`),
    async handler(ctx: Ctx, [id]: string[]) {
      const staff = await requireStaff(ctx, 'appointments.read')
      const db = getPool()
      const a = (
        await db.query(
          `select a.id, a.reference, a.starts_at as "startsAt", a.ends_at as "endsAt", a.status, a.version, a.source, a.modality,
                  a.price_pence as "pricePence", a.duration_minutes as "durationMinutes", a.created_at as "createdAt", a.cancel_reason as "cancelReason",
                  a.cancelled_by as "cancelledBy", s.name as service, pr.display_name as practitioner, pv.body as "policyText", pv.version as "policyVersion",
                  p.full_name as "patientName", p.preferred_contact as "preferredContact",
                  (select value from patient_contacts where id = a.email_contact_id) as email,
                  (select value from patient_contacts where id = a.phone_contact_id) as phone
           from appointments a join services s on s.id = a.service_id join patients p on p.id = a.patient_id
           join practitioners pr on pr.id = a.practitioner_id left join policy_versions pv on pv.id = a.cancellation_policy_id
           where a.id = $1`,
          [id]
        )
      ).rows[0]
      if (!a) throw new ApiError(404, 'not_found', 'Appointment not found.')
      if (!staff.capabilities.has('patients.read')) {
        delete a.patientName
        delete a.email
        delete a.phone
      }
      const events = (
        await db.query(
          `select e.id, e.occurred_at as "occurredAt", e.actor_type as "actorType", u.name as "actorName", e.event, e.from_status as "fromStatus", e.to_status as "toStatus", e.detail
           from appointment_events e left join staff_users u on u.id = e.actor_id where e.appointment_id = $1 order by e.id`,
          [id]
        )
      ).rows
      const messages = (
        await db.query(
          `select id, template, recipient_role as "recipientRole", status, attempts, last_error as "lastError", updated_at as "updatedAt"
           from notification_outbox where subject_type = 'appointment' and subject_id = $1 order by created_at`,
          [id]
        )
      ).rows
      // Viewing a patient's appointment is a sensitive read.
      await audit(db, { actorType: 'staff', actorId: staff.id, action: 'appointment.viewed', subjectType: 'appointment', subjectId: id, outcome: 'success', correlationId: ctx.correlationId })
      return { appointment: a, events, messages }
    },
  },
  {
    method: 'POST',
    path: new RegExp(`^staff/appointments/${UUID}/confirm$`),
    async handler(ctx: Ctx, [id]: string[]) {
      const staff = await requireStaff(ctx, 'appointments.manage')
      const body = (await ctx.body()) as Record<string, unknown>
      const note = typeof body.note === 'string' && body.note.trim() ? text(body.note, 'the message', { max: 1000 }) : null
      await confirmAppointment(id, staff.id, versionOf(body), note)
      return { ok: true }
    },
  },
  {
    method: 'POST',
    path: new RegExp(`^staff/appointments/${UUID}/cancel$`),
    async handler(ctx: Ctx, [id]: string[]) {
      const staff = await requireStaff(ctx, 'appointments.manage')
      const body = (await ctx.body()) as Record<string, unknown>
      const reason = text(body.reason, 'the reason', { min: 3, max: 300 })
      const result = await cancelAppointment(id, { type: 'staff', id: staff.id, reason, notify: body.notify !== false }, versionOf(body))
      return { ok: true, ...result, outbox: undefined }
    },
  },
  {
    method: 'POST',
    path: new RegExp(`^staff/appointments/${UUID}/outcome$`),
    async handler(ctx: Ctx, [id]: string[]) {
      const staff = await requireStaff(ctx, 'appointments.manage')
      const body = (await ctx.body()) as Record<string, unknown>
      if (body.outcome !== 'completed' && body.outcome !== 'no_show') throw new ApiError(400, 'invalid_input', 'Choose attended or did not attend.')
      await recordOutcome(id, staff.id, versionOf(body), body.outcome)
      return { ok: true }
    },
  },
  {
    method: 'GET',
    path: /^staff\/availability$/,
    async handler(ctx: Ctx) {
      await requireStaff(ctx, 'availability.manage')
      const practitioner = await activePractitioner()
      if (!practitioner) return { practitioner: null }
      const settings = await loadSettings(getPool(), practitioner.id)
      const daysOff = (await getPool().query(`select id, to_char(on_date, 'YYYY-MM-DD') as date, label from availability_exceptions where practitioner_id = $1 and on_date >= current_date order by on_date`, [practitioner.id])).rows
      return { practitioner, settings, daysOff, conflicts: await conflicts(practitioner.id) }
    },
  },
  {
    method: 'POST',
    path: /^staff\/availability$/,
    async handler(ctx: Ctx) {
      const staff = await requireStaff(ctx, 'availability.manage')
      const practitioner = await activePractitioner()
      if (!practitioner) throw new ApiError(409, 'no_practitioner', 'Add the practitioner first.')
      const body = (await ctx.body()) as Record<string, unknown>
      const settings = sanitizeSettings(body)
      // sanitizeSettings silently drops bad ranges; refuse instead, so nothing is lost without notice.
      const sent = (body.weeklyHours ?? {}) as Record<string, unknown[]>
      for (const day of WEEKDAYS) if (settings.weeklyHours[day].some((r) => r.end === '24:00')) throw new ApiError(400, 'invalid_input', 'The latest end time is 23:45.', { field: day })
      for (const day of WEEKDAYS) if ((Array.isArray(sent[day]) ? sent[day].length : 0) !== settings.weeklyHours[day].length) throw new ApiError(400, 'invalid_input', `Check the hours for ${day}: times must be on the quarter hour, end after they start and not overlap.`, { field: day })
      await withTransaction(async (tx) => {
        await tx.query(
          `insert into practitioner_schedules (practitioner_id, min_notice_minutes, horizon_days, buffer_minutes, step_minutes, updated_by, updated_at)
           values ($1, $2, $3, $4, $5, $6, $7)
           on conflict (practitioner_id) do update set min_notice_minutes = $2, horizon_days = $3, buffer_minutes = $4, step_minutes = $5, updated_by = $6, updated_at = $7`,
          [practitioner.id, settings.minNoticeMinutes, settings.horizonDays, settings.bufferMinutes, settings.stepMinutes, staff.id, now()]
        )
        await tx.query(`delete from availability_rules where practitioner_id = $1`, [practitioner.id])
        for (const [i, day] of WEEKDAYS.entries())
          for (const r of settings.weeklyHours[day])
            await tx.query(`insert into availability_rules (practitioner_id, weekday, start_local, end_local) values ($1, $2, $3, $4)`, [practitioner.id, i + 1, r.start, r.end])
        await audit(tx, { actorType: 'staff', actorId: staff.id, action: 'availability.updated', subjectType: 'practitioner', subjectId: practitioner.id, outcome: 'success', correlationId: ctx.correlationId })
      })
      // Existing bookings are never moved automatically; staff see which ones now fall outside the hours.
      return { ok: true, conflicts: await conflicts(practitioner.id) }
    },
  },
  {
    method: 'POST',
    path: /^staff\/availability\/days-off$/,
    async handler(ctx: Ctx) {
      const staff = await requireStaff(ctx, 'availability.manage')
      const practitioner = await activePractitioner()
      if (!practitioner) throw new ApiError(409, 'no_practitioner', 'Add the practitioner first.')
      const body = (await ctx.body()) as Record<string, unknown>
      if (!isDate(body.date) || body.date < todayInLondon(now())) throw new ApiError(400, 'invalid_input', 'Choose today or a future date.', { field: 'date' })
      const label = typeof body.label === 'string' && body.label.trim() ? text(body.label, 'the label', { max: 80 }) : null
      await withTransaction(async (tx) => {
        await tx.query(`insert into availability_exceptions (practitioner_id, on_date, label, created_by) values ($1, $2, $3, $4) on conflict (practitioner_id, on_date) do update set label = excluded.label`, [practitioner.id, body.date, label, staff.id])
        await audit(tx, { actorType: 'staff', actorId: staff.id, action: 'availability.day_off_added', subjectType: 'practitioner', subjectId: practitioner.id, outcome: 'success', metadata: { date: body.date as string } })
      })
      return { ok: true, conflicts: await conflicts(practitioner.id) }
    },
  },
  {
    method: 'POST',
    path: new RegExp(`^staff/availability/days-off/${UUID}/delete$`),
    async handler(ctx: Ctx, [id]: string[]) {
      const staff = await requireStaff(ctx, 'availability.manage')
      await withTransaction(async (tx) => {
        const row = (await tx.query(`delete from availability_exceptions where id = $1 returning practitioner_id, to_char(on_date, 'YYYY-MM-DD') d`, [id])).rows[0]
        if (!row) throw new ApiError(404, 'not_found', 'Day off not found.')
        await audit(tx, { actorType: 'staff', actorId: staff.id, action: 'availability.day_off_removed', subjectType: 'practitioner', subjectId: row.practitioner_id, outcome: 'success', metadata: { date: row.d } })
      })
      return { ok: true }
    },
  },
  {
    method: 'POST',
    path: /^staff\/practitioners$/,
    async handler(ctx: Ctx) {
      const staff = await requireStaff(ctx, 'settings.manage')
      const body = (await ctx.body()) as Record<string, unknown>
      const displayName = text(body.displayName, 'the name', { max: 120 })
      const professionalBody = typeof body.professionalBody === 'string' && body.professionalBody.trim() ? text(body.professionalBody, 'the professional body', { max: 60 }) : null
      const registrationNumber = typeof body.registrationNumber === 'string' && body.registrationNumber.trim() ? text(body.registrationNumber, 'the registration number', { max: 40 }) : null
      const id = await withTransaction(async (tx) => {
        await tx.query('lock table practitioners in exclusive mode')
        if ((await tx.query(`select 1 from practitioners where active`)).rowCount) throw new ApiError(409, 'exists', 'A practitioner is already set up. More than one isn’t supported yet.')
        const pid = (await tx.query(`insert into practitioners (display_name, professional_body, registration_number) values ($1, $2, $3) returning id`, [displayName, professionalBody, registrationNumber])).rows[0].id
        await tx.query(`insert into practitioner_services (practitioner_id, service_id) select $1, id from services where active`, [pid])
        await tx.query(`insert into practitioner_schedules (practitioner_id, updated_by) values ($1, $2)`, [pid, staff.id])
        await audit(tx, { actorType: 'staff', actorId: staff.id, action: 'practitioner.created', subjectType: 'practitioner', subjectId: pid, outcome: 'success' })
        return pid
      })
      return { id }
    },
  },
  {
    method: 'POST',
    path: new RegExp(`^staff/messages/${UUID}/retry$`),
    async handler(ctx: Ctx, [id]: string[]) {
      const staff = await requireStaff(ctx, 'communications.manage')
      const row = (await getPool().query(`update notification_outbox set status = 'queued', attempts = 0, next_attempt_at = $2, updated_at = $2 where id = $1 and status = 'failed' returning id`, [id, now()])).rows[0]
      if (!row) throw new ApiError(409, 'not_failed', 'Only failed messages can be retried.')
      await audit(getPool(), { actorType: 'staff', actorId: staff.id, action: 'message.retried', subjectType: 'notification', subjectId: id, outcome: 'success' })
      const counts = await dispatch({ ids: [id] })
      return { ok: true, sent: counts.accepted === 1 }
    },
  },
] as const
