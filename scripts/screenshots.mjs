/**
 * Captures first-viewport and full-page screenshots of the main routes.
 *
 *   node scripts/screenshots.mjs <baseUrl> <outDir> [route ...]
 *
 * Uses Playwright's Chromium. Widths follow the launch brief: 320, 390, 768 and 1440.
 * Screens use synthetic data only.
 */
import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { resolve } from 'node:path'

const [, , baseUrl = 'http://localhost:4173', outDir = 'docs/launch/screenshots/after', ...routeArgs] = process.argv
const routes = routeArgs.length
  ? routeArgs
  : ['/', '/menopause-consultation', '/fees', '/about', '/how-it-works', '/menopause-assessment', '/contact', '/articles', '/book']
const viewports = [
  { name: '320', width: 320, height: 640 },
  { name: '390', width: 390, height: 844 },
  { name: '768', width: 768, height: 1024 },
  { name: '1440', width: 1440, height: 900 },
]

const out = resolve(outDir)
mkdirSync(out, { recursive: true })
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })
for (const vp of viewports) {
  const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, reducedMotion: 'reduce' })
  const page = await context.newPage()
  for (const route of routes) {
    const slug = route === '/' ? 'home' : route.replace(/^\//, '').replace(/[/?=&]/g, '_')
    try {
      await page.goto(new URL(route, baseUrl).toString(), { waitUntil: 'networkidle' })
    } catch {
      await page.goto(new URL(route, baseUrl).toString(), { waitUntil: 'load' })
    }
    await page.waitForTimeout(300)
    await page.screenshot({ path: `${out}/${slug}-${vp.name}-viewport.jpg`, type: 'jpeg', quality: 82 })
    if (vp.name === '390' || vp.name === '1440') {
      await page.screenshot({ path: `${out}/${slug}-${vp.name}-full.jpg`, type: 'jpeg', quality: 82, fullPage: true })
    }
  }
  await context.close()
}
await browser.close()
console.log(`[screenshots] saved to ${out}`)
