import React, { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { analyticsAvailable, isSensitivePath, readChoice, saveChoice } from '../privacy/analytics'

/**
 * Shown only if optional analytics has been configured (CLINIC.features.analyticsId) and the
 * visitor has not chosen yet. Accept and refuse are equally prominent. Not shown on the
 * questionnaire, booking or contact pages, so it never covers form controls.
 * With no optional technology configured (the launch setting) it renders nothing.
 */
export default function ConsentBanner() {
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  useEffect(() => setOpen(analyticsAvailable() && readChoice() === null), [])
  if (!open || isSensitivePath(pathname)) return null
  const choose = (choice: 'accepted' | 'refused') => {
    saveChoice(choice)
    setOpen(false)
  }
  return (
    <div role="region" aria-label="Cookie choice" className="no-print fixed inset-x-0 bottom-0 z-50 border-t border-line bg-white p-4 pb-[max(16px,env(safe-area-inset-bottom))]">
      <div className="container-site flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <p className="text-base">
          May we use optional analytics cookies to count visits? They are never used on health or booking pages.{' '}
          <Link to="/cookies" className="text-link">Details</Link>
        </p>
        <div className="flex gap-3">
          <button type="button" className="btn-navy" onClick={() => choose('accepted')}>Accept</button>
          <button type="button" className="btn-navy" onClick={() => choose('refused')}>Reject</button>
        </div>
      </div>
    </div>
  )
}
