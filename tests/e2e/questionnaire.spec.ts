import { expect, test } from '@playwright/test'
import { completeQuestionnaire, outbox, resetMocks } from './helpers'

test.beforeEach(async ({ request }) => resetMocks(request))

test('privacy notice and urgent help appear before any question', async ({ page }) => {
  await page.goto('/menopause-assessment')
  await expect(page.getByRole('heading', { name: 'Before you start' })).toBeVisible()
  await expect(page.getByText(/999/).first()).toBeAttached()
  await expect(page.getByText(/111/).first()).toBeAttached()
})

test('validation: error summary links to the first problem', async ({ page }) => {
  await page.goto('/menopause-assessment')
  await page.getByRole('button', { name: 'Start the questionnaire' }).first().click()
  await page.getByRole('button', { name: 'Continue' }).click()
  const summary = page.getByRole('alert').filter({ hasText: 'There is a problem' })
  await expect(summary).toBeVisible()
  await summary.getByRole('link', { name: 'Enter your date of birth.' }).click()
  await expect(page.getByLabel('Date of birth')).toBeFocused()
})

test('complete, review, edit, report, print control and talk-it-through link', async ({ page }) => {
  await completeQuestionnaire(page)
  // Edit from review returns to review
  await page.getByRole('button', { name: /Change/ }).first().click()
  await page.getByRole('button', { name: 'Save and return to check answers' }).click()
  await expect(page.getByRole('button', { name: 'Create my report' })).toBeVisible()
  await page.getByRole('button', { name: 'Create my report' }).click()
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Would you like to talk it through?' })).toBeVisible()
  const talk = page.locator('section', { has: page.getByRole('heading', { name: 'Would you like to talk it through?' }) })
  await expect(talk.getByRole('link', { name: 'Book appointment' })).toHaveAttribute('href', '/book?from=report')
  await expect(talk.getByRole('link', { name: 'What the consultation includes' })).toHaveAttribute('href', '/menopause-consultation')
  // No stage label or severity band on screen
  const text = await page.locator('main').innerText()
  expect(text).not.toMatch(/perimenopause pattern|Postmenopause|Surgical menopause|Moderate range|Severe range/i)
  // Answers never appear in the URL
  expect(page.url()).toMatch(/\/menopause-assessment$/)
  // Print: the print-only layout exists
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.no-print').first()).toBeHidden()
  await page.emulateMedia({ media: 'screen' })
})

test('urgent banner appears for bleeding after 12 months without a period', async ({ page }) => {
  await completeQuestionnaire(page, { bleeding: 'Any bleeding after 12 months or more without a period' })
  await page.getByRole('button', { name: 'Create my report' }).click()
  await expect(page.getByText(/bleeding after 12 months/i).first()).toBeVisible()
})

test('reset asks for confirmation and clears answers', async ({ page }) => {
  await completeQuestionnaire(page)
  await page.getByRole('button', { name: /Start again|Clear my answers|Reset/i }).first().click()
  await page.getByRole('button', { name: 'Yes, clear my answers' }).click()
  await expect(page.getByRole('button', { name: 'Start the questionnaire' }).first()).toBeVisible()
})

test('email is optional, confirmed first, discreet, and failure keeps the report', async ({ page, request }) => {
  await completeQuestionnaire(page)
  await page.getByRole('button', { name: 'Create my report' }).click()
  await page.getByLabel('Email address').fill('testy@example.test')
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.getByText('Send your report to testy@example.test?')).toBeVisible()
  expect(await outbox(request)).toHaveLength(0)
  await page.getByRole('button', { name: 'Yes, send it' }).click()
  await expect(page.getByText('Sent to testy@example.test')).toBeVisible()
  const sent = await outbox(request)
  expect(sent).toHaveLength(1)
  expect(sent[0].subject).toBe('Your Clinic Alpha summary')

  await request.post('/__mock/control', { data: { resend: 'fail' } })
  await page.getByRole('button', { name: 'Send to a different address' }).click()
  await page.getByLabel('Email address').fill('other@example.test')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.getByRole('button', { name: 'Yes, send it' }).click()
  await expect(page.getByRole('alert')).toContainText('could not send')
  await expect(page.getByRole('button', { name: 'Print or save as PDF' })).toBeVisible()
})
