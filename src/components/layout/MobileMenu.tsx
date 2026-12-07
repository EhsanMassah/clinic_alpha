import React, { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link, NavLink } from 'react-router-dom'
import { NAV_ITEMS } from './nav'
import { BOOKING_LABEL, FOLLOW_UP_LABEL } from '../../config/facts'

const SECONDARY = [
  { label: 'How it works', to: '/how-it-works' },
  { label: 'Contact the clinic', to: '/contact' },
  { label: `Already a patient? ${FOLLOW_UP_LABEL}`, to: '/book?type=follow-up' },
  { label: 'Patient information', to: '/patient-information' },
]

/** Accessible slide-over menu: focus is trapped while open and returned to the trigger on close. */
export default function MobileMenu({ open, onClose }: { open: boolean; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!open) return
    const previous = document.activeElement as HTMLElement | null
    const panel = panelRef.current
    const focusables = () =>
      panel ? Array.from(panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')) : []
    focusables()[0]?.focus()
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'

    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
        return
      }
      if (event.key !== 'Tab') return
      const items = focusables()
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null

  const linkClass = 'flex min-h-[48px] items-center rounded-lg px-2 text-lg font-medium text-ink hover:bg-white'

  // Rendered into <body>: the header's backdrop blur would otherwise trap this fixed overlay inside the header.
  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-ink/40"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div
        ref={panelRef}
        id="mobile-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Menu"
        className="ml-auto flex h-full w-[88%] max-w-sm flex-col overflow-y-auto bg-gradient-to-b from-paper via-paper to-sky px-5 pb-[max(24px,env(safe-area-inset-bottom))] pt-4"
      >
        <div className="flex items-center justify-between">
          <span className="text-base font-semibold text-ink-muted">Menu</span>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-11 items-center rounded-full border border-line bg-white px-4 font-semibold text-ink"
          >
            Close
          </button>
        </div>
        <nav aria-label="Main" className="mt-4">
          <ul>
            <li>
              <NavLink to="/" end onClick={onClose} className={linkClass}>
                Home
              </NavLink>
            </li>
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} onClick={onClose} className={linkClass}>
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
        <Link to="/book" onClick={onClose} className="btn-navy mt-6 w-full">
          {BOOKING_LABEL}
        </Link>
        <ul className="mt-6 border-t border-line pt-4">
          {SECONDARY.map((item) => (
            <li key={item.to}>
              <Link to={item.to} onClick={onClose} className="flex min-h-[44px] items-center px-2 text-base text-ink underline-offset-4 hover:underline">
                {item.label}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body
  )
}
