/**
 * POST /api/booking-request: forwards an appointment request to the clinic's inbox.
 *
 * SOURCE FILE. Vercel runs the bundled copy at api/booking-request.js, rebuilt by
 * `npm run build:api` (also part of `npm run build`). Commit both when this changes.
 *
 * Collects administrative details only (no clinical information). Nothing is stored in a
 * database: the request is emailed to BOOKING_INBOX through Resend. Redis holds only rate-limit
 * counters (hashed keys) and a 24-hour duplicate-submission marker keyed by a random request id.
 *
 * Responses: 200 { ok, reference } only after the email provider accepted the message;
 * 400 invalid input; 403 wrong origin; 429 too many requests; 502 provider failure;
 * 503 not configured or a dependency is down. All responses are no-store.
 *
 * Environment: RESEND_API_KEY, BOOKING_INBOX (required); BOOKING_FROM_EMAIL, RESEND_API_URL,
 * REPORT_KV_REST_API_URL / REPORT_KV_REST_API_TOKEN, ALLOWED_ORIGINS (comma-separated).
 */
import { bookingReceipt } from './booking-receipt'
import { createHash } from 'crypto'
import { Redis } from '@upstash/redis'
import { AVAILABILITY_OPTIONS, CONTACT_OPTIONS, REQUEST_TYPES, SOURCE_OPTIONS, labelOf, referenceFor, sanitizeRequest } from '../src/booking/request'
import { CLINIC } from '../src/config/clinic'
import { esc, originAllowed, readBody } from './http'

/* eslint-disable @typescript-eslint/no-explicit-any */

const LIMIT_PER_IP_PER_HOUR = 5
const DEFAULT_FROM = 'Clinic Alpha <bookings@clinicalpha.co.uk>'

function send(res: any, status: number, body: Record<string, unknown>) {
  res.setHeader?.('Cache-Control', 'no-store')
  res.setHeader?.('X-Robots-Tag', 'noindex')
  res.status(status).json(body)
}

function redisClient() {
  const url = process.env.REPORT_KV_REST_API_URL
  const token = process.env.REPORT_KV_REST_API_TOKEN
  return url && token ? new Redis({ url, token }) : Redis.fromEnv()
}

async function handler(req: any, res: any) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' })
  if (!originAllowed(req)) return send(res, 403, { error: 'This form must be sent from the Clinic Alpha website.' })

  let body: any
  try {
    body = await readBody(req)
  } catch {
    return send(res, 400, { error: 'Invalid request' })
  }

  // Honeypot: real people never fill the hidden "website" field.
  if (typeof body?.website === 'string' && body.website.trim()) return send(res, 200, { ok: true, reference: 'RECEIVED' })

  const request = sanitizeRequest(body, CLINIC.campaignCodes)
  if (!request) return send(res, 400, { error: 'Please check the highlighted details and try again.' })

  const apiKey = process.env.RESEND_API_KEY
  const inbox = process.env.BOOKING_INBOX
  if (!apiKey || !inbox) {
    console.error('booking-request: RESEND_API_KEY or BOOKING_INBOX not set')
    return send(res, 503, { error: 'unavailable' })
  }

  let redis: Redis
  const marker = `booking_req:${request.requestId}`
  try {
    redis = redisClient()
    const ip = String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim() || 'unknown'
    const ipKey = `booking_rl:ip:${createHash('sha256').update(ip).digest('hex').slice(0, 32)}`
    const count = await redis.incr(ipKey)
    if (count === 1) await redis.expire(ipKey, 3600)
    if (count > LIMIT_PER_IP_PER_HOUR) return send(res, 429, { error: 'Too many requests from this connection. Please try again later or contact the clinic.' })
    const first = await redis.set(marker, '1', { nx: true, ex: 86400 })
    if (first === null) return send(res, 200, { ok: true, duplicate: true, reference: referenceFor(request.requestId) })
  } catch (error) {
    console.error('booking-request: redis unavailable', error instanceof Error ? error.message : 'unknown')
    return send(res, 503, { error: 'unavailable' })
  }

  const reference = referenceFor(request.requestId)
  const from = process.env.BOOKING_FROM_EMAIL || process.env.REPORT_FROM_EMAIL || DEFAULT_FROM
  const endpoint = (process.env.RESEND_API_URL || 'https://api.resend.com') + '/emails'
  const headers = { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }
  const rows: [string, string][] = [
    ['Reference', reference],
    ['Request', labelOf(REQUEST_TYPES, request.type)],
    ['Name', request.name],
    ['Email', request.email],
    ['Phone', request.phone || 'Not given'],
    ['Prefers', labelOf(CONTACT_OPTIONS, request.contactPreference) || 'No preference'],
    ['Availability', request.availability.map((id) => labelOf(AVAILABILITY_OPTIONS, id)).join(', ') || 'Not given'],
    ['Heard about us', labelOf(SOURCE_OPTIONS, request.source) || 'Not answered'],
    ...(request.campaignCode ? ([['Campaign code', request.campaignCode]] as [string, string][]) : []),
  ]
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#192433">
<p><b>New appointment request</b> received ${esc(new Date().toLocaleString('en-GB', { timeZone: 'Europe/London' }))} (UK time).</p>
<table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="color:#4B5566">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>
<p style="color:#4B5566">Reply to this email to contact the person. No slot has been reserved. They were told nothing is booked or paid until you send a booking link.</p></div>`
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n')

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        from,
        to: [inbox],
        reply_to: request.email,
        subject: `Appointment request ${reference} (${request.type === 'new' ? 'new patient' : 'follow-up'})`,
        html,
        text,
      }),
    })
    if (!response.ok) throw new Error(`provider ${response.status}`)
  } catch (error) {
    console.error('booking-request: send failed', error instanceof Error ? error.message : 'unknown')
    try {
      await redis.del(marker)
    } catch {
      /* the marker expires on its own */
    }
    return send(res, 502, { error: 'send-failed' })
  }

  // The clinic already has the request. Keep the duplicate marker even if the receipt fails.
  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { ...headers, 'Idempotency-Key': 'receipt-' + request.requestId },
      signal: AbortSignal.timeout(5000),
      body: JSON.stringify({
        from,
        to: [request.email],
        reply_to: inbox,
        ...bookingReceipt(request.name, reference, request.type !== 'new', inbox),
      }),
    })
    if (!response.ok) console.error('booking-request: receipt rejected', response.status)
  } catch {
    console.error('booking-request: receipt delivery failed')
  }

  return send(res, 200, { ok: true, reference })
}

module.exports = handler
