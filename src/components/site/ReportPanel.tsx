import React from 'react'
import { Link } from 'react-router-dom'
import { CLINIC } from '../../config/clinic'
import { FactText, canShow } from '../../config/facts'

/** Illustrative rows. They mirror the real report's symptom table (MRS item ratings, 0–4). */
const SAMPLE_ROWS = [
  ['Hot flushes, sweating', 3, 'Severe'],
  ['Sleep problems', 3, 'Severe'],
  ['Physical and mental exhaustion', 2, 'Moderate'],
  ['Irritability', 1, 'Mild'],
  ['Joint and muscular discomfort', 1, 'Mild'],
] as const

/** Miniature of the real report. Labelled as an illustration; contains no real person’s data. */
export function SampleReport({ className = '' }: { className?: string }) {
  return (
    <figure className={`rounded-xl bg-white p-5 text-ink shadow-soft ${className}`}>
      <figcaption className="mb-3 inline-block rounded-full bg-peach px-3 py-1 text-sm font-semibold text-navy">
        Illustrative sample, not real data
      </figcaption>
      <div className="flex items-end justify-between gap-3 border-b-2 border-navy pb-2">
        <span className="font-display text-lg font-semibold text-navy">Menopause symptom report</span>
        <span className="text-sm text-ink-muted">Page 1 of 2</span>
      </div>
      <p className="mt-3 text-sm text-ink-muted">Menopause Rating Scale: each symptom rated 0 (none) to 4 (very severe)</p>
      <table className="mt-2 w-full text-left text-[0.95rem]">
        <caption className="sr-only">Sample symptom ratings</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Symptom</th>
            <th scope="col">Rating</th>
          </tr>
        </thead>
        <tbody>
          {SAMPLE_ROWS.map(([label, value, word]) => (
            <tr key={label} className="border-b border-line last:border-0">
              <td className="py-2 pr-3 font-medium">{label}</td>
              <td className="whitespace-nowrap py-2 text-right">
                <span className="mr-2 inline-flex gap-0.5 align-middle" aria-hidden>
                  {[0, 1, 2, 3].map((i) => (
                    <span key={i} className={`h-2 w-3.5 rounded-sm ${i < value ? 'bg-navy' : 'bg-line'}`} />
                  ))}
                </span>
                <span className="text-sm">
                  {value} {word}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-sm text-ink-muted">Also includes: periods, history, medicines, what you want to discuss and your questions.</p>
    </figure>
  )
}

/** The navy free-report panel used on the homepage and elsewhere. */
export default function ReportPanel({ headingLevel = 'h2' }: { headingLevel?: 'h2' | 'h3' }) {
  const Heading = headingLevel
  const minutes = CLINIC.assessment.estimatedMinutes
  return (
    <section aria-labelledby="report-panel-title" className="on-navy rounded-3xl bg-navy p-5 text-white min-[360px]:p-6 sm:p-10">
      <div className="grid grid-cols-1 items-center gap-8 md:grid-cols-[1.1fr_0.9fr] md:gap-12 [&>*]:min-w-0">
        <div>
          <p className="text-base font-semibold text-peach">Free · no obligation to book</p>
          <Heading id="report-panel-title" className="mt-3 font-display text-[2rem] leading-tight sm:text-[2.5rem]">
            Get a clearer picture of your symptoms
          </Heading>
          <p className="mt-4 max-w-[52ch] text-lg leading-relaxed text-white/90">
            Answer a few questions and get a summary you can take to your GP or discuss with a Clinic Alpha clinician. It’s
            free, and there’s no obligation to book.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-3">
            <Link to="/menopause-assessment" className="btn-white">
              Start the free questionnaire
            </Link>
            {canShow(minutes) && (
              <span className="text-base text-white/85">
                About <FactText fact={minutes} /> minutes
              </span>
            )}
          </div>
          <p className="mt-4 text-base text-white/80">See it on screen, print it or save it as a PDF. Email is optional.</p>
        </div>
        <SampleReport className="md:rotate-1" />
      </div>
    </section>
  )
}
