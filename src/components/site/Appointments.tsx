import React from 'react'
import { Link } from 'react-router-dom'
import { CLINIC, type Appointment, type Fact } from '../../config/clinic'
import { FOLLOW_UP_LABEL, FactText, IS_PREVIEW, PendingMark, canShow, factValue, gbp, isVerified } from '../../config/facts'
import { BookingButton } from './Offer'

const A = CLINIC.appointments

export function FactList({ fact, empty }: { fact: Fact<string[]>; empty?: string }) {
  const items = factValue(fact)
  if (!canShow(fact)) return null
  if (!items || !items.length)
    return (
      <p className="text-base">
        <PendingMark fact={fact as Fact<unknown>}>{empty}</PendingMark>
      </p>
    )
  return (
    <ul className="space-y-1.5 text-base">
      {items.map((item) => (
        <li key={item} className="flex gap-2">
          <span aria-hidden className="mt-[0.6em] h-1.5 w-1.5 shrink-0 rounded-full bg-navy" />
          <span>{isVerified(fact) ? item : <PendingMark fact={fact as Fact<unknown>}>{item}</PendingMark>}</span>
        </li>
      ))}
    </ul>
  )
}

function AppointmentCard({
  title,
  appointment,
  description,
  action,
  headingLevel: H = 'h3',
}: {
  title: string
  appointment: Appointment
  description: string
  action: React.ReactNode
  headingLevel?: 'h2' | 'h3'
}) {
  return (
    <article className="flex flex-col glass-card p-6 sm:p-7">
      <H className="font-display text-2xl text-navy">{title}</H>
      <p className="mt-1 text-base text-ink-muted">{description}</p>
      <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-base">
        {canShow(appointment.priceGbp) && (
          <>
            <dt className="text-ink-muted">Price</dt>
            <dd className="text-xl font-semibold">
              <FactText fact={appointment.priceGbp} format={gbp} />
            </dd>
          </>
        )}
        {canShow(appointment.durationMinutes) && (
          <>
            <dt className="text-ink-muted">Length</dt>
            <dd className="font-semibold">
              <FactText fact={appointment.durationMinutes} format={(m) => `${m} minutes`} />
            </dd>
          </>
        )}
        {canShow(appointment.format) && (
          <>
            <dt className="text-ink-muted">Format</dt>
            <dd className="font-semibold">
              <FactText fact={appointment.format} />
            </dd>
          </>
        )}
      </dl>
      {canShow(appointment.inclusions) && (
        <div className="mt-5">
          <p className="font-semibold">Included</p>
          <div className="mt-2">
            <FactList fact={appointment.inclusions} />
          </div>
        </div>
      )}
      {canShow(appointment.extras) && (
        <div className="mt-5">
          <p className="font-semibold">Possible extra costs</p>
          <div className="mt-2">
            <FactList fact={appointment.extras} empty="Tests, prescriptions, medicines and letters: to be confirmed" />
          </div>
        </div>
      )}
      <div className="mt-auto pt-6">{action}</div>
    </article>
  )
}

/** First consultation and follow-up side by side, with the action next to the price. */
export default function Appointments({ headingLevel = 'h3' }: { headingLevel?: 'h2' | 'h3' }) {
  const intro = factValue(A.introCall)
  return (
    <div>
      <div className="grid gap-5 md:grid-cols-2">
        <AppointmentCard
          headingLevel={headingLevel}
          title="First consultation"
          appointment={A.initial}
          description="For new patients."
          action={<BookingButton className="w-full sm:w-auto" />}
        />
        <AppointmentCard
          headingLevel={headingLevel}
          title="Follow-up appointment"
          appointment={A.followUp}
          description="For people who have already had a first consultation."
          action={
            <BookingButton type="follow-up" label={FOLLOW_UP_LABEL} className="btn-outline w-full !bg-white !text-navy sm:w-auto" />
          }
        />
      </div>
      {intro && (
        <article className="mt-5 rounded-2xl border border-dashed border-navy/40 bg-paper p-6">
          <h3 className="font-display text-xl text-navy">Not sure this is right for you?</h3>
          <p className="mt-2 text-base">
            <FactText fact={A.introCall} format={(i) => `An introductory call: ${i.minutes} minutes, ${i.priceGbp === 0 ? 'no charge' : gbp(i.priceGbp)}, for people who aren’t sure whether this service is right for them. ${i.required ? 'Required before booking.' : 'Optional.'}`} />{' '}
            <Link to="/contact" className="text-link">Ask for a call</Link>
          </p>
        </article>
      )}
      <p className="mt-5 text-base">
        <Link to="/fees" className="text-link">
          Full fees, example costs and terms
        </Link>
      </p>
      {IS_PREVIEW && !isVerified(A.initial.priceGbp) && (
        <p className="preview-note">
          <strong>Preview only.</strong> Prices are not yet confirmed. Marked values are drafts from the old site; red marks are missing.
        </p>
      )}
    </div>
  )
}
