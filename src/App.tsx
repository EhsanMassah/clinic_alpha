import React, { Suspense, lazy, useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import Home from './pages/Home'
import Header from './components/layout/Header'
import Footer from './components/layout/Footer'
import SkipToContent from './components/SkipToContent'
import LiquidBackground from './components/LiquidBackground'
import ConsentBanner from './components/ConsentBanner'
import { StickyAppointmentBar } from './components/site/Blocks'
import { trackPageView } from './privacy/analytics'

const Consultation = lazy(() => import('./pages/Consultation'))
const Fees = lazy(() => import('./pages/Fees'))
const About = lazy(() => import('./pages/About'))
const HowItWorks = lazy(() => import('./pages/HowItWorks'))
const Contact = lazy(() => import('./pages/Contact'))
const Book = lazy(() => import('./pages/Book'))
const ManageBooking = lazy(() => import('./pages/ManageBooking'))
const Articles = lazy(() => import('./pages/Articles'))
const ArticleDetail = lazy(() => import('./pages/ArticleDetail'))
const MenopauseAssessment = lazy(() => import('./pages/MenopauseAssessment'))
const NotFound = lazy(() => import('./pages/NotFound'))
const AdminApp = lazy(() => import('./admin/AdminApp'))
const Policies = {
  Privacy: lazy(() => import('./pages/Policies').then((m) => ({ default: m.Privacy }))),
  Cookies: lazy(() => import('./pages/Policies').then((m) => ({ default: m.Cookies }))),
  Complaints: lazy(() => import('./pages/Policies').then((m) => ({ default: m.Complaints }))),
  BookingTerms: lazy(() => import('./pages/Policies').then((m) => ({ default: m.BookingTerms }))),
  Accessibility: lazy(() => import('./pages/Policies').then((m) => ({ default: m.Accessibility }))),
  PatientInformation: lazy(() => import('./pages/Policies').then((m) => ({ default: m.PatientInformation }))),
}

/** Scroll to top on navigation (unless going to an anchor) and record allowed page views. */
function RouteEffects() {
  const { pathname, hash } = useLocation()
  useEffect(() => {
    if (!hash) window.scrollTo(0, 0)
    trackPageView(pathname)
  }, [pathname, hash])
  return null
}

export default function App() {
  const { pathname } = useLocation()
  // The staff workspace has its own layout, without the public header, footer or consent banner.
  if (pathname === '/admin' || pathname.startsWith('/admin/'))
    return (
      <Suspense fallback={<div className="p-10" role="status">Loading…</div>}>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
        </Routes>
      </Suspense>
    )
  return (
    <div className="flex min-h-screen flex-col">
      <LiquidBackground />
      <SkipToContent />
      <Header />
      <RouteEffects />
      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        <Suspense fallback={<div className="container-site min-h-[100svh] py-16" role="status">Loading…</div>}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/menopause-consultation" element={<Consultation />} />
            <Route path="/fees" element={<Fees />} />
            <Route path="/about" element={<About />} />
            <Route path="/how-it-works" element={<HowItWorks />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/book" element={<Book />} />
            <Route path="/book/manage" element={<ManageBooking />} />
            <Route path="/menopause-assessment" element={<MenopauseAssessment />} />
            <Route path="/articles" element={<Articles />} />
            <Route path="/articles/:slug" element={<ArticleDetail />} />
            <Route path="/privacy" element={<Policies.Privacy />} />
            <Route path="/cookies" element={<Policies.Cookies />} />
            <Route path="/complaints" element={<Policies.Complaints />} />
            <Route path="/booking-terms" element={<Policies.BookingTerms />} />
            <Route path="/accessibility" element={<Policies.Accessibility />} />
            <Route path="/patient-information" element={<Policies.PatientInformation />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <StickyAppointmentBar />
      <ConsentBanner />
    </div>
  )
}
