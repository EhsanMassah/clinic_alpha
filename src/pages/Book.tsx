import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { CLINIC } from '../config/clinic'
import { BOOKING_MODE, FactText, IS_PREVIEW, PreviewNote, canShow, factValue } from '../config/facts'
import { usePageMetadata, routeMeta } from '../hooks/usePageMetadata'
import { OfferLine } from '../components/site/Offer'
import {
  AVAILABILITY_OPTIONS,
  CONTACT_OPTIONS,
  REQUEST_TYPES,
  SOURCE_OPTIONS,
  type BookingRequest,
  type FieldErrors,
  validateRequest,
} from '../booking/request'
import { USING_TEST_ADAPTER, newRequestId, submitBookingRequest, type SubmitResult } from '../booking/adapter'
import { getCampaignCode } from '../privacy/urlHygiene'
import { MESSAGES_NOT_MONITORED_FOR_URGENT, URGENT_SHORT } from '../content/safety'
import { useBookingEngine } from '../booking/engine'

const NativeBooking = React.lazy(() => import('../booking/NativeBooking'))

type Form = Omit<BookingRequest, 'requestId' | 'campaignCode'>

const EMPTY: Form = { type: 'new', name: '', email: '', phone: '', contactPreference: '', availability: [], source: '' }

function AlternativeContact() {
  const email = factValue(CLINIC.provider.adminEmail)
  return (
    <p className="mt-3 text-base">
      You can also{' '}
      {email ? (
        <>
          email us at <a className="text-link" href={`mailto:${email}`}>{email}</a>
        </>
      ) : (
        <>
          reach us through the <Link to="/contact" className="text-link">contact page</Link>
          {IS_PREVIEW && (
            <>
              {' '}
              (<FactText fact={CLINIC.provider.adminEmail} />)
            </>
          )}
        </>
      )}
      .
    </p>
  )
}

function WhatsAppRoute() {
  const number = factValue(CLINIC.provider.whatsapp)
  if (!number) return null
  return (
    <div className="glass-card p-6 text-base">
      <p className="font-semibold">Prefer to message us?</p>
      <p className="mt-1">
        <a className="text-link" href={`https://wa.me/${number}`} target="_blank" rel="noopener noreferrer">
          Message us on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
        </a>{' '}
        for practical questions about appointments. Please don’t send symptoms or medical details by WhatsApp.
      </p>
    </div>
  )
}

/** "are 18 or over, live in the UK and don’t need urgent care" */
const joinList = (items: string[]) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`)

/**
 * Direct booking: one click to the approved scheduler (Pabau), which shows live availability and
 * takes the booking. Who the service is for and the fees are stated beside it, with nothing to tick.
 */
function DirectBooking({ isFollowUp, fromReport }: { isFollowUp: boolean; fromReport: boolean }) {
  const url = factValue(CLINIC.booking.schedulerUrl)
  const system = factValue(CLINIC.booking.schedulerName) ?? 'our booking system'
  const eligibility = isFollowUp ? null : factValue(CLINIC.booking.eligibility)
  const a = CLINIC.appointments
  const appointment = isFollowUp ? a.followUp : a.initial

  return (
    <div className="mt-6 grid gap-10 lg:grid-cols-[1.2fr_0.8fr]">
      <div className="space-y-6">
        <section aria-labelledby="time-step" className="sheen-panel p-6 sm:p-8">
          <h2 id="time-step" className="font-display text-2xl text-navy">Choose a date and time</h2>
          {url ? (
            <a id="scheduler-link" href={url} className="btn-navy mt-4 w-full sm:w-auto">
              See available times
            </a>
          ) : (
            <PreviewNote>Direct mode needs an approved scheduler link (CLINIC.booking.schedulerUrl).</PreviewNote>
          )}
          <p className="mt-4 text-[1.0625rem]">
            You’ll see live availability and the fee in {system}, our secure booking system, before you confirm. Times are in{' '}
            <FactText fact={CLINIC.booking.timeZone} />. After you choose a time, we check the service is right for you
            {canShow(CLINIC.booking.responseTime) && (
              <>
                {' '}
                and reply <FactText fact={CLINIC.booking.responseTime} />
              </>
            )}{' '}
            with a payment link. Your appointment is confirmed when you receive the booking confirmation email.
          </p>
          {eligibility && eligibility.length > 0 && (
            <p className="mt-3 text-[1.0625rem]">
              Online booking is for people who{' '}
              <FactText fact={CLINIC.booking.eligibility} format={(items) => joinList(items)} />. {URGENT_SHORT}
            </p>
          )}
          {fromReport && (
            <p className="mt-3 text-[1.0625rem]">
              <strong>Bring your symptom report.</strong> Print it, save it as a PDF or email it to yourself, so you can share it
              with your clinician at the appointment.
            </p>
          )}
        </section>

        <section aria-labelledby="fees-step" className="glass-card p-6 sm:p-8">
          <h2 id="fees-step" className="font-display text-2xl text-navy">Fees</h2>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[1.0625rem]">
            <dt className="text-ink-muted">{isFollowUp ? 'Follow-up' : 'First consultation'}</dt>
            <dd className="font-semibold"><OfferLine appointment={appointment} /></dd>
            <dt className="text-ink-muted">Payment</dt>
            <dd><FactText fact={a.paymentTiming} /></dd>
            <dt className="text-ink-muted">Cancelling</dt>
            <dd><FactText fact={a.cancellation} /></dd>
          </dl>
          <p className="mt-4 text-base">
            <Link to="/fees" className="text-link">Full fees and possible extra costs</Link> ·{' '}
            <Link to="/booking-terms" className="text-link">Booking terms</Link>
          </p>
        </section>
      </div>

      <aside className="space-y-5 text-[1.0625rem]">
        <WhatsAppRoute />
        <div className="glass-card p-6 text-base">
          <p className="font-semibold">Can’t find a time that suits you?</p>
          <p className="mt-1">
            <Link to={`/book?via=request${isFollowUp ? '&type=follow-up' : ''}`} className="text-link">Send us a request</Link> with
            the times you’re usually free and we’ll get back to you.
          </p>
        </div>
        <div className="glass-card p-6 text-base">
          <p className="font-semibold">Your information</p>
          <p className="mt-1">
            {system} handles the booking for us and asks for the details needed to book. Please share medical details only where
            the booking form asks for them.{' '}
            {canShow(CLINIC.policies.bookingSystemPrivacy) && (
              <>
                <FactText fact={CLINIC.policies.bookingSystemPrivacy} />{' '}
              </>
            )}
            <Link to="/privacy" className="text-link">Privacy notice</Link> ·{' '}
            <Link to="/patient-information" className="text-link">Patient information</Link>
          </p>
        </div>
        <div className="glass-card p-6 text-base">
          <p className="font-semibold">Need urgent help?</p>
          <p className="mt-1">{URGENT_SHORT}</p>
        </div>
      </aside>
    </div>
  )
}

/**
 * Native booking (BOOKING_ENGINE=native, or pilot with ?via=pilot): choose a time on this site.
 * The server re-checks everything and refuses native bookings when the engine is off.
 */
function NativeRoute({ isFollowUp, fromReport }: { isFollowUp: boolean; fromReport: boolean }) {
  const unavailable = () => (
    <div className="mt-8 glass-card p-6 sm:p-8 text-[1.0625rem]">
      <h2 className="font-display text-2xl text-navy">No online times available right now</h2>
      <p className="mt-2">
        <Link to={`/book?via=request${isFollowUp ? '&type=follow-up' : ''}`} className="text-link">Send us a request</Link> with the times you’re
        usually free and we’ll get back to you.
      </p>
      <AlternativeContact />
    </div>
  )
  return (
    <div className="mt-2 grid gap-10 lg:grid-cols-[1.3fr_0.7fr]">
      <React.Suspense fallback={<p role="status" className="mt-8">Loading available times…</p>}>
        <NativeBooking initialType={isFollowUp ? 'follow-up' : 'new'} fromReport={fromReport} onUnavailable={unavailable} />
      </React.Suspense>
      <aside className="space-y-5 text-[1.0625rem] lg:mt-6">
        <WhatsAppRoute />
        <div className="glass-card p-6 text-base">
          <p className="font-semibold">Can’t find a time that suits you?</p>
          <p className="mt-1">
            <Link to={`/book?via=request${isFollowUp ? '&type=follow-up' : ''}`} className="text-link">Send us a request</Link> with the times you’re
            usually free and we’ll get back to you.
          </p>
        </div>
        <div className="glass-card p-6 text-base">
          <p className="font-semibold">Fees and terms</p>
          <p className="mt-1">
            <FactText fact={CLINIC.appointments.paymentTiming} />{' '}
            <Link to="/fees" className="text-link">Fees</Link> · <Link to="/booking-terms" className="text-link">Booking terms</Link>
          </p>
        </div>
        <div className="glass-card p-6 text-base">
          <p className="font-semibold">Your information</p>
          <p className="mt-1">
            Your booking is kept in Clinic Alpha’s own booking system so we can arrange your appointment.{' '}
            <Link to="/privacy" className="text-link">Privacy notice</Link> · <Link to="/patient-information" className="text-link">Patient information</Link>
          </p>
        </div>
        <div className="glass-card p-6 text-base">
          <p className="font-semibold">Need urgent help?</p>
          <p className="mt-1">{URGENT_SHORT}</p>
        </div>
      </aside>
    </div>
  )
}

export default function Book() {
  usePageMetadata(routeMeta('/book'))
  const [params] = useSearchParams()
  const engine = useBookingEngine()
  const initialType = params.get('type') === 'follow-up' ? 'follow-up' : 'new'
  const viaRequest = params.get('via') === 'request'
  const useNative = !viaRequest && (engine === 'native' || (engine === 'pilot' && params.get('via') === 'pilot'))
  /** Direct mode offers the request form only as a fallback for people who can't find a time. */
  const useScheduler = !useNative && BOOKING_MODE === 'direct' && !viaRequest
  const fromReport = params.get('from') === 'report'
  const [form, setForm] = useState<Form>({ ...EMPTY, type: initialType })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [state, setState] = useState<'editing' | 'sending' | SubmitResult['status']>('editing')
  const [result, setResult] = useState<SubmitResult | null>(null)
  const [honeypot, setHoneypot] = useState('')
  const requestId = useRef(newRequestId())
  const summaryRef = useRef<HTMLDivElement | null>(null)
  const outcomeRef = useRef<HTMLHeadingElement | null>(null)

  useEffect(() => setForm((f) => ({ ...f, type: initialType })), [initialType])

  useEffect(() => {
    if (state !== 'editing' && state !== 'sending') outcomeRef.current?.focus()
  }, [state])

  const errorList = useMemo(() => Object.entries(errors).filter(([, v]) => v) as [keyof FieldErrors, string][], [errors])
  const set = <K extends keyof Form>(key: K, value: Form[K]) => setForm((f) => ({ ...f, [key]: value }))

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (state === 'sending') return
    const found = validateRequest(form)
    setErrors(found)
    if (Object.keys(found).length) {
      requestAnimationFrame(() => summaryRef.current?.focus())
      return
    }
    setState('sending')
    const outcome = await submitBookingRequest({ ...form, requestId: requestId.current, campaignCode: getCampaignCode() ?? '' }, honeypot)
    setResult(outcome)
    setState(outcome.status)
    if (outcome.status === 'sent') requestId.current = newRequestId()
  }

  const isFollowUp = form.type === 'follow-up'
  const heading = useScheduler || useNative
    ? isFollowUp ? 'Book a follow-up' : 'Book an appointment'
    : isFollowUp ? 'Arrange a follow-up' : 'Request an appointment'

  if (state === 'sent' && result?.status === 'sent') {
    return (
      <div className="container-site py-10 sm:py-14">
        <div className="max-w-2xl" role="status">
          <h1 ref={outcomeRef} tabIndex={-1} className="font-display text-[2.15rem] leading-tight text-navy sm:text-[2.6rem]">
            We’ve received your request
          </h1>
          <p className="mt-2 text-base text-ink-muted">Reference {result.reference}</p>
          <div className="mt-6 glass-card border-2 !border-navy p-6 text-[1.0625rem]">
            <p className="font-semibold">No appointment has been booked yet, and you have not been charged.</p>
            <p className="mt-2">
              We’ll reply to <strong>{form.email}</strong>
              {canShow(CLINIC.booking.responseTime) && (
                <>
                  {' '}
                  <FactText fact={CLINIC.booking.responseTime} />
                </>
              )}{' '}
              {isFollowUp ? 'to arrange your follow-up.' : 'to confirm the service is right for you and send a link to choose a time.'}
            </p>
          </div>
          <p className="mt-6 text-base">
            If you don’t hear from us, check your junk folder, then contact us quoting reference {result.reference}.
          </p>
          <AlternativeContact />
          <p className="mt-6 text-base text-ink-muted">{MESSAGES_NOT_MONITORED_FOR_URGENT} {URGENT_SHORT}</p>
          <p className="mt-8">
            <Link to="/" className="text-link">Back to the homepage</Link>
          </p>
        </div>
      </div>
    )
  }

  if (state === 'unavailable') {
    return (
      <div className="container-site py-10 sm:py-14">
        <div className="max-w-2xl">
          <h1 ref={outcomeRef} tabIndex={-1} className="font-display text-[2.15rem] leading-tight text-navy sm:text-[2.6rem]">
            Online requests are unavailable right now
          </h1>
          <p className="mt-4 text-[1.0625rem]">Your request has not been sent. Nothing has been booked or charged.</p>
          <AlternativeContact />
          <button type="button" className="btn-outline mt-6" onClick={() => setState('editing')}>
            Try again
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="container-site py-10 sm:py-14">
      <div className="max-w-2xl">
        <p className="eyebrow">Appointments</p>
        <h1 className="mt-2 font-display text-[2.15rem] leading-tight text-navy sm:text-[2.6rem]">{heading}</h1>
        {!isFollowUp && !useScheduler && (
          <p className="mt-3 text-lg font-semibold">
            First consultation <OfferLine />
          </p>
        )}
        {(useScheduler || useNative) && (
          <p className="mt-3 text-lg">
            {isFollowUp ? (
              <>For people who have already had a first consultation. </>
            ) : (
              <>
                Already a patient? <Link to="/book?type=follow-up" className="text-link">Book a follow-up</Link>.{' '}
              </>
            )}
          </p>
        )}
      </div>

      {useNative ? (
        <NativeRoute key={form.type} isFollowUp={isFollowUp} fromReport={fromReport} />
      ) : !viaRequest && engine === null ? (
        <p role="status" className="mt-8">Loading…</p>
      ) : useScheduler ? (
        <DirectBooking key={form.type} isFollowUp={isFollowUp} fromReport={fromReport} />
      ) : (
        <div className="mt-8 grid gap-10 lg:grid-cols-[1.2fr_0.8fr]">
          <form onSubmit={onSubmit} noValidate aria-describedby="book-help" className="glass-card p-6 sm:p-8">
            {USING_TEST_ADAPTER && (
              <p className="mb-6 rounded-lg border-2 border-dashed border-[#b7791f] bg-[#fff8e6] p-3 text-base font-semibold text-[#5c3b00]">
                Test adapter: nothing is sent. Use synthetic details only. Emails ending @fail.test or @unavailable.test
                show the failure states.
              </p>
            )}
            <p id="book-help" className="text-[1.0625rem]">
              {isFollowUp
                ? 'Tell us how to reach you and we’ll arrange your follow-up.'
                : 'Tell us how to reach you. We’ll check the service is right for you and send a link to choose a time.'}{' '}
              <strong>Please don’t include medical details here.</strong>
            </p>

            {errorList.length > 0 && (
              <div ref={summaryRef} tabIndex={-1} role="alert" className="mt-6 rounded-xl border-2 border-[#A4231A] p-4">
                <h2 className="text-lg font-semibold text-[#A4231A]">There is a problem</h2>
                <ul className="mt-2 list-disc pl-5">
                  {errorList.map(([field, message]) => (
                    <li key={field}>
                      <a href={`#book-${field}`} className="text-link">{message}</a>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <fieldset className="mt-6">
              <legend className="field-label">Type of appointment</legend>
              <div className="mt-2 grid gap-2">
                {REQUEST_TYPES.map((option, index) => (
                  <label key={option.id} className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-line px-4 py-2 has-[:checked]:border-navy has-[:checked]:bg-sky/50">
                    <input
                      id={index === 0 ? 'book-type' : undefined}
                      type="radio"
                      name="type"
                      value={option.id}
                      checked={form.type === option.id}
                      onChange={() => set('type', option.id)}
                      className="h-5 w-5 accent-[rgb(22,40,75)]"
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-6">
              <label htmlFor="book-name" className="field-label">Your name</label>
              <input id="book-name" className="field-input" autoComplete="name" maxLength={80} value={form.name}
                aria-invalid={Boolean(errors.name)} aria-describedby={errors.name ? 'book-name-error' : undefined}
                onChange={(e) => set('name', e.target.value)} />
              {errors.name && <p id="book-name-error" className="field-error">{errors.name}</p>}
            </div>

            <div className="mt-5">
              <label htmlFor="book-email" className="field-label">Email address</label>
              <p id="book-email-hint" className="mt-1 text-base text-ink-muted">We’ll use this only to reply about your appointment.</p>
              <input id="book-email" type="email" inputMode="email" autoComplete="email" className="field-input" maxLength={254} value={form.email}
                aria-invalid={Boolean(errors.email)} aria-describedby={`book-email-hint${errors.email ? ' book-email-error' : ''}`}
                onChange={(e) => set('email', e.target.value)} />
              {errors.email && <p id="book-email-error" className="field-error">{errors.email}</p>}
            </div>

            <div className="mt-5">
              <label htmlFor="book-phone" className="field-label">Phone number <span className="font-normal text-ink-muted">(optional)</span></label>
              <input id="book-phone" type="tel" inputMode="tel" autoComplete="tel" className="field-input sm:max-w-xs" maxLength={20} value={form.phone}
                aria-invalid={Boolean(errors.phone)} aria-describedby={errors.phone ? 'book-phone-error' : undefined}
                onChange={(e) => set('phone', e.target.value)} />
              {errors.phone && <p id="book-phone-error" className="field-error">{errors.phone}</p>}
            </div>

            <fieldset className="mt-6">
              <legend className="field-label">How should we contact you? <span className="font-normal text-ink-muted">(optional)</span></legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {CONTACT_OPTIONS.map((option) => (
                  <label key={option.id} className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-line px-4 has-[:checked]:border-navy has-[:checked]:bg-sky/50">
                    <input type="radio" name="contactPreference" checked={form.contactPreference === option.id}
                      onChange={() => set('contactPreference', option.id)} className="h-5 w-5 accent-[rgb(22,40,75)]" />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <fieldset className="mt-6">
              <legend className="field-label">When are you usually free? <span className="font-normal text-ink-muted">(optional)</span></legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {AVAILABILITY_OPTIONS.map((option) => (
                  <label key={option.id} className="flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border border-line px-4 has-[:checked]:border-navy has-[:checked]:bg-sky/50">
                    <input type="checkbox" checked={form.availability.includes(option.id)}
                      onChange={() => set('availability', form.availability.includes(option.id) ? form.availability.filter((a) => a !== option.id) : [...form.availability, option.id])}
                      className="h-5 w-5 accent-[rgb(22,40,75)]" />
                    {option.label}
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="mt-6">
              <label htmlFor="book-source" className="field-label">How did you first hear about us? <span className="font-normal text-ink-muted">(optional)</span></label>
              <select id="book-source" className="field-input sm:max-w-xs" value={form.source} onChange={(e) => set('source', e.target.value)}>
                <option value="">Choose an answer</option>
                {SOURCE_OPTIONS.map((option) => (
                  <option key={option.id} value={option.id}>{option.label}</option>
                ))}
              </select>
            </div>

            {/* Honeypot for automated spam. Hidden from people and assistive technology. */}
            <div aria-hidden="true" className="absolute left-[-9999px] h-px w-px overflow-hidden">
              <label>
                Website
                <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} name="website" />
              </label>
            </div>

            <div className="mt-6 rounded-xl bg-paper p-4 text-base leading-relaxed">
              <p className="font-semibold">How we use these details</p>
              <p className="mt-1">
                We email your request to the clinic and send you a receipt with your reference. Your details are not added to a mailing
                list.{' '}
                {canShow(CLINIC.policies.requestRetention) && (
                  <>
                    <FactText fact={CLINIC.policies.requestRetention} />{' '}
                  </>
                )}
                <Link to="/privacy" className="text-link">Privacy notice</Link>
              </p>
            </div>

            {(state === 'failed' || state === 'invalid' || state === 'rate-limited') && (
              <div role="alert" className="mt-6 rounded-xl border-2 border-[#A4231A] p-4">
                <h2 ref={outcomeRef} tabIndex={-1} className="text-lg font-semibold text-[#A4231A]">
                  {state === 'failed' ? 'Your request was not sent' : state === 'invalid' ? 'Please check your details' : 'Too many attempts'}
                </h2>
                <p className="mt-1">
                  {result && 'message' in result
                    ? result.message
                    : 'Something went wrong on our side or with your connection. Your details are still here: please try again.'}
                </p>
                <AlternativeContact />
              </div>
            )}

            <button type="submit" className="btn-navy mt-6 w-full sm:w-auto" disabled={state === 'sending'} aria-disabled={state === 'sending'}>
              {state === 'sending' ? 'Sending…' : state === 'failed' ? 'Try sending again' : 'Send request'}
            </button>
            <p className="mt-3 text-base text-ink-muted">Sending this does not book a slot or take payment.</p>
          </form>

          <aside className="space-y-5 text-[1.0625rem]">
            <div className="sheen-panel p-6">
              <h2 className="font-display text-xl text-navy">What happens next</h2>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                {isFollowUp ? (
                  <>
                    <li>We reply <FactText fact={CLINIC.booking.responseTime} /> with times for your follow-up.</li>
                    <li>You choose a time. <FactText fact={CLINIC.appointments.paymentTiming} /></li>
                  </>
                ) : (
                  <>
                    <li>We check the service is suitable and reply <FactText fact={CLINIC.booking.responseTime} />.</li>
                    <li>If it is, we send a link to choose a time. Nothing is reserved until you do.</li>
                    <li><FactText fact={CLINIC.appointments.paymentTiming} /></li>
                  </>
                )}
              </ol>
              <p className="mt-3 text-base"><Link to="/fees" className="text-link">Fees</Link> · <Link to="/booking-terms" className="text-link">Cancellation terms</Link></p>
            </div>
            <div className="glass-card p-6 text-base">
              <p className="font-semibold">Need urgent help?</p>
              <p className="mt-1">{URGENT_SHORT}</p>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}
