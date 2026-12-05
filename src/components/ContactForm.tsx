import React, { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { isEmail } from '../booking/request'

type FormState = { name: string; email: string; enquiry: string; message: string }

const ENQUIRY_TYPES = [
  { id: 'appointment-admin', label: 'An existing appointment (times, payment, rescheduling)' },
  { id: 'business', label: 'Business or partnership enquiry' },
  { id: 'press', label: 'Press or media' },
  { id: 'website', label: 'A problem with the website' },
  { id: 'other', label: 'Something else (administrative)' },
]

/** Administrative enquiries only. No marketing sign-up is needed to get a reply. */
export default function ContactForm() {
  const [form, setForm] = useState<FormState>({ name: '', email: '', enquiry: '', message: '' })
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({})
  const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle')
  const summaryRef = useRef<HTMLDivElement | null>(null)
  const doneRef = useRef<HTMLParagraphElement | null>(null)

  function validate() {
    const e: Partial<Record<keyof FormState, string>> = {}
    if (!form.name.trim()) e.name = 'Enter your name.'
    if (!isEmail(form.email.trim())) e.email = 'Enter an email address in the format name@example.com.'
    if (!form.enquiry) e.enquiry = 'Choose what your message is about.'
    if (!form.message.trim()) e.message = 'Enter your message.'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    if (status === 'submitting') return
    if (!validate()) {
      requestAnimationFrame(() => summaryRef.current?.focus())
      return
    }
    setStatus('submitting')
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
        cache: 'no-store',
      })
      if (!response.ok) throw new Error('Request failed')
      setStatus('success')
      requestAnimationFrame(() => doneRef.current?.focus())
    } catch {
      setStatus('error')
    }
  }

  if (status === 'success') {
    return (
      <div role="status" className="glass-card border-2 !border-navy p-6 text-[1.0625rem]">
        <p ref={doneRef} tabIndex={-1} className="font-display text-2xl text-navy">Message sent</p>
        <p className="mt-2">We’ve received your message and will reply to {form.email}.</p>
        <p className="mt-2 text-base text-ink-muted">This does not book an appointment. To ask for one, use <Link to="/book" className="text-link">request an appointment</Link>.</p>
      </div>
    )
  }

  const errorList = Object.entries(errors).filter(([, v]) => v) as [keyof FormState, string][]

  return (
    <form onSubmit={onSubmit} noValidate className="glass-card p-6 sm:p-8">
      <p className="text-[1.0625rem]">
        For administrative questions only. <strong>Please don’t include medical details.</strong>
      </p>
      {errorList.length > 0 && (
        <div ref={summaryRef} tabIndex={-1} role="alert" className="mt-5 rounded-xl border-2 border-[#A4231A] p-4">
          <h3 className="text-lg font-semibold text-[#A4231A]">There is a problem</h3>
          <ul className="mt-2 list-disc pl-5">
            {errorList.map(([field, message]) => (
              <li key={field}><a className="text-link" href={`#contact-${field}`}>{message}</a></li>
            ))}
          </ul>
        </div>
      )}
      {(['name', 'email'] as const).map((field) => (
        <div key={field} className="mt-5">
          <label htmlFor={`contact-${field}`} className="field-label">{field === 'name' ? 'Your name' : 'Email address'}</label>
          <input id={`contact-${field}`} type={field === 'email' ? 'email' : 'text'} autoComplete={field} className="field-input"
            maxLength={field === 'email' ? 254 : 80} value={form[field]} aria-invalid={Boolean(errors[field])}
            aria-describedby={errors[field] ? `contact-${field}-error` : undefined}
            onChange={(e) => setForm((s) => ({ ...s, [field]: e.target.value }))} />
          {errors[field] && <p id={`contact-${field}-error`} className="field-error">{errors[field]}</p>}
        </div>
      ))}
      <div className="mt-5">
        <label htmlFor="contact-enquiry" className="field-label">What is it about?</label>
        <select id="contact-enquiry" className="field-input" value={form.enquiry} aria-invalid={Boolean(errors.enquiry)}
          aria-describedby={errors.enquiry ? 'contact-enquiry-error' : undefined}
          onChange={(e) => setForm((s) => ({ ...s, enquiry: e.target.value }))}>
          <option value="">Choose an option</option>
          {ENQUIRY_TYPES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
        </select>
        {errors.enquiry && <p id="contact-enquiry-error" className="field-error">{errors.enquiry}</p>}
      </div>
      <div className="mt-5">
        <label htmlFor="contact-message" className="field-label">Message</label>
        <p id="contact-message-hint" className="mt-1 text-base text-ink-muted">Please don’t include symptoms or medical details.</p>
        <textarea id="contact-message" rows={5} maxLength={1500} className="field-input" value={form.message}
          aria-invalid={Boolean(errors.message)} aria-describedby={errors.message ? 'contact-message-hint contact-message-error' : 'contact-message-hint'}
          onChange={(e) => setForm((s) => ({ ...s, message: e.target.value }))} />
        {errors.message && <p id="contact-message-error" className="field-error">{errors.message}</p>}
      </div>
      <p className="mt-5 text-base text-ink-muted">
        We use your details only to reply. See the <Link to="/privacy" className="text-link">privacy notice</Link>.
      </p>
      {status === 'error' && (
        <p role="alert" className="mt-4 rounded-xl border-2 border-[#A4231A] p-3 text-base">
          Your message was not sent. Your text is still here: please try again in a moment.
        </p>
      )}
      <button type="submit" className="btn-navy mt-6" disabled={status === 'submitting'}>
        {status === 'submitting' ? 'Sending…' : 'Send message'}
      </button>
    </form>
  )
}
