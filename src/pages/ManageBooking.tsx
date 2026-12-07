/**
 * /book/manage#t=<token>: view or cancel a booking from the emailed link.
 * The token is in the URL fragment (never sent to servers or in referrers) and is removed from
 * the address bar straight away. Opening the link changes nothing; cancelling needs two clicks.
 */
import React, { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { usePageMetadata } from '../hooks/usePageMetadata'
import { URGENT_SHORT } from '../content/safety'
import { formatPrice, formatUkDateTime, localEquivalent, post, type PublicAppointment } from '../booking/engine'

const STATUS: Record<PublicAppointment['status'], string> = {
  awaiting_confirmation: 'Awaiting confirmation',
  confirmed: 'Confirmed',
  completed: 'Completed',
  cancelled: 'Cancelled',
  no_show: 'Missed',
}

export default function ManageBooking() {
  usePageMetadata({ title: 'Your appointment | Clinic Alpha', path: '/book/manage', noindex: true })
  const [token] = useState(() => new URLSearchParams(window.location.hash.slice(1)).get('t') ?? '')
  const [state, setState] = useState<'loading' | 'invalid' | 'ready' | 'confirming' | 'cancelling' | 'cancelled'>('loading')
  const [appointment, setAppointment] = useState<PublicAppointment | null>(null)
  const [error, setError] = useState<string | null>(null)
  const heading = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    if (window.location.hash) window.history.replaceState(window.history.state, '', window.location.pathname)
    if (!token) return setState('invalid')
    void post<{ appointment: PublicAppointment }>('/api/v1/appointments/manage', { token }).then((r) => {
      if (r.ok) {
        setAppointment(r.data.appointment)
        setState('ready')
      } else setState('invalid')
    })
  }, [token])
  useEffect(() => heading.current?.focus(), [state])

  async function cancel() {
    setState('cancelling')
    setError(null)
    const r = await post<{ appointment: PublicAppointment }>('/api/v1/appointments/manage/cancel', { token, confirm: true })
    if (r.ok) {
      setAppointment(r.data.appointment)
      setState('cancelled')
    } else {
      setError(r.message)
      setState('confirming')
    }
  }

  const shell = (title: string, children: React.ReactNode) => (
    <div className="container-site py-10 sm:py-14">
      <div className="max-w-2xl">
        <p className="eyebrow">Appointments</p>
        <h1 ref={heading} tabIndex={-1} className="mt-2 font-display text-[2.15rem] leading-tight text-navy focus:outline-none sm:text-[2.6rem]">
          {title}
        </h1>
        {children}
      </div>
    </div>
  )

  if (state === 'loading') return shell('Your appointment', <p role="status" className="mt-6">Loading…</p>)
  if (state === 'invalid' || !appointment)
    return shell(
      'This link doesn’t work',
      <>
        <p className="mt-4 text-[1.0625rem]">It may have expired, or the appointment may already be cancelled. Reply to your booking email or contact us if you need help.</p>
        <p className="mt-6">
          <Link to="/contact" className="text-link">Contact us</Link>
        </p>
      </>
    )

  const a = appointment
  const local = localEquivalent(a.startsAt)
  const hours = Math.floor(a.cancellation.noticeMinutes / 60)

  return shell(
    state === 'cancelled' ? 'Your appointment is cancelled' : 'Your appointment',
    <>
      <div className="mt-6 glass-card p-6 text-[1.0625rem]" role={state === 'cancelled' ? 'status' : undefined}>
        <p className="text-base text-ink-muted">Reference {a.reference}</p>
        <p className="mt-1 font-semibold">{formatUkDateTime(a.startsAt)}</p>
        {local && <p className="text-base text-ink-muted">That’s {local}.</p>}
        <p className="mt-1">
          {a.service}, {a.durationMinutes} minutes. Fee {formatPrice(a.pricePence)}.
        </p>
        <p className="mt-2">
          Status: <strong>{STATUS[a.status]}</strong>
        </p>
      </div>

      {state === 'cancelled' && (
        <>
          <p className="mt-6 text-[1.0625rem]">We’ve emailed you to confirm. If you’ve already paid, we’ll contact you about your refund in line with our cancellation terms.</p>
          <p className="mt-6">
            <Link to="/book" className="btn-navy">Book another time</Link>
          </p>
        </>
      )}

      {state === 'ready' && a.cancellation.allowed && (
        <button type="button" className="btn-outline mt-6" onClick={() => setState('confirming')}>
          Cancel this appointment
        </button>
      )}

      {(state === 'confirming' || state === 'cancelling') && (
        <section aria-labelledby="cancel-title" className="mt-6 rounded-xl border-2 border-navy p-6 text-[1.0625rem]">
          <h2 id="cancel-title" className="text-xl font-semibold">Cancel this appointment?</h2>
          <p className="mt-2">
            You’re giving {hours >= 48 ? `${Math.floor(hours / 24)} days’` : `${hours} hours’`} notice.{' '}
            {a.cancellation.fullRefundUnderPolicy
              ? 'That’s at least 24 hours, so under our terms any payment you’ve made is refunded in full.'
              : 'That’s less than 24 hours, so under our terms a payment you’ve made may not be refunded.'}
          </p>
          {a.policyText && <p className="mt-2 text-base text-ink-muted">Our terms: {a.policyText}</p>}
          <p className="mt-2">The time will be offered to other people straight away.</p>
          {error && (
            <p role="alert" className="mt-3 font-semibold text-[#A4231A]">
              {error}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className="btn-navy" onClick={cancel} disabled={state === 'cancelling'}>
              {state === 'cancelling' ? 'Cancelling…' : 'Yes, cancel it'}
            </button>
            <button type="button" className="btn-outline" onClick={() => setState('ready')} disabled={state === 'cancelling'}>
              Keep my appointment
            </button>
          </div>
        </section>
      )}

      {state === 'ready' && !a.cancellation.allowed && a.status !== 'cancelled' && (
        <p className="mt-6 text-[1.0625rem]">This appointment can no longer be cancelled online. Please contact us.</p>
      )}
      <p className="mt-8 text-base text-ink-muted">To change the time, cancel this appointment and book another, or contact us. {URGENT_SHORT}</p>
    </>
  )
}
