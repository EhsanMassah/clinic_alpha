import React from 'react'
import { CLINIC, type Fact } from './clinic'

export type SiteMode = 'preview' | 'production'
export const SITE_MODE: SiteMode = typeof __SITE_MODE__ === 'string' && __SITE_MODE__ === 'production' ? 'production' : 'preview'
export const IS_PREVIEW = SITE_MODE === 'preview'

/** True when the fact may be stated publicly. */
export const isVerified = <T,>(fact: Fact<T>) => fact.status === 'verified' && fact.value !== null

/**
 * The value a page should use, or null when it must not be shown.
 * Production: verified values only. Preview: verified or draft values (rendered with a marker).
 */
export function factValue<T>(fact: Fact<T>, mode: SiteMode = SITE_MODE): T | null {
  if (isVerified(fact)) return fact.value
  if (mode === 'preview' && fact.status === 'draft') return fact.value
  return null
}

/** Whether a section depending on this fact should render at all. */
export const canShow = <T,>(fact: Fact<T>, mode: SiteMode = SITE_MODE) => isVerified(fact) || mode === 'preview'

/** Inline marker shown only in preview builds around draft or missing facts. */
export function PendingMark({ fact, children }: { fact: Fact<unknown>; children?: React.ReactNode }) {
  if (isVerified(fact) || !IS_PREVIEW) return <>{children}</>
  const missing = fact.status === 'missing' || fact.value === null
  return (
    <mark
      className="pending-mark"
      data-status={missing ? 'missing' : 'draft'}
      title={`${missing ? 'Missing' : 'Draft, not verified'}: ${fact.label}. ${fact.ask}`}
    >
      {missing ? `[${fact.label}]` : children}
      <span className="sr-only"> (preview: {missing ? 'missing fact' : 'unverified draft'})</span>
    </mark>
  )
}

/**
 * Renders a fact as text. Verified: plain text. Preview: draft value or a labelled gap, marked.
 * Production and unverified: renders nothing.
 */
export function FactText<T>({ fact, format }: { fact: Fact<T>; format?: (value: T) => React.ReactNode }) {
  const value = factValue(fact)
  if (isVerified(fact)) return <>{format ? format(fact.value as T) : String(fact.value)}</>
  if (!IS_PREVIEW) return null
  return <PendingMark fact={fact as Fact<unknown>}>{value !== null ? (format ? format(value) : String(value)) : null}</PendingMark>
}

/** Block-level preview notice for whole sections awaiting facts or approval. */
export function PreviewNote({ children }: { children: React.ReactNode }) {
  if (!IS_PREVIEW) return null
  return (
    <p className="preview-note" role="note">
      <strong>Preview only.</strong> {children}
    </p>
  )
}

export const gbp = (value: number) => `£${value.toLocaleString('en-GB')}`

// ---------------------------------------------------------------- derived facts

const bookingMode = factValue(CLINIC.booking.mode) ?? 'request'

/** Button label that matches where the appointment action goes. */
export const BOOKING_LABEL = bookingMode === 'direct' ? 'Book appointment' : 'Request an appointment'
export const BOOKING_MODE = bookingMode
export const FOLLOW_UP_LABEL = bookingMode === 'direct' ? 'Book a follow-up' : 'Arrange a follow-up'

export const clinicianName = () => factValue(CLINIC.clinician.name)
export const clinicianRole = () => factValue(CLINIC.clinician.role)

/** Every fact in the config, flattened with its dotted path, for the release check and owner checklist. */
export function allFacts(node: unknown = CLINIC, path: string[] = []): { path: string; fact: Fact<unknown> }[] {
  if (!node || typeof node !== 'object') return []
  if ('status' in node && 'essential' in node && 'label' in node) return [{ path: path.join('.'), fact: node as Fact<unknown> }]
  return Object.entries(node).flatMap(([key, child]) => allFacts(child, [...path, key]))
}
