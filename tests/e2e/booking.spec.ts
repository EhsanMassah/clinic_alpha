import { expect, test } from '@playwright/test'
import { PUBLIC_ROUTES, outbox, resetMocks } from './helpers'

test.beforeEach(async ({ request }) => resetMocks(request))

test('every appointment button on public pages leads to /book', async ({ page }) => {
  for (const route of ['/', ...PUBLIC_ROUTES]) {
    await page.goto(route)
    const links = page.locator('a', { hasText: /Request an appointment|View available appointments|^Appointments$|Arrange a follow-up/ })
    for (const href of await links.evaluateAll((els) => els.map((e) => e.getAttribute('href')))) {
      expect(href, `${route}`).toMatch(/^\/book(\?type=follow-up)?$/)
    }
  }
})

async function fillRequest(page: import('@playwright/test').Page, email = 'testy@example.test') {
  await page.goto('/book')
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
  expect(sent).toHaveLength(1)
  expect(sent[0].to).toEqual(['appointments@inbox.test'])
  expect(sent[0].reply_to).toBe('testy@example.test')
  expect(String(sent[0].text)).not.toMatch(/symptom|menopause rating|score/i)
})

test('request: validation errors are summarised and linked to fields', async ({ page }) => {
  await page.goto('/book')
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
  expect(await outbox(request)).toHaveLength(1)
})

test('request: unconfigured inbox shows the unavailable state, never a fake success', async ({ page, request }) => {
  await request.post('/__mock/control', { data: { booking: 'unconfigured' } })
  await fillRequest(page)
  await page.getByRole('button', { name: 'Send request' }).click()
  await expect(page.getByRole('heading', { name: 'Online requests are unavailable right now' })).toBeVisible()
  await expect(page.getByText('Your request has not been sent.')).toBeVisible()
  expect(await outbox(request)).toHaveLength(0)
})

test('request API: duplicate submissions send one email; wrong origin and honeypot are refused', async ({ request, baseURL }) => {
  const body = { requestId: 'req-e2e-dup-123456', type: 'new', name: 'Testy Synthetic', email: 'testy@example.test', phone: '', contactPreference: 'email', availability: [], source: '', campaignCode: '' }
  const headers = { Origin: baseURL! }
  const first = await request.post('/api/booking-request', { data: body, headers })
  const second = await request.post('/api/booking-request', { data: body, headers })
  expect(first.status()).toBe(200)
  expect(await second.json()).toMatchObject({ ok: true, duplicate: true })
  expect(await outbox(request)).toHaveLength(1)
  expect((await request.post('/api/booking-request', { data: body, headers: { Origin: 'https://evil.example' } })).status()).toBe(403)
  await request.post('/api/booking-request', { data: { ...body, requestId: 'req-e2e-bot-123456', website: 'spam' }, headers })
  expect(await outbox(request)).toHaveLength(1)
  expect(first.headers()['cache-control']).toBe('no-store')
})
