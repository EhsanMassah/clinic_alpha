import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { outbox, resetMocks } from './helpers'

test.beforeEach(async ({ request }) => resetMocks(request, { engine: 'native' }))
test.afterEach(async ({ request }) => resetMocks(request))

test('native booking: choose a time, book, then cancel from the emailed link', async ({ page, request }, testInfo) => {
  test.setTimeout(90_000)
  const email = `native-${testInfo.project.name}-${Date.now()}@example.test`
  await page.goto('/book')
  await expect(page.getByRole('heading', { name: 'Book an appointment', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Choose a day' })).toBeVisible()
  await expect(page.getByText(/Times are UK time \(UTC[+−]\d\)/)).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  // Choosing a day brings its times into view, with focus on their heading.
  const otherDay = page.getByRole('list', { name: 'Days' }).getByRole('button', { pressed: false, disabled: false }).first()
  await otherDay.click()
  const timeHeading = page.getByRole('heading', { name: /^Choose a time on/ })
  await expect(timeHeading).toBeFocused()
  await expect(timeHeading).toBeInViewport()

  // Choosing a time brings the details form into view.
  const firstTime = page.getByRole('button', { pressed: false, name: /^\d\d:\d\d$/ }).first()
  const chosen = await firstTime.innerText()
  await firstTime.click()
  await expect(page.getByRole('heading', { name: 'Your details' })).toBeFocused()
  await expect(page.getByRole('heading', { name: 'Your details' })).toBeInViewport()
  await expect(page.getByText(/Fee £195\./)).toBeVisible()

  // Errors are summarised and linked; details are kept.
  await page.getByRole('button', { name: 'Book this time' }).click()
  const summary = page.getByRole('alert').filter({ hasText: 'There is a problem' })
  await expect(summary).toBeFocused()
  await page.getByLabel('Full name').fill('Synthetic Native')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Phone number').fill('07700 900123')
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Book this time' }).click()

  await expect(page.getByRole('heading', { name: 'Your appointment time is reserved' })).toBeFocused()
  await expect(page.getByText('It’s awaiting confirmation, and you haven’t been charged.')).toBeVisible()
  await expect(page.getByText(new RegExp(`${chosen} UK time`))).toBeVisible()

  const mails = await outbox(request)
  const mine = mails.find((m) => (m.to as string[]).includes(email))!
  expect(String(mine.subject)).toMatch(/^Clinic Alpha \| Appointment booked, awaiting confirmation \(CA-[A-Z2-9]{6}\)$/)
  const clinic = mails.find((m) => (m.to as string[]).includes('appointments@inbox.test'))!
  expect(String(clinic.text)).not.toContain(email)

  // The manage link: token in the fragment, removed from the address bar, two steps to cancel.
  const link = new URL(String(mine.text).match(/https?:\/\/\S+\/book\/manage#t=\S+/)![0])
  await page.goto(link.pathname + link.hash)
  await expect(page.getByRole('heading', { name: 'Your appointment', exact: true })).toBeVisible()
  expect(page.url()).not.toContain('#t=')
  await expect(page.getByText('Awaiting confirmation')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Cancel this appointment' }).click()
  await expect(page.getByText(/That’s at least 24 hours/)).toBeVisible()
  await page.getByRole('button', { name: 'Yes, cancel it' }).click()
  await expect(page.getByRole('heading', { name: 'Your appointment is cancelled' })).toBeVisible()

  // The link no longer works (open it fresh, as from the email).
  await page.goto('/')
  await page.goto(link.pathname + link.hash)
  await expect(page.getByRole('heading', { name: 'This link doesn’t work' })).toBeVisible()
})

test('with online booking off, /book shows the request form and the API refuses bookings', async ({ page, request, baseURL }) => {
  await resetMocks(request)
  await page.goto('/book')
  await expect(page.getByRole('heading', { name: 'Request an appointment', level: 1 })).toBeVisible()
  const res = await request.post('/api/v1/appointments', {
    headers: { Origin: baseURL! },
    data: { idempotencyKey: 'legacy-key-123456', type: 'new', date: '2030-01-01', time: '10:00', name: 'X', email: 'x@example.test', phone: '07700 900123' },
  })
  expect(res.status()).toBe(404)
})

test('pilot mode: request form for everyone, online booking only at /book?via=pilot', async ({ page, request }) => {
  await resetMocks(request, { engine: 'pilot' })
  await page.goto('/book')
  await expect(page.getByRole('heading', { name: 'Request an appointment', level: 1 })).toBeVisible()
  await page.goto('/book?via=pilot')
  await expect(page.getByRole('heading', { name: 'Choose a day' })).toBeVisible()
})
