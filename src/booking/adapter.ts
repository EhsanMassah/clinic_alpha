import type { BookingRequest } from './request'

export type SubmitResult =
  | { status: 'sent'; reference: string; duplicate?: boolean }
  | { status: 'invalid'; message: string }
  | { status: 'rate-limited'; message: string }
  | { status: 'unavailable' }
  | { status: 'failed' }

/**
 * Local test adapter: compiled in only for non-production builds started with
 * BOOKING_ADAPTER=test (see vite.config.ts). It sends nothing. Use these synthetic addresses:
 *   anything@fail.test         -> sending fails, form offers retry
 *   anything@unavailable.test  -> service unavailable state
 *   anything else              -> acknowledged
 */
export const USING_TEST_ADAPTER = typeof __BOOKING_TEST_ADAPTER__ === 'boolean' && __BOOKING_TEST_ADAPTER__

async function testAdapter(request: BookingRequest): Promise<SubmitResult> {
  await new Promise((resolve) => setTimeout(resolve, 500))
  if (request.email.endsWith('@fail.test')) return { status: 'failed' }
  if (request.email.endsWith('@unavailable.test')) return { status: 'unavailable' }
  return { status: 'sent', reference: request.requestId.replace(/-/g, '').slice(0, 6).toUpperCase() }
}

async function liveAdapter(request: BookingRequest & { website: string }): Promise<SubmitResult> {
  let response: Response
  try {
    response = await fetch('/api/booking-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      credentials: 'same-origin',
      cache: 'no-store',
    })
  } catch {
    return { status: 'failed' }
  }
  const data = (await response.json().catch(() => null)) as { reference?: string; duplicate?: boolean; error?: string } | null
  if (response.ok && data?.reference) return { status: 'sent', reference: data.reference, duplicate: data.duplicate }
  if (response.status === 400) return { status: 'invalid', message: data?.error ?? 'Please check your details.' }
  if (response.status === 429) return { status: 'rate-limited', message: data?.error ?? 'Too many requests. Please try again later.' }
  if (response.status === 503 || response.status === 404) return { status: 'unavailable' }
  return { status: 'failed' }
}

export function submitBookingRequest(request: BookingRequest, honeypot: string) {
  return USING_TEST_ADAPTER ? testAdapter(request) : liveAdapter({ ...request, website: honeypot })
}

export function newRequestId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
}
