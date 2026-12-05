import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { resolveSiteMode } from './scripts/site-mode.mjs'

// Production mode (public facts only, indexable) is opt-in: Vercel production deploys or
// SITE_MODE=production. Everything else is a protected preview with visible fact markers.
const siteMode = resolveSiteMode()

/** Preload the two main font files so the first heading renders in the brand font sooner. */
function preloadFonts(): Plugin {
  const wanted = [/fraunces-latin-wght-normal-[\w-]+\.woff2$/, /plus-jakarta-sans-latin-wght-normal-[\w-]+\.woff2$/]
  return {
    name: 'preload-fonts',
    apply: 'build',
    transformIndexHtml(html, ctx) {
      const files = Object.keys(ctx.bundle ?? {}).filter((f) => wanted.some((re) => re.test(f)))
      return files.map((f) => ({ tag: 'link', attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${f}`, crossorigin: '' }, injectTo: 'head' }))
    },
  }
}

export default defineConfig({
  plugins: [react(), preloadFonts()],
  build: {
    // Never inline fonts as data: URLs; the Content-Security-Policy only allows fonts from 'self'.
    assetsInlineLimit: (file) => (file.endsWith('.woff2') || file.endsWith('.woff') ? false : undefined),
  },
  define: {
    __SITE_MODE__: JSON.stringify(siteMode),
    // The local test booking adapter can never be compiled into a production build.
    __BOOKING_TEST_ADAPTER__: JSON.stringify(siteMode !== 'production' && process.env.BOOKING_ADAPTER === 'test'),
  },
})
