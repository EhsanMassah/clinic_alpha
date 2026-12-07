import React, { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { routeMeta, usePageMetadata } from '../hooks/usePageMetadata'
import AssessmentReport from '../components/assessment/AssessmentReport'
import ReportText from '../components/assessment/ReportText'
import EmailReport from '../components/assessment/EmailReport'
import { ChoiceList, Question, ScaleRow, TextArea, inputClass } from '../components/assessment/Fields'
import { SampleReport } from '../components/site/ReportPanel'
import { ClinicianLine } from '../components/site/Clinician'
import { OfferLine } from '../components/site/Offer'
import { CLINIC } from '../config/clinic'
import { BOOKING_LABEL, FactText, PreviewNote, canShow, isVerified } from '../config/facts'
import { URGENT_POINTS } from '../content/safety'
import {
  ALCOHOL_OPTIONS,
  Answers,
  BLEEDING_OPTIONS,
  CONDITION_OPTIONS,
  CONTRACEPTION_OPTIONS,
  CYCLE_OPTIONS,
  DEMO_ANSWERS,
  DISCUSS_OPTIONS,
  DURATION_OPTIONS,
  EMPTY_ANSWERS,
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
  TEXT_LIMITS,
  TRIED_OPTIONS,
  assess,
  labelFor,
  labelsFor,
} from '../data/menopauseAssessment'
import { ASSESSMENT_STEPS, type AssessmentErrors, validateStep } from '../data/assessmentValidation'

const STEPS = ASSESSMENT_STEPS

type Errors = AssessmentErrors

/** Toggle an id in a multi-select where "none" is mutually exclusive with everything else. */
function toggle(list: string[], id: string, max?: number): string[] {
  if (id === 'none') return list.includes('none') ? [] : ['none']
  const next = list.filter((x) => x !== 'none')
  if (next.includes(id)) return next.filter((x) => x !== id)
  if (max && next.length >= max) return next
  return [...next, id]
}

const isEmpty = (a: Answers) => JSON.stringify(a) === JSON.stringify(EMPTY_ANSWERS)

type View = 'intro' | 'form' | 'review' | 'report'

export default function MenopauseAssessment() {
  usePageMetadata(routeMeta('/menopause-assessment'))

  // Dev-only: ?demo shows the report with worst-case synthetic answers, ?demo&step=3 opens a form step.
  const params = new URLSearchParams(window.location.search)
  const demo = import.meta.env.DEV && params.has('demo')
  const demoStep = demo && params.has('step') ? Math.min(STEPS.length - 1, Math.max(0, Number(params.get('step')) || 0)) : null
  const [view, setView] = useState<View>(demo ? (demoStep === null ? 'report' : 'form') : 'intro')
  const [step, setStep] = useState(demoStep ?? 0)
  const [answers, setAnswers] = useState<Answers>(demo ? DEMO_ANSWERS : EMPTY_ANSWERS)
  const [errors, setErrors] = useState<Errors>({})
  const [completedOn, setCompletedOn] = useState(() => new Date())
  const [fromReview, setFromReview] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const headingRef = useRef<HTMLHeadingElement | null>(null)
  const summaryRef = useRef<HTMLDivElement | null>(null)

  const set = <K extends keyof Answers>(key: K, value: Answers[K]) => {
    setAnswers((prev) => ({ ...prev, [key]: value }))
    if (Object.keys(errors).length) setErrors({})
  }

  const result = useMemo(() => assess(answers, completedOn), [answers, completedOn])

  // Move focus to the new heading whenever the step or view changes.
  const firstRender = useRef(true)
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false
      return
    }
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [step, view])

  // Answers live only in memory. Warn before an accidental reload or close loses them.
  useEffect(() => {
    if (view === 'intro' || isEmpty(answers)) return
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [view, answers])

  const next = () => {
    const found = validateStep(step, answers)
    setErrors(found)
    if (Object.keys(found).length) {
      requestAnimationFrame(() => summaryRef.current?.focus())
      return
    }
    if (fromReview) {
      setFromReview(false)
      setView('review')
    } else if (step < STEPS.length - 1) setStep(step + 1)
    else setView('review')
  }

  const back = () => {
    setErrors({})
    if (fromReview) {
      setFromReview(false)
      setView('review')
    } else if (step === 0) setView('intro')
    else setStep(step - 1)
  }

  const reset = () => {
    setAnswers(EMPTY_ANSWERS)
    setErrors({})
    setStep(0)
    setFromReview(false)
    setConfirmReset(false)
    setView('intro')
  }

  const editStep = (index: number) => {
    setStep(index)
    setFromReview(true)
    setView('form')
  }

  const ResetControl = () =>
    confirmReset ? (
      <div role="alertdialog" aria-labelledby="reset-q" className="rounded-xl border border-line bg-white p-4">
        <p id="reset-q" className="font-semibold">Clear all your answers and start again?</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <button type="button" className="btn-navy" onClick={reset}>Yes, clear my answers</button>
          <button type="button" className="btn-outline" onClick={() => setConfirmReset(false)}>No, keep them</button>
        </div>
      </div>
    ) : (
      <button type="button" onClick={() => setConfirmReset(true)} className="inline-flex min-h-[44px] items-center text-base font-semibold text-ink-muted underline underline-offset-4">
        Clear answers and start again
      </button>
    )

  const ratedSymptoms = MRS_ITEMS.filter((item) => (answers.mrs[item.id] ?? 0) > 0)
  const showUrgentBleeding = answers.bleeding.includes('pmb')
  const showMoodSupport = (answers.mrs.mood ?? 0) >= 3
  const errorEntries = Object.entries(errors)

  // ------------------------------------------------------------ report
  if (view === 'report') {
    return (
      <div className="container-site py-8 sm:py-12">
        <div className="no-print mx-auto max-w-3xl">
          <p className="eyebrow">Your report is ready</p>
          <h1 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-[2.15rem] leading-tight text-navy focus:outline-none sm:text-[2.6rem]">
            Your menopause symptom report
          </h1>
          <p className="mt-3 text-lg">
            Print it, save it as a PDF or show it on your phone at your appointment. Your answers are not saved: they
            disappear when you close or refresh this page.
          </p>

          {(showUrgentBleeding || showMoodSupport) && (
            <div className="mt-5 space-y-3">
              {showUrgentBleeding && (
                <div role="note" className="rounded-xl border-2 border-[#b7791f] bg-[#fff8e6] p-4 text-[1.0625rem] text-[#3d2700]">
                  <strong>Please book a GP appointment soon.</strong> You told us you have had bleeding after 12 months or
                  more without a period. This should always be checked promptly. If bleeding is very heavy and will not
                  stop, call 999.
                </div>
              )}
              {showMoodSupport && (
                <div role="note" className="rounded-xl border-2 border-navy/40 bg-sky/60 p-4 text-[1.0625rem]">
                  <strong>You rated low mood as severe.</strong> Please mention this to your GP. If you ever feel unable to
                  keep yourself safe, call 999, or call NHS 111 and choose the mental health option. Samaritans are free on
                  116 123, any time.
                </div>
              )}
              <PreviewNote>Urgent wording pending clinician approval.</PreviewNote>
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button type="button" className="btn-navy" onClick={() => window.print()}>
              Print or save as PDF
            </button>
            <a href="#email-report" className="btn-outline">Email it to me</a>
            <button type="button" className="btn-outline" onClick={() => setView('review')}>
              Change my answers
            </button>
          </div>
          <p className="mt-4 text-base">
            Optional: <a href="#talk-title" className="text-link">go through this report with a clinician</a> in a private
            consultation.
          </p>
          <div className="mt-4">
            <ResetControl />
          </div>
        </div>

        <div className="no-print mx-auto mt-8 max-w-3xl">
          <ReportText answers={answers} result={result} completedOn={completedOn} />
          <details className="mt-6 glass-card p-5">
            <summary className="min-h-[44px] cursor-pointer text-lg font-semibold">Show the printable A4 layout</summary>
            <div className="mt-4">
              <AssessmentReport answers={answers} result={result} completedOn={completedOn} />
            </div>
          </details>
        </div>

        {/* Printed copy: the only thing on the page when printing. */}
        <div className="hidden print:block">
          <AssessmentReport answers={answers} result={result} completedOn={completedOn} />
        </div>

        <div className="no-print">
          <EmailReport answers={answers} />

          <ConsultationOffer />
        </div>
      </div>
    )
  }

  // ------------------------------------------------------------ intro
  if (view === 'intro') {
    const minutes = CLINIC.assessment.estimatedMinutes
    return (
      <div className="container-site py-8 sm:py-12">
        <div className="grid items-start gap-10 lg:grid-cols-[1.1fr_0.9fr] lg:gap-14">
          <div>
            <p className="eyebrow">Free · no booking needed</p>
            <h1 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-[2.2rem] leading-[1.08] text-navy focus:outline-none sm:text-[2.75rem] lg:text-[3.2rem]">
              Get your free menopause symptom report
            </h1>
            <ul className="mt-5 space-y-2 text-lg">
              {canShow(minutes) && (
                <li>
                  <strong>Time:</strong> about <FactText fact={minutes} /> minutes, 6 short steps
                </li>
              )}
              <li>
                <strong>You get:</strong> your symptom scores, periods and history, and the questions you want to ask
              </li>
              <li>
                <strong>Delivery:</strong> on screen straight away, to print or save as a PDF. Email is optional.
              </li>
              <li>
                <strong>Afterwards:</strong> take it to your GP, or, if you’d like, book an optional private consultation to
                go through it with a clinician.
              </li>
            </ul>
            <p className="mt-5 rounded-xl border border-line bg-white p-4 text-base">
              Your answers stay in this browser and are not saved. Nothing is sent to us unless you choose to email the
              report. <a href="#before-you-start" className="text-link">How your information is handled</a>
            </p>
            <button type="button" onClick={() => setView('form')} className="btn-navy mt-6 w-full sm:w-auto">
              Start the questionnaire
            </button>
          </div>
          <SampleReport />
        </div>

        <section id="before-you-start" aria-labelledby="before-title" className="mt-14 grid scroll-mt-28 gap-10 lg:grid-cols-2">
          <div>
            <h2 id="before-title" className="font-display text-[1.85rem] text-navy">Before you start</h2>
            <dl className="mt-5 space-y-5 text-[1.0625rem]">
              <div>
                <dt className="font-semibold">What we ask, and why</dt>
                <dd className="mt-1">
                  Your date of birth, periods, 11 symptom ratings from the Menopause Rating Scale, how symptoms affect you,
                  your health history and what you’d like to discuss. Name, height and weight are optional. These are the
                  things a clinician usually asks about, so your appointment can start from what matters to you.
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Where your answers go</dt>
                <dd className="mt-1">
                  They stay in this browser tab. They are not stored on your device or sent anywhere while you answer,
                  view, print or save the report. If you choose to email it, your answers go to our server to build the
                  email and are delivered by our email provider (Resend), which keeps a copy of sent messages:{' '}
                  <FactText fact={CLINIC.policies.emailProviderRetention} />. We do not save your answers in a database.
                </dd>
              </div>
              <div>
                <dt className="font-semibold">Who sees them</dt>
                <dd className="mt-1">
                  Only you, and whoever you share the report with. No clinician reviews reports, and they are not used for
                  advertising.
                </dd>
              </div>
              <div>
                <dt className="font-semibold">What the report is, and isn’t</dt>
                <dd className="mt-1">
                  A summary of what you tell us, with validated symptom scores. It does not diagnose menopause, tell you
                  what stage you are at or recommend treatment, and it does not replace an assessment by a clinician.
                </dd>
              </div>
            </dl>
            <p className="mt-5 text-base">
              <Link to="/privacy" className="text-link">Full privacy notice</Link>
            </p>
            {!isVerified(CLINIC.clinical.questionnaireApproved) && (
              <PreviewNote>Questionnaire, scoring fixtures and this notice await clinician and privacy review.</PreviewNote>
            )}
          </div>
          <div className="self-start rounded-3xl border-2 border-[#b7791f]/50 bg-white/90 p-6 backdrop-blur">
            <h2 className="font-display text-2xl text-navy">If you need help now</h2>
            <ul className="mt-3 list-disc space-y-2 pl-5 text-[1.0625rem]">
              {URGENT_POINTS.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
            <p className="mt-3 text-base text-ink-muted">This questionnaire is not monitored and cannot get you help.</p>
          </div>
        </section>

        <div className="mt-10">
          <button type="button" onClick={() => setView('form')} className="btn-navy w-full sm:w-auto">
            Start the questionnaire
          </button>
        </div>
      </div>
    )
  }

  // ------------------------------------------------------------ review
  if (view === 'review') {
    const sections: { step: number; rows: [string, string][] }[] = [
      { step: 0, rows: [['Name', [answers.firstName, answers.lastName].filter(Boolean).join(' ') || 'Not given'], ['Date of birth', answers.dob || 'Not given'], ['Height and weight', [answers.heightCm && `${answers.heightCm} cm`, answers.weightKg && `${answers.weightKg} kg`].filter(Boolean).join(', ') || 'Not given']] },
      { step: 1, rows: [['Periods', labelFor(CYCLE_OPTIONS, answers.cycle, true)], ['Last period', answers.lastPeriod || 'Not given'], ['Ovaries removed', labelFor(OVARY_OPTIONS, answers.ovaries)], ['Contraception', labelFor(CONTRACEPTION_OPTIONS, answers.contraception)], ['Bleeding', labelsFor(BLEEDING_OPTIONS, answers.bleeding, true).join('; ') || 'None of these']] },
      { step: 2, rows: MRS_ITEMS.map((item) => [item.label, `${answers.mrs[item.id] ?? '–'} ${MRS_SCALE[answers.mrs[item.id] ?? -1] ?? ''}`] as [string, string]) },
      { step: 3, rows: [['Duration', labelFor(DURATION_OPTIONS, answers.duration)], ...IMPACT_AREAS.map((area) => [area.label, answers[area.id] === null ? 'Not answered' : IMPACT_SCALE[answers[area.id] as number]] as [string, string]), ['Other symptoms', labelsFor(OTHER_SYMPTOM_OPTIONS, answers.otherSymptoms, true).join('; ') || 'None']] },
      { step: 4, rows: [['Conditions', labelsFor(CONDITION_OPTIONS, answers.conditions, true).join('; ') || 'None of these'], ['Family history', labelsFor(FAMILY_OPTIONS, answers.family, true).join('; ') || 'None of these'], ['Smoking', labelFor(SMOKING_OPTIONS, answers.smoking)], ['Alcohol', labelFor(ALCOHOL_OPTIONS, answers.alcohol, true)], ['Exercise', labelFor(EXERCISE_OPTIONS, answers.exercise) || 'Not given'], ['Medication', answers.medications || 'None listed']] },
      { step: 5, rows: [['HRT', labelFor(HRT_OPTIONS, answers.hrt)], ['Tried', labelsFor(TRIED_OPTIONS, answers.tried, true).join('; ') || 'Nothing selected'], ['To discuss', labelsFor(DISCUSS_OPTIONS, answers.discuss, true).join('; ') || 'Nothing selected'], ['Questions', answers.questions || 'None']] },
    ]
    return (
      <div className="container-site py-8 sm:py-12">
        <div className="mx-auto max-w-3xl">
          <p className="eyebrow">Last step</p>
          <h1 ref={headingRef} tabIndex={-1} className="mt-2 font-display text-[2.15rem] text-navy focus:outline-none sm:text-[2.6rem]">
            Check your answers
          </h1>
          <p className="mt-3 text-lg">Change anything that isn’t right, then create your report.</p>
          {sections.map((section) => (
            <section key={section.step} aria-labelledby={`review-${section.step}`} className="mt-8 glass-card p-5 sm:p-6">
              <div className="flex items-center justify-between gap-4">
                <h2 id={`review-${section.step}`} className="font-display text-xl text-navy">{STEPS[section.step]}</h2>
                <button type="button" onClick={() => editStep(section.step)} className="inline-flex min-h-[44px] items-center font-semibold text-navy underline underline-offset-4">
                  Change<span className="sr-only"> {STEPS[section.step]}</span>
                </button>
              </div>
              <dl className="mt-3">
                {section.rows.map(([label, value]) => (
                  <div key={label} className="grid gap-1 border-b border-line py-2.5 last:border-0 sm:grid-cols-[13rem_1fr] sm:gap-4">
                    <dt className="text-ink-muted">{label}</dt>
                    <dd className="font-medium">{value}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
          <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center">
            <button
              type="button"
              className="btn-navy"
              onClick={() => {
                setCompletedOn(new Date())
                setView('report')
              }}
            >
              Create my report
            </button>
            <ResetControl />
          </div>
        </div>
      </div>
    )
  }

  // ------------------------------------------------------------ form
  return (
    <div className="container-site py-8 sm:py-12">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6">
          <div className="flex items-baseline justify-between gap-4">
            <p className="text-base font-semibold text-navy">
              Step {step + 1} of {STEPS.length}
            </p>
            <p className="text-sm text-ink-muted">Answers stay in this browser tab</p>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-line" aria-hidden>
            <div className="h-full rounded-full bg-navy transition-all duration-300" style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
          </div>
        </div>

        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            next()
          }}
          className="glass-card p-5 sm:p-8"
        >
          <h1 ref={headingRef} tabIndex={-1} className="font-display text-[2rem] text-navy focus:outline-none">
            {STEPS[step]}
          </h1>

          {errorEntries.length > 0 && (
            <div ref={summaryRef} tabIndex={-1} role="alert" aria-labelledby="error-summary-title" className="mt-5 rounded-xl border-2 border-[#A4231A] p-4 focus:outline-none focus:ring-4 focus:ring-[#A4231A]/30">
              <h2 id="error-summary-title" className="text-lg font-semibold text-[#A4231A]">There is a problem</h2>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {errorEntries.map(([target, message]) => (
                  <li key={target}>
                    <a
                      href={`#${target}`}
                      className="text-link"
                      onClick={(event) => {
                        event.preventDefault()
                        const el = document.getElementById(target)
                        el?.scrollIntoView({ block: 'center' })
                        el?.focus({ preventScroll: true })
                      }}
                    >
                      {message}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6">
            {step === 0 && (
              <>
                <p className="text-[1.0625rem]">Your name and date of birth appear at the top of the report so your GP can match it to your record.</p>
                <div className="mt-6 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="q-first" className="field-label">First name <span className="font-normal text-ink-muted">(optional)</span></label>
                    <input id="q-first" type="text" autoComplete="given-name" maxLength={30} value={answers.firstName} onChange={(e) => set('firstName', e.target.value)} className={`${inputClass} mt-2`} />
                  </div>
                  <div>
                    <label htmlFor="q-last" className="field-label">Last name <span className="font-normal text-ink-muted">(optional)</span></label>
                    <input id="q-last" type="text" autoComplete="family-name" maxLength={30} value={answers.lastName} onChange={(e) => set('lastName', e.target.value)} className={`${inputClass} mt-2`} />
                  </div>
                </div>
                <div className="mt-5" data-invalid={errors['q-dob'] ? true : undefined}>
                  <label htmlFor="q-dob" className="field-label">Date of birth</label>
                  {errors['q-dob'] && (
                    <p id="q-dob-error" className="mt-1 text-base font-semibold text-[#A4231A]"><span className="sr-only">Error: </span>{errors['q-dob']}</p>
                  )}
                  <input
                    id="q-dob"
                    type="date"
                    autoComplete="bday"
                    required
                    value={answers.dob}
                    onChange={(e) => set('dob', e.target.value)}
                    aria-invalid={Boolean(errors['q-dob'])}
                    aria-describedby={errors['q-dob'] ? 'q-dob-error' : undefined}
                    className={`${inputClass} mt-2 sm:max-w-xs`}
                  />
                </div>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label htmlFor="q-height" className="field-label">Height in cm <span className="font-normal text-ink-muted">(optional)</span></label>
                    <input id="q-height" type="number" inputMode="decimal" min={100} max={230} value={answers.heightCm} onChange={(e) => set('heightCm', e.target.value)} className={`${inputClass} mt-2`} />
                  </div>
                  <div>
                    <label htmlFor="q-weight" className="field-label">Weight in kg <span className="font-normal text-ink-muted">(optional)</span></label>
                    <input id="q-weight" type="number" inputMode="decimal" min={25} max={300} value={answers.weightKg} onChange={(e) => set('weightKg', e.target.value)} className={`${inputClass} mt-2`} />
                  </div>
                </div>
                <p className="mt-2 text-base text-ink-muted">Height and weight can help your clinician discuss options. Leave them blank if you prefer.</p>
              </>
            )}

            {step === 1 && (
              <>
                <Question id="q-cycle" title="Which best describes your periods at the moment?" error={errors['q-cycle']}>
                  <ChoiceList name="cycle" options={CYCLE_OPTIONS} value={answers.cycle} onChange={(id) => set('cycle', id)} />
                </Question>
                <div className="mt-9">
                  <label htmlFor="q-lastperiod" className="text-lg font-semibold text-ink">Roughly when was your last period?</label>
                  <p id="q-lastperiod-hint" className="mt-1 text-base text-ink-muted">Optional. A month and year is fine.</p>
                  <input id="q-lastperiod" type="text" aria-describedby="q-lastperiod-hint" maxLength={TEXT_LIMITS.lastPeriod} placeholder="For example, March 2026" value={answers.lastPeriod} onChange={(e) => set('lastPeriod', e.target.value)} className={`${inputClass} mt-3 sm:max-w-xs`} />
                </div>
                <Question id="q-ovaries" title="Have you had surgery to remove your ovaries?" error={errors['q-ovaries']}>
                  <ChoiceList name="ovaries" columns options={OVARY_OPTIONS} value={answers.ovaries} onChange={(id) => set('ovaries', id)} />
                </Question>
                <Question id="q-contraception" title="What contraception are you using, if any?" error={errors['q-contraception']}>
                  <ChoiceList name="contraception" columns options={CONTRACEPTION_OPTIONS} value={answers.contraception} onChange={(id) => set('contraception', id)} />
                </Question>
                <Question id="q-bleeding" title="In the last 6 months, have you had any of these?" hint="Tick all that apply." error={errors['q-bleeding']}>
                  <ChoiceList multiple name="bleeding" options={BLEEDING_OPTIONS} value={answers.bleeding} onChange={(id) => set('bleeding', toggle(answers.bleeding, id))} />
                </Question>
              </>
            )}

            {step === 2 && (
              <>
                <p className="text-[1.0625rem]">
                  How much does each of these affect you <strong>at the moment</strong>? Choose 0 if you don’t have a
                  symptom. These 11 questions are the Menopause Rating Scale.
                </p>
                {MRS_DOMAINS.map((domain) => (
                  <div key={domain.id} className="mt-8">
                    <h2 className="text-lg font-semibold text-navy">{domain.label.split(' (')[0]}</h2>
                    <div className="mt-3 space-y-3">
                      {MRS_ITEMS.filter((item) => item.domain === domain.id).map((item) => (
                        <ScaleRow
                          key={item.id}
                          id={`mrs-${item.id}`}
                          name={`mrs-${item.id}`}
                          label={item.label}
                          description={item.description}
                          scale={MRS_SCALE}
                          value={answers.mrs[item.id]}
                          invalid={errorEntries.length > 0 && answers.mrs[item.id] === undefined}
                          onChange={(value) => {
                            const mrs = { ...answers.mrs, [item.id]: value }
                            setAnswers((prev) => ({ ...prev, mrs, topConcerns: prev.topConcerns.filter((id) => (mrs[id] ?? 0) > 0) }))
                          }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </>
            )}

            {step === 3 && (
              <>
                {ratedSymptoms.length > 0 && (
                  <Question id="q-top" title="Which symptoms bother you most?" hint="Optional. Choose up to three. They will be highlighted on your report.">
                    <ChoiceList multiple columns name="topConcerns" options={ratedSymptoms.map((item) => ({ id: item.id, label: item.label }))} value={answers.topConcerns} onChange={(id) => set('topConcerns', toggle(answers.topConcerns, id, 3))} />
                  </Question>
                )}
                <Question id="q-duration" title="How long have you had these symptoms?" error={errors['q-duration']}>
                  <ChoiceList name="duration" columns options={DURATION_OPTIONS} value={answers.duration} onChange={(id) => set('duration', id)} />
                </Question>
                <Question id="q-impact" title="How much do your symptoms affect…" error={errors['q-impact']}>
                  <div className="space-y-3">
                    {IMPACT_AREAS.map((area) => (
                      <ScaleRow key={area.id} id={`impact-${area.id}`} name={area.id} label={area.label} scale={IMPACT_SCALE} value={answers[area.id]} invalid={Boolean(errors['q-impact']) && answers[area.id] === null} onChange={(value) => set(area.id, value)} />
                    ))}
                  </div>
                </Question>
                <Question id="q-other" title="Have you noticed any of these as well?" hint="Optional. Tick all that apply.">
                  <ChoiceList multiple columns name="otherSymptoms" options={OTHER_SYMPTOM_OPTIONS} value={answers.otherSymptoms} onChange={(id) => set('otherSymptoms', toggle(answers.otherSymptoms, id))} />
                </Question>
              </>
            )}

            {step === 4 && (
              <>
                <p className="text-[1.0625rem]">These help a clinician understand which options may suit you. Having one of them does not rule treatment out.</p>
                <Question id="q-conditions" title="Have you ever had any of these?" hint="Tick all that apply." error={errors['q-conditions']}>
                  <ChoiceList multiple columns name="conditions" options={CONDITION_OPTIONS} value={answers.conditions} onChange={(id) => set('conditions', toggle(answers.conditions, id))} />
                </Question>
                <Question id="q-family" title="Family history" hint="A close relative is a parent, sister, brother or child. Tick all that apply." error={errors['q-family']}>
                  <ChoiceList multiple name="family" options={FAMILY_OPTIONS} value={answers.family} onChange={(id) => set('family', toggle(answers.family, id))} />
                </Question>
                <Question id="q-smoking" title="Do you smoke?" error={errors['q-smoking']}>
                  <ChoiceList name="smoking" columns options={SMOKING_OPTIONS} value={answers.smoking} onChange={(id) => set('smoking', id)} />
                </Question>
                <Question id="q-alcohol" title="How much alcohol do you drink?" hint="A small glass of wine is about 1.5 units; a pint of beer is 2 to 3." error={errors['q-alcohol']}>
                  <ChoiceList name="alcohol" columns options={ALCOHOL_OPTIONS} value={answers.alcohol} onChange={(id) => set('alcohol', id)} />
                </Question>
                <Question id="q-exercise" title="How often do you exercise for 30 minutes or more?" hint="Optional.">
                  <ChoiceList name="exercise" columns options={EXERCISE_OPTIONS} value={answers.exercise} onChange={(id) => set('exercise', id)} />
                </Question>
                <Question id="q-meds" title="Current medication and supplements" hint="Optional. Include anything you take regularly, with doses if you know them.">
                  <TextArea id="q-meds-text" label="Current medication and supplements" limit={TEXT_LIMITS.medications} value={answers.medications} onChange={(value) => set('medications', value)} placeholder="For example, levothyroxine 50mcg daily, vitamin D" />
                </Question>
              </>
            )}

            {step === 5 && (
              <>
                <Question id="q-hrt" title="Have you used HRT?" error={errors['q-hrt']}>
                  <ChoiceList name="hrt" options={HRT_OPTIONS} value={answers.hrt} onChange={(id) => set('hrt', id)} />
                </Question>
                {(answers.hrt === 'current' || answers.hrt === 'previous') && (
                  <Question id="q-hrtdetail" title={answers.hrt === 'current' ? 'What are you taking, and since when?' : 'What did you take, and why did you stop?'} hint="Optional.">
                    <TextArea id="q-hrtdetail-text" label="HRT details" limit={TEXT_LIMITS.hrtDetail} value={answers.hrtDetail} onChange={(value) => set('hrtDetail', value)} />
                  </Question>
                )}
                <Question id="q-tried" title="What have you already tried for your symptoms?" hint="Optional. Tick all that apply.">
                  <ChoiceList multiple name="tried" options={TRIED_OPTIONS} value={answers.tried} onChange={(id) => set('tried', toggle(answers.tried, id))} />
                </Question>
                <Question id="q-discuss" title="What would you like to talk about at your appointment?" hint="Optional. Tick all that apply. These appear on the first page of your report.">
                  <ChoiceList multiple columns name="discuss" options={DISCUSS_OPTIONS} value={answers.discuss} onChange={(id) => set('discuss', toggle(answers.discuss, id))} />
                </Question>
                <Question id="q-questions" title="Any questions you want to remember to ask?" hint="Optional.">
                  <TextArea id="q-questions-text" label="Questions to ask" limit={TEXT_LIMITS.questions} value={answers.questions} onChange={(value) => set('questions', value)} />
                </Question>
              </>
            )}
          </div>

          <div className="mt-10 flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
            <button type="button" onClick={back} className="btn-outline">
              {fromReview ? 'Back to check your answers' : 'Back'}
            </button>
            <button type="submit" className="btn-navy">
              {fromReview ? 'Save and return to check answers' : step === STEPS.length - 1 ? 'Check my answers' : 'Continue'}
            </button>
          </div>
        </form>
        <div className="mt-6">
          <ResetControl />
        </div>
      </div>
    </div>
  )
}

/**
 * Optional next step after the report: a private consultation to go through it. Booking is never
 * required, and nothing from the questionnaire is passed to the booking system.
 */
function ConsultationOffer() {
  return (
    <section aria-labelledby="talk-title" className="mx-auto mt-10 max-w-3xl scroll-mt-28 sheen-panel p-6 sm:p-8">
      <p className="eyebrow">Optional</p>
      <h2 id="talk-title" className="mt-2 font-display text-2xl text-navy sm:text-[1.85rem]">Would you like to talk it through?</h2>
      <p className="mt-2 text-[1.0625rem]">
        You can take this report to your GP. If you’d prefer a private appointment, you can go through it with{' '}
        {canShow(CLINIC.clinician.name) ? <ClinicianLine /> : 'a clinician'} at Clinic Alpha, who can look at your answers
        with you and agree next steps.
      </p>
      <p className="mt-3 text-[1.0625rem] font-semibold">
        <OfferLine label="First consultation" />
      </p>
      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
        <Link to="/book?from=report" className="btn-navy">
          {BOOKING_LABEL}
        </Link>
        <Link to="/menopause-consultation" className="text-link inline-flex min-h-[44px] items-center">
          What the consultation includes
        </Link>
      </div>
      <p className="mt-4 text-base text-ink-muted">
        Your answers are not sent to the clinic or the booking system. To share the report, print it, save it as a PDF or email
        it to yourself and bring it to your appointment.
      </p>
    </section>
  )
}
