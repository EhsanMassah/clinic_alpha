import { CLINIC } from '../config/clinic'

/**
 * Query parameters each route may keep. Everything else (utm_*, fbclid, gclid, msclkid,
 * arbitrary text) is removed from the address bar on load, so it cannot be copied into
 * onward links, form payloads, screenshots or later page views.
 * Hosting access logs still record the original request URL: see the data-flow register.
 */
const ALLOWED: Record<string, string[]> = {
  '/book': ['type', 'via', 'from'],
  '/menopause-assessment': import.meta.env.DEV ? ['demo', 'step'] : [],
}

let campaignCode: string | null = null

/** A neutral, owner-approved campaign code (e.g. "A01") seen on arrival, held in memory only. */
export function getCampaignCode() {
  return campaignCode
}

export function cleanSearch(pathname: string, search: string, approvedCodes: string[] = CLINIC.campaignCodes) {
  const params = new URLSearchParams(search)
  const keep = ALLOWED[pathname.replace(/\/+$/, '') || '/'] ?? []
  const code = params.get('c')
  const approved = code && approvedCodes.includes(code) ? code : null
  const next = new URLSearchParams()
  for (const key of keep) {
    const value = params.get(key)
    if (value !== null && /^[\w-]{0,20}$/.test(value)) next.set(key, value)
  }
  const query = next.toString()
  return { search: query ? `?${query}` : '', campaignCode: approved, changed: (query ? `?${query}` : '') !== search }
}

export function stripTrackingParams() {
  if (typeof window === 'undefined' || !window.location.search) return
  // The staff workspace reads its one-time tokens itself and removes them from the address bar.
  if (window.location.pathname.startsWith('/admin/')) return
  const result = cleanSearch(window.location.pathname, window.location.search)
  if (result.campaignCode) campaignCode = result.campaignCode
  if (result.changed) {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${result.search}${window.location.hash}`)
  }
}
