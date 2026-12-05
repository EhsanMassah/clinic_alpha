import { CLINIC } from '../config/clinic'

/**
 * Optional, consent-gated analytics. OFF at launch: CLINIC.features.analyticsId is null, so
 * no banner is shown and nothing loads. If the owner enables it:
 * - nothing loads until the visitor accepts; refusing is one click, and the choice can be
 *   changed on /cookies;
 * - it never loads on, and never records, sensitive routes (questionnaire, booking, contact,
 *   confirmation pages); page views send the route path only, never query strings;
 * - advertising features, signals and remarketing are disabled.
 * Advertising pixels are not supported here by design.
 */

export const CONSENT_KEY = 'clinic-alpha-analytics-choice'
export type Choice = 'accepted' | 'refused'

export const SENSITIVE_PREFIXES = ['/menopause-assessment', '/book', '/contact']

export const analyticsAvailable = () => Boolean(CLINIC.features.analyticsId)

export const isSensitivePath = (path: string) => SENSITIVE_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))

export function readChoice(): Choice | null {
  try {
    const value = window.localStorage.getItem(CONSENT_KEY)
    return value === 'accepted' || value === 'refused' ? value : null
  } catch {
    return null
  }
}

export function saveChoice(choice: Choice) {
  try {
    window.localStorage.setItem(CONSENT_KEY, choice)
  } catch {
    /* storage unavailable: treat as refused for this visit */
  }
  if (choice === 'refused') removeAnalyticsCookies()
  window.dispatchEvent(new CustomEvent('clinic-alpha-consent', { detail: choice }))
}

function removeAnalyticsCookies() {
  for (const name of document.cookie.split(';').map((c) => c.split('=')[0].trim())) {
    if (name.startsWith('_ga')) {
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${window.location.hostname.replace(/^www\./, '')}`
      document.cookie = `${name}=; Max-Age=0; path=/`
    }
  }
}

let loaded = false

type Gtag = (...args: unknown[]) => void

/** Records a page view for a non-sensitive path, loading the library the first time. */
export function trackPageView(path: string) {
  const id = CLINIC.features.analyticsId
  if (!id || readChoice() !== 'accepted' || isSensitivePath(path)) return
  const w = window as unknown as { dataLayer: unknown[]; gtag?: Gtag }
  if (!loaded) {
    loaded = true
    w.dataLayer = w.dataLayer || []
    w.gtag = function gtag() {
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer.push(arguments)
    }
    w.gtag('js', new Date())
    w.gtag('config', id, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    })
    const script = document.createElement('script')
    script.async = true
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`
    document.head.appendChild(script)
  }
  w.gtag?.('event', 'page_view', { page_path: path, page_location: `${window.location.origin}${path}` })
}
