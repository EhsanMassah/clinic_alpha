import React from 'react'
import { Link } from 'react-router-dom'
import { CLINIC } from '../config/clinic'
import { FactText, IS_PREVIEW, canShow, isVerified } from '../config/facts'
import { routeMeta, usePageMetadata } from '../hooks/usePageMetadata'
import ContactForm from '../components/ContactForm'
import { PageIntro } from '../components/site/Blocks'
import { BOOKING_LABEL, BOOKING_MODE, FOLLOW_UP_LABEL } from '../config/facts'
import { MESSAGES_NOT_MONITORED_FOR_URGENT, URGENT_SHORT } from '../content/safety'

export default function Contact() {
  usePageMetadata(routeMeta('/contact'))
  const p = CLINIC.provider
  const showWhatsapp = isVerified(p.whatsapp) || IS_PREVIEW

  return (
    <div className="container-site py-10 sm:py-14">
      <PageIntro eyebrow="Contact" title="Contact the clinic">
        <p>Choose the route that matches what you need.</p>
      </PageIntro>

      <div className="mt-10 grid gap-6 md:grid-cols-2">
        <section aria-labelledby="appt-help" className="sheen-panel p-6 sm:p-8">
          <h2 id="appt-help" className="font-display text-2xl text-navy">Appointments</h2>
          <p className="mt-2 text-[1.0625rem]">
            {BOOKING_MODE === 'direct'
              ? 'Book a first consultation or a follow-up online. You’ll see the fees and live availability before you confirm.'
              : 'To arrange a first consultation or a follow-up, send a short request.'}
          </p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link to="/book" className="btn-navy">{BOOKING_LABEL}</Link>
            <Link to="/book?type=follow-up" className="btn-outline">{FOLLOW_UP_LABEL}</Link>
          </div>
        </section>
        <section aria-labelledby="direct" className="glass-card p-6 sm:p-8">
          <h2 id="direct" className="font-display text-2xl text-navy">Other ways to reach us</h2>
          <dl className="mt-3 space-y-3 text-[1.0625rem]">
            <div>
              <dt className="font-semibold">Email</dt>
              <dd><FactText fact={p.adminEmail} format={(e) => <a className="text-link" href={`mailto:${e}`}>{e}</a>} /></dd>
            </div>
            {canShow(p.phone) && (
              <div>
                <dt className="font-semibold">Phone</dt>
                <dd><FactText fact={p.phone} format={(n) => <a className="text-link" href={`tel:${n.replace(/\s/g, '')}`}>{n}</a>} /></dd>
              </div>
            )}
            {showWhatsapp && (
              <div>
                <dt className="font-semibold">WhatsApp (an additional route for practical questions)</dt>
                <dd>
                  <FactText fact={p.whatsapp} format={(n) => (
                    <a className="text-link" href={`https://wa.me/${n}`} target="_blank" rel="noopener noreferrer">
                      Message us on WhatsApp<span className="sr-only"> (opens WhatsApp)</span>
                    </a>
                  )} />
                  <p className="mt-1 text-base text-ink-muted">
                    Optional. Please don’t send symptoms, medical history or reports by WhatsApp. Use it only for practical
                    questions such as appointment times.
                  </p>
                </dd>
              </div>
            )}
            {canShow(p.openingHours) && (
              <div>
                <dt className="font-semibold">When we reply</dt>
                <dd><FactText fact={p.openingHours} /></dd>
              </div>
            )}
          </dl>
        </section>
      </div>

      <section aria-labelledby="message-title" className="mt-12 grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <div>
          <h2 id="message-title" className="font-display text-2xl text-navy">Send a message</h2>
          <div className="mt-4">
            <ContactForm />
          </div>
        </div>
        <aside className="space-y-5 text-base">
          <div className="glass-card p-6">
            <p className="font-semibold">Need urgent help?</p>
            <p className="mt-1">{URGENT_SHORT}</p>
            <p className="mt-2 text-ink-muted">{MESSAGES_NOT_MONITORED_FOR_URGENT}</p>
          </div>
          <div className="glass-card p-6">
            <p className="font-semibold">Complaints and your data</p>
            <p className="mt-1">
              <Link to="/complaints" className="text-link">How to make a complaint</Link> ·{' '}
              <Link to="/privacy" className="text-link">Your data rights</Link>
            </p>
          </div>
        </aside>
      </section>
    </div>
  )
}
