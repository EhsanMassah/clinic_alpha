/**
 * Server configuration for the clinic platform (booking ledger, staff workspace).
 * Read from environment variables only. Never log values from here.
 */

export type BookingEngine = 'off' | 'pilot' | 'native'

/**
 * Server-enforced online booking switch (BOOKING_ENGINE).
 * - off:    online booking is closed; /book shows the request form. Booking endpoints refuse all calls.
 *           ("legacy", the old name, means the same.)
 * - pilot:  only approved testers (PILOT_TESTER_EMAILS) can book, at /book?via=pilot.
 * - native: online booking is open to everyone.
 * Independent of SITE_MODE, which only controls content marks and indexing.
 */
export function bookingEngine(): BookingEngine {
  const value = (process.env.BOOKING_ENGINE || 'off').trim()
  return value === 'pilot' || value === 'native' ? value : 'off'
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
