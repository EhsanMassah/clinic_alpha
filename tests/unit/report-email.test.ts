import { describe, expect, it } from 'vitest'
import { buildReportEmail, reportSubject } from '../../server/reportEmail'
import { assess } from '../../src/data/menopauseAssessment'
import { syntheticAnswers } from './helpers'

const TODAY = new Date('2026-12-05T12:00:00Z')

describe('report email', () => {
  const answers = syntheticAnswers()
  const email = buildReportEmail(answers, assess(answers, TODAY), TODAY)
  const html = typeof email === 'string' ? email : JSON.stringify(email)

  it('uses a discreet subject that names no symptoms', () => {
    expect(reportSubject()).toBe('Your Clinic Alpha summary')
    expect(reportSubject()).not.toMatch(/menopause|symptom|hrt|report/i)
  })
  it('contains no stage label, severity bands or discussion flags while those are off', () => {
    const result = assess(answers, TODAY)
    expect(html).not.toContain(result.stage)
    expect(html).not.toMatch(/Points for discussion/i)
    for (const d of result.domains) expect(html).not.toContain(`${d.severity} range`)
  })
  it('contains no marketing or unsubscribe-list content', () => {
    expect(html).not.toMatch(/newsletter|offer|% off|discount|subscribe to/i)
    expect(html).toMatch(/not been added to any mailing list/i)
  })
  it('points to urgent help', () => {
    expect(html).toMatch(/111/)
    expect(html).toMatch(/999/)
  })
})
