import React, { useEffect, useRef } from 'react'

/** Page heading that takes focus when it appears, so screen-reader users hear each new step. */
export function StepHeading({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLHeadingElement>(null)
  // Re-focus when the step changes, even if React reuses the same element.
  const label = typeof children === 'string' ? children : null
  useEffect(() => ref.current?.focus(), [label])
  return (
    <h1 ref={ref} tabIndex={-1} className="font-display text-3xl text-navy focus:outline-none">
      {children}
    </h1>
  )
}

export function ErrorBox({ message, correlationId }: { message: string | null; correlationId?: string }) {
  if (!message) return null
  return (
    <div role="alert" className="mt-4 rounded-xl border-2 border-[#A4231A] p-4 text-base">
      <p className="font-semibold text-[#A4231A]">{message}</p>
      {correlationId && <p className="mt-1 text-sm text-ink-muted">Reference for support: {correlationId}</p>}
    </div>
  )
}

export function Field(props: { id: string; label: string; hint?: string; type?: string; value: string; onChange: (v: string) => void; autoComplete?: string; inputMode?: 'numeric' | 'email' | 'text'; maxLength?: number; required?: boolean }) {
  const { id, label, hint, type = 'text', value, onChange, autoComplete, inputMode, maxLength, required } = props
  return (
    <div className="mt-5">
      <label htmlFor={id} className="field-label">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-base text-ink-muted">
          {hint}
        </p>
      )}
      <input
        id={id}
        type={type}
        className="field-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        required={required}
        aria-describedby={hint ? `${id}-hint` : undefined}
      />
    </div>
  )
}

export function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-2xl border border-line bg-white p-6 shadow-sm ${className}`}>{children}</div>
}

export function Logo() {
  return (
    <p className="font-display text-xl text-navy">
      Clinic Alpha <span className="text-base font-normal text-ink-muted">· Staff</span>
    </p>
  )
}

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/London' }).format(new Date(iso)) + ' UK'
