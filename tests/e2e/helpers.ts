import { expect, type APIRequestContext, type Page } from '@playwright/test'

export const PUBLIC_ROUTES = ['/', '/menopause-consultation', '/fees', '/about', '/how-it-works', '/contact', '/articles', '/privacy', '/cookies', '/complaints', '/booking-terms', '/accessibility', '/patient-information']

export async function resetMocks(request: APIRequestContext, controls?: Record<string, string>) {
  await request.post('/__mock/reset')
  if (controls) await request.post('/__mock/control', { data: controls })
}

export async function outbox(request: APIRequestContext) {
  return (await (await request.get('/__mock/outbox')).json()) as Array<Record<string, unknown>>
}

/** Fill the visible questionnaire step with synthetic answers. */
export async function fillStep(page: Page, step: number, opts: { bleeding?: string } = {}) {
  if (step === 0) {
    await page.getByLabel('Date of birth').fill('1976-05-01')
    return
  }
  // Radio groups: scales get a middle rating, other questions their first option.
  const names = await page.locator('input[type=radio]').evaluateAll((els) => [...new Set(els.map((e) => (e as HTMLInputElement).name))])
  for (const name of names) {
    const group = page.locator(`input[type=radio][name="${name}"]`)
    const count = await group.count()
    await group.nth(count === 5 ? 2 : 0).check({ force: true })
  }
  // Required multi-selects: "None of these", except bleeding when a test asks for a specific answer.
  if (step === 1 && opts.bleeding) {
    await page.getByLabel(opts.bleeding, { exact: true }).check({ force: true })
    return
  }
  const nones = page.getByLabel('None of these', { exact: true })
  for (let i = 0; i < (await nones.count()); i++) await nones.nth(i).check({ force: true })
}

export async function completeQuestionnaire(page: Page, opts: { bleeding?: string } = {}) {
  await page.goto('/menopause-assessment')
  await page.getByRole('button', { name: 'Start the questionnaire' }).first().click()
  for (let step = 0; step < 6; step++) {
    await fillStep(page, step, opts)
    await page.getByRole('button', { name: step === 5 ? 'Check my answers' : 'Continue' }).click()
  }
  await expect(page.getByRole('button', { name: 'Create my report' })).toBeVisible()
}
