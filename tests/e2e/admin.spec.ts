import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { createOTP } from '@better-auth/utils/otp'
import { base32 } from '@better-auth/utils/base32'
import { outbox } from './helpers'

const OWNER = { email: 'e2e-owner@example.test', name: 'Synthetic Owner', password: 'synthetic-owner-pass-1' }
const code = (secret: string) => createOTP(base32.decode(secret)).totp()

test.describe.configure({ mode: 'serial' })

test('staff workspace: owner signs in, sets up an authenticator, adds someone and sees the audit log', async ({ page, request }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop-1440', 'one account flow is enough')
  test.setTimeout(180_000)
  await request.post('/__mock/reset')
  await request.post('/__mock/staff-owner', { data: OWNER })

  await page.goto('/admin')
  await expect(page.getByRole('heading', { name: 'Staff sign in' })).toBeFocused()
  expect(await page.locator('header nav, footer').count()).toBe(0) // public chrome is not shown
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  await page.getByLabel('Email address').fill(OWNER.email)
  await page.getByLabel('Password').fill('wrong-password-123')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('alert')).toContainText('don’t match an active staff account')

  await page.getByLabel('Password').fill(OWNER.password)
  await page.getByRole('button', { name: 'Sign in' }).click()

  // First sign-in: the authenticator app is required before anything else.
  await expect(page.getByRole('heading', { name: 'Set up your authenticator app' })).toBeFocused()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByLabel('Confirm your password').fill(OWNER.password)
  await page.getByRole('button', { name: 'Continue' }).click()
  await expect(page.locator('svg').filter({ has: page.locator('path') }).first()).toBeVisible() // QR code
  await page.getByText('Enter a setup key manually').click()
  const secret = (await page.locator('p.font-mono').innerText()).replace(/\s/g, '')
  await expect(page.getByRole('listitem')).toHaveCount(10) // backup codes
  await page.getByRole('button', { name: /I’ve added the app/ }).click()
  await page.getByLabel('6-digit code').fill(await code(secret))
  await page.getByRole('button', { name: 'Turn on and continue' }).click()
  await expect(page.getByRole('heading', { name: 'Today' })).toBeVisible()
  await expect(page.getByText(/Online booking is switched off\./)).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

  await page.getByRole('link', { name: 'Staff' }).click()
  await page.getByRole('button', { name: 'Add someone' }).click()
  await page.getByLabel('Full name').fill('Synthetic Finance')
  await page.getByLabel('Work email address').fill('e2e-finance@example.test')
  await page.getByLabel('Finance').check()
  await page.getByRole('button', { name: 'Add and email a link' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'emailed a link' })).toBeVisible()
  await expect(page.getByText('e2e-finance@example.test')).toBeVisible()
  const mail = (await outbox(request)).find((m) => (m.to as string[]).includes('e2e-finance@example.test'))!
  expect(String(mail.subject)).toBe('Clinic Alpha | Set your staff password')
  expect(String(mail.html)).toContain('cid:clinic-alpha-logo')

  // The set-password page takes the token out of the address bar.
  const link = String(mail.text).match(/https?:\/\/\S+\/api\/staff\/auth\/reset-password\/\S+/)![0]
  const other = await page.context().newPage()
  await other.goto(new URL(link).pathname + new URL(link).search)
  await expect(other.getByRole('heading', { name: 'Set your password' })).toBeVisible()
  expect(other.url()).not.toContain('token')
  await other.close()

  // A native booking appears in Appointments and can be confirmed.
  await request.post('/__mock/control', { data: { engine: 'native' } })
  const slots = await (await request.get('/api/v1/availability?type=follow-up')).json()
  const day = slots.days.find((d: { times: unknown[] }) => d.times.length)
  const booked = await request.post('/api/v1/appointments', {
    headers: { Origin: new URL(page.url()).origin },
    data: { idempotencyKey: `admin-e2e-${Date.now()}`, type: 'follow-up', date: day.date, time: day.times[0].time, name: 'Synthetic Staffview', email: `staffview-${Date.now()}@example.test`, phone: '07700 900123' },
  })
  expect(booked.status()).toBe(200)
  const reference = (await booked.json()).appointment.reference
  await page.getByRole('link', { name: 'Today' }).click()
  await page.getByRole('link', { name: /awaiting confirmation/ }).click()
  await page.getByRole('link', { name: new RegExp(reference) }).click()
  await expect(page.getByRole('heading', { name: reference })).toBeVisible()
  await expect(page.getByText('Synthetic Staffview')).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await page.getByRole('button', { name: 'Confirm appointment' }).click()
  await page.getByLabel('Message to include (optional)').fill('We will text you the video link on the day.')
  await page.getByRole('button', { name: 'Confirm and email the patient' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Confirmed. The patient has been emailed.' })).toBeVisible()
  await expect(page.getByText('Confirmation (patient):')).toBeVisible()

  // Availability: hours editor and days off.
  await page.getByRole('link', { name: 'Availability' }).click()
  await expect(page.getByRole('heading', { name: 'Weekly hours' })).toBeVisible()
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
  await request.post('/__mock/control', { data: { engine: 'legacy' } })

  await page.getByRole('link', { name: 'Audit log' }).click()
  await expect(page.getByRole('cell', { name: 'staff.user.created' })).toBeVisible()
  await expect(page.getByRole('cell', { name: 'staff.sign_in.password' }).first()).toBeVisible()

  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page.getByRole('heading', { name: 'Staff sign in' })).toBeVisible()

  // Signing in again now needs the authenticator code.
  await page.getByLabel('Email address').fill(OWNER.email)
  await page.getByLabel('Password').fill(OWNER.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { name: 'Enter your code' })).toBeFocused()
  await page.getByLabel(/6-digit code/).fill(await code(secret))
  await page.getByRole('button', { name: 'Continue' }).click()
  // Back where they were before signing out.
  await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible()
})

test('staff API is closed to anonymous callers and never cached', async ({ request }) => {
  const res = await request.get('/api/v1/staff/users')
  expect(res.status()).toBe(401)
  expect(res.headers()['cache-control']).toContain('no-store')
  const admin = await request.get('/admin')
  expect(admin.headers()['x-robots-tag']).toContain('noindex')
})
