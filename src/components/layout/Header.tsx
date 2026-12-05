import React, { useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router-dom'
import Logo from '../Logo'
import MobileMenu from './MobileMenu'
import { BOOKING_LABEL } from '../../config/facts'
import { NAV_ITEMS } from './nav'


/** Routes where the appointment button would compete with a task in progress. */
const QUIET_ROUTES = ['/menopause-assessment', '/book']

export default function Header() {
  const [open, setOpen] = useState(false)
  const { pathname } = useLocation()
  const quiet = QUIET_ROUTES.some((route) => pathname.startsWith(route))

  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/50 bg-white/70 shadow-[0_10px_30px_rgba(10,21,45,0.06)] backdrop-blur-xl supports-[backdrop-filter]:bg-white/55">
      <div className="container-site flex h-[72px] items-center gap-4 lg:h-20">
        <Link to="/" className="flex shrink-0 items-center rounded-md" aria-label="Clinic Alpha home">
          <Logo />
        </Link>

        {/* Pinned to the logo so it never shifts when the buttons on the right change per page. */}
        <nav aria-label="Main" className="hidden lg:ml-4 lg:block xl:ml-8">
          <ul className="flex items-center gap-1 xl:gap-2">
            {NAV_ITEMS.map((item) => (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full px-2.5 text-[0.75rem] font-semibold uppercase tracking-[0.14em] transition-colors xl:px-3 hover:bg-white/70 ${
                      isActive ? 'text-navy underline decoration-2 underline-offset-[10px]' : 'text-ink'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              </li>
            ))}
            {/* Shown from xl up; on smaller screens Contact is in the menu. */}
            <li className="hidden xl:block">
              <NavLink
                to="/contact"
                className={({ isActive }) =>
                  `inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full px-3 text-[0.75rem] font-semibold uppercase tracking-[0.14em] transition-colors hover:bg-white/70 ${
                    isActive ? 'text-navy underline decoration-2 underline-offset-[10px]' : 'text-ink'
                  }`
                }
              >
                Contact
              </NavLink>
            </li>
          </ul>
        </nav>

        <div className="ml-auto flex shrink-0 items-center gap-2">
          {quiet ? (
            pathname.startsWith('/menopause-assessment') ? null : (
              <Link to="/contact" className="btn-outline hidden min-h-[44px] px-5 py-2 text-[0.95rem] sm:inline-flex">
                Need help?
              </Link>
            )
          ) : (
            <Link
              to="/book"
              className="btn-navy min-h-[44px] whitespace-nowrap px-3.5 py-2 text-[0.9rem] min-[360px]:px-4 sm:px-5 sm:text-[0.95rem]"
            >
              <span className="sm:hidden lg:inline xl:hidden">Appointments</span>
              <span className="hidden sm:inline lg:hidden xl:inline">{BOOKING_LABEL}</span>
            </Link>
          )}
          <button
            type="button"
            className="inline-flex h-11 min-w-[44px] items-center justify-center gap-2 rounded-full border border-white/70 bg-white/80 px-3 text-[0.95rem] font-semibold text-navy shadow-[0_10px_24px_rgba(10,21,45,0.08)] lg:hidden"
            aria-expanded={open}
            aria-controls="mobile-menu"
            onClick={() => setOpen(true)}
          >
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden>
              <path d="M3 6h14M3 10h14M3 14h14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
            </svg>
            <span className="sr-only min-[360px]:not-sr-only">Menu</span>
          </button>
        </div>
      </div>
      <MobileMenu open={open} onClose={() => setOpen(false)} />
    </header>
  )
}
