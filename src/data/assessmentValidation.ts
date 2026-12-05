import { IMPACT_AREAS, MRS_ITEMS, ageFromDob, type Answers } from './menopauseAssessment'

/** Step names, in order. Kept beside the validation so tests and the page agree. */
export const ASSESSMENT_STEPS = ['About you', 'Your periods', 'Your symptoms', 'Impact', 'Health history', 'Treatment and goals']

export type AssessmentErrors = Record<string, string>

/** Validation per step. Each key maps to the element id the error summary links to. */
export function validateStep(step: number, a: Answers): AssessmentErrors {
  const errors: AssessmentErrors = {}
  if (step === 0) {
    const age = ageFromDob(a.dob)
    if (age === null) errors['q-dob'] = 'Enter your date of birth.'
    else if (age < 18 || age > 100) errors['q-dob'] = 'This questionnaire is for adults aged 18 to 100. Check the date of birth.'
  }
  if (step === 1) {
    if (!a.cycle) errors['q-cycle'] = 'Choose the option that best describes your periods.'
    if (!a.ovaries) errors['q-ovaries'] = 'Say whether you have had surgery to remove your ovaries.'
    if (!a.contraception) errors['q-contraception'] = 'Choose the contraception you use, or “None”.'
    if (!a.bleeding.length) errors['q-bleeding'] = 'Tick any bleeding that applies, or “None of these”.'
  }
  if (step === 2) {
    const missing = MRS_ITEMS.filter((item) => a.mrs[item.id] === undefined)
    if (missing.length)
      errors[`mrs-${missing[0].id}`] = `Rate all 11 symptoms (${missing.length} left). Choose 0 if you don’t have a symptom.`
  }
  if (step === 3) {
    if (!a.duration) errors['q-duration'] = 'Choose how long you have had symptoms.'
    if (IMPACT_AREAS.some((area) => a[area.id] === null)) errors['q-impact'] = 'Rate all three areas of life.'
  }
  if (step === 4) {
    if (!a.conditions.length) errors['q-conditions'] = 'Tick any conditions that apply, or “None of these”.'
    if (!a.family.length) errors['q-family'] = 'Tick any family history that applies, or “None of these”.'
    if (!a.smoking) errors['q-smoking'] = 'Say whether you smoke.'
    if (!a.alcohol) errors['q-alcohol'] = 'Choose how much alcohol you drink.'
  }
  if (step === 5) {
    if (!a.hrt) errors['q-hrt'] = 'Say whether you have used HRT.'
  }
  return errors
}

