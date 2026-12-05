/**
 * POST /api/contact: saves an administrative enquiry to the Upstash Redis list
 * `contact_submissions` (existing integration, kept). When RESEND_API_KEY and CONTACT_INBOX
 * (or BOOKING_INBOX) are set, it also emails a plain-text notification to that inbox, so
 * enquiries are not left unread. A failed notification does not lose the saved enquiry.
 * See docs/launch/OPERATING_GUIDE.md. No marketing consent is collected or required.
 *
 * Compiled directly by Vercel as CommonJS, so it uses require().
 */
/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-explicit-any */
const { randomUUID } = require('crypto')
const { Redis } = require('@upstash/redis')

const ENQUIRY_TYPES = ['appointment-admin', 'business', 'press', 'website', 'other']
const MAX_BODY_BYTES = 6000

// eslint-disable-next-line no-control-regex
const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max) : '')
const isEmail = (value: string) => value.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(value)

async function readBody(req: any) {
  if (req.body) {
    const text = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
    if (text.length > MAX_BODY_BYTES) throw new Error('too large')
    return typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  }
  const chunks: Buffer[] = []
  let size = 0
  await new Promise<void>((resolve, reject) => {
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > MAX_BODY_BYTES) reject(new Error('too large'))
      else chunks.push(chunk)
    })
    req.on('end', () => resolve())
    req.on('error', reject)
  })
  if (!chunks.length) return {}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'))
}

function originAllowed(req: any) {
  const origin = String(req.headers?.origin ?? '')
  const host = String(req.headers?.['x-forwarded-host'] ?? req.headers?.host ?? '')
  const extra = (process.env.ALLOWED_ORIGINS || '').split(',').map((o: string) => o.trim()).filter(Boolean)
  try {
    return ['https://clinicalpha.co.uk', 'https://www.clinicalpha.co.uk', ...extra].includes(origin) || new URL(origin).host === host
  } catch {
    return false
  }
}

async function notifyInbox(entry: { name: string; email: string; enquiry: string; message: string }) {
  const apiKey = process.env.RESEND_API_KEY
  const inbox = process.env.CONTACT_INBOX || process.env.BOOKING_INBOX
  if (!apiKey || !inbox) return
  try {
    const response = await fetch(`${process.env.RESEND_API_URL || 'https://api.resend.com'}/emails`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.CONTACT_FROM_EMAIL || 'Clinic Alpha website <bookings@clinicalpha.co.uk>',
        to: [inbox],
        reply_to: entry.email,
        subject: `Website enquiry (${entry.enquiry})`,
        text: `Name: ${entry.name}\nEmail: ${entry.email}\nType: ${entry.enquiry}\n\n${entry.message}\n\nSaved in contact_submissions. Reply from the clinic inbox.`,
      }),
    })
    if (!response.ok) console.error('contact: notification rejected', response.status)
  } catch {
    console.error('contact: notification failed')
  }
}

module.exports = async function handler(req: any, res: any) {
  res.setHeader?.('Cache-Control', 'no-store')
  res.setHeader?.('X-Robots-Tag', 'noindex')
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }
  if (!originAllowed(req)) {
    res.status(403).json({ error: 'Forbidden' })
    return
  }

  try {
    const payload = await readBody(req)
    const name = clean(payload.name, 80)
    const email = clean(payload.email, 254).toLowerCase()
    const enquiry = ENQUIRY_TYPES.includes(payload.enquiry) ? payload.enquiry : ''
    const message = clean(payload.message, 1500)

    if (!name || !isEmail(email) || !enquiry || !message) {
      res.status(400).json({ error: 'Missing required fields' })
      return
    }

    const url = process.env.REPORT_KV_REST_API_URL
    const token = process.env.REPORT_KV_REST_API_TOKEN
    const redis = url && token ? new Redis({ url, token }) : Redis.fromEnv()
    await redis.lpush(
      'contact_submissions',
      JSON.stringify({ id: randomUUID(), name, email, enquiry, message, submittedAt: new Date().toISOString() })
    )
    await notifyInbox({ name, email, enquiry, message })
    res.status(200).json({ ok: true })
  } catch (error) {
    console.error('contact: failed to save', error instanceof Error ? error.message : 'unknown')
    res.status(500).json({ error: 'Failed to save submission' })
  }
}
