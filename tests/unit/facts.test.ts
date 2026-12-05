import { describe, expect, it } from 'vitest'
import { CLINIC, type Fact } from '../../src/config/clinic'
import { allFacts, canShow, factValue, isVerified } from '../../src/config/facts'

const make = <T,>(status: Fact<T>['status'], value: T | null): Fact<T> =>
  ({ value, status, essential: true, label: 'Test fact', ask: 'Test', usedIn: [], blocks: [] }) as unknown as Fact<T>

describe('fact gating', () => {
  it('shows verified values everywhere', () => {
    const f = make('verified', 'Value')
    expect(factValue(f, 'production')).toBe('Value')
    expect(factValue(f, 'preview')).toBe('Value')
    expect(canShow(f, 'production')).toBe(true)
  })
  it('shows draft values only in preview', () => {
    const f = make('draft', 'Draft value')
    expect(factValue(f, 'preview')).toBe('Draft value')
    expect(factValue(f, 'production')).toBeNull()
    expect(canShow(f, 'production')).toBe(false)
  })
  it('never shows missing values', () => {
    const f = make('missing', null)
    expect(factValue(f, 'preview')).toBeNull()
    expect(factValue(f, 'production')).toBeNull()
    expect(isVerified(f)).toBe(false)
  })
  it('treats a verified fact with no value as unverified', () => {
    expect(isVerified(make('verified', null))).toBe(false)
  })
})

describe('clinic config', () => {
  const facts = allFacts()
  it('records every fact with a label and an owner question', () => {
    expect(facts.length).toBeGreaterThan(30)
    for (const { path, fact } of facts) {
      expect(fact.label, path).toBeTruthy()
      expect(fact.ask, path).toBeTruthy()
    }
  })
  it('has no verified clinician identity facts (none were supplied by the owner)', () => {
    for (const key of ['name', 'role', 'registration', 'portrait'] as const) {
      expect(isVerified(CLINIC.clinician[key] as Fact<unknown>), key).toBe(false)
    }
  })
  it('has no verified prices (no sample prices may reach the public site)', () => {
    expect(isVerified(CLINIC.appointments.initial.priceGbp)).toBe(false)
    expect(isVerified(CLINIC.appointments.followUp.priceGbp)).toBe(false)
  })
  it('keeps interpretive report outputs and marketing email off', () => {
    expect(CLINIC.clinical.showSeverityBands).toBe(false)
    expect(CLINIC.clinical.showDiscussionPoints).toBe(false)
    expect(CLINIC.clinical.showCycleStage).toBe(false)
    expect(CLINIC.features.marketingEmail).toBe(false)
    expect(CLINIC.features.analyticsId).toBeNull()
  })
})
