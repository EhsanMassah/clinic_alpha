import { describe, expect, it } from 'vitest'
// @ts-expect-error plain ESM script without types
import { BANNED, runReleaseCheck } from '../../scripts/release-check.mjs'

describe('release check', () => {
  it('blocks release while essential facts are unverified', async () => {
    const { problems } = await runReleaseCheck()
    expect(problems.length).toBeGreaterThan(0)
    expect(problems.join('\n')).toMatch(/clinician\.name/)
    expect(problems.join('\n')).toMatch(/appointments\.initial\.priceGbp/)
  })
  it('lists the legacy claims removed from the site', () => {
    expect(BANNED).toEqual(expect.arrayContaining(['black friday', 'dr. sara malik', 'alpha method']))
  })
})
