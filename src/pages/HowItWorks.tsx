import React from 'react'
import { Link } from 'react-router-dom'
import { CLINIC } from '../config/clinic'
import { BOOKING_MODE, FactText } from '../config/facts'
import { routeMeta, usePageMetadata } from '../hooks/usePageMetadata'
import { NextSteps, PageIntro, SectionHeading } from '../components/site/Blocks'
import { AfterTapNote, BookingButton } from '../components/site/Offer'
import { MESSAGES_NOT_MONITORED_FOR_URGENT, URGENT_SHORT } from '../content/safety'

const A = CLINIC.appointments

function Item({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group border-b border-line py-4">
      <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold [&::-webkit-details-marker]:hidden">
        {title}
        <span aria-hidden className="text-2xl text-navy transition group-open:rotate-45">+</span>
      </summary>
      <div className="mt-2 max-w-[65ch] text-[1.0625rem] leading-relaxed">{children}</div>
    </details>
  )
}

export default function HowItWorks() {
  usePageMetadata(routeMeta('/how-it-works'))
  return (
    <div className="container-site py-10 sm:py-14">
      <PageIntro eyebrow="How it works" title="How appointments work">
        <p>Three stages, from booking to your plan. Open any section below for the detail.</p>
      </PageIntro>

      <section aria-labelledby="stages" className="mt-10">
        <h2 id="stages" className="sr-only">The three stages</h2>
        <NextSteps />
      </section>

      <section aria-labelledby="detail-title" className="mt-14 grid gap-10 lg:grid-cols-[0.8fr_1.2fr]">
        <SectionHeading id="detail-title" title="The detail" />
        <div>
          {BOOKING_MODE === 'request' && (
            <Item title="The suitability check">
              <p>
                When you request an appointment we ask only for contact details and a few administrative questions. We
                check the service can help you and reply <FactText fact={CLINIC.booking.responseTime} /> with a booking
                link. Nothing is reserved until you choose a time from that link.
              </p>
              <p className="mt-2"><FactText fact={A.unsuitableOutcome} /></p>
            </Item>
          )}
          {BOOKING_MODE === 'direct' && (
            <Item title="Booking online">
              <p>
                Choose a date and time in our online booking system, which shows live availability and the fee before you
                confirm. New patients first confirm a few points to check the service is right for them. If you can’t find a
                time that suits you, <Link to="/book?via=request" className="text-link">send us a request</Link>.
              </p>
            </Item>
          )}
          <Item title="Timing">
            <p>
              First consultation: <FactText fact={A.initial.durationMinutes} format={(m) => `${m} minutes`} />,{' '}
              <FactText fact={A.initial.format} />. Appointment times are shown in <FactText fact={CLINIC.booking.timeZone} />.
            </p>
          </Item>
          <Item title="Preparing for your appointment">
            <p>
              Note what has changed and when, the questions you want to ask and any medicines you take. The{' '}
              <Link to="/menopause-assessment" className="text-link">free symptom report</Link> can help, but it is optional.
            </p>
          </Item>
          <Item title="How your plan arrives">
            <p><FactText fact={A.afterConsultation} /></p>
          </Item>
          <Item title="Privacy">
            <p>
              Your health information is discussed in the consultation and recorded in your clinical record, not in website
              forms. Read the <Link to="/privacy" className="text-link">privacy notice</Link>.
            </p>
          </Item>
          <Item title="Who to contact afterwards">
            <p>
              <FactText fact={A.continuity} /> For administrative questions, <Link to="/contact" className="text-link">contact the clinic</Link>.{' '}
              {MESSAGES_NOT_MONITORED_FOR_URGENT}
            </p>
          </Item>
          <Item title="Fees and cancellations">
            <p>
              See <Link to="/fees" className="text-link">fees</Link> and the{' '}
              <Link to="/booking-terms" className="text-link">booking and cancellation terms</Link>.
            </p>
          </Item>
        </div>
      </section>

      <div className="mt-14 sheen-panel p-7 sm:p-10">
        <BookingButton id="primary-cta" className="w-full sm:w-auto" />
        <AfterTapNote className="mt-4 max-w-[60ch]" />
        <p className="mt-6 text-base text-ink-muted">{URGENT_SHORT}</p>
      </div>
    </div>
  )
}
