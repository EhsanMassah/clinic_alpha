import { defineConfig, devices } from '@playwright/test'

/**
 * End-to-end tests against the built site (dist/) served by scripts/local-server.mjs, which runs
 * the real API handlers with mocked Resend and Upstash. Nothing is sent outside this machine.
 * Run `npm run build` first. Uses the locally installed Google Chrome (PW_CHANNEL to override).
 * Set PW_WEBKIT=1 to add a WebKit (Safari engine) project with iPhone 13 emulation; needs
 * `npx playwright install webkit`. Emulation is not a real iPhone: still test on devices.
 */
const PORT = 4300
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: 'test-results/e2e.json' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: process.env.PW_CHANNEL || 'chrome',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile-390', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL || 'chrome', viewport: { width: 390, height: 844 }, isMobile: false, hasTouch: true } },
    { name: 'desktop-1440', use: { ...devices['Desktop Chrome'], channel: process.env.PW_CHANNEL || 'chrome', viewport: { width: 1440, height: 900 } } },
    ...(process.env.PW_WEBKIT ? [{ name: 'webkit-iphone', use: { ...devices['iPhone 13'], channel: undefined } }] : []),
  ],
  webServer: {
    command: `node scripts/local-server.mjs ${PORT}`,
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: true,
  },
})
