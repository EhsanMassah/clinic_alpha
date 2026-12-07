/** Staff: practitioner setup, weekly hours, booking rules and days off. */
import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { v1, type Me } from './api'
import { Card, ErrorBox, Field, StepHeading } from './ui'

const DAYS = [
  ['mon', 'Monday'],
  ['tue', 'Tuesday'],
  ['wed', 'Wednesday'],
  ['thu', 'Thursday'],
  ['fri', 'Friday'],
  ['sat', 'Saturday'],
  ['sun', 'Sunday'],
] as const
type Range = { start: string; end: string }
type Settings = { weeklyHours: Record<string, Range[]>; minNoticeMinutes: number; horizonDays: number; bufferMinutes: number; stepMinutes: number; blockedDates: string[] }
type Data = {
  practitioner: { id: string; displayName: string } | null
  settings?: Settings
  daysOff?: { id: string; date: string; label: string | null }[]
  conflicts?: { id: string; reference: string; date: string; time: string }[]
}
const QUARTERS = Array.from({ length: 96 }, (_, i) => `${String(Math.floor(i / 4)).padStart(2, '0')}:${String((i % 4) * 15).padStart(2, '0')}`)

function TimeSelect({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label htmlFor={id} className="flex items-center gap-2 text-base">
      <span className="sr-only">{label}</span>
      <select id={id} className="field-input !mt-0 !w-auto" value={value} onChange={(e) => onChange(e.target.value)}>
        {QUARTERS.map((q) => (
          <option key={q} value={q}>
            {q}
          </option>
        ))}
      </select>
    </label>
  )
}

export default function Availability({ me }: { me: Me }) {
  const [data, setData] = useState<Data | null>(null)
  const [draft, setDraft] = useState<Settings | null>(null)
  const [error, setError] = useState<{ message: string; correlationId?: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [dayOff, setDayOff] = useState({ date: '', label: '' })
  const [newName, setNewName] = useState('')
  const load = useCallback(async () => {
    const r = await v1<Data>('GET', 'staff/availability')
    if (!r.ok) return setError({ message: r.message, correlationId: r.correlationId })
    setData(r.data)
    if (r.data.settings) setDraft(r.data.settings)
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function post(path: string, body: unknown, success: string) {
    setError(null)
    setNotice(null)
    const r = await v1<{ conflicts?: Data['conflicts'] }>('POST', path, body)
    if (!r.ok) return setError({ message: r.message, correlationId: r.correlationId })
    setNotice(success)
    await load()
  }

  if (!data) return error ? <ErrorBox message={error.message} /> : <p role="status">Loading…</p>

  if (!data.practitioner)
    return (
      <>
        <StepHeading>Availability</StepHeading>
        <ErrorBox message={error?.message ?? null} />
        <Card className="mt-6 max-w-xl">
          <h2 className="text-lg font-semibold">Set up the practitioner</h2>
          <p className="mt-1 text-base">Online booking needs the practitioner whose diary patients book into.</p>
          {me.capabilities.includes('settings.manage') ? (
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void post('staff/practitioners', { displayName: newName }, 'Practitioner added. Now set the working hours.')
              }}
            >
              <Field id="practitioner-name" label="Name as patients should see it" value={newName} onChange={setNewName} maxLength={120} />
              <button type="submit" className="btn-navy mt-4">
                Add practitioner
              </button>
            </form>
          ) : (
            <p className="mt-2 text-base">Ask the clinic owner to add the practitioner.</p>
          )}
        </Card>
      </>
    )

  const s = draft!
  const setDay = (day: string, ranges: Range[]) => setDraft({ ...s, weeklyHours: { ...s.weeklyHours, [day]: ranges } })

  return (
    <>
      <StepHeading>Availability</StepHeading>
      <p className="mt-2 text-base text-ink-muted">
        Times patients can book with {data.practitioner.displayName}, in UK time. Changes apply straight away. Existing bookings are never moved.
      </p>
      <div role="status" className="mt-3 font-semibold text-[#1c6b3a]">
        {notice}
      </div>
      <ErrorBox message={error?.message ?? null} correlationId={error?.correlationId} />

      {data.conflicts && data.conflicts.length > 0 && (
        <div role="alert" className="mt-4 rounded-xl border-2 border-[#b7791f] bg-[#fff8e6] p-4 text-base">
          <p className="font-semibold">These bookings are now outside the hours or on a day off. Contact the patients or cancel them:</p>
          <ul className="mt-2 list-disc pl-5">
            {data.conflicts.map((c) => (
              <li key={c.id}>
                <Link className="text-link" to={`/admin/appointments/${c.id}`}>
                  {c.reference}
                </Link>{' '}
                on {c.date} at {c.time}
              </li>
            ))}
          </ul>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault()
          void post('staff/availability', s, 'Hours saved.')
        }}
      >
        <Card className="mt-6">
          <h2 className="text-lg font-semibold">Weekly hours</h2>
          <ul className="mt-3 divide-y divide-line">
            {DAYS.map(([day, name]) => {
              const ranges = s.weeklyHours[day] ?? []
              return (
                <li key={day} className="flex flex-wrap items-center gap-3 py-3">
                  <span className="w-28 font-semibold">{name}</span>
                  {ranges.length === 0 && <span className="text-ink-muted">Closed</span>}
                  {ranges.map((r, i) => (
                    <span key={i} className="flex items-center gap-2">
                      <TimeSelect id={`${day}-${i}-start`} label={`${name} start ${i + 1}`} value={r.start} onChange={(v) => setDay(day, ranges.map((x, j) => (j === i ? { ...x, start: v } : x)))} />
                      <span aria-hidden>to</span>
                      <TimeSelect id={`${day}-${i}-end`} label={`${name} end ${i + 1}`} value={r.end} onChange={(v) => setDay(day, ranges.map((x, j) => (j === i ? { ...x, end: v } : x)))} />
                      <button type="button" className="text-link text-base" onClick={() => setDay(day, ranges.filter((_, j) => j !== i))}>
                        Remove<span className="sr-only"> {name} hours {i + 1}</span>
                      </button>
                    </span>
                  ))}
                  {ranges.length < 4 && (
                    <button type="button" className="text-link text-base" onClick={() => setDay(day, [...ranges, ranges.length ? { start: '14:00', end: '17:00' } : { start: '09:00', end: '17:00' }])}>
                      Add hours<span className="sr-only"> on {name}</span>
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </Card>
        <Card className="mt-5">
          <h2 className="text-lg font-semibold">Booking rules</h2>
          <div className="mt-3 grid gap-4 sm:grid-cols-2">
            {(
              [
                ['minNoticeMinutes', 'Minimum notice', [[120, '2 hours'], [720, '12 hours'], [1440, '24 hours'], [2880, '2 days'], [4320, '3 days']]],
                ['horizonDays', 'Book up to', [[14, '2 weeks ahead'], [28, '4 weeks ahead'], [42, '6 weeks ahead'], [56, '8 weeks ahead'], [90, '3 months ahead']]],
                ['bufferMinutes', 'Gap after each appointment', [[0, 'None'], [5, '5 minutes'], [10, '10 minutes'], [15, '15 minutes'], [30, '30 minutes']]],
                ['stepMinutes', 'Start times every', [[15, '15 minutes'], [30, '30 minutes'], [60, 'hour']]],
              ] as const
            ).map(([key, label, options]) => (
              <div key={key}>
                <label htmlFor={key} className="field-label">
                  {label}
                </label>
                <select id={key} className="field-input" value={s[key]} onChange={(e) => setDraft({ ...s, [key]: Number(e.target.value) })}>
                  {[...options, ...(options.some(([v]) => v === s[key]) ? [] : [[s[key], `${s[key]}`] as const])].map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>
        </Card>
        <button type="submit" className="btn-navy mt-5">
          Save hours and rules
        </button>
      </form>

      <Card className="mt-8">
        <h2 className="text-lg font-semibold">Days off</h2>
        <form
          className="mt-3 flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void post('staff/availability/days-off', dayOff, 'Day off added.').then(() => setDayOff({ date: '', label: '' }))
          }}
        >
          <div>
            <label htmlFor="day-off-date" className="field-label">
              Date
            </label>
            <input id="day-off-date" type="date" className="field-input" value={dayOff.date} onChange={(e) => setDayOff({ ...dayOff, date: e.target.value })} />
          </div>
          <div>
            <label htmlFor="day-off-label" className="field-label">
              Label <span className="font-normal text-ink-muted">(staff only)</span>
            </label>
            <input id="day-off-label" className="field-input" maxLength={80} value={dayOff.label} onChange={(e) => setDayOff({ ...dayOff, label: e.target.value })} />
          </div>
          <button type="submit" className="btn-navy">
            Add day off
          </button>
        </form>
        <ul className="mt-4 space-y-2 text-base">
          {(data.daysOff ?? []).map((d) => (
            <li key={d.id} className="flex items-center gap-3">
              <span>
                {new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(d.date + 'T00:00:00Z'))}
                {d.label && ` · ${d.label}`}
              </span>
              <button type="button" className="text-link" onClick={() => post(`staff/availability/days-off/${d.id}/delete`, {}, 'Day off removed.')}>
                Remove<span className="sr-only"> {d.date}</span>
              </button>
            </li>
          ))}
          {!data.daysOff?.length && <li className="text-ink-muted">None booked.</li>}
        </ul>
      </Card>
    </>
  )
}
