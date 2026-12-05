import React from 'react'
import { Link } from 'react-router-dom'
import { CLINIC, type Appointment } from '../../config/clinic'
import { BOOKING_LABEL, BOOKING_MODE, FactText, IS_PREVIEW, canShow, gbp, isVerified } from '../../config/facts'

const initial = CLINIC.appointments.initial

/** "£[fee] · 45 minutes · Online video" with each part shown only if it may be stated. */
export function OfferLine({ appointment = initial, className = '', label }: { appointment?: Appointment; className?: string; label?: string }) {
  const parts = [
    canShow(appointment.priceGbp) && <FactText key="p" fact={appointment.priceGbp} format={gbp} />,
    canShow(appointment.durationMinutes) && <FactText key="d" fact={appointment.durationMinutes} format={(m) => `${m} minutes`} />,
    canShow(appointment.format) && <FactText key="f" fact={appointment.format} />,
  ].filter(Boolean) as React.ReactElement[]
  if (!parts.length) return null
  return (
    <span className={className}>
      {label && <span className="font-semibold">{label} </span>}
      {parts.map((part, index) => (
        <React.Fragment key={index}>
          {index > 0 && <span aria-hidden> · </span>}
          {part}
        </React.Fragment>
      ))}
    </span>
  )
}

/** One sentence under every appointment button saying what happens after tapping it. */
export function AfterTapNote({ className = '' }: { className?: string }) {
  const a = CLINIC.appointments
  return (
    <p className={`text-base leading-relaxed text-ink-muted ${className}`}>
      {BOOKING_MODE === 'direct' ? (
        <>You’ll choose a date and time in our booking system and see the fee before you confirm.</>
      ) : (
        <>
          You’ll fill in a short form. Nothing is booked or paid yet: we check the service is right for you and reply
          {canShow(CLINIC.booking.responseTime) && (
            <>
              {' '}
              <FactText fact={CLINIC.booking.responseTime} />
            </>
          )}{' '}
          with a booking link.
        </>
      )}
      {canShow(a.paymentTiming) && (
        <>
          {' '}
          Payment: <FactText fact={a.paymentTiming} />
        </>
      )}
    </p>
  )
}

/** The single appointment action. Label always matches where it goes. */
export function BookingButton({
  id,
  className = '',
  type,
  label,
}: {
  id?: string
  className?: string
  type?: 'follow-up'
  label?: string
}) {
  return (
    <Link id={id} to={type ? `/book?type=${type}` : '/book'} className={`btn-navy ${className}`}>
      {label ?? BOOKING_LABEL}
    </Link>
  )
}

export function priceKnown(appointment: Appointment) {
  return isVerified(appointment.priceGbp) || (IS_PREVIEW && appointment.priceGbp.value !== null)
}
