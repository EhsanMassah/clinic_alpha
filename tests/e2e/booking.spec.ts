import { expect, test } from '@playwright/test'
import { PUBLIC_ROUTES, outbox, resetMocks } from './helpers'

test.beforeEach(async ({ request }) => resetMocks(request))

test('every appointment button on public pages leads to /book', async ({ page }) => {
  for (const route of ['/', ...PUBLIC_ROUTES]) {
    await page.goto(route)
    const links = page.locator('a', { hasText: /Request an appointment|Book appointment|^Book$|Arrange a follow-up|Book a follow-up/ })
    for (const href of await links.evaluateAll((els) => els.map((e) => e.getAttribute('href')))) {
      expect(href, `${route}`).toMatch(/^\/book(\?type=follow-up)?$/)
    }
  }
})

test('mobile: a Book appointment button stays on screen on public pages', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-390', 'phones only')
  for (const route of ['/', '/menopause-consultation', '/fees', '/contact', '/privacy']) {
    await page.goto(route)
    const bar = page.locator('div.fixed.bottom-0').getByRole('link', { name: 'Book appointment' })
    await expect(bar, route).toBeInViewport()
    await page.mouse.wheel(0, 3000)
    await expect(bar, route).toBeInViewport()
  }
  await page.goto('/book')
  await expect(page.locator('div.fixed.bottom-0')).toHaveCount(0)
})

test('with online booking off, /book shows the request form and links to no other booking site', async ({ page }) => {
  for (const path of ['/book', '/book?type=follow-up']) {
    await page.goto(path)
    await expect(page.getByRole('button', { name: 'Send request' })).toBeVisible()
    const external = await page.locator('main a[href^="http"]').evaluateAll((els) => els.map((e) => e.getAttribute('href')))
    expect(external.filter((h) => !/wa\.me|nhs\.uk|samaritans|ico\.org\.uk|pharmacyregulation/.test(h ?? ''))).toEqual([])
  }
})

test('booking from the report reminds people to bring it', async ({ page, request }) => {
  await resetMocks(request, { engine: 'native' })
  await page.goto('/book?from=report')
  await page.getByRole('button', { pressed: false, name: /^\d\d:\d\d$/ }).first().click()
  await expect(page.getByText('Bring your symptom report.')).toBeVisible()
  await resetMocks(request)
})

test('the availability message appears only when online booking has free times', async ({ page, request }) => {
  await page.goto('/menopause-consultation')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText('Appointments available this week. Don’t wait to get started.')).toHaveCount(0)
  await resetMocks(request, { engine: 'native' })
  await page.goto('/menopause-consultation')
  await expect(page.getByText('Appointments available this week. Don’t wait to get started.')).toBeVisible()
  await resetMocks(request)
})

async function fillRequest(page: import('@playwright/test').Page, email = 'testy@example.test') {
  await page.goto('/book?via=request')
  await page.getByLabel('First consultation (new patient)').check({ force: true })
  await page.getByLabel('Your name').fill('Testy Synthetic')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Weekday mornings').check({ force: true })
}

test('request: success states what has and has not happened, and reaches the inbox', async ({ page, request }) => {
  await fillRequest(page)
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'We’ve received your request' })).toBeFocused()
  await expect(page.getByText('No appointment has been booked yet, and you have not been charged.')).toBeVisible()
  const sent = await outbox(request)
  expect(sent).toHaveLength(2)
  expect(sent[0].to).toEqual(['appointments@inbox.test'])
  expect(sent[0].reply_to).toBe('testy@example.test')
  expect(String(sent[0].text)).not.toMatch(/symptom|menopause rating|score/i)
})

test('request: validation errors are summarised and linked to fields', async ({ page }) => {
  await page.goto('/book?via=request')
  await page.getByRole('button', { name: 'Send request' }).click()
  const summary = page.getByRole('alert').filter({ hasText: 'There is a problem' })
  await expect(summary).toBeFocused()
  await summary.getByRole('link', { name: /Enter your email address/ }).click()
  await expect(page.getByLabel('Email address')).toBeFocused()
  await expect(page.getByLabel('Email address')).toHaveAttribute('aria-invalid', 'true')
})

test('request: provider failure keeps the details and allows a retry', async ({ page, request }) => {
  await request.post('/__mock/control', { data: { resend: 'fail' } })
  await fillRequest(page)
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Your request was not sent' })).toBeVisible()
  await expect(page.getByLabel('Your name')).toHaveValue('Testy Synthetic')
  await request.post('/__mock/control', { data: { resend: 'ok' } })
  await page.getByRole('button', { name: 'Try sending again' }).click()
  await expect(page.getByRole('heading', { name: 'We’ve received your request' })).toBeVisible()
  expect(await outbox(request)).toHaveLength(2)
})

test('request: unconfigured inbox shows the unavailable state, never a fake success', async ({ page, request }) => {
  await request.post('/__mock/control', { data: { booking: 'unconfigured' } })
  await fillRequest(page)
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Online requests are unavailable right now' })).toBeVisible()
  await expect(page.getByText('Your request has not been sent.')).toBeVisible()
  expect(await outbox(request)).toHaveLength(0)
})

test('request API: duplicate submissions send one clinic email and one receipt; wrong origin and honeypot are refused', async ({ request, baseURL }) => {
  const body = { requestId: 'req-e2e-dup-123456', type: 'new', name: 'Testy Synthetic', email: 'testy@example.test', phone: '', contactPreference: 'email', availability: [], source: '', campaignCode: '' }
  const headers = { Origin: baseURL! }
  const first = await request.post('/api/booking-request', { data: body, headers })
  const second = await request.post('/api/booking-request', { data: body, headers })
  expect(first.status()).toBe(200)
  expect(await second.json()).toMatchObject({ ok: true, duplicate: true })
  const sent = await outbox(request)
  expect(sent).toHaveLength(2)
  expect(sent[1].to).toEqual(['testy@example.test'])
  expect(sent[1].reply_to).toBe('appointments@inbox.test')
  expect(sent[1].html).toContain('cid:clinic-alpha-logo')
  expect(sent[1].attachments).toEqual([expect.objectContaining({
    content_id: 'clinic-alpha-logo',
    content: expect.stringMatching(/^iVBORw0KGgo/),
  })])
  expect(sent[1].html).toContain('name="color-scheme" content="light dark"')
  expect(sent[1].text).toContain('awaiting confirmation')
  expect(sent[1].subject).toContain(String(sent[0].subject).split(' ')[2])
  expect((await request.post('/api/booking-request', { data: body, headers: { Origin: 'https://evil.example' } })).status()).toBe(403)
  await request.post('/api/booking-request', { data: { ...body, requestId: 'req-e2e-bot-123456', website: 'spam' }, headers })
  expect(await outbox(request)).toHaveLength(2)
  expect(first.headers()['cache-control']).toBe('no-store')
})

test('request API: a failed receipt keeps the accepted clinic request and duplicate protection', async ({ request, baseURL }) => {
  await request.post('/__mock/control', { data: { resend: 'fail-receipt' } })
  const data = { requestId: 'receipt-failure-123456', type: 'new', name: 'Staff Test', email: 'staff@example.test' }
  const options = { data, headers: { Origin: baseURL! } }
  const first = await request.post('/api/booking-request', options)
  expect(await first.json()).toMatchObject({ ok: true })
  const retry = await request.post('/api/booking-request', options)
  expect(await retry.json()).toMatchObject({ ok: true, duplicate: true })
  const sent = await outbox(request)
  expect(sent).toHaveLength(1)
  expect(sent[0].to).toEqual(['appointments@inbox.test'])
})
