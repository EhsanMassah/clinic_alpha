import { expect, test } from '@playwright/test'
import { PUBLIC_ROUTES, completeQuestionnaire } from './helpers'

const ROUTES = ['/', ...PUBLIC_ROUTES.slice(1), '/book', '/menopause-assessment']

/** WCAG 1.4.10 Reflow: no horizontal scrolling at 320 CSS px (equivalent to 400% zoom of 1280 px). */
test('reflow at 320 px: no horizontal scrolling on any route', async ({ browser }) => {
  test.setTimeout(120_000)
  test.skip(test.info().project.name !== 'mobile-390', 'run once')
  const page = await browser.newPage({ viewport: { width: 320, height: 640 } })
  const wide: string[] = []
  for (const route of ROUTES) {
    await page.goto(route)
    await page.waitForLoadState('networkidle')
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 0) wide.push(`${route} (+${overflow}px)`)
  }
  await completeQuestionnaire(page)
  const reviewOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (reviewOverflow > 0) wide.push(`review (+${reviewOverflow}px)`)
  expect(wide).toEqual([])
})

/** WCAG 1.4.12 Text spacing: content still fits with increased line, letter, word and paragraph spacing. */
test('text spacing override does not cause horizontal overflow', async ({ page }) => {
  test.setTimeout(120_000)
  const css = '* { line-height: 1.5 !important; letter-spacing: 0.12em !important; word-spacing: 0.16em !important; } p { margin-bottom: 2em !important; }'
  const wide: string[] = []
  for (const route of ROUTES) {
    await page.goto(route)
    await page.addStyleTag({ content: css })
    await page.waitForTimeout(100)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 1) wide.push(`${route} (+${overflow}px)`)
  }
  expect(wide).toEqual([])
})

test('forced colours: decorative background is removed and buttons keep a visible border', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await page.goto('/')
  await expect(page.locator('.liquid-bg')).toBeHidden()
  const border = await page.locator('#primary-cta').evaluate((el) => getComputedStyle(el).borderTopWidth)
  expect(parseFloat(border)).toBeGreaterThanOrEqual(1)
})

test('reduced motion: background animation is switched off', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const anim = await page.locator('.liquid-blob-1').evaluate((el) => getComputedStyle(el).animationName)
  expect(anim).toBe('none')
})

test('200% browser zoom (640 px wide) keeps the first action reachable', async ({ browser }) => {
  test.skip(test.info().project.name !== 'desktop-1440', 'run once')
  const page = await browser.newPage({ viewport: { width: 720, height: 450 } })
  for (const route of ['/', '/menopause-consultation', '/menopause-assessment', '/book']) {
    await page.goto(route)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, route).toBeLessThanOrEqual(0)
    await expect(page.locator('h1')).toBeVisible()
  }
})
