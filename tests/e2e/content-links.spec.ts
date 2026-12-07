import { expect, test } from '@playwright/test'
import { PUBLIC_ROUTES, outbox, resetMocks } from './helpers'

test('internal link crawl: every internal link renders a real page', async ({ page }) => {
  test.skip(test.info().project.name !== 'desktop-1440', 'once is enough')
  const seen = new Set<string>()
  const queue = ['/', ...PUBLIC_ROUTES, '/menopause-assessment', '/book']
  const broken: string[] = []
  while (queue.length) {
    const path = queue.shift()!
    if (seen.has(path)) continue
    seen.add(path)
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    const h1 = await page.locator('h1').first().innerText()
    if (/can’t find that page|Article not found/.test(h1)) broken.push(path)
    expect(await page.locator('h1').count(), `${path} has one h1`).toBe(1)
    expect(await page.locator('main').count(), `${path} has one main`).toBe(1)
    const hrefs = await page.locator('a[href^="/"]').evaluateAll((els) => els.map((e) => e.getAttribute('href')!))
    for (const href of hrefs) {
      const clean = href.split('#')[0]
      if (clean && !seen.has(clean) && !clean.startsWith('/api')) queue.push(clean)
    }
  }
  expect(broken).toEqual([])
  expect(seen.size).toBeGreaterThan(15)
})

test('no legacy claims, sample prices or old promotions in visible copy', async ({ page }) => {
  const banned = /grounded nervous systems|luminous hormone|alpha method|rituals|black friday|50% off|join thousands|dr\.? sara malik|jane doe|92%|webinar|newsletter|free 15-minute|discovery call/i
  for (const route of ['/', ...PUBLIC_ROUTES, '/menopause-assessment', '/book']) {
    await page.goto(route)
    await page.waitForLoadState('networkidle')
    expect(await page.locator('body').innerText(), route).not.toMatch(banned)
    // Only the owner-confirmed prices may appear.
    for (const price of (await page.locator('body').innerText()).match(/£\s?[\d,]+/g) ?? []) expect(['£195', '£165', '£360'], route).toContain(price)
  }
})

test('contact form: administrative enquiry reaches the inbox without marketing consent', async ({ page, request }) => {
  await resetMocks(request)
  await page.goto('/contact')
  await page.getByLabel('Your name').fill('Testy Synthetic')
  await page.getByLabel('Email address').fill('testy@example.test')
  await page.getByLabel('What is it about?').selectOption({ index: 1 })
  await page.getByLabel('Message', { exact: true }).fill('Synthetic test message.')
  expect(await page.locator('input[type=checkbox]').count()).toBe(0)
  await page.getByRole('button', { name: 'Send message' }).click()
  await expect(page.getByText('We’ve received your message')).toBeVisible()
  expect(await outbox(request)).toHaveLength(1)
})
