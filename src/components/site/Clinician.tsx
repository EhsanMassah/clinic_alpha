import React from 'react'
import { CLINIC } from '../../config/clinic'
import { FactText, IS_PREVIEW, PreviewNote, canShow, factValue, isVerified } from '../../config/facts'

const c = CLINIC.clinician

/** Name and role, e.g. "Jane Smith · Pharmacist independent prescriber". */
export function ClinicianLine({ className = '' }: { className?: string }) {
  if (!canShow(c.name)) return null
  return (
    <span className={className}>
      <FactText fact={c.name} />
      {canShow(c.role) && (
        <>
          <span aria-hidden> · </span>
          <FactText fact={c.role} />
        </>
      )}
    </span>
  )
}

/** Link to the public register entry. */
export function RegistrationLink({ className = '' }: { className?: string }) {
  if (!canShow(c.registration)) return null
  return (
    <span className={className}>
      <FactText
        fact={c.registration}
        format={(r) => (
          <a className="text-link" href={r.url} target="_blank" rel="noopener noreferrer">
            Check registration: {r.body} {r.number}
            <span className="sr-only"> (opens the public register in a new tab)</span>
          </a>
        )}
      />
    </span>
  )
}

/**
 * Portrait with a named caption when a licensed photograph exists. Otherwise a polished
 * text-first identity panel. Never a stock or generated person.
 */
export function ClinicianFigure({ priority = false, compact = false }: { priority?: boolean; compact?: boolean }) {
  // No verified name in production: show nothing rather than an anonymous placeholder.
  if (!canShow(c.name)) return null
  const portrait = factValue(c.portrait)
  if (portrait && isVerified(c.portrait)) {
    return (
      <figure className="overflow-hidden glass-card">
        <img
          src={portrait.src}
          alt={portrait.alt}
          width={portrait.width}
          height={portrait.height}
          loading={priority ? 'eager' : 'lazy'}
          fetchPriority={priority ? 'high' : 'auto'}
          className="aspect-[4/5] w-full object-cover"
        />
        <figcaption className="p-4 text-base">
          <ClinicianLine className="font-semibold text-ink" />
        </figcaption>
      </figure>
    )
  }
  return (
    <div className={`rounded-2xl bg-navy text-white ${compact ? 'p-6' : 'p-7 md:p-9'}`}>
      <div className="flex items-center gap-4">
        <span
          aria-hidden
          className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-peach font-display text-2xl text-navy"
        >
          {initials(factValue(c.name))}
        </span>
        <div>
          <p className="text-sm font-semibold text-white/80">Your clinician</p>
          <p className="font-display text-2xl leading-tight">
            <span className="on-navy">
              <FactText fact={c.name} />
            </span>
          </p>
        </div>
      </div>
      <p className="mt-4 text-base text-white/90">
        <FactText fact={c.role} />
      </p>
      {canShow(c.registration) && (
        <p className="on-navy mt-2 text-base [&_a]:text-white [&_a]:decoration-white/50">
          <RegistrationLink />
        </p>
      )}
      {!compact && canShow(c.firstPerson) && (
        <blockquote className="mt-6 border-l-2 border-peach pl-4 font-display text-lg leading-relaxed text-white">
          <FactText fact={c.firstPerson} />
        </blockquote>
      )}
      {IS_PREVIEW && !isVerified(c.portrait) && (
        <p className="mt-6 rounded-lg border border-dashed border-white/50 p-3 text-sm text-white/90">
          Preview only: portrait pending. This text panel is the designed fallback until a real, licensed photograph of the
          clinician is supplied.
        </p>
      )}
    </div>
  )
}

function initials(name: string | null) {
  if (!name) return 'CA'
  return name
    .split(/\s+/)
    .filter((part) => /^[A-Za-z]/.test(part) && !/^(mr|mrs|ms|miss|dr|prof)\.?$/i.test(part))
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')
}

export function ClinicianPending() {
  return <PreviewNote>Clinician details are not yet verified. Production builds are blocked until they are.</PreviewNote>
}
