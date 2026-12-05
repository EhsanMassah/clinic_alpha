import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { PUBLIC_ROUTES, completeQuestionnaire } from './helpers'

const ALL = ['/', ...PUBLIC_ROUTES.slice(1), '/book', '/book?type=follow-up', '/menopause-assessment', '/articles/understanding-menopause', '/no-such-page']

test('no third-party requests, cookies or storage on any route', async ({ page, context, baseURL }) => {
  const external: string[] = []
  page.on('request', (r) => {
    const url = new URL(r.url())
    if (!['127.0.0.1', 'localhost'].includes(url.hostname) && url.protocol !== 'data:') external.push(r.url())
  })
  for (const route of ALL) {
    await page.goto(route)
    await page.waitForLoadState('networkidle')
  }
  await completeQuestionnaire(page)
  expect(external).toEqual([])
  expect(await context.cookies(baseURL)).toEqual([])
  const storage = await page.evaluate(() => ({ local: Object.keys(localStorage), session: Object.keys(sessionStorage) }))
  expect(storage.local).toEqual([])
  expect(storage.session).toEqual([])
})

test('tracking parameters are stripped from the address bar', async ({ page }) => {
  await page.goto('/?utm_source=facebook&fbclid=abc123&email=testy@example.test')
  await expect(page).toHaveURL(/\/$/)
  await page.goto('/book?type=follow-up&gclid=xyz')
  await expect(page).toHaveURL(/\/book\?type=follow-up$/)
})

test('security headers are served', async ({ request }) => {
  const res = await request.get('/')
  const h = res.headers()
  expect(h['content-security-policy']).toContain("default-src 'self'")
  expect(h['x-frame-options']).toBe('DENY')
  expect(h['referrer-policy']).toBe('strict-origin-when-cross-origin')
  expect(h['x-content-type-options']).toBe('nosniff')
  expect((await request.get('/book')).headers()['x-robots-tag']).toBe('noindex')
})

test('preview build is not indexable', async ({ page, request }) => {
  await page.goto('/')
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/)
  expect(await (await request.get('/robots.txt')).text()).toMatch(/Disallow: \//)
})

for (const route of ALL) {
  test(`axe WCAG 2.2 AA: ${route}`, async ({ page }) => {
    await page.goto(route)
    await page.waitForLoadState('networkidle')
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(results.violations.map((v) => `${v.id}: ${v.nodes.length} × ${v.nodes[0]?.target.join(' ')}`)).toEqual([])
  })
}

test('axe: questionnaire review and report', async ({ page }) => {
  await completeQuestionnaire(page)
  let results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map((v) => v.id)).toEqual([])
  await page.getByRole('button', { name: 'Create my report' }).click()
  results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(results.violations.map((v) => `${v.id}: ${v.nodes[0]?.target.join(' ')}`)).toEqual([])
})

test('mobile menu works with the keyboard', async ({ page }, info) => {
  test.skip(info.project.name === 'desktop-1440', 'mobile only')
  await page.goto('/')
  const toggle = page.getByRole('button', { name: 'Menu' }).first()
  await toggle.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  // The panel must cover the full viewport height, not be clipped inside the sticky header.
  const box = await dialog.boundingBox()
  expect(box!.height).toBeGreaterThan(page.viewportSize()!.height * 0.95)
  await expect(dialog.locator(':focus')).toHaveCount(1)
  for (let i = 0; i < 20; i++) await page.keyboard.press('Tab')
  await expect(dialog.locator(':focus')).toHaveCount(1) // focus stays inside
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(toggle).toBeFocused()
})

test('skip link moves focus to main content', async ({ page }) => {
  await page.goto('/fees')
  await page.keyboard.press('Tab')
  const skip = page.getByRole('link', { name: /Skip to/ })
  await expect(skip).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/#main$/)
})

test('desktop menu stays in the same place on every page', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop-1440', 'desktop only')
  const positions = new Map<string, string>()
  for (const route of ['/', '/menopause-consultation', '/fees', '/about', '/menopause-assessment', '/articles', '/book', '/contact']) {
    await page.goto(route)
    const xs = await page.locator('nav[aria-label="Main"] a').evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().left)).join(','))
    positions.set(route, xs)
  }
  expect(new Set(positions.values()).size, JSON.stringify(Object.fromEntries(positions))).toBe(1)
})
