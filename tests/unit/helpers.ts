import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { EMPTY_ANSWERS, type Answers } from '../../src/data/menopauseAssessment'

export const fixture = (name: string) => JSON.parse(readFileSync(resolve(__dirname, '../fixtures', name), 'utf8'))

/** Synthetic, complete answers. Never a real patient. */
export function syntheticAnswers(overrides: Partial<Answers> = {}): Answers {
  const { _note, ...answers } = fixture('synthetic-answers.json')
  void _note
  return { ...EMPTY_ANSWERS, ...answers, ...overrides }
}
