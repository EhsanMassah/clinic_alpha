/**
 * Lab performance check (not Lighthouse): Chrome with 4x CPU slowdown and a slow-4G network
 * profile via the DevTools protocol. Reports median FCP, LCP, CLS and transferred bytes over 3 runs.
 *   node scripts/perf-lab.mjs <baseUrl> [route ...]
 */
import { chromium } from '@playwright/test'

const [, , base = 'http://127.0.0.1:4300', ...args] = process.argv
const routes = args.length ? args : ['/', '/menopause-consultation', '/menopause-assessment']
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL || 'chrome' })
const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]
const rows = []
for (const route of routes) {
  const runs = []
  for (let i = 0; i < 3; i++) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
    const page = await ctx.newPage()
    const cdp = await ctx.newCDPSession(page)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
    let bytes = 0
    cdp.on('Network.loadingFinished', (e) => (bytes += e.encodedDataLength))
    await page.addInitScript(() => {
      window.__lcp = 0
      window.__cls = 0
      new PerformanceObserver((l) => l.getEntries().forEach((e) => (window.__lcp = e.startTime))).observe({ type: 'largest-contentful-paint', buffered: true })
      new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value })).observe({ type: 'layout-shift', buffered: true })
    })
    await page.goto(base + route, { waitUntil: 'networkidle' })
    await page.waitForTimeout(500)
    const m = await page.evaluate(() => ({ fcp: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0, lcp: window.__lcp, cls: window.__cls }))
    runs.push({ ...m, kb: bytes / 1024 })
    await ctx.close()
  }
  rows.push({ route, fcp: median(runs.map((r) => r.fcp)), lcp: median(runs.map((r) => r.lcp)), cls: median(runs.map((r) => r.cls)), kb: median(runs.map((r) => r.kb)) })
}
await browser.close()
console.log('| Route | FCP (ms) | LCP (ms) | CLS | Transferred (KB) |\n|---|---|---|---|---|')
for (const r of rows) console.log(`| ${r.route} | ${Math.round(r.fcp)} | ${Math.round(r.lcp)} | ${r.cls.toFixed(3)} | ${Math.round(r.kb)} |`)
