import React from 'react'
import { Link } from 'react-router-dom'
import { CLINIC } from '../../config/clinic'
import { FactText, IS_PREVIEW, isVerified } from '../../config/facts'
import { URGENT_SHORT } from '../../content/safety'
import { NAV_ITEMS } from './nav'

const POLICY_LINKS = [
  { label: 'Patient information', to: '/patient-information' },
  { label: 'Privacy notice', to: '/privacy' },
  { label: 'Cookies and preferences', to: '/cookies' },
  { label: 'Complaints', to: '/complaints' },
  { label: 'Booking and cancellation terms', to: '/booking-terms' },
  { label: 'Accessibility', to: '/accessibility' },
]

export default function Footer() {
  const p = CLINIC.provider
  const reg = CLINIC.clinician.registration
  const showIdentity = IS_PREVIEW || isVerified(p.legalEntity) || isVerified(p.address)

  return (
    <footer className="no-print mt-auto border-t border-white/60 bg-white/55 text-ink backdrop-blur-xl">
      <div className="container-site py-12">
        <div className="grid gap-10 md:grid-cols-[1.3fr_1fr_1fr]">
          <div>
            <p className="font-display text-2xl text-navy">Clinic Alpha</p>
            {showIdentity && (
              <address className="mt-3 not-italic text-base leading-relaxed text-ink-muted">
                <FactText fact={p.legalEntity} />
                {(IS_PREVIEW || isVerified(p.address)) && (
                  <>
                    <br />
                    <FactText fact={p.address} />
                  </>
                )}
                {(IS_PREVIEW || isVerified(p.adminEmail)) && (
                  <>
                    <br />
                    <FactText fact={p.adminEmail} format={(email) => <a className="text-link" href={`mailto:${email}`}>{email}</a>} />
                  </>
                )}
              </address>
            )}
            {(IS_PREVIEW || isVerified(p.regulatoryStatus)) && (
              <p className="mt-3 text-base text-ink-muted">
                <FactText fact={p.regulatoryStatus} />
              </p>
            )}
            {(IS_PREVIEW || isVerified(reg)) && (
              <p className="mt-3 text-base text-ink-muted">
                Clinician registration:{' '}
                <FactText
                  fact={reg}
                  format={(r) => (
                    <a className="text-link" href={r.url} rel="noopener noreferrer" target="_blank">
                      {r.body} {r.number}
                    </a>
                  )}
                />
              </p>
            )}
          </div>
          <nav aria-label="Services">
            <p className="text-base font-semibold">Services</p>
            <ul className="mt-3 space-y-1">
              {[...NAV_ITEMS, { label: 'How it works', to: '/how-it-works' }, { label: 'Contact the clinic', to: '/contact' }].map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="inline-flex min-h-[40px] items-center text-base text-ink underline-offset-4 hover:underline">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <nav aria-label="Policies and help">
            <p className="text-base font-semibold">Policies and help</p>
            <ul className="mt-3 space-y-1">
              {POLICY_LINKS.map((item) => (
                <li key={item.to}>
                  <Link to={item.to} className="inline-flex min-h-[40px] items-center text-base text-ink underline-offset-4 hover:underline">
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </div>
        <div className="mt-10 rounded-2xl border border-white/70 bg-white/80 p-4 text-base leading-relaxed">
          <strong>Need urgent help?</strong> {URGENT_SHORT}
        </div>
        <p className="mt-6 text-sm text-ink-muted">© {new Date().getFullYear()} Clinic Alpha</p>
      </div>
    </footer>
  )
}
