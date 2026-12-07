/**
 * Native booking on clinicalpha.co.uk: appointment type → day → time → details → reserved.
 * The time is held as "awaiting confirmation"; the clinic checks suitability and sends a payment
 * link. Everything shown here is re-checked by the server, which also prevents double booking.
 */
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { CLINIC } from '../config/clinic'
import { FactText, canShow, factValue } from '../config/facts'
import { formatDateLong, utcOffsetLabel, validateDetails, type DetailErrors } from './schedule'
import { fetchAvailability, formatPrice, formatUkDateTime, localEquivalent, post, type Availability, type PublicAppointment } from './engine'
import { londonToUtc } from './schedule'

type Type = 'new' | 'follow-up'
const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`)
const MODALITY: Record<string, string> = { video: 'Online video', telephone: 'Telephone', in_person: 'In person' }
const joinList = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)

const dayLabel = (date: string) => {
  const d = new Date(date + 'T00:00:00Z')
  return {
    weekday: new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: 'UTC' }).format(d),
    day: new Intl.DateTimeFormat('en-GB', { day: 'numeric', timeZone: 'UTC' }).format(d),
    month: new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(d),
  }
}

export default function NativeBooking({ initialType, fromReport, onUnavailable }: { initialType: Type; fromReport: boolean; onUnavailable: (type: Type) => React.ReactNode }) {
  const [type, setType] = useState<Type>(initialType)
  const [data, setData] = useState<Availability | null | 'loading'>('loading')
  const [week, setWeek] = useState(0)
  const [date, setDate] = useState<string | null>(null)
  const [time, setTime] = useState<string | null>(null)
  const [details, setDetails] = useState({ name: '', email: '', phone: '', preferredContact: '' as '' | 'email' | 'phone' })
  const [honeypot, setHoneypot] = useState('')
  const [errors, setErrors] = useState<DetailErrors>({})
  const [problem, setProblem] = useState<{ message: string; alternatives?: { date: string; time: string }[] } | null>(null)
  const [sending, setSending] = useState(false)
  const [booked, setBooked] = useState<PublicAppointment | null>(null)
  const key = useRef(newKey())
  const detailsHeading = useRef<HTMLHeadingElement>(null)
  const dayHeading = useRef<HTMLHeadingElement>(null)
  const timeHeading = useRef<HTMLHeadingElement>(null)
  /** The step to bring into view after the next render: each choice moves the visitor on. */
  const [reveal, setReveal] = useState<'day' | 'time' | 'details' | null>(null)
  const typeChanged = useRef(false)
  const summaryRef = useRef<HTMLDivElement>(null)
  const doneRef = useRef<HTMLHeadingElement>(null)

  async function load(t: Type, keepSelection = false) {
    setData('loading')
    const result = await fetchAvailability(t)
    setData(result)
    if (typeChanged.current) {
      typeChanged.current = false
      setReveal('day')
    }
    if (!keepSelection && result?.configured) {
      const first = result.days.findIndex((d) => d.times.length > 0)
      setWeek(first >= 0 ? Math.floor(first / 7) : 0)
      setDate(first >= 0 ? result.days[first].date : null)
      setTime(null)
    }
  }
  useEffect(() => {
    void load(type)
  }, [type])
  useEffect(() => {
    if (booked) doneRef.current?.focus()
  }, [booked])

  // Scroll the next step to the top of the screen (below the sticky header) and move focus to
  // its heading, so nobody has to scroll or tab back to find it. Instant if motion is reduced.
  useEffect(() => {
    if (!reveal) return
    const target = { day: dayHeading, time: timeHeading, details: detailsHeading }[reveal].current
    if (!target) return
    const reduce = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.focus({ preventScroll: true })
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    setReveal(null)
  }, [reveal, data, date, time])

  // A new idempotency key whenever what is being booked changes.
  useEffect(() => {
    key.current = newKey()
  }, [type, date, time, details.name, details.email, details.phone, details.preferredContact])

  const days = data && data !== 'loading' ? data.days : []
  const pageDays = days.slice(week * 7, week * 7 + 7)
  const chosenDay = days.find((d) => d.date === date)
  const groups = useMemo(() => {
    const g: Record<string, { time: string; offset: string }[]> = { Morning: [], Afternoon: [], Evening: [] }
    for (const s of chosenDay?.times ?? []) g[s.time < '12:00' ? 'Morning' : s.time < '17:00' ? 'Afternoon' : 'Evening'].push(s)
    return Object.entries(g).filter(([, list]) => list.length)
  }, [chosenDay])

  function chooseTime(t: string) {
    setTime(t)
    setProblem(null)
    setReveal('details')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (sending || !date || !time) return
    const found = validateDetails(details)
    setErrors(found)
    if (Object.keys(found).length) return requestAnimationFrame(() => summaryRef.current?.focus())
    setSending(true)
    setProblem(null)
    const result = await post<{ appointment: PublicAppointment }>('/api/v1/appointments', {
      idempotencyKey: key.current,
      type,
      date,
      time,
      name: details.name,
      email: details.email,
      phone: details.phone,
      preferredContact: details.preferredContact || null,
      website: honeypot,
    })
    setSending(false)
    if (result.ok) {
      if (result.data.appointment) setBooked(result.data.appointment)
      return
    }
    if (result.code === 'slot_unavailable') {
      setTime(null)
      setProblem({ message: result.message, alternatives: (result.details?.alternatives as { date: string; time: string }[]) ?? [] })
      setReveal('time')
      void load(type, true)
    } else if (result.status === 400 && result.details?.fields) {
      setErrors(result.details.fields as DetailErrors)
      requestAnimationFrame(() => summaryRef.current?.focus())
    } else setProblem({ message: result.status === 404 ? 'Online booking isn’t available right now. Your details haven’t been sent.' : result.message })
  }

  if (booked)
    return (
      <div className="mt-8 max-w-2xl" role="status">
        <h2 ref={doneRef} tabIndex={-1} className="font-display text-3xl text-navy">
          Your appointment time is reserved
        </h2>
        <p className="mt-2 text-base text-ink-muted">Reference {booked.reference}</p>
        <div className="mt-6 glass-card border-2 !border-navy p-6 text-[1.0625rem]">
          <p className="font-semibold">{formatUkDateTime(booked.startsAt)}</p>
          {localEquivalent(booked.startsAt) && <p className="text-base text-ink-muted">That’s {localEquivalent(booked.startsAt)}.</p>}
          <p className="mt-1">
            {booked.service}, {booked.durationMinutes} minutes, {MODALITY[booked.modality]?.toLowerCase() ?? booked.modality}. Fee {formatPrice(booked.pricePence)}.
          </p>
          <p className="mt-3 font-semibold">It’s awaiting confirmation, and you haven’t been charged.</p>
          <p className="mt-2">
            We check the service is right for you and reply
            {canShow(CLINIC.booking.responseTime) && (
              <>
                {' '}
                <FactText fact={CLINIC.booking.responseTime} />
              </>
            )}{' '}
            to <strong>{details.email}</strong> with a payment link. Your appointment is confirmed when you receive our confirmation email.
          </p>
        </div>
        <p className="mt-6 text-base">We’ve emailed you a link to view or cancel this appointment. If it doesn’t arrive, check your junk folder.</p>
        <p className="mt-8">
          <Link to="/" className="text-link">
            Back to the homepage
          </Link>
        </p>
      </div>
    )

  if (data === 'loading')
    return (
      <p role="status" className="mt-8 text-[1.0625rem]">
        Loading available times…
      </p>
    )
  if (!data || !data.configured || !days.some((d) => d.times.length)) return <>{onUnavailable(type)}</>

  const service = data.service!
  const eligibility = type === 'new' ? factValue(CLINIC.booking.eligibility) : null
  const errorList = Object.entries(errors).filter(([, v]) => v) as [string, string][]
  const startIso = date && time ? londonToUtc(date, time).toISOString() : null

  return (
    <div className="mt-6 space-y-8">
      <fieldset>
        <legend className="field-label">Type of appointment</legend>
        <div className="mt-2 grid gap-3 sm:grid-cols-2">
          {(['new', 'follow-up'] as Type[]).map((t) => (
            <label key={t} className="flex min-h-[56px] cursor-pointer items-center gap-3 rounded-xl border border-line bg-white px-4 py-3 has-[:checked]:border-navy has-[:checked]:bg-sky/50">
              <input type="radio" name="appointment-type" className="h-5 w-5 shrink-0 accent-[rgb(22,40,75)]" checked={type === t} onChange={() => {
                  typeChanged.current = true
                  setType(t)
                }} />
              <span>
                <span className="block font-semibold">{t === 'new' ? 'First consultation' : 'Follow-up'}</span>
                {type === t && (
                  <span className="block text-base text-ink-muted">
                    {formatPrice(service.pricePence)} · {service.durationMinutes} minutes · {service.modalities.map((m) => MODALITY[m] ?? m).join(' or ')}
                  </span>
                )}
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <section aria-labelledby="day-title">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 id="day-title" ref={dayHeading} tabIndex={-1} className="scroll-mt-28 font-display text-2xl text-navy focus:outline-none">
            Choose a day
          </h2>
          <div className="flex gap-2">
            <button type="button" className="btn-outline !min-h-[44px] !px-4 !py-1" disabled={week === 0} onClick={() => setWeek(week - 1)}>
              Earlier<span className="sr-only"> week</span>
            </button>
            <button type="button" className="btn-outline !min-h-[44px] !px-4 !py-1" disabled={(week + 1) * 7 >= days.length} onClick={() => setWeek(week + 1)}>
              Later<span className="sr-only"> week</span>
            </button>
          </div>
        </div>
        <ul className="mt-3 grid grid-cols-7 gap-1 sm:gap-2" aria-label="Days">
          {pageDays.map((d) => {
            const l = dayLabel(d.date)
            const selected = d.date === date
            const empty = d.times.length === 0
            return (
              <li key={d.date}>
                <button
                  type="button"
                  disabled={empty}
                  aria-pressed={selected}
                  onClick={() => {
                    setDate(d.date)
                    setTime(null)
                    setReveal('time')
                  }}
                  className={`flex w-full flex-col items-center rounded-xl border px-1 py-2 text-sm sm:text-base ${selected ? 'border-navy bg-navy text-white' : empty ? 'border-line text-ink-muted opacity-50' : 'border-line bg-white hover:border-navy'}`}
                >
                  <span>{l.weekday}</span>
                  <span className="text-lg font-semibold">{l.day}</span>
                  <span>{l.month}</span>
                  <span className="sr-only">{empty ? ', no times' : `, ${d.times.length} times available`}</span>
                </button>
              </li>
            )
          })}
        </ul>
      </section>

      {chosenDay && (
        <section aria-labelledby="time-title">
          <h2 id="time-title" ref={timeHeading} tabIndex={-1} className="scroll-mt-28 font-display text-2xl text-navy focus:outline-none">
            Choose a time on {formatDateLong(chosenDay.date)}
          </h2>
          <p className="mt-1 text-base text-ink-muted">
            Times are UK time ({chosenDay.times[0] ? utcOffsetLabel(chosenDay.date, chosenDay.times[0].time) : 'Europe/London'}).
          </p>
          {problem?.alternatives !== undefined && (
            <div role="alert" className="mt-4 rounded-xl border-2 border-[#A4231A] p-4 text-base">
              <p className="font-semibold text-[#A4231A]">{problem.message}</p>
              {problem.alternatives.length > 0 && (
                <>
                  <p className="mt-2">Nearest free times:</p>
                  <ul className="mt-2 flex flex-wrap gap-2">
                    {problem.alternatives.map((alt) => (
                      <li key={alt.date + alt.time}>
                        <button
                          type="button"
                          className="btn-outline !min-h-[44px] !px-3 !py-1"
                          onClick={() => {
                            setDate(alt.date)
                            setWeek(Math.floor(days.findIndex((d) => d.date === alt.date) / 7))
                            chooseTime(alt.time)
                          }}
                        >
                          {dayLabel(alt.date).weekday} {dayLabel(alt.date).day} {dayLabel(alt.date).month}, {alt.time}
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}
          {groups.map(([label, list]) => (
            <div key={label} className="mt-4">
              <h3 className="text-base font-semibold">{label}</h3>
              <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-5">
                {list.map((s) => (
                  <li key={s.time}>
                    <button
                      type="button"
                      aria-pressed={time === s.time}
                      onClick={() => chooseTime(s.time)}
                      className={`min-h-[48px] w-full rounded-xl border text-base font-semibold ${time === s.time ? 'border-navy bg-navy text-white' : 'border-line bg-white hover:border-navy'}`}
                    >
                      {s.time}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      {date && time && startIso && (
        <form onSubmit={submit} noValidate className="glass-card p-6 sm:p-8" aria-labelledby="details-title">
          <h2 id="details-title" ref={detailsHeading} tabIndex={-1} className="scroll-mt-28 font-display text-2xl text-navy focus:outline-none">
            Your details
          </h2>
          <div className="mt-4 rounded-xl bg-paper p-4 text-[1.0625rem]">
            <p className="font-semibold">{formatUkDateTime(startIso)}</p>
            {localEquivalent(startIso) && <p className="text-base text-ink-muted">That’s {localEquivalent(startIso)}.</p>}
            <p className="mt-1">
              {type === 'new' ? 'First consultation' : 'Follow-up'}, {service.durationMinutes} minutes, {service.modalities.map((m) => MODALITY[m]?.toLowerCase() ?? m).join(' or ')}. Fee {formatPrice(service.pricePence)}.
            </p>
            <p className="mt-1 text-base">
              You won’t be charged now. <FactText fact={CLINIC.appointments.cancellation} />
            </p>
          </div>

          {errorList.length > 0 && (
            <div ref={summaryRef} tabIndex={-1} role="alert" className="mt-6 rounded-xl border-2 border-[#A4231A] p-4">
              <h3 className="text-lg font-semibold text-[#A4231A]">There is a problem</h3>
              <ul className="mt-2 list-disc pl-5">
                {errorList.map(([field, message]) => (
                  <li key={field}>
                    <a href={`#nb-${field}`} className="text-link">
                      {message}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(['name', 'email', 'phone'] as const).map((field) => (
            <div key={field} className="mt-5">
              <label htmlFor={`nb-${field}`} className="field-label">
                {field === 'name' ? 'Full name' : field === 'email' ? 'Email address' : 'Phone number'}
              </label>
              <input
                id={`nb-${field}`}
                className="field-input"
                type={field === 'email' ? 'email' : field === 'phone' ? 'tel' : 'text'}
                inputMode={field === 'email' ? 'email' : field === 'phone' ? 'tel' : undefined}
                autoComplete={field === 'name' ? 'name' : field === 'email' ? 'email' : 'tel'}
                maxLength={field === 'email' ? 254 : field === 'phone' ? 20 : 80}
                value={details[field]}
                aria-invalid={Boolean(errors[field])}
                aria-describedby={errors[field] ? `nb-${field}-error` : undefined}
                onChange={(e) => setDetails({ ...details, [field]: e.target.value })}
              />
              {errors[field] && (
                <p id={`nb-${field}-error`} className="field-error">
                  {errors[field]}
                </p>
              )}
            </div>
          ))}

          <fieldset className="mt-6">
            <legend className="field-label">
              How should we contact you? <span className="font-normal text-ink-muted">(optional)</span>
            </legend>
            <div className="mt-2 flex flex-wrap gap-2">
              {(['email', 'phone'] as const).map((c) => (
                <label key={c} className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-line px-4 has-[:checked]:border-navy has-[:checked]:bg-sky/50">
                  <input type="radio" name="preferred-contact" className="h-5 w-5 accent-[rgb(22,40,75)]" checked={details.preferredContact === c} onChange={() => setDetails({ ...details, preferredContact: c })} />
                  {c === 'email' ? 'Email' : 'Phone call'}
                </label>
              ))}
            </div>
          </fieldset>

          <div aria-hidden="true" className="absolute left-[-9999px] h-px w-px overflow-hidden">
            <label>
              Website
              <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} name="website" />
            </label>
          </div>

          {eligibility && eligibility.length > 0 && (
            <p className="mt-6 text-[1.0625rem]">
              Online booking is for people who <FactText fact={CLINIC.booking.eligibility} format={(items) => joinList(items)} />.
            </p>
          )}
          {fromReport && (
            <p className="mt-3 text-[1.0625rem]">
              <strong>Bring your symptom report.</strong> Print it, save it as a PDF or email it to yourself, so you can share it with your clinician.
            </p>
          )}
          <p className="mt-3 text-base">
            Please don’t include medical details here. We use these details to arrange your appointment.{' '}
            <Link to="/privacy" className="text-link">
              Privacy notice
            </Link>{' '}
            ·{' '}
            <Link to="/booking-terms" className="text-link">
              Booking terms
            </Link>
          </p>

          {problem && problem.alternatives === undefined && (
            <div role="alert" className="mt-6 rounded-xl border-2 border-[#A4231A] p-4 text-base">
              <p className="font-semibold text-[#A4231A]">{problem.message}</p>
              <p className="mt-1">Your details are still here.</p>
            </div>
          )}

          <button type="submit" className="btn-navy mt-6 w-full sm:w-auto" disabled={sending} aria-disabled={sending}>
            {sending ? 'Booking…' : 'Book this time'}
          </button>
          <p className="mt-3 text-base text-ink-muted">No payment is taken now.</p>
        </form>
      )}
    </div>
  )
}
