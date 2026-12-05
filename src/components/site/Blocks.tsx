import React, { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { CLINIC, type FaqItem } from '../../config/clinic'
import { BOOKING_LABEL, BOOKING_MODE, FactText, IS_PREVIEW, canShow, isVerified } from '../../config/facts'

/** Page opening used on inner pages: one H1, short intro. */
export function PageIntro({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="max-w-[46rem]">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h1 className="mt-2 font-display text-[2.15rem] leading-[1.1] text-navy sm:text-[2.6rem] lg:text-[3.25rem]">{title}</h1>
      {children && <div className="mt-5 text-lg leading-relaxed text-ink">{children}</div>}
    </div>
  )
}

export function SectionHeading({ id, title, intro }: { id: string; title: string; intro?: React.ReactNode }) {
  return (
    <div className="max-w-[44rem]">
      <h2 id={id} className="font-display text-[1.85rem] leading-tight text-navy sm:text-[2.25rem]">
        {title}
      </h2>
      {intro && <p className="mt-3 text-lg leading-relaxed">{intro}</p>}
    </div>
  )
}

/** Three stages matching the live booking mode. */
export function NextSteps({ headingLevel: H = 'h3' }: { headingLevel?: 'h2' | 'h3' }) {
  const steps =
    BOOKING_MODE === 'direct'
      ? [
          { title: 'Choose a time', body: <>Pick a date and time that suits you in our booking system. You’ll see the fee, length and cancellation terms before you confirm.</> },
          { title: 'Meet your clinician', body: <>A private online consultation with time to go through your symptoms, history and questions.</> },
          { title: 'Receive your plan', body: <AfterConsultation /> },
        ]
      : [
          {
            title: 'Request an appointment',
            body: (
              <>
                Send a short request with your contact details. We check the service is suitable for you and reply
                {canShow(CLINIC.booking.responseTime) && (
                  <>
                    {' '}
                    <FactText fact={CLINIC.booking.responseTime} />
                  </>
                )}{' '}
                with a booking link. Nothing is reserved or paid until then.
              </>
            ),
          },
          { title: 'Meet your clinician', body: <>A private online consultation with time to go through your symptoms, history and questions.</> },
          { title: 'Receive your plan', body: <AfterConsultation /> },
        ]
  return (
    <ol className="grid gap-5 md:grid-cols-3">
      {steps.map((step, index) => (
        <li key={step.title} className="glass-card p-6">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-sky font-semibold text-navy" aria-hidden>
            {index + 1}
          </span>
          <H className="mt-4 font-display text-xl text-navy">
            <span className="sr-only">Step {index + 1}: </span>
            {step.title}
          </H>
          <p className="mt-2 text-base leading-relaxed">{step.body}</p>
        </li>
      ))}
    </ol>
  )
}

function AfterConsultation() {
  return canShow(CLINIC.appointments.afterConsultation) ? (
    <FactText fact={CLINIC.appointments.afterConsultation} />
  ) : (
    <>You agree next steps together before the appointment ends.</>
  )
}

/** FAQ list using native disclosure widgets. Unapproved answers are hidden in production. */
export function FaqList({ items = CLINIC.faqs, headingLevel: H = 'h3' }: { items?: FaqItem[]; headingLevel?: 'h2' | 'h3' }) {
  const visible = items.filter((item) => canShow(item.answer))
  if (!visible.length) return null
  return (
    <div className="divide-y divide-line glass-card">
      {visible.map((item) => (
        <details key={item.question} className="group p-5 sm:p-6">
          <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 text-lg font-semibold text-ink [&::-webkit-details-marker]:hidden">
            <H className="text-lg font-semibold">{item.question}</H>
            <span aria-hidden className="text-2xl text-navy transition group-open:rotate-45">
              +
            </span>
          </summary>
          <p className="mt-3 max-w-[65ch] text-base leading-relaxed">
            <FactText fact={item.answer} />
          </p>
        </details>
      ))}
    </div>
  )
}

/** True when at least one FAQ answer may be shown in this build. */
export const hasVisibleFaqs = (items: FaqItem[] = CLINIC.faqs) => items.some((item) => canShow(item.answer))

/** JSON-LD for approved FAQ answers only. */
export function approvedFaqJson(items = CLINIC.faqs) {
  const approved = items.filter((item) => isVerified(item.answer))
  if (!approved.length) return null
  return JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: approved.map((item) => ({ '@type': 'Question', name: item.question, acceptedAnswer: { '@type': 'Answer', text: item.answer.value } })),
  })
}

export const TOPICS = [
  'Changes in your periods',
  'Hot flushes and night sweats',
  'Sleep',
  'Mood, anxiety and concentration',
  'Intimate and bladder health',
  'Questions about care you already have',
]

export function TopicList() {
  return (
    <ul className="grid gap-x-8 gap-y-3 sm:grid-cols-2">
      {TOPICS.map((topic) => (
        <li key={topic} className="flex gap-3 border-b border-line pb-3 text-lg">
          <span aria-hidden className="mt-[0.55em] h-2 w-2 shrink-0 rounded-full bg-peach-deep" />
          {topic}
        </li>
      ))}
    </ul>
  )
}

const STICKY_ROUTES = ['/', '/menopause-consultation', '/fees', '/about', '/how-it-works', '/articles']

/**
 * Compact appointment action for phones. Appears only after the page's main button
 * (id="primary-cta") has scrolled out of view, and hides again when the footer is visible.
 * Never shown on forms, booking or the questionnaire.
 */
export function StickyAppointmentBar() {
  const { pathname } = useLocation()
  const [show, setShow] = useState(false)
  const state = useRef({ ctaVisible: true, footerVisible: false, seen: false })
  const allowed = STICKY_ROUTES.includes(pathname) || pathname.startsWith('/articles/')

  useEffect(() => {
    setShow(false)
    state.current = { ctaVisible: true, footerVisible: false, seen: false }
    if (!allowed || typeof IntersectionObserver === 'undefined') return
    const update = () => setShow(state.current.seen && !state.current.ctaVisible && !state.current.footerVisible)
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.target.id === 'primary-cta') {
          state.current.ctaVisible = entry.isIntersecting
          state.current.seen = true
        } else state.current.footerVisible = entry.isIntersecting
      }
      update()
    })
    const raf = requestAnimationFrame(() => {
      const cta = document.getElementById('primary-cta')
      const footer = document.querySelector('footer')
      if (cta) observer.observe(cta)
      else {
        state.current.seen = true
        state.current.ctaVisible = window.scrollY < 400
      }
      if (footer) observer.observe(footer)
    })
    return () => {
      cancelAnimationFrame(raf)
      observer.disconnect()
    }
  }, [pathname, allowed])

  if (!allowed || !show) return null
  return (
    <div className="no-print fixed inset-x-0 bottom-0 z-30 border-t border-white/60 bg-white/80 px-4 pb-[max(12px,env(safe-area-inset-bottom))] pt-3 backdrop-blur-sm lg:hidden">
      <Link to="/book" className="btn-navy w-full">
        {BOOKING_LABEL}
      </Link>
    </div>
  )
}

export function DraftBanner({ what }: { what: string }) {
  if (!IS_PREVIEW) return null
  return (
    <p className="preview-note">
      <strong>Preview only.</strong> {what}
    </p>
  )
}
