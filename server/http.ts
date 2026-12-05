/* Shared helpers for the serverless functions in server/. */
/* eslint-disable @typescript-eslint/no-explicit-any */

const MAX_BODY_BYTES = 4_000

export const esc = (value: unknown) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

export async function readBody(req: any, limit = MAX_BODY_BYTES): Promise<unknown> {
  if (req.body) {
    const text = typeof req.body === 'string' ? req.body : JSON.stringify(req.body)
    if (text.length > limit) throw new Error('too large')
    return typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  }
  const chunks: Buffer[] = []
  let size = 0
  await new Promise<void>((resolve, reject) => {
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) reject(new Error('too large'))
      else chunks.push(chunk)
    })
    req.on('end', () => resolve())
    req.on('error', reject)
  })
  return chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}
}

/** Same-origin check: blocks cross-site form posts (CSRF) from other websites. */
export function originAllowed(req: any, extra = process.env.ALLOWED_ORIGINS) {
  const origin = String(req.headers?.origin ?? '')
  if (!origin) return false
  const host = String(req.headers?.['x-forwarded-host'] ?? req.headers?.host ?? '')
  const allowed = new Set(['https://clinicalpha.co.uk', 'https://www.clinicalpha.co.uk', ...(extra ? extra.split(',').map((o) => o.trim()) : [])])
  try {
    return allowed.has(origin) || new URL(origin).host === host
  } catch {
    return false
  }
}

