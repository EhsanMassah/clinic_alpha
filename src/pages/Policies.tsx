import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CLINIC } from '../config/clinic'
import { FactText, PreviewNote, canShow, factValue, isVerified } from '../config/facts'
import { routeMeta, usePageMetadata } from '../hooks/usePageMetadata'
import { PageIntro } from '../components/site/Blocks'
import { analyticsAvailable, readChoice, saveChoice, type Choice } from '../privacy/analytics'
import { MESSAGES_NOT_MONITORED_FOR_URGENT, URGENT_POINTS } from '../content/safety'
import { ClinicianLine, RegistrationLink } from '../components/site/Clinician'
import { useBookingEngine } from '../booking/engine'

const P = CLINIC.policies

function PolicyShell({ path, title, intro, children }: { path: Parameters<typeof routeMeta>[0]; title: string; intro: string; children: React.ReactNode }) {
  usePageMetadata(routeMeta(path))
  return (
    <div className="container-site py-10 sm:py-14">
      <PageIntro eyebrow="Policies and help" title={title}>
        <p>{intro}</p>
      </PageIntro>
      {!isVerified(P.policiesApproved) && (
        <PreviewNote>Draft for owner, privacy and clinical review. Bracketed or marked items must be confirmed before launch.</PreviewNote>
      )}
      <div className="policy prose-site mt-8 [&_h2]:mt-10 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:text-navy [&_li]:mt-1 [&_ul]:mt-3 [&_ul]:list-disc [&_ul]:pl-5">
        {children}
      </div>
    </div>
  )
}

export function Privacy() {
  const native = useBookingEngine() === 'native'
  return (
    <PolicyShell path="/privacy" title="Privacy notice" intro="What we collect through this website, why, who sees it, how long we keep it and your rights.">
      <h2>Who is responsible</h2>
      <p>
        <FactText fact={CLINIC.provider.legalEntity} /> is the controller for information collected through this website.
        Contact about your data: <FactText fact={P.privacyContact} />.
      </p>

      <h2>Free symptom questionnaire</h2>
      <ul>
        <li>Your answers are held in your browser while you complete the questionnaire. They are not saved to the device’s storage and disappear when you close or refresh the page.</li>
        <li>Your report is created in your browser. Viewing, printing or saving it as a PDF sends nothing to us.</li>
        <li>
          If you choose to email the report, your answers and email address are sent to our server to build the email, and
          the email is delivered by our email provider, Resend. We do not save your answers in a database. Resend keeps a
          copy of sent messages and delivery logs: <FactText fact={P.emailProviderRetention} />.
        </li>
        <li>Report emails are not reviewed by a clinician. <FactText fact={P.replyMonitoring} /></li>
        <li>To prevent misuse, our server keeps short-lived counters linked to a one-way scrambled version of your email address and your connection’s IP address. They expire within 24 hours.</li>
        <li>Using the questionnaire never signs you up to marketing.</li>
      </ul>

      <h2>Booking an appointment online</h2>
      {native ? (
        <ul>
          <li>
            When you book on this website, we keep your name, email address, phone number, contact preference and the appointment you
            chose in Clinic Alpha’s own booking system. We use them to check the service is right for you, arrange payment, run your
            appointment and contact you about it.
          </li>
          <li>The booking form doesn’t ask for medical details, and nothing from the free symptom questionnaire is added to your booking.</li>
          <li>
            Where booking records are kept and for how long: <FactText fact={P.nativeBookingRecords} />
          </li>
          <li>The links in our booking emails let you view or cancel your appointment. They show no contact details and stop working once the appointment has passed or is cancelled.</li>
        </ul>
      ) : (
        <ul>
          <li>
            Appointments are booked in <FactText fact={CLINIC.booking.schedulerName} />, an online booking system. When you
            book, the details you enter there (such as your name, contact details, date of birth and any questions the booking
            form asks) are collected by the booking system so your appointment can be arranged.
          </li>
          <li>
            Who controls this information and how long it is kept: <FactText fact={P.bookingSystemPrivacy} />
          </li>
          <li>
            The booking pages are run by <FactText fact={CLINIC.booking.schedulerName} />, not this website, and may use their
            own cookies. Their privacy and cookie notices apply there.
          </li>
          <li>Nothing from the free symptom questionnaire is passed to the booking system.</li>
        </ul>
      )}

      <h2>Your consultation and clinical record</h2>
      <p>
        What you discuss in your consultation, and the plan you agree, are recorded in your clinical record. Where it is kept,
        who can see it and how long it is kept: <FactText fact={P.clinicalRecords} />
      </p>

      <h2>WhatsApp</h2>
      <p>
        WhatsApp is an optional extra way to ask practical questions about appointments. Messages are handled by WhatsApp
        (Meta) under its own terms. Please don’t send symptoms, medical history or reports by WhatsApp.
      </p>

      <h2>Appointment requests and messages</h2>
      <ul>
        <li>Appointment requests (name, email, optional phone, availability and how you heard about us) are emailed to the clinic’s appointment inbox through Resend so we can reply. We also email you a receipt with your request reference. We do not ask for health information in these forms.</li>
        <li>Messages from the contact form are stored in our database (Upstash) until we have dealt with them.</li>
        <li>Retention: <FactText fact={P.requestRetention} /></li>
      </ul>

      <h2>Lawful basis</h2>
      <p>
        [To be confirmed by the owner with privacy advice: UK GDPR Article 6 basis for each purpose, and the Article 9
        condition for any health information, including the emailed report.]
      </p>

      <h2>Who processes your information for us</h2>
      <ul>
        <li>Vercel: website hosting. Records technical request logs, including IP address and the page address.</li>
        {native ? (
          <li>Our database provider: booking records (see above).</li>
        ) : (
          <li><FactText fact={CLINIC.booking.schedulerName} />: online appointment booking.</li>
        )}
        <li>Resend: email delivery for reports and appointment requests.</li>
        <li>Upstash: database for contact messages, rate-limit counters and duplicate-request markers.</li>
        <li>Contentful: article content, if enabled. Receives no information about you beyond a normal web request.</li>
      </ul>
      <p>[Owner to confirm processor agreements and any international transfers and their safeguards.]</p>

      <h2>Cookies and tracking</h2>
      <p>
        We do not use advertising pixels, session recording or heatmaps. See <Link to="/cookies" className="text-link">cookies and preferences</Link>.
      </p>

      <h2>Your rights</h2>
      <p>
        You can ask for a copy of your information, ask us to correct or delete it, object to or restrict how we use it, and
        withdraw consent where we rely on it. Contact <FactText fact={P.privacyContact} />. You can also complain to the
        Information Commissioner’s Office (ico.org.uk).
      </p>
    </PolicyShell>
  )
}

export function Cookies() {
  const [choice, setChoice] = useState<Choice | null>(null)
  useEffect(() => setChoice(readChoice()), [])
  return (
    <PolicyShell path="/cookies" title="Cookies and preferences" intro="What this website stores on your device and how to change your choices.">
      <h2>What we use now</h2>
      <p>
        This website currently sets <strong>no cookies</strong> and uses no analytics, advertising or tracking technology.
        Fonts and images are served from our own website. The free questionnaire keeps your answers in the page’s memory
        only.
      </p>
      <h2>Your preferences</h2>
      {analyticsAvailable() ? (
        <div className="panel mt-3 p-5">
          <p>
            Optional analytics: <strong>{choice === 'accepted' ? 'on' : 'off'}</strong>. It never runs on the questionnaire,
            booking or contact pages.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" className="btn-navy" onClick={() => { saveChoice('accepted'); setChoice('accepted') }}>Allow analytics</button>
            <button type="button" className="btn-outline" onClick={() => { saveChoice('refused'); setChoice('refused') }}>Turn analytics off</button>
          </div>
        </div>
      ) : (
        <p>There are no optional cookies to switch on or off. If we ever add any, we will ask first and you will be able to change your choice here.</p>
      )}
    </PolicyShell>
  )
}

export function Complaints() {
  return (
    <PolicyShell path="/complaints" title="Complaints" intro="How to raise a concern about your care or our service, and what happens next.">
      <p>
        <FactText fact={P.complaints} />
      </p>
      <p>
        If your complaint is about how we handled your personal information, you can also contact the Information
        Commissioner’s Office (ico.org.uk). A concern about an individual clinician’s fitness to practise can be raised
        with their professional regulator.
      </p>
    </PolicyShell>
  )
}

export function BookingTerms() {
  const a = CLINIC.appointments
  return (
    <PolicyShell path="/booking-terms" title="Booking and cancellation terms" intro="The practical terms for appointments.">
      <h2>Booking and confirmation</h2>
      <p>
        Appointments are booked online. Your appointment is confirmed only when you see its confirmation and receive a
        confirmation email for a specific date and time. A request sent through our request form is not a booking.
      </p>
      <h2>Payment</h2>
      <p><FactText fact={a.paymentTiming} /></p>
      <h2>Cancelling and rescheduling</h2>
      <p><FactText fact={a.cancellation} /></p>
      <h2>If the service isn’t suitable</h2>
      <p><FactText fact={a.unsuitableOutcome} /></p>
      <h2>Fees</h2>
      <p>Current prices are on the <Link to="/fees" className="text-link">fees page</Link>.</p>
    </PolicyShell>
  )
}

export function Accessibility() {
  return (
    <PolicyShell path="/accessibility" title="Accessibility" intro="We want everyone to be able to use this website and our service.">
      <h2>How we built the site</h2>
      <p>
        We aim to meet WCAG 2.2 level AA. The site is designed to work with a keyboard, screen readers, browser zoom and
        larger text settings, and it respects reduced-motion settings. The symptom report is available as accessible text on
        screen as well as a printable version.
      </p>
      <h2>Known issues</h2>
      <ul>
        <li>[Results of manual screen-reader testing to be added after testing with VoiceOver and NVDA.]</li>
      </ul>
      <h2>Getting help</h2>
      <p>
        If you need information in another format, or adjustments for an appointment, <Link to="/contact" className="text-link">contact the clinic</Link>.
      </p>
      <h2>Urgent help</h2>
      <ul>
        {URGENT_POINTS.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </PolicyShell>
  )
}

/** Practical information for patients in one place, built from the same facts as the rest of the site. */
export function PatientInformation() {
  const native = useBookingEngine() === 'native'
  const a = CLINIC.appointments
  const p = CLINIC.provider
  const eligibility = factValue(CLINIC.booking.eligibility)
  return (
    <PolicyShell
      path="/patient-information"
      title="Patient information"
      intro="Who provides your care, who the service is for, how booking and fees work, what happens to your information and what to do if something goes wrong."
    >
      <h2>Who provides your care</h2>
      <ul>
        <li>
          Service: Clinic Alpha
          {canShow(p.legalEntity) && (
            <>
              , provided by <FactText fact={p.legalEntity} />
            </>
          )}
          .
        </li>
        <li>
          Your clinician: <ClinicianLine />. <Link to="/about" className="text-link">Meet your clinician</Link>
        </li>
        {canShow(CLINIC.clinician.registration) && (
          <li>
            <RegistrationLink />
          </li>
        )}
        {canShow(p.regulatoryStatus) && (
          <li>
            Registration: <FactText fact={p.regulatoryStatus} />
          </li>
        )}
      </ul>

      <h2>Who the service is for</h2>
      <p>
        Adults who want time with a clinician to talk about perimenopause or menopause.{' '}
        {canShow(p.serviceArea) && (
          <>
            <FactText fact={p.serviceArea} />.
          </>
        )}
      </p>
      {eligibility && (
        <>
          <p>Online booking is for people who:</p>
          <ul>
            {eligibility.map((item) => (
              <li key={item}>
                <FactText fact={{ ...CLINIC.booking.eligibility, value: [item] }} format={(v) => v[0]} />
              </li>
            ))}
          </ul>
        </>
      )}
      {canShow(CLINIC.clinician.scope) && (
        <p>
          <FactText fact={CLINIC.clinician.scope} />
        </p>
      )}
      <p>
        This is not an emergency or urgent service. {MESSAGES_NOT_MONITORED_FOR_URGENT}
      </p>

      <h2>Booking, fees and cancelling</h2>
      <ul>
        <li>
          Book online at <Link to="/book" className="text-link">book an appointment</Link>. You see live availability and the
          fee before you choose a time, and we then check the service is right for you.
        </li>
        <li>
          Fees, what they include and possible extra costs are on the <Link to="/fees" className="text-link">fees page</Link>.
        </li>
        <li>
          <FactText fact={a.paymentTiming} />
        </li>
        <li>
          Cancelling and rescheduling: <FactText fact={a.cancellation} />{' '}
          <Link to="/booking-terms" className="text-link">Booking and cancellation terms</Link>
        </li>
      </ul>

      <h2>Your appointment</h2>
      <ul>
        <li>
          Format: <FactText fact={a.initial.format} />
          {canShow(a.initial.durationMinutes) && (
            <>
              , <FactText fact={a.initial.durationMinutes} format={(m) => `${m} minutes`} />
            </>
          )}
          . Please join from somewhere private where you can talk freely.
        </li>
        <li>You can ask questions at any point. Any test, treatment or referral, and any cost, is explained before you decide.</li>
        <li>
          After the appointment: <FactText fact={a.afterConsultation} />
        </li>
        <li>
          Follow-up: <FactText fact={a.continuity} />
        </li>
        <li>
          If the service isn’t suitable for you: <FactText fact={a.unsuitableOutcome} />
        </li>
      </ul>

      <h2>Your information</h2>
      <ul>
        <li>The free symptom questionnaire stays in your browser. Nothing is sent unless you choose to email the report to yourself.</li>
        {native ? (
          <li>
            Bookings made on this website are kept in Clinic Alpha’s own booking system: <FactText fact={CLINIC.policies.nativeBookingRecords} />
          </li>
        ) : (
          <li>
            Booking details are held by our booking system (<FactText fact={CLINIC.booking.schedulerName} />):{' '}
            <FactText fact={CLINIC.policies.bookingSystemPrivacy} />
          </li>
        )}
        <li>
          Your consultation is recorded in your clinical record: <FactText fact={CLINIC.policies.clinicalRecords} />
        </li>
        <li>We do not use advertising pixels on this website, and using it never signs you up to marketing.</li>
        <li>
          You can ask for a copy of your information, or for it to be corrected or deleted. Read the{' '}
          <Link to="/privacy" className="text-link">privacy notice</Link> for details and your rights.
        </li>
      </ul>

      <h2>Contact, concerns and complaints</h2>
      <p>
        For practical questions, <Link to="/contact" className="text-link">contact the clinic</Link>. If you are unhappy with
        your care or our service, see <Link to="/complaints" className="text-link">how to make a complaint</Link>.
      </p>

      <h2>If you need help now</h2>
      <ul>
        {URGENT_POINTS.map((point) => (
          <li key={point}>{point}</li>
        ))}
      </ul>
    </PolicyShell>
  )
}
