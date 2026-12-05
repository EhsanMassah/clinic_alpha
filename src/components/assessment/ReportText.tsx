import React from 'react'
import { CLINIC } from '../../config/clinic'
import {
  ALCOHOL_OPTIONS,
  type Answers,
  type AssessmentResult,
  BLEEDING_OPTIONS,
  CONDITION_OPTIONS,
  CONTRACEPTION_OPTIONS,
  CYCLE_OPTIONS,
  DISCUSS_OPTIONS,
  DURATION_OPTIONS,
  EXERCISE_OPTIONS,
  FAMILY_OPTIONS,
  HRT_OPTIONS,
  IMPACT_AREAS,
  IMPACT_SCALE,
  MRS_DOMAINS,
  MRS_ITEMS,
  MRS_SCALE,
  OTHER_SYMPTOM_OPTIONS,
  OVARY_OPTIONS,
  SMOKING_OPTIONS,
  TRIED_OPTIONS,
  labelFor,
  labelsFor,
} from '../../data/menopauseAssessment'

const date = (value: Date | string) => {
  const d = typeof value === 'string' ? new Date(`${value}T00:00:00`) : value
  return Number.isNaN(d.getTime()) ? 'Not given' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

const list = (items: string[], empty: string) => (items.length ? items.join('; ') : empty)

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-line py-3 sm:grid-cols-[14rem_1fr] sm:gap-4">
      <dt className="text-ink-muted">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  )
}

/**
 * The report as accessible, responsive text: readable on a phone, by screen readers and at
 * large text sizes. Contains the same information as the printable A4 version.
 */
export default function ReportText({ answers: a, result, completedOn }: { answers: Answers; result: AssessmentResult; completedOn: Date }) {
  const name = [a.firstName, a.lastName].map((s) => s.trim()).filter(Boolean).join(' ')
  const H = 'font-display text-2xl text-navy mt-10 first:mt-0'
  return (
    <article aria-labelledby="report-text-title" className="glass-card p-5 text-[1.0625rem] sm:p-8">
      <h2 id="report-text-title" className="font-display text-[1.75rem] leading-tight text-navy">
        Menopause symptom report
      </h2>
      <p className="mt-1 text-base text-ink-muted">Self-reported summary to support a consultation. Not a diagnosis or medical advice.</p>

      <dl className="mt-5">
        <Row label="Name">{name || 'Not given'}</Row>
        <Row label="Date of birth">
          {date(a.dob)}
          {result.age !== null && ` (${result.age} years)`}
        </Row>
        {(a.heightCm || a.weightKg) && (
          <Row label="Height and weight">
            {[a.heightCm && `${a.heightCm} cm`, a.weightKg && `${a.weightKg} kg`, result.bmi !== null && `BMI ${result.bmi.toFixed(1)}`]
              .filter(Boolean)
              .join(', ')}
          </Row>
        )}
        <Row label="Completed">{date(completedOn)}</Row>
      </dl>

      <h3 className={H + ' mt-10'}>Symptom scores</h3>
      <p className="mt-2 text-base text-ink-muted">Menopause Rating Scale. Each symptom rated 0 (none) to 4 (very severe).</p>
      <p className="mt-3 text-lg">
        Total score <strong>{result.total} out of 44</strong>
        {CLINIC.clinical.showSeverityBands && ` (${result.totalSeverity})`}
      </p>
      {MRS_DOMAINS.map((domain) => {
        const score = result.domains.find((d) => d.id === domain.id)!
        return (
          <table key={domain.id} className="mt-5 w-full text-left">
            <caption className="text-left font-semibold">
              {domain.label}: {score.score} out of {domain.max}
              {CLINIC.clinical.showSeverityBands && ` (${score.severity})`}
            </caption>
            <thead>
              <tr className="border-b-2 border-navy text-base">
                <th scope="col" className="py-2 pr-3 font-semibold">Symptom</th>
                <th scope="col" className="py-2 font-semibold">Rating</th>
              </tr>
            </thead>
            <tbody>
              {MRS_ITEMS.filter((item) => item.domain === domain.id).map((item) => {
                const value = a.mrs[item.id] ?? 0
                return (
                  <tr key={item.id} className="border-b border-line align-top">
                    <th scope="row" className="py-2.5 pr-3 font-medium">
                      {item.label}
                      {a.topConcerns.includes(item.id) && (
                        <span className="ml-2 inline-block rounded-full bg-peach px-2 text-sm font-semibold text-peach-deep">Most bothersome</span>
                      )}
                    </th>
                    <td className="whitespace-nowrap py-2.5">
                      {value} {MRS_SCALE[value]}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )
      })}

      <h3 className={H}>Duration and impact</h3>
      <dl className="mt-3">
        <Row label="Symptoms present for">{labelFor(DURATION_OPTIONS, a.duration) || 'Not given'}</Row>
        {IMPACT_AREAS.map((area) => (
          <Row key={area.id} label={area.label}>
            {a[area.id] === null ? 'Not answered' : IMPACT_SCALE[a[area.id] as number]}
          </Row>
        ))}
        <Row label="Other symptoms">{list(labelsFor(OTHER_SYMPTOM_OPTIONS, a.otherSymptoms), 'None reported')}</Row>
      </dl>

      <h3 className={H}>What I would like to discuss</h3>
      <dl className="mt-3">
        <Row label="Topics">{list(labelsFor(DISCUSS_OPTIONS, a.discuss), 'Nothing specific selected')}</Row>
        <Row label="My questions">{a.questions.trim() || 'None added'}</Row>
      </dl>

      <h3 className={H}>Periods and history</h3>
      <dl className="mt-3">
        <Row label="Period pattern">{labelFor(CYCLE_OPTIONS, a.cycle)}</Row>
        <Row label="Last period">{a.lastPeriod.trim() || 'Not given'}</Row>
        <Row label="Ovaries removed">{labelFor(OVARY_OPTIONS, a.ovaries) || 'Not given'}</Row>
        <Row label="Contraception">{labelFor(CONTRACEPTION_OPTIONS, a.contraception) || 'Not given'}</Row>
        <Row label="Unexpected bleeding">{list(labelsFor(BLEEDING_OPTIONS, a.bleeding), 'None reported')}</Row>
        <Row label="Medical history">{list(labelsFor(CONDITION_OPTIONS, a.conditions), 'None of the listed conditions')}</Row>
        <Row label="Family history">{list(labelsFor(FAMILY_OPTIONS, a.family), 'None of the listed conditions')}</Row>
        <Row label="Smoking">{labelFor(SMOKING_OPTIONS, a.smoking) || 'Not given'}</Row>
        <Row label="Alcohol">{labelFor(ALCOHOL_OPTIONS, a.alcohol) || 'Not given'}</Row>
        <Row label="Exercise">{labelFor(EXERCISE_OPTIONS, a.exercise) || 'Not given'}</Row>
        <Row label="Medication and supplements">{a.medications.trim() || 'None listed'}</Row>
        <Row label="HRT">
          {labelFor(HRT_OPTIONS, a.hrt) || 'Not given'}
          {a.hrtDetail.trim() && ` (${a.hrtDetail.trim()})`}
        </Row>
        <Row label="Already tried">{list(labelsFor(TRIED_OPTIONS, a.tried), 'Nothing yet')}</Row>
      </dl>

      <p className="mt-8 rounded-xl bg-paper p-4 text-base">
        Symptom scores use the Menopause Rating Scale (Heinemann et al., Health Qual Life Outcomes 2003;1:28). All
        information is self-reported and has not been clinically checked. This summary does not contain a diagnosis, a
        menopause stage or treatment recommendations.
      </p>
    </article>
  )
}
