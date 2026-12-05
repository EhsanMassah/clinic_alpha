import { describe, expect, it } from 'vitest'
import { EMPTY_ANSWERS, MRS_ITEMS, assess, sanitizeAnswers } from '../../src/data/menopauseAssessment'
import { validateStep } from '../../src/data/assessmentValidation'
import { fixture, syntheticAnswers } from './helpers'

const TODAY = new Date('2026-12-05T12:00:00Z')

describe('MRS sums (fixtures pending clinician approval)', () => {
  for (const c of fixture('mrs-fixtures.json').cases) {
    it(c.name, () => {
      const result = assess(syntheticAnswers({ mrs: c.mrs }), TODAY)
      expect(result.total).toBe(c.total)
      const byId = Object.fromEntries(result.domains.map((d) => [d.id, d.score]))
      expect(byId).toEqual({ somatic: c.somatic, psychological: c.psychological, urogenital: c.urogenital })
    })
  }
  it('has 11 items with the published domain maxima', () => {
    expect(MRS_ITEMS).toHaveLength(11)
    const result = assess(syntheticAnswers(), TODAY)
    expect(result.domains.map((d) => d.max)).toEqual([16, 16, 12])
  })
})

describe('validateStep', () => {
  it('requires a date of birth for an adult', () => {
    expect(validateStep(0, EMPTY_ANSWERS)).toHaveProperty('q-dob')
    expect(validateStep(0, { ...EMPTY_ANSWERS, dob: '2015-01-01' })['q-dob']).toMatch(/adults aged 18/)
    expect(validateStep(0, { ...EMPTY_ANSWERS, dob: '1975-01-01' })).toEqual({})
  })
  it('points to the first unrated symptom and counts the rest', () => {
    const errors = validateStep(2, { ...EMPTY_ANSWERS, mrs: { hotFlushes: 1 } })
    expect(Object.keys(errors)).toEqual(['mrs-heart'])
    expect(errors['mrs-heart']).toMatch(/10 left/)
  })
  it('accepts a complete synthetic questionnaire at every step', () => {
    const a = syntheticAnswers({ bleeding: ['none'], conditions: ['none'], family: ['none'] })
    for (let step = 0; step < 6; step++) expect(validateStep(step, a), `step ${step}`).toEqual({})
  })
  it('uses error keys that are element ids', () => {
    for (let step = 0; step < 6; step++) {
      for (const key of Object.keys(validateStep(step, EMPTY_ANSWERS))) expect(key).toMatch(/^(q|mrs)-[\w-]+$/)
    }
  })
})

describe('sanitizeAnswers (server-side)', () => {
  it('accepts a complete synthetic questionnaire', () => {
    expect(sanitizeAnswers(syntheticAnswers())).not.toBeNull()
  })
  it('rejects incomplete symptom ratings and out-of-range values', () => {
    expect(sanitizeAnswers({ ...syntheticAnswers(), mrs: { hotFlushes: 2 } })).toBeNull()
    expect(sanitizeAnswers({ ...syntheticAnswers(), mrs: { ...syntheticAnswers().mrs, sleep: 9 } })).toBeNull()
    expect(sanitizeAnswers({ ...syntheticAnswers(), dob: '2020-01-01' })).toBeNull()
    expect(sanitizeAnswers('nope')).toBeNull()
  })
  it('drops unknown option ids and limits free text', () => {
    const clean = sanitizeAnswers({ ...syntheticAnswers(), conditions: ['made-up', '<script>'], questions: 'x'.repeat(5000), injected: true })!
    expect(clean.conditions).toEqual([])
    expect(clean.questions.length).toBe(320)
    expect(clean).not.toHaveProperty('injected')
  })
})
