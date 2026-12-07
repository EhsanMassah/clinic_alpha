import { bookingEngine, pilotTesters } from '../config'
import { ApiError } from '../http'

/**
 * Server-enforced switch between Pabau (legacy) and native booking. In legacy mode native
 * bookings are refused even if someone calls the API directly; in pilot mode only approved
 * testers' email addresses are accepted.
 */
export function assertNativeBookingAllowed(email?: string) {
  const engine = bookingEngine()
  if (engine === 'native') return
  if (engine === 'pilot' && email && pilotTesters().has(email.toLowerCase())) return
  if (engine === 'pilot' && !email) return // browsing availability is harmless
  throw new ApiError(404, 'booking_unavailable', 'Online booking on this site isn’t open yet.')
}
