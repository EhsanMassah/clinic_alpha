import React from 'react'
import type { Option } from '../../data/menopauseAssessment'

export const inputClass =
  'w-full rounded-xl border border-ink-muted/50 bg-white px-4 py-3 text-base text-ink placeholder:text-ink-muted/70 focus:border-navy focus:outline-none focus:ring-2 focus:ring-navy/30'

/** A question group. Its id is the target of the error summary link. */
export function Question({
  id,
  title,
  hint,
  error,
  children,
}: {
  id: string
  title: string
  hint?: string
  error?: string
  children: React.ReactNode
}) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined
  return (
    <fieldset id={id} tabIndex={-1} className="mt-9 scroll-mt-28 first:mt-0 focus:outline-none" data-invalid={error ? true : undefined} aria-describedby={describedBy}>
      <legend className="text-lg font-semibold text-ink">{title}</legend>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-base text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="mt-2 text-base font-semibold text-[#A4231A]">
          <span className="sr-only">Error: </span>
          {error}
        </p>
      )}
      <div className="mt-3">{children}</div>
    </fieldset>
  )
}

export function ChoiceList({
  name,
  options,
  value,
  onChange,
  multiple = false,
  columns = false,
}: {
  name: string
  options: Option[]
  value: string | string[]
  onChange: (id: string) => void
  multiple?: boolean
  columns?: boolean
}) {
  const selected = (id: string) => (Array.isArray(value) ? value.includes(id) : value === id)
  return (
    <div className={`grid gap-2 ${columns ? 'sm:grid-cols-2' : ''}`}>
      {options.map((option) => (
        <label
          key={option.id}
          className={`flex min-h-[52px] cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 text-base transition-colors focus-within:ring-2 focus-within:ring-navy/40 ${
            selected(option.id) ? 'border-navy bg-sky/60 text-ink' : 'border-line bg-white text-ink hover:border-navy/50'
          }`}
        >
          <input
            type={multiple ? 'checkbox' : 'radio'}
            name={name}
            checked={selected(option.id)}
            onChange={() => onChange(option.id)}
            className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(22,40,75)]"
          />
          <span>{option.label}</span>
        </label>
      ))}
    </div>
  )
}

/** One 0–4 rating. The visible label is the group's accessible name. */
export function ScaleRow({
  id,
  name,
  label,
  description,
  scale,
  value,
  onChange,
  invalid,
}: {
  id: string
  name: string
  label: string
  description?: string
  scale: string[]
  value: number | null | undefined
  onChange: (value: number) => void
  invalid?: boolean
}) {
  return (
    <fieldset
      id={id}
      tabIndex={-1}
      data-invalid={invalid ? true : undefined}
      aria-describedby={description ? `${id}-desc` : undefined}
      className={`scroll-mt-28 rounded-xl border bg-white p-4 focus:outline-none ${invalid ? 'border-2 border-[#A4231A]' : 'border-line'}`}
    >
      <legend className="sr-only">
        {label}
        {invalid ? ' (not answered yet)' : ''}
      </legend>
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_400px] md:items-center md:gap-5">
        <div>
          <p aria-hidden className="text-base font-semibold text-ink">
            {label}
            {invalid && <span className="ml-2 text-sm font-semibold text-[#A4231A]">Not answered</span>}
          </p>
          {description && (
            <p id={`${id}-desc`} className="mt-0.5 text-base text-ink-muted">
              {description}
            </p>
          )}
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {scale.map((text, index) => (
            <label
              key={text}
              className={`flex min-h-[56px] cursor-pointer flex-col items-center justify-center rounded-lg border px-0.5 py-1.5 text-center transition-colors focus-within:ring-2 focus-within:ring-navy/50 ${
                value === index ? 'border-navy bg-navy text-white' : 'border-line bg-paper text-ink hover:border-navy/50'
              }`}
            >
              <input type="radio" name={name} className="sr-only" checked={value === index} onChange={() => onChange(index)} />
              <span className="text-base font-semibold leading-none">{index}</span>
              <span className="mt-1 text-[0.6875rem] leading-tight tracking-tight">{text}</span>
            </label>
          ))}
        </div>
      </div>
    </fieldset>
  )
}

export function TextArea({
  id,
  value,
  onChange,
  limit,
  placeholder,
  label,
}: {
  id: string
  value: string
  onChange: (value: string) => void
  limit: number
  placeholder?: string
  label: string
}) {
  return (
    <div>
      <textarea
        id={id}
        aria-label={label}
        aria-describedby={`${id}-count`}
        rows={3}
        maxLength={limit}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
        className={inputClass}
      />
      <p id={`${id}-count`} className="mt-1 text-right text-sm text-ink-muted">
        {value.length} of {limit} characters
      </p>
    </div>
  )
}
