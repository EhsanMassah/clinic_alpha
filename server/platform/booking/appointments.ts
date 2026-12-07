/**
 * Appointment rules shared by the patient endpoints, the staff workspace and jobs.
 *
 * Every change runs in one transaction with its timeline event, audit event and outbox
 * messages. Concurrent edits are caught with `version`. Overlaps are refused by PostgreSQL.
 */
import { createHash, randomBytes } from 'crypto'
import { PG, getPool, pgCode, withTransaction, type Queryable, type Tx } from '../db'
import { ApiError } from '../http'
import { audit } from '../audit'
import { now } from '../clock'
import { revokeTokens } from '../tokens'
import { alternatives, availability, bookableService } from './schedule-store'
import { appointmentView, dispatch, enqueue } from './outbox'
import { APPOINTMENT_TYPES, isDate, londonToUtc, type AppointmentStatus, type AppointmentType, type BookingDetails } from '../../../src/booking/schedule'

export const TRANSITIONS: Record<AppointmentStatus, AppointmentStatus[]> = {
  awaiting_confirmation: ['confirmed', 'cancelled'],
  confirmed: ['completed', 'no_show', 'cancelled'],
  completed: [],
  cancelled: [],
  no_show: [],
}

export function assertTransition(from: AppointmentStatus, to: AppointmentStatus) {
  if (!TRANSITIONS[from]?.includes(to)) throw new ApiError(409, 'invalid_transition', `An appointment that is ${from.replace('_', ' ')} can’t become ${to.replace('_', ' ')}.`)
}

/** Full refund under the published terms needs at least 24 hours' notice (exactly 24 hours counts). */
export const FULL_REFUND_NOTICE_MINUTES = 24 * 60

const REF_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const newReference = () => 'CA-' + [...randomBytes(6)].map((b) => REF_ALPHABET[b % REF_ALPHABET.length]).join('')

export type BookInput = { idempotencyKey: string; type: AppointmentType; date: string; time: string; details: BookingDetails; preferredContact: 'email' | 'phone' | null }

const payloadHash = (i: BookInput) =>
  createHash('sha256')
    .update(JSON.stringify([i.type, i.date, i.time, i.details.name, i.details.email, i.details.phone, i.preferredContact]))
    .digest('hex')

/** What the patient's pages may show about their booking. */
export async function publicView(db: Queryable, id: string) {
  const a = await appointmentView(db, id)
  if (!a) return null
  const noticeMs = a.startsAt.getTime() - now().getTime()
  const notice = Math.floor(noticeMs / 60_000)
  return {
    reference: a.reference,
    service: a.serviceName,
    serviceCode: a.serviceCode,
    startsAt: a.startsAt.toISOString(),
    durationMinutes: a.durationMinutes,
    modality: a.modality,
    pricePence: a.pricePence,
    status: a.status,
    policyText: a.policyText,
    cancellation: {
      allowed: (a.status === 'awaiting_confirmation' || a.status === 'confirmed') && notice > 0,
      noticeMinutes: Math.max(0, notice),
      fullRefundUnderPolicy: noticeMs >= FULL_REFUND_NOTICE_MINUTES * 60_000,
    },
  }
}

async function findByKey(db: Queryable, key: string) {
  return (await db.query(`select id, payload_hash from appointments where idempotency_key = $1`, [key])).rows[0] as { id: string; payload_hash: string } | undefined
}

async function duplicateResult(input: BookInput, existing: { id: string; payload_hash: string }) {
  if (existing.payload_hash !== payloadHash(input)) throw new ApiError(409, 'idempotency_conflict', 'This booking was already sent with different details. Please start again.')
  return { duplicate: true, appointment: await publicView(getPool(), existing.id) }
}

async function slotGone(type: AppointmentType, date: string): Promise<never> {
  throw new ApiError(409, 'slot_unavailable', 'Sorry, that time has just been taken. Please choose another.', { alternatives: await alternatives(getPool(), type, date) })
}

/** Books a time chosen online. Returns after the booking is durably committed. */
export async function bookOnline(input: BookInput, ip: string) {
  const db = getPool()
  const existing = await findByKey(db, input.idempotencyKey)
  if (existing) return duplicateResult(input, existing)
  if (!isDate(input.date)) throw new ApiError(400, 'invalid_input', 'Choose a date from the calendar.', { field: 'date' })

  // Offer check: the time must be one we would show right now (hours, notice, horizon, days off).
  const offer = await availability(db, input.type, [input.date])
  if (!offer.service) throw new ApiError(404, 'booking_unavailable', 'Online booking for this appointment isn’t available.')
  if (!offer.days[0]?.times.includes(input.time)) await slotGone(input.type, input.date)
  const service = offer.service!
  const settings = offer.settings!
  const startsAt = londonToUtc(input.date, input.time)
  const endsAt = new Date(startsAt.getTime() + service.durationMinutes * 60_000)
  const claimEnd = new Date(endsAt.getTime() + settings.bufferMinutes * 60_000)

  let ids: { appointmentId: string; outbox: string[] }
  try {
    ids = await withTransaction(async (tx) => {
      const patient = (await tx.query(`insert into patients (full_name, preferred_contact) values ($1, $2) returning id`, [input.details.name, input.preferredContact])).rows[0].id
      const email = (await tx.query(`insert into patient_contacts (patient_id, kind, value) values ($1, 'email', $2) returning id`, [patient, input.details.email])).rows[0].id
      const phone = (await tx.query(`insert into patient_contacts (patient_id, kind, value) values ($1, 'phone', $2) returning id`, [patient, input.details.phone])).rows[0].id
      const allocation = (
        await tx.query(`insert into slot_allocations (practitioner_id, during, kind, state) values ($1, tstzrange($2, $3, '[)'), 'appointment', 'confirmed') returning id`, [
          service.practitionerId,
          startsAt,
          claimEnd,
        ])
      ).rows[0].id
      let appointmentId: string | null = null
      for (let attempt = 0; attempt < 5 && !appointmentId; attempt++) {
        await tx.query('savepoint ref')
        try {
          appointmentId = (
            await tx.query(
              `insert into appointments (reference, idempotency_key, payload_hash, source, patient_id, email_contact_id, phone_contact_id, practitioner_id,
                 service_id, service_version_id, price_pence, duration_minutes, modality, cancellation_policy_id, time_zone, starts_at, ends_at, allocation_id)
               values ($1, $2, $3, 'web', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'Europe/London', $14, $15, $16) returning id`,
              [newReference(), input.idempotencyKey, payloadHash(input), patient, email, phone, service.practitionerId, service.serviceId, service.serviceVersionId, service.pricePence, service.durationMinutes, service.modalities[0], service.cancellationPolicyId, startsAt, endsAt, allocation]
            )
          ).rows[0].id
          await tx.query('release savepoint ref')
        } catch (error) {
          // A reference collision is retried with a new reference; anything else is re-thrown.
          if (pgCode(error) === PG.uniqueViolation && /reference/.test(String((error as { constraint?: string }).constraint))) await tx.query('rollback to savepoint ref')
          else throw error
        }
      }
      if (!appointmentId) throw new Error('could not allocate a reference')
      await tx.query(`insert into appointment_events (appointment_id, actor_type, event, to_status, detail) values ($1, 'patient', 'appointment.booked', 'awaiting_confirmation', $2)`, [appointmentId, JSON.stringify({ source: 'web' })])
      await audit(tx, { actorType: 'patient', action: 'appointment.booked', subjectType: 'appointment', subjectId: appointmentId, outcome: 'success', ip })
      const outbox = [
        await enqueue(tx, { logicalKey: `appointment:${appointmentId}:v1:booked:clinic`, template: 'clinic_booked', recipientRole: 'clinic', to: process.env.BOOKING_INBOX as string, appointmentId }),
        await enqueue(tx, { logicalKey: `appointment:${appointmentId}:v1:booked:patient`, template: 'patient_booked', recipientRole: 'patient', to: input.details.email, appointmentId }),
      ].filter(Boolean) as string[]
      return { appointmentId, outbox }
    })
  } catch (error) {
    const code = pgCode(error)
    if (code === PG.exclusionViolation || code === PG.uniqueViolation) {
      // The same submission arriving twice at once, or someone else took the time first.
      const again = await findByKey(db, input.idempotencyKey)
      if (again) return duplicateResult(input, again)
      if (code === PG.exclusionViolation) await slotGone(input.type, input.date)
    }
    throw error
  }
  // Committed. Send the emails now; anything that fails is retried by the jobs endpoint.
  await dispatch({ ids: ids.outbox }).catch(() => undefined)
  return { duplicate: false, appointment: await publicView(db, ids.appointmentId) }
}

/** Locks an appointment row and checks the caller saw the latest version. */
async function lockAppointment(tx: Tx, id: string, version?: number) {
  const row = (await tx.query(`select id, status, version, allocation_id, starts_at, (select value from patient_contacts where id = email_contact_id) as email from appointments where id = $1 for update`, [id])).rows[0]
  if (!row) throw new ApiError(404, 'not_found', 'Appointment not found.')
  if (version !== undefined && row.version !== version) throw new ApiError(409, 'changed', 'Someone else has just changed this appointment. Reload to see the latest.')
  return row as { id: string; status: AppointmentStatus; version: number; allocation_id: string; starts_at: Date; email: string }
}

async function setStatus(tx: Tx, a: { id: string; status: AppointmentStatus; version: number }, to: AppointmentStatus, actor: { type: 'staff' | 'patient'; id?: string }, extra: Record<string, unknown> = {}) {
  assertTransition(a.status, to)
  await tx.query(
    `update appointments set status = $2, version = version + 1, updated_at = $3,
       confirmed_at = case when $2 = 'confirmed' then $3 else confirmed_at end,
       cancelled_at = case when $2 = 'cancelled' then $3 else cancelled_at end
     where id = $1`,
    [a.id, to, now()]
  )
  await tx.query(`insert into appointment_events (appointment_id, actor_type, actor_id, event, from_status, to_status, detail) values ($1, $2, $3, $4, $5, $6, $7)`, [
    a.id,
    actor.type,
    actor.id ?? null,
    `appointment.${to}`,
    a.status,
    to,
    JSON.stringify(extra),
  ])
  await audit(tx, { actorType: actor.type, actorId: actor.id ?? null, action: `appointment.${to}`, subjectType: 'appointment', subjectId: a.id, outcome: 'success', reason: typeof extra.reason === 'string' ? extra.reason : undefined })
  return a.version + 1
}

/** Cancels, releases the time, revokes links and queues the right emails. Cancellation is recorded separately from any refund. */
export async function cancelAppointment(id: string, by: { type: 'patient' } | { type: 'staff'; id: string; reason: string; notify: boolean }, version?: number) {
  const result = await withTransaction(async (tx) => {
    const a = await lockAppointment(tx, id, version)
    const at = now()
    if (by.type === 'patient' && new Date(a.starts_at) <= at) throw new ApiError(409, 'too_late', 'This appointment has already started or passed. Please contact the clinic.')
    const noticeMs = new Date(a.starts_at).getTime() - at.getTime()
    const noticeMinutes = Math.floor(noticeMs / 60_000)
    const fullRefundUnderPolicy = noticeMs >= FULL_REFUND_NOTICE_MINUTES * 60_000
    const v = await setStatus(
      tx,
      a,
      'cancelled',
      by.type === 'staff' ? { type: 'staff', id: by.id } : { type: 'patient' },
      { noticeMinutes, fullRefundUnderPolicy, ...(by.type === 'staff' ? { reason: by.reason } : {}) }
    )
    await tx.query(`update appointments set cancelled_by = $2, cancel_reason = $3 where id = $1`, [a.id, by.type === 'staff' ? 'clinic' : 'patient', by.type === 'staff' ? by.reason : null])
    await tx.query(`update slot_allocations set state = 'released', released_at = $2 where id = $1`, [a.allocation_id, at])
    await revokeTokens(tx, a.id)
    const outbox: (string | null)[] = []
    if (by.type === 'patient' || by.notify)
      outbox.push(await enqueue(tx, { logicalKey: `appointment:${a.id}:v${v}:cancelled:patient`, template: 'patient_cancelled', recipientRole: 'patient', to: a.email, appointmentId: a.id, payload: { by: by.type === 'patient' ? 'patient' : 'clinic' } }))
    if (by.type === 'patient')
      outbox.push(await enqueue(tx, { logicalKey: `appointment:${a.id}:v${v}:cancelled:clinic`, template: 'clinic_cancelled', recipientRole: 'clinic', to: process.env.BOOKING_INBOX as string, appointmentId: a.id, payload: { noticeMinutes, fullRefundUnderPolicy } }))
    return { outbox: outbox.filter(Boolean) as string[], noticeMinutes, fullRefundUnderPolicy }
  })
  await dispatch({ ids: result.outbox }).catch(() => undefined)
  return result
}

export async function confirmAppointment(id: string, staffId: string, version: number, note: string | null) {
  const outbox = await withTransaction(async (tx) => {
    const a = await lockAppointment(tx, id, version)
    const v = await setStatus(tx, a, 'confirmed', { type: 'staff', id: staffId }, { withNote: Boolean(note) })
    return [await enqueue(tx, { logicalKey: `appointment:${a.id}:v${v}:confirmed:patient`, template: 'patient_confirmed', recipientRole: 'patient', to: a.email, appointmentId: a.id, payload: { note } })].filter(Boolean) as string[]
  })
  await dispatch({ ids: outbox }).catch(() => undefined)
}

export async function recordOutcome(id: string, staffId: string, version: number, outcome: 'completed' | 'no_show') {
  await withTransaction(async (tx) => {
    const a = await lockAppointment(tx, id, version)
    if (new Date(a.starts_at) > now()) throw new ApiError(409, 'not_started', 'You can record this once the appointment time has started.')
    await setStatus(tx, a, outcome, { type: 'staff', id: staffId })
  })
}

export const appointmentTypeOf = (code: string): AppointmentType | null =>
  (Object.entries(APPOINTMENT_TYPES).find(([, t]) => t.serviceCode === code)?.[0] as AppointmentType | undefined) ?? null

export { bookableService }
