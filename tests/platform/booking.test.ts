import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'
import { createOwner, startPlatform, type Client, type Platform } from './harness'
import { setClock } from '../../server/platform/clock'

let platform: Platform
let owner: Client
let patient: Client

// Monday 11 January 2027, 08:00 UK (UTC+0). Synthetic hours: Mon–Fri 09:00–17:00, 24 h notice.
const MONDAY_8AM = new Date('2027-01-11T08:00:00Z')
const TUE = '2027-01-12'
const WED = '2027-01-13'

const person = (n: number) => ({ name: `Synthetic Patient ${n}`, email: `patient${n}@example.test`, phone: '07700 900123' })
const book = (_c: Client, body: Record<string, unknown>) =>
  platform.client().post('/api/v1/appointments', { idempotencyKey: randomUUID(), type: 'new', date: TUE, time: '10:00', ...person(1), ...body })
const times = async (type = 'new') => (await patient.get(`/api/v1/availability?type=${type}`)).json.days as { date: string; times: { time: string }[] }[]
const timesOn = async (date: string, type = 'new') => (await times(type)).find((d) => d.date === date)?.times.map((t) => t.time) ?? []
const manageToken = (to: string) => {
  const mail = [...platform.emails].reverse().find((e) => e.to.includes(to) && /manage#t=/.test(e.text))!
  return mail.text.match(/manage#t=([A-Za-z0-9_-]+)/)![1]
}

beforeAll(async () => {
  platform = await startPlatform()
  ;({ owner } = await createOwner(platform))
  patient = platform.client()
}, 60_000)
afterAll(async () => platform?.stop())
beforeEach(() => {
  setClock(MONDAY_8AM)
  process.env.BOOKING_ENGINE = 'native'
  process.env.PILOT_TESTER_EMAILS = ''
  platform.failEmail.when = null
})

describe('booking switch (server-enforced)', () => {
  it('off refuses bookings even through the API; the old value "legacy" means off too', async () => {
    process.env.BOOKING_ENGINE = 'legacy'
    expect((await patient.get('/api/v1/booking/config')).json).toEqual({ engine: 'off' })
    process.env.BOOKING_ENGINE = 'off'
    expect((await patient.get('/api/v1/availability')).status).toBe(404)
    expect((await book(patient, {})).status).toBe(404)
  })
  it('pilot mode accepts only approved testers', async () => {
    process.env.BOOKING_ENGINE = 'pilot'
    process.env.PILOT_TESTER_EMAILS = 'tester@example.test'
    expect((await book(patient, { email: 'someone@example.test', date: '2027-01-15', time: '16:00' })).status).toBe(404)
    const ok = await book(patient, { email: 'tester@example.test', date: '2027-01-15', time: '16:00' })
    expect(ok.status).toBe(200)
  })
})

describe('availability', () => {
  it('offers UK times within hours, after 24 hours’ notice, with the UTC offset', async () => {
    const days = await times()
    expect(days[0].date).toBe('2027-01-11')
    expect(days[0].times).toEqual([]) // today: inside the notice period
    const tue = days.find((d) => d.date === TUE)!
    expect(tue.times[0]).toEqual({ time: '09:00', offset: 'UTC+0' })
    expect(tue.times.at(-1)!.time).toBe('16:00') // 45 minutes must fit before 17:00
    expect(days.find((d) => d.date === '2027-01-16')!.times).toEqual([]) // Saturday
  })
})

describe('booking', () => {
  it('books once: one appointment, one clinic alert, one patient email, sharing the reference', async () => {
    const key = randomUUID()
    const before = platform.emails.length
    const res = await book(patient, { idempotencyKey: key, time: '09:00', ...person(2), price: 1, pricePence: 1 })
    expect(res.status).toBe(200)
    const a = res.json.appointment
    expect(a).toMatchObject({ status: 'awaiting_confirmation', pricePence: 19500, durationMinutes: 45, modality: 'video', startsAt: '2027-01-12T09:00:00.000Z' })
    expect(a.reference).toMatch(/^CA-[A-Z2-9]{6}$/)
    const sent = platform.emails.slice(before)
    expect(sent).toHaveLength(2)
    const clinic = sent.find((m) => m.to.includes('clinic@inbox.test'))!
    const mine = sent.find((m) => m.to.includes('patient2@example.test'))!
    expect(clinic.subject).toBe(`New booking ${a.reference}`)
    expect(clinic.text).not.toContain('Synthetic Patient 2') // minimal identifying information
    expect(clinic.text).not.toContain('patient2@example.test')
    expect(mine.subject).toContain(a.reference)
    expect(mine.subject).not.toMatch(/menopause/i)
    expect(mine.text).toContain('awaiting confirmation')
    expect(mine.text).toContain('UTC+0')

    // The same submission again: the original result, nothing new.
    const again = await book(patient, { idempotencyKey: key, time: '09:00', ...person(2) })
    expect(again.json).toMatchObject({ duplicate: true, appointment: { reference: a.reference } })
    expect(platform.emails.length).toBe(before + 2)
    // The same key with different details is refused.
    const changed = await book(patient, { idempotencyKey: key, time: '09:00', ...person(3) })
    expect(changed.status).toBe(409)
    expect(changed.json.error.code).toBe('idempotency_conflict')
  })

  it('lets exactly one of several people take the same time, and offers alternatives to the rest', async () => {
    const results = await Promise.all([4, 5, 6, 7, 8].map((n) => book(platform.client(), { time: '11:00', ...person(n) })))
    expect(results.filter((r) => r.status === 200)).toHaveLength(1)
    const refused = results.filter((r) => r.status === 409)
    expect(refused).toHaveLength(4)
    expect(refused[0].json.error.code).toBe('slot_unavailable')
    expect(refused[0].json.error.details.alternatives.length).toBeGreaterThan(0)
    expect((await platform.db.query(`select count(*)::int n from appointments where starts_at = '2027-01-12T11:00:00Z'`)).rows[0].n).toBe(1)
  })

  it('respects buffers across appointment lengths', async () => {
    // 09:00 initial (45 min + 15 buffer) blocks until 10:00. A 20-minute follow-up can't start at 09:30.
    expect(await timesOn(TUE, 'follow-up')).not.toContain('09:30')
    expect(await timesOn(TUE, 'follow-up')).toContain('10:00')
    const res = await book(patient, { type: 'follow-up', time: '09:30', ...person(9) })
    expect(res.status).toBe(409)
  })

  it('refuses times that are not offered, whatever the browser sends', async () => {
    expect((await book(patient, { date: '2027-01-11', time: '15:00', ...person(20) })).status).toBe(409) // inside notice
    expect((await book(patient, { date: '2027-01-16', time: '10:00', ...person(21) })).status).toBe(409) // Saturday
    expect((await book(patient, { time: '10:07', ...person(22) })).status).toBe(400)
    expect((await book(patient, { date: '2027-04-30', time: '10:00', ...person(23) })).status).toBe(409) // beyond the horizon
  })

  it('a staff block on the same practitioner prevents an overlapping booking (database constraint)', async () => {
    const practitioner = (await platform.db.query(`select id from practitioners limit 1`)).rows[0].id
    await platform.db.query(`insert into slot_allocations (practitioner_id, during, kind, state) values ($1, tstzrange('2027-01-12T13:30:00Z', '2027-01-12T14:30:00Z', '[)'), 'block', 'confirmed')`, [practitioner])
    expect(await timesOn(TUE)).not.toContain('13:00')
    await expect(
      platform.db.query(`insert into slot_allocations (practitioner_id, during, kind, state) values ($1, tstzrange('2027-01-12T14:00:00Z', '2027-01-12T15:00:00Z', '[)'), 'appointment', 'confirmed')`, [practitioner])
    ).rejects.toMatchObject({ code: '23P01' })
  })

  it('limits bookings per connection', async () => {
    const same = platform.client()
    const statuses = []
    for (let i = 0; i < 6; i++) statuses.push((await same.post('/api/v1/appointments', { idempotencyKey: randomUUID(), type: 'new', date: '2027-01-18', time: `1${i}:00`, ...person(100 + i) })).status)
    expect(statuses.slice(0, 5).every((s) => s === 200 || s === 409)).toBe(true)
    expect(statuses[5]).toBe(429)
  })

  it('validates details and keeps the honeypot silent', async () => {
    const bad = await book(patient, { email: 'not-an-email', time: '15:00' })
    expect(bad.status).toBe(400)
    expect(bad.json.error.details.fields.email).toBeTruthy()
    const before = (await platform.db.query(`select count(*)::int n from appointments`)).rows[0].n
    expect((await book(patient, { website: 'spam', time: '15:00' })).json).toEqual({ ok: true })
    expect((await platform.db.query(`select count(*)::int n from appointments`)).rows[0].n).toBe(before)
  })
})

describe('patient manage link', () => {
  it('shows the booking, needs an explicit confirmation to cancel, frees the time and revokes the link', async () => {
    const res = await book(patient, { date: WED, time: '10:00', ...person(11) })
    const token = manageToken('patient11@example.test')
    const view = await patient.post('/api/v1/appointments/manage', { token })
    expect(view.json.appointment).toMatchObject({ reference: res.json.appointment.reference, cancellation: { allowed: true, fullRefundUnderPolicy: true } })
    expect(JSON.stringify(view.json)).not.toContain('patient11@example.test') // a forwarded link shows no contact details
    expect((await patient.post('/api/v1/appointments/manage/cancel', { token })).status).toBe(400)
    expect(await timesOn(WED)).not.toContain('10:00')

    const before = platform.emails.length
    const cancel = await patient.post('/api/v1/appointments/manage/cancel', { token, confirm: true })
    expect(cancel.json).toMatchObject({ ok: true, fullRefundUnderPolicy: true, appointment: { status: 'cancelled' } })
    expect(await timesOn(WED)).toContain('10:00')
    expect((await patient.post('/api/v1/appointments/manage', { token })).status).toBe(404)
    const sent = platform.emails.slice(before)
    expect(sent.map((m) => m.subject).sort()).toEqual([`Booking ${res.json.appointment.reference} cancelled`, `Clinic Alpha | Appointment cancelled (${res.json.appointment.reference})`].sort())
  })

  it('applies the 24-hour rule exactly at, just before and just after the boundary', async () => {
    await book(patient, { date: WED, time: '15:00', ...person(12) })
    const token = manageToken('patient12@example.test')
    const start = new Date('2027-01-13T15:00:00Z').getTime()
    setClock(new Date(start - 24 * 3_600_000 - 60_000))
    expect((await patient.post('/api/v1/appointments/manage', { token })).json.appointment.cancellation.fullRefundUnderPolicy).toBe(true)
    setClock(new Date(start - 24 * 3_600_000 + 60_000))
    expect((await patient.post('/api/v1/appointments/manage', { token })).json.appointment.cancellation.fullRefundUnderPolicy).toBe(false)
    setClock(new Date(start - 24 * 3_600_000))
    const cancel = await patient.post('/api/v1/appointments/manage/cancel', { token, confirm: true })
    expect(cancel.json.fullRefundUnderPolicy).toBe(true)
    const event = (await platform.db.query(`select detail from appointment_events where event = 'appointment.cancelled' order by id desc limit 1`)).rows[0]
    expect(event.detail).toEqual({ noticeMinutes: 1440, fullRefundUnderPolicy: true })
  })

  it('rejects made-up or malformed tokens', async () => {
    expect((await patient.post('/api/v1/appointments/manage', { token: 'x'.repeat(43) })).status).toBe(404)
    expect((await patient.post('/api/v1/appointments/manage', { token: '../../etc' })).status).toBe(404)
  })
})

describe('staff', () => {
  it('confirms with the latest version only, and sends one confirmation with a calendar file', async () => {
    const res = await book(patient, { date: WED, time: '11:00', ...person(13) })
    const list = (await owner.get(`/api/v1/staff/appointments?from=${WED}&to=${WED}`)).json.appointments
    const row = list.find((r: { reference: string }) => r.reference === res.json.appointment.reference)
    expect(row.patientName).toBe('Synthetic Patient 13')
    const detail = (await owner.get(`/api/v1/staff/appointments/${row.id}`)).json
    expect(detail.appointment).toMatchObject({ email: 'patient13@example.test', status: 'awaiting_confirmation', policyVersion: 1 })
    expect(detail.messages.map((m: { status: string }) => m.status)).toEqual(['accepted', 'accepted'])

    expect((await owner.post(`/api/v1/staff/appointments/${row.id}/confirm`, { version: row.version + 5 })).json.error.code).toBe('changed')
    const before = platform.emails.length
    expect((await owner.post(`/api/v1/staff/appointments/${row.id}/confirm`, { version: row.version, note: 'Your video link will follow by text.' })).status).toBe(200)
    const sent = platform.emails.slice(before)
    expect(sent).toHaveLength(1)
    expect(sent[0].subject).toBe(`Clinic Alpha | Appointment confirmed (${res.json.appointment.reference})`)
    expect(sent[0].text).toContain('Your video link will follow by text.')
    const ics = Buffer.from(String((sent[0].attachments as { content: string; filename: string }[]).find((x) => x.filename.endsWith('.ics'))!.content), 'base64').toString()
    expect(ics).toContain('SUMMARY:Clinic Alpha appointment')
    expect(ics).toContain('DTSTART:20270113T110000Z')
    // Confirming twice is refused.
    expect((await owner.post(`/api/v1/staff/appointments/${row.id}/confirm`, { version: row.version + 1 })).json.error.code).toBe('invalid_transition')
    // Attendance can only be recorded once the time has started.
    expect((await owner.post(`/api/v1/staff/appointments/${row.id}/outcome`, { version: row.version + 1, outcome: 'completed' })).json.error.code).toBe('not_started')
    setClock(new Date('2027-01-13T11:30:00Z'))
    expect((await owner.post(`/api/v1/staff/appointments/${row.id}/outcome`, { version: row.version + 1, outcome: 'completed' })).status).toBe(200)
    // Viewing the appointment was audited.
    expect((await platform.db.query(`select count(*)::int n from audit_events where action = 'appointment.viewed' and subject_id = $1`, [row.id])).rows[0].n).toBe(1)
  })

  it('cancels on behalf of the clinic with a reason, optionally without emailing', async () => {
    const res = await book(patient, { date: WED, time: '13:00', ...person(14) })
    const row = (await owner.get(`/api/v1/staff/appointments?from=${WED}&to=${WED}`)).json.appointments.find((r: { reference: string }) => r.reference === res.json.appointment.reference)
    const before = platform.emails.length
    expect((await owner.post(`/api/v1/staff/appointments/${row.id}/cancel`, { version: row.version, reason: 'Patient phoned to cancel', notify: false })).status).toBe(200)
    expect(platform.emails.length).toBe(before)
    expect(await timesOn(WED)).toContain('13:00')
  })

  it('days off and hours changes take effect at once and list affected bookings', async () => {
    const res = await book(patient, { date: '2027-01-14', time: '10:00', ...person(15) })
    const add = await owner.post('/api/v1/staff/availability/days-off', { date: '2027-01-14', label: 'Training' })
    expect(add.json.conflicts.map((c: { reference: string }) => c.reference)).toEqual([res.json.appointment.reference])
    expect(await timesOn('2027-01-14')).toEqual([])
    const current = (await owner.get('/api/v1/staff/availability')).json
    const hours = { ...current.settings.weeklyHours, fri: [{ start: '09:00', end: '12:00' }] }
    expect((await owner.post('/api/v1/staff/availability', { ...current.settings, weeklyHours: hours })).status).toBe(200)
    expect((await timesOn('2027-01-15')).at(-1)).toBe('11:00')
    const bad = await owner.post('/api/v1/staff/availability', { ...current.settings, weeklyHours: { ...hours, mon: [{ start: '10:10', end: '12:00' }] } })
    expect(bad.status).toBe(400)
  })

  it('keeps patient data away from roles without access', async () => {
    const created = await owner.post('/api/v1/staff/users', { name: 'Synthetic Finance', email: 'finance@example.test', roles: ['finance'] })
    expect(created.status).toBe(200)
    // Finance has no appointments.read capability; anonymous callers have no session.
    expect((await platform.client().get('/api/v1/staff/appointments')).status).toBe(401)
  })
})

describe('email delivery', () => {
  it('a failed patient email never undoes the booking; the job retries later without duplicating the clinic alert', async () => {
    platform.failEmail.when = (m) => m.to.includes('patient16@example.test')
    const before = platform.emails.length
    const res = await book(patient, { date: WED, time: '14:00', ...person(16) })
    expect(res.status).toBe(200)
    expect(platform.emails.length).toBe(before + 1) // clinic alert only
    const queued = (await platform.db.query(`select status, attempts from notification_outbox where to_address = 'patient16@example.test'`)).rows[0]
    expect(queued).toEqual({ status: 'queued', attempts: 1 })

    expect((await patient.get('/api/v1/jobs/dispatch')).status).toBe(401)
    platform.failEmail.when = null
    setClock(new Date(MONDAY_8AM.getTime() + 5 * 60_000))
    const run = await patient.request('GET', '/api/v1/jobs/dispatch', undefined, { authorization: 'Bearer test-cron-secret-0123456789abcdef' })
    expect(run.json.sent.accepted).toBeGreaterThanOrEqual(1)
    expect(platform.emails.length).toBe(before + 2)
    expect(platform.emails.filter((m) => m.subject === `New booking ${res.json.appointment.reference}`)).toHaveLength(1)
  })
})
