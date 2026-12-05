import React, { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import type { Answers } from '../../data/menopauseAssessment'
import { isEmail } from '../../booking/request'
import { CLINIC } from '../../config/clinic'
import { FactText } from '../../config/facts'

type Status = 'idle' | 'confirming' | 'sending' | 'sent' | 'error'

const FALLBACK_ERROR = 'We could not send the email. Your report is still on this page: you can print or save it instead, or try again.'

/**
 * Optional: email the report. Nothing is sent until the person confirms the address.
 * The report is never added to a mailing list.
 */
export default function EmailReport({ answers }: { answers: Answers }) {
  const [email, setEmail] = useState('')
  const [status, setStatus] = useState<Status>('idle')
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState('')
  const statusRef = useRef<HTMLDivElement | null>(null)

  function review(event: React.FormEvent) {
    event.preventDefault()
    if (!isEmail(email.trim())) {
      setStatus('error')
      setError('Enter an email address in the format name@example.com.')
      return
    }
    setError('')
    setStatus('confirming')
  }

  async function send() {
    if (status === 'sending') return
    const address = email.trim()
    setStatus('sending')
    try {
      const response = await fetch('/api/send-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: address, consent: true, answers }),
        cache: 'no-store',
      })
      if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw new Error(typeof data?.error === 'string' ? data.error : FALLBACK_ERROR)
      }
      setSentTo(address)
      setStatus('sent')
      requestAnimationFrame(() => statusRef.current?.focus())
    } catch (err) {
      setStatus('error')
      setError(err instanceof Error && err.message && err.message !== 'Failed to fetch' ? err.message : FALLBACK_ERROR)
    }
  }

  return (
    <section id="email-report" aria-labelledby="email-report-title" className="on-navy mx-auto mt-10 max-w-3xl scroll-mt-28 rounded-2xl bg-navy p-6 text-white sm:p-8">
      <h2 id="email-report-title" className="font-display text-2xl">Email the report to yourself (optional)</h2>

      {status === 'sent' ? (
        <div ref={statusRef} tabIndex={-1} role="status" className="mt-4 rounded-xl bg-white/10 p-5 text-[1.0625rem] leading-relaxed">
          <strong className="block text-lg">Sent to {sentTo}</strong>
          Our email provider has accepted it. It usually arrives within a few minutes, with the subject “Your Clinic Alpha
          summary”. If it doesn’t arrive, check your junk folder, or print or save the report from this page.
          <button type="button" onClick={() => { setStatus('idle'); setEmail('') }} className="mt-3 block min-h-[44px] font-semibold underline underline-offset-4">
            Send to a different address
          </button>
        </div>
      ) : (
        <form onSubmit={review} noValidate className="mt-3">
          <ul className="list-disc space-y-1 pl-5 text-base text-white/90">
            <li>Anyone who can open this inbox could read your report. Use a private address, not a shared or work one.</li>
            <li>The subject line is “Your Clinic Alpha summary” and doesn’t mention symptoms.</li>
            <li>
              Your answers go to our server only to build the email; we don’t save them. Our email provider keeps a copy of
              sent messages: <span className="[&_mark]:text-[#5c3b00]"><FactText fact={CLINIC.policies.emailProviderRetention} /></span>.
            </li>
            <li>You won’t be added to any mailing list.</li>
          </ul>
          <label htmlFor="report-email" className="mt-5 block text-base font-semibold">Email address</label>
          <div className="mt-2 flex flex-col gap-3 sm:flex-row">
            <input
              id="report-email"
              type="email"
              autoComplete="email"
              inputMode="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value)
                if (status !== 'idle' && status !== 'sending') setStatus('idle')
              }}
              aria-invalid={status === 'error' && !isEmail(email.trim())}
              aria-describedby={status === 'error' ? 'email-report-error' : undefined}
              className="min-h-[48px] w-full flex-1 rounded-full border border-white/40 bg-white px-5 text-base text-ink placeholder:text-ink-muted focus:outline-none focus:ring-2 focus:ring-peach"
            />
            {status !== 'confirming' && status !== 'sending' && (
              <button type="submit" className="btn-white">Continue</button>
            )}
          </div>

          {(status === 'confirming' || status === 'sending') && (
            <div className="mt-4 rounded-xl bg-white p-4 text-ink" role="group" aria-labelledby="confirm-dest">
              <p id="confirm-dest" className="text-[1.0625rem]">
                Send your report to <strong>{email.trim()}</strong>?
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button type="button" className="btn-navy" onClick={send} disabled={status === 'sending'}>
                  {status === 'sending' ? 'Sending…' : 'Yes, send it'}
                </button>
                <button type="button" className="btn-outline" onClick={() => setStatus('idle')} disabled={status === 'sending'}>
                  Change address
                </button>
              </div>
            </div>
          )}

          {status === 'error' && (
            <p id="email-report-error" role="alert" className="mt-4 rounded-xl bg-white px-4 py-3 text-base font-medium text-[#A4231A]">
              {error}
            </p>
          )}
          <p className="mt-4 text-base text-white/80">
            <Link to="/privacy" className="font-semibold text-white underline underline-offset-4">Privacy notice</Link>
          </p>
        </form>
      )}
    </section>
  )
}
