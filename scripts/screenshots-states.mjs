/**
 * Screenshots of interactive states (synthetic data only) against scripts/local-server.mjs.
 *   node scripts/screenshots-states.mjs <baseUrl> <outDir>
 */
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const [, , base = 'http://127.0.0.1:4300', outDir = 'docs/launch/screenshots/after/states'] = process.argv
const out = resolve(outDir)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })
const control = (data) => fetch(`${base}/__mock/control`, { method: 'POST', body: JSON.stringify(data) })
const reset = () => fetch(`${base}/__mock/reset`, { method: 'POST' })

async function fillStep(page, step) {
  if (step === 0) return page.getByLabel('Date of birth').fill('1976-05-01')
  const names = await page.locator('input[type=radio]').evaluateAll((els) => [...new Set(els.map((e) => e.name))])
  for (const name of names) {
    const group = page.locator(`input[type=radio][name="${name}"]`)
    await group.nth((await group.count()) === 5 ? 2 : 0).check({ force: true })
  }
  const nones = page.getByLabel('None of these', { exact: true })
  for (let i = 0; i < (await nones.count()); i++) await nones.nth(i).check({ force: true })
}

for (const vp of [{ name: '390', width: 390, height: 844 }, { name: '1440', width: 1440, height: 900 }]) {
  const ctx = await browser.newContext({ viewport: vp, reducedMotion: 'reduce' })
  const page = await ctx.newPage()
  const shot = (name, full = false) => page.screenshot({ path: `${out}/${name}-${vp.name}.jpg`, type: 'jpeg', quality: 82, fullPage: full })

  // Booking
  for (const [state, setup, email] of [
    ['book-sent', {}, 'testy@example.test'],
    ['book-failed', { resend: 'fail' }, 'testy@example.test'],
    ['book-unavailable', { booking: 'unconfigured' }, 'testy@example.test'],
  ]) {
    await reset()
    await control(setup)
    await page.goto(`${base}/book`)
    await page.getByLabel('First consultation (new patient)').check({ force: true })
    await page.getByLabel('Your name').fill('Testy Synthetic')
    await page.getByLabel('Email address').fill(email)
    await page.getByRole('button', { name: 'Send request' }).click()
    await page.waitForTimeout(400)
    await shot(state, true)
  }
  await reset()
  await page.goto(`${base}/book`)
  await page.getByRole('button', { name: 'Send request' }).click()
  await page.waitForTimeout(200)
  await shot('book-errors')

  // Questionnaire
  await page.goto(`${base}/menopause-assessment`)
  await shot('quiz-intro')
  await page.getByRole('button', { name: 'Start the questionnaire' }).first().click()
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.waitForTimeout(200)
  await shot('quiz-step1-error')
  for (let step = 0; step < 6; step++) {
    await fillStep(page, step)
    if (step === 2) await shot('quiz-symptoms')
    await page.getByRole('button', { name: step === 5 ? 'Check my answers' : 'Continue' }).click()
  }
  await shot('quiz-review', true)
  await page.getByRole('button', { name: 'Create my report' }).click()
  await page.waitForTimeout(300)
  await shot('quiz-report', true)
  await page.getByLabel('Email address').fill('testy@example.test')
  await page.getByRole('button', { name: 'Continue' }).click()
  await page.locator('#email-report').scrollIntoViewIfNeeded()
  await shot('quiz-email-confirm')
  await page.emulateMedia({ media: 'print' })
  await shot('quiz-print-layout', true)
  await page.emulateMedia({ media: 'screen' })

  // Mobile menu and 404
  if (vp.name === '390') {
    await page.goto(`${base}/`)
    await page.getByRole('button', { name: 'Menu' }).first().click()
    await page.waitForTimeout(200)
    await shot('mobile-menu')
  }
  await page.goto(`${base}/no-such-page`)
  await shot('not-found')
  await ctx.close()
}
await browser.close()
console.log(`[screenshots-states] saved to ${out}`)
