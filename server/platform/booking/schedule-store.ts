/**
 * Reads practitioner hours and existing claims from PostgreSQL and works out what to offer.
 * What can actually be booked is decided by the exclusion constraint on slot_allocations.
 */
import type { Queryable } from '../db'
import { ApiError } from '../http'
import { now } from '../clock'
import {
  APPOINTMENT_TYPES,
  WEEKDAYS,
  addDays,
  bookingWindow,
  freeSlots,
  londonToUtc,
  toTime,
  type AppointmentType,
  type Busy,
  type ScheduleSettings,
  type TimeRange,
  type Weekday,
} from '../../../src/booking/schedule'

export type BookableService = {
  serviceId: string
  serviceVersionId: string
  code: string
  name: string
  pricePence: number
  durationMinutes: number
  modalities: string[]
  cancellationPolicyId: string | null
  practitionerId: string
}

/**
 * The current version of a self-schedulable service and the practitioner who offers it.
 * Phase 1 assumes one active practitioner per service (the clinic has one clinician).
 */
export async function bookableService(db: Queryable, type: AppointmentType): Promise<BookableService | null> {
  const row = (
    await db.query(
      `select s.id as "serviceId", v.id as "serviceVersionId", s.code, s.name, v.price_pence as "pricePence",
              v.duration_minutes as "durationMinutes", v.modalities, v.cancellation_policy_id as "cancellationPolicyId",
              p.id as "practitionerId"
       from services s
       join lateral (select * from service_versions where service_id = s.id and effective_from <= now() order by version desc limit 1) v on true
       join practitioner_services ps on ps.service_id = s.id
       join practitioners p on p.id = ps.practitioner_id and p.active
       where s.code = $1 and s.active and s.self_schedulable
       order by p.created_at limit 1`,
      [APPOINTMENT_TYPES[type].serviceCode]
    )
  ).rows[0]
  return row ?? null
}

export async function loadSettings(db: Queryable, practitionerId: string): Promise<ScheduleSettings | null> {
  const schedule = (await db.query(`select * from practitioner_schedules where practitioner_id = $1`, [practitionerId])).rows[0]
  if (!schedule) return null
  if (schedule.time_zone !== 'Europe/London') throw new Error('Only Europe/London schedules are supported')
  const rules = (await db.query(`select weekday, to_char(start_local, 'HH24:MI') s, to_char(end_local, 'HH24:MI') e from availability_rules where practitioner_id = $1 order by weekday, start_local`, [practitionerId])).rows
  const blocked = (await db.query(`select to_char(on_date, 'YYYY-MM-DD') d from availability_exceptions where practitioner_id = $1 and on_date >= current_date - 1 order by on_date`, [practitionerId])).rows
  const weeklyHours = Object.fromEntries(WEEKDAYS.map((d) => [d, [] as TimeRange[]])) as Record<Weekday, TimeRange[]>
  for (const r of rules) weeklyHours[WEEKDAYS[r.weekday - 1]].push({ start: r.s, end: r.e })
  return {
    weeklyHours,
    blockedDates: blocked.map((b) => b.d),
    minNoticeMinutes: schedule.min_notice_minutes,
    horizonDays: schedule.horizon_days,
    bufferMinutes: schedule.buffer_minutes,
    stepMinutes: schedule.step_minutes,
  }
}

/** Blocking claims for a practitioner overlapping [from, to). */
export async function loadBusy(db: Queryable, practitionerId: string, from: Date, to: Date): Promise<Busy[]> {
  const rows = (
    await db.query(
      `select extract(epoch from lower(during)) * 1000 as s, extract(epoch from upper(during)) * 1000 as e
       from slot_allocations where practitioner_id = $1 and state in ('held', 'confirmed') and during && tstzrange($2, $3, '[)')`,
      [practitionerId, from, to]
    )
  ).rows
  return rows.map((r) => [Number(r.s), Number(r.e)])
}

/** Free times for a service across the booking window, or for selected dates. */
export async function availability(db: Queryable, type: AppointmentType, dates?: string[]) {
  const service = await bookableService(db, type)
  if (!service) return { service: null, days: [] }
  const settings = await loadSettings(db, service.practitionerId)
  if (!settings) return { service, days: [] }
  const at = now()
  const window = bookingWindow(settings, at)
  const wanted = dates ? dates.filter((d) => window.includes(d)) : window
  if (!wanted.length) return { service, settings, days: [] }
  const from = londonToUtc(wanted[0], '00:00')
  const to = londonToUtc(addDays(wanted[wanted.length - 1], 1), '00:00')
  // Claims that start before the window can still overlap its first slots.
  const busy = await loadBusy(db, service.practitionerId, new Date(from.getTime() - 24 * 3_600_000), new Date(to.getTime() + 24 * 3_600_000))
  return { service, settings, days: freeSlots({ settings, minutes: service.durationMinutes, busy, dates: wanted, now: at }) }
}

/** A few alternatives to offer when a chosen time has just gone. */
export async function alternatives(db: Queryable, type: AppointmentType, date: string, limit = 6) {
  const { days } = await availability(db, type)
  const out: { date: string; time: string }[] = []
  for (const day of days.filter((d) => d.date >= date)) for (const time of day.times) if (out.length < limit) out.push({ date: day.date, time })
  return out
}

export function assertTime(value: string) {
  if (!/^([01]\d|2[0-3]):(00|15|30|45)$/.test(value)) throw new ApiError(400, 'invalid_input', 'Choose a time from the list.', { field: 'time' })
  return value
}

export const minutesToTime = toTime
