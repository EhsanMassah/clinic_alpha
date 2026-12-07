/**
 * Online booking: working hours, free times and appointment details.
 *
 * Shared by the booking page, the admin page and the serverless functions
 * (server/appointments.ts, server/admin.ts), so the browser and the server agree on which
 * times are bookable. All clinic times are UK wall-clock times (Europe/London).
 *
 * How time is reserved: each booking claims the half-open range [start, end + buffer) in
 * PostgreSQL (slot_allocations). An exclusion constraint makes overlapping claims impossible,
 * so this file only decides what to OFFER; the database decides what can be booked.
 */
import { CLINIC } from '../config/clinic'

export const CLINIC_TZ = 'Europe/London'

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const
export type Weekday = (typeof WEEKDAYS)[number]
export const WEEKDAY_NAMES: Record<Weekday, string> = {
  mon: 'Monday',
  tue: 'Tuesday',
  wed: 'Wednesday',
  thu: 'Thursday',
  fri: 'Friday',
  sat: 'Saturday',
  sun: 'Sunday',
}

export type TimeRange = { start: string; end: string }

export type ScheduleSettings = {
  /** Bookable hours for each day of the week, UK time. An empty list means closed. */
  weeklyHours: Record<Weekday, TimeRange[]>
  /** Whole days with no online bookings (holidays, training), as YYYY-MM-DD. */
  blockedDates: string[]
  /** How soon the earliest bookable time can be, in minutes from now. */
  minNoticeMinutes: number
  /** How far ahead people can book, in days (today counts as day 1). */
  horizonDays: number
  /** Gap kept free after each appointment, in minutes. */
  bufferMinutes: number
  /** Start times are offered every this many minutes. */
  stepMinutes: number
}

export const STEP_OPTIONS = [15, 30, 45, 60] as const

export const DEFAULT_SETTINGS: ScheduleSettings = {
  weeklyHours: { mon: [], tue: [], wed: [], thu: [], fri: [], sat: [], sun: [] },
  blockedDates: [],
  minNoticeMinutes: 24 * 60,
  horizonDays: 42,
  bufferMinutes: 15,
  stepMinutes: 30,
}

export type AppointmentType = 'new' | 'follow-up'

export const APPOINTMENT_TYPES: Record<AppointmentType, { serviceCode: string; label: string; short: string; minutes: number; priceGbp: number | null }> = {
  new: {
    serviceCode: 'initial-consultation',
    label: 'First consultation',
    short: 'First consultation',
    minutes: CLINIC.appointments.initial.durationMinutes.value ?? 45,
    priceGbp: CLINIC.appointments.initial.priceGbp.value,
  },
  'follow-up': {
    serviceCode: 'follow-up',
    label: 'Follow-up appointment',
    short: 'Follow-up',
    minutes: CLINIC.appointments.followUp.durationMinutes.value ?? 20,
    priceGbp: CLINIC.appointments.followUp.priceGbp.value,
  },
}

export type AppointmentStatus = 'awaiting_confirmation' | 'confirmed' | 'completed' | 'cancelled' | 'no_show'

export const STATUS_LABELS: Record<AppointmentStatus, string> = {
  awaiting_confirmation: 'Awaiting confirmation',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'Did not attend',
}

export type DaySlots = { date: string; times: string[] }

/** A claimed range of time, as UTC milliseconds [start, end). */
export type Busy = [number, number]

// ---------------------------------------------------------------- dates and times

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/
const TIME_RE = /^([01]\d|2[0-3]):(00|15|30|45)$/

export const isDate = (value: unknown): value is string => typeof value === 'string' && DATE_RE.test(value) && !Number.isNaN(Date.parse(value + 'T00:00:00Z'))
export const isQuarterTime = (value: unknown): value is string => typeof value === 'string' && (TIME_RE.test(value) || value === '24:00')

export const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
export const toTime = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

export function addDays(date: string, days: number) {
  const d = new Date(date + 'T00:00:00Z')
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

export function weekdayOf(date: string): Weekday {
  return WEEKDAYS[(new Date(date + 'T00:00:00Z').getUTCDay() + 6) % 7]
}

const londonFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: CLINIC_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
})

/** UK calendar date and wall-clock time of an instant. */
export function londonParts(instant: Date) {
  const parts = Object.fromEntries(londonFormat.formatToParts(instant).map((p) => [p.type, p.value]))
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
}

const wallClockMs = (instant: number) => {
  const { date, time } = londonParts(new Date(instant))
  return Date.parse(`${date}T${time}:00Z`)
}

/** The instant at which it is `time` on `date` in the UK. */
export function londonToUtc(date: string, time: string) {
  const guess = Date.parse(`${date}T${time}:00Z`)
  let instant = guess - (wallClockMs(guess) - guess)
  const offset = wallClockMs(instant) - instant
  instant = guess - offset
  return new Date(instant)
}

export const todayInLondon = (now = new Date()) => londonParts(now).date

/** False for wall-clock times skipped when UK clocks go forward (e.g. 01:30 on the last Sunday in March). */
export const existsInLondon = (date: string, time: string) => {
  const back = londonParts(londonToUtc(date, time))
  return back.date === date && back.time === time
}

/** "UTC+1" or "UTC+0" for a UK date and time, shown beside times so the offset is never ambiguous. */
export function utcOffsetLabel(date: string, time: string) {
  const instant = londonToUtc(date, time).getTime()
  const hours = Math.round((Date.parse(`${date}T${time}:00Z`) - instant) / 3_600_000)
  return `UTC${hours >= 0 ? '+' : '−'}${Math.abs(hours)}`
}

/** "Tuesday 9 December 2026" */
export const formatDateLong = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'))

/** "Tue 9 Dec" */
export const formatDateShort = (date: string) =>
  new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(date + 'T00:00:00Z'))

/** "Tuesday 9 December 2026 at 10:00 (UK time)" */
export const formatWhen = (date: string, time: string) => `${formatDateLong(date)} at ${time} (UK time)`

// ---------------------------------------------------------------- settings

function sanitizeRanges(raw: unknown): TimeRange[] {
  if (!Array.isArray(raw)) return []
  const ranges = raw
    .slice(0, 4)
    .filter((r): r is TimeRange => !!r && typeof r === 'object' && isQuarterTime((r as TimeRange).start) && isQuarterTime((r as TimeRange).end))
    .map((r) => ({ start: r.start, end: r.end }))
    .filter((r) => toMinutes(r.start) < toMinutes(r.end))
    .sort((a, b) => toMinutes(a.start) - toMinutes(b.start))
  // Drop ranges that overlap the previous one.
  return ranges.filter((r, i) => i === 0 || toMinutes(r.start) >= toMinutes(ranges[i - 1].end))
}

const intIn = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : fallback

/** Rebuilds settings from untrusted input. Unknown or invalid parts fall back to the defaults. */
export function sanitizeSettings(raw: unknown): ScheduleSettings {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof ScheduleSettings, unknown>>
  const hours = (r.weeklyHours && typeof r.weeklyHours === 'object' ? r.weeklyHours : {}) as Record<string, unknown>
  const blocked = Array.isArray(r.blockedDates) ? r.blockedDates.filter(isDate) : []
  return {
    weeklyHours: Object.fromEntries(WEEKDAYS.map((day) => [day, sanitizeRanges(hours[day])])) as Record<Weekday, TimeRange[]>,
    blockedDates: [...new Set(blocked)].sort().slice(0, 400),
    minNoticeMinutes: intIn(r.minNoticeMinutes, 0, 20160, DEFAULT_SETTINGS.minNoticeMinutes),
    horizonDays: intIn(r.horizonDays, 1, 120, DEFAULT_SETTINGS.horizonDays),
    bufferMinutes: intIn(r.bufferMinutes, 0, 60, DEFAULT_SETTINGS.bufferMinutes),
    stepMinutes: (STEP_OPTIONS as readonly number[]).includes(r.stepMinutes as number) ? (r.stepMinutes as number) : DEFAULT_SETTINGS.stepMinutes,
  }
}

/** True once at least one day of the week has bookable hours. */
export const hasHours = (settings: ScheduleSettings) => WEEKDAYS.some((day) => settings.weeklyHours[day].length > 0)

// ---------------------------------------------------------------- free times

/** Dates people can currently book, from today (UK) for `horizonDays` days. */
export function bookingWindow(settings: ScheduleSettings, now = new Date()) {
  const today = todayInLondon(now)
  return Array.from({ length: settings.horizonDays }, (_, i) => addDays(today, i))
}

/** The range an appointment starting at `start` claims, including the buffer after it. */
export const claimFor = (start: Date, minutes: number, bufferMinutes: number): Busy => [start.getTime(), start.getTime() + (minutes + bufferMinutes) * 60_000]

const overlaps = (a: Busy, b: Busy) => a[0] < b[1] && b[0] < a[1]

/**
 * Free start times for each date. A time is offered when it exists in UK time, fits inside the
 * day's hours, respects the minimum notice, isn't on a blocked date, and its claim (appointment
 * plus buffer) overlaps nothing in `busy`.
 */
export function freeSlots(opts: { settings: ScheduleSettings; minutes: number; busy: Busy[]; dates: string[]; now?: Date }): DaySlots[] {
  const { settings, minutes, busy, dates, now = new Date() } = opts
  const earliest = now.getTime() + settings.minNoticeMinutes * 60_000
  const blocked = new Set(settings.blockedDates)
  return dates.map((date) => {
    if (blocked.has(date)) return { date, times: [] }
    const times = new Set<string>()
    for (const range of settings.weeklyHours[weekdayOf(date)]) {
      const end = toMinutes(range.end)
      for (let t = toMinutes(range.start); t + minutes <= end; t += settings.stepMinutes) {
        const time = toTime(t)
        if (!existsInLondon(date, time)) continue
        const start = londonToUtc(date, time)
        if (start.getTime() < earliest) continue
        const claim = claimFor(start, minutes, settings.bufferMinutes)
        if (busy.some((b) => overlaps(b, claim))) continue
        times.add(time)
      }
    }
    return { date, times: [...times].sort() }
  })
}

// ---------------------------------------------------------------- patient details

export type BookingDetails = { name: string; email: string; phone: string }
export type DetailErrors = Partial<Record<keyof BookingDetails, string>>

// eslint-disable-next-line no-control-regex
const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')
const isEmail = (value: string) => value.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(value)
const isPhone = (value: string) => /^\+?[0-9 ()-]{7,20}$/.test(value)

export function validateDetails(d: BookingDetails): DetailErrors {
  const errors: DetailErrors = {}
  if (!d.name.trim()) errors.name = 'Enter your full name.'
  if (!d.email.trim()) errors.email = 'Enter your email address.'
  else if (!isEmail(d.email.trim())) errors.email = 'Enter an email address in the format name@example.com.'
  if (!d.phone.trim()) errors.phone = 'Enter a phone number, in case we need to reach you about the appointment.'
  else if (!isPhone(d.phone.trim())) errors.phone = 'Enter a phone number using digits only, for example 07700 900123.'
  return errors
}

export function sanitizeDetails(raw: unknown): BookingDetails | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const details = { name: clean(r.name, 80), email: clean(r.email, 254).toLowerCase(), phone: clean(r.phone, 20) }
  return Object.keys(validateDetails(details)).length ? null : details
}

export const isAppointmentType = (value: unknown): value is AppointmentType => value === 'new' || value === 'follow-up'
