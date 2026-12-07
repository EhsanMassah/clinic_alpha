/**
 * Server configuration for the clinic platform (booking ledger, staff workspace).
 * Read from environment variables only. Never log values from here.
 */

export type BookingEngine = 'legacy' | 'pilot' | 'native'

/**
 * Server-enforced booking mode.
 * - legacy: patients book through Pabau (the live route). Native patient endpoints refuse all calls.
 * - pilot:  native endpoints accept only approved testers (PILOT_TESTER_EMAILS). Pabau stays live.
 * - native: native booking is open to everyone. Requires owner approval for cutover.
 * Independent of SITE_MODE, which only controls content marks and indexing.
 */
export function bookingEngine(): BookingEngine {
  const value = (process.env.BOOKING_ENGINE || 'legacy').trim()
  return value === 'pilot' || value === 'native' ? value : 'legacy'
}

/** Lower-cased email addresses allowed to use native booking in pilot mode. */
export function pilotTesters() {
  return new Set(
    (process.env.PILOT_TESTER_EMAILS || '')
      .split(',')
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  )
}

export const databaseConfigured = () => Boolean(process.env.DATABASE_URL)

/** Public origin of the staff workspace, e.g. https://admin.clinicalpha.co.uk. */
export const staffBaseUrl = () => (process.env.STAFF_AUTH_URL || process.env.SITE_URL || 'https://clinicalpha.co.uk').replace(/\/+$/, '')

/** Public origin of the patient site. */
export const siteUrl = () => (process.env.SITE_URL || 'https://clinicalpha.co.uk').replace(/\/+$/, '')

/** Origins allowed to make state-changing requests (CSRF defence, alongside SameSite cookies). */
export function trustedOrigins() {
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
  return [...new Set(['https://clinicalpha.co.uk', 'https://www.clinicalpha.co.uk', 'https://admin.clinicalpha.co.uk', staffBaseUrl(), siteUrl(), ...extra])]
}

/** True when served over plain http on this machine (local tests only). */
export const isLocalHttp = () => /^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(staffBaseUrl())
