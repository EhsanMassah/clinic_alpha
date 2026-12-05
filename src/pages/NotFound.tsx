import React from 'react'
import { Link } from 'react-router-dom'
import { usePageMetadata } from '../hooks/usePageMetadata'

export default function NotFound() {
  usePageMetadata({ title: 'Page not found | Clinic Alpha', description: 'We could not find that page.', noindex: true })
  return (
    <div className="container-site py-14">
      <div className="max-w-2xl">
        <h1 className="font-display text-[2.15rem] text-navy sm:text-[2.6rem]">We can’t find that page</h1>
        <p className="mt-4 text-lg">It may have moved, or the address may be mistyped. These pages might help:</p>
        <ul className="mt-6 space-y-2 text-lg">
          <li><Link to="/menopause-consultation" className="text-link">Private consultations and fees</Link></li>
          <li><Link to="/menopause-assessment" className="text-link">Free menopause symptom report</Link></li>
          <li><Link to="/articles" className="text-link">Articles</Link></li>
          <li><Link to="/contact" className="text-link">Contact the clinic</Link></li>
          <li><Link to="/" className="text-link">Homepage</Link></li>
        </ul>
      </div>
    </div>
  )
}
