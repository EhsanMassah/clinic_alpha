/**
 * HTTP plumbing for the platform function: request context, structured errors with correlation
 * IDs, body reading and CSRF/origin checks. Errors never include stack traces or other people's
 * details.
 */
import { randomUUID } from 'crypto'
import { trustedOrigins } from './config'

/* eslint-disable @typescript-eslint/no-explicit-any */

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public details?: Record<string, unknown>) {
    super(message)
  }
}

export type Ctx = {
  req: any
  res: any
  method: string
  /** Route below /api/v1/ (or staff/auth/... for Better Auth), without leading slash. */
  route: string
  query: Record<string, string>
  headers: Headers
  ip: string
  correlationId: string
  body: () => Promise<unknown>
}

const MAX_BODY = 32_000

export async function readRawBody(req: any, limit = MAX_BODY): Promise<string> {
  if (req.body !== undefined && req.body !== null) {
    const text = typeof req.body === 'string' ? req.body : Buffer.isBuffer(req.body) ? req.body.toString('utf8') : JSON.stringify(req.body)
    if (text.length > limit) throw new ApiError(413, 'too_large', 'The request is too large.')
    return text
  }
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new ApiError(413, 'too_large', 'The request is too large.')
    chunks.push(Buffer.from(chunk))
  }
  return Buffer.concat(chunks).toString('utf8')
}

export function toHeaders(req: any) {
  const headers = new Headers()
  for (const [key, value] of Object.entries(req.headers ?? {})) {
    if (Array.isArray(value)) value.forEach((v) => headers.append(key, String(v)))
    else if (value !== undefined) headers.set(key, String(value))
  }
  return headers
}

export function queryOf(req: any): Record<string, string> {
  try {
    return Object.fromEntries(new URL(req.url ?? '/', 'http://local').searchParams)
  } catch {
    return {}
  }
}

export function createCtx(req: any, res: any): Ctx {
  const query = queryOf(req)
  const route = String(query.route ?? '').replace(/^\/+|\/+$/g, '')
  delete query.route
  let cached: Promise<unknown> | null = null
  return {
    req,
    res,
    method: String(req.method ?? 'GET').toUpperCase(),
    route,
    query,
    headers: toHeaders(req),
    ip: String(req.headers?.['x-forwarded-for'] ?? '').split(',')[0].trim() || 'unknown',
    correlationId: randomUUID(),
    body: () =>
      (cached ??= readRawBody(req).then((text) => {
        if (!text) return {}
        try {
          return JSON.parse(text)
        } catch {
          throw new ApiError(400, 'invalid_json', 'The request body is not valid JSON.')
        }
      })),
  }
}

/** State-changing requests must come from a trusted origin and send JSON. */
export function assertSameOrigin(ctx: Ctx) {
  if (ctx.method === 'GET' || ctx.method === 'HEAD') return
  const origin = ctx.headers.get('origin') ?? ''
  const host = ctx.headers.get('x-forwarded-host') ?? ctx.headers.get('host') ?? ''
  let sameHost = false
  try {
    sameHost = !!origin && new URL(origin).host === host
  } catch {
    sameHost = false
  }
  if (!origin || !(trustedOrigins().includes(origin) || sameHost)) throw new ApiError(403, 'bad_origin', 'This request must come from the Clinic Alpha website.')
  const type = ctx.headers.get('content-type') ?? ''
  if (!type.startsWith('application/json')) throw new ApiError(415, 'json_required', 'Send the request as JSON.')
}

export function sendJson(ctx: Ctx, status: number, body: unknown) {
  const { res } = ctx
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store, private')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  res.setHeader('X-Correlation-Id', ctx.correlationId)
  res.end(JSON.stringify(body))
}

export function sendError(ctx: Ctx, error: unknown) {
  if (error instanceof ApiError) {
    return sendJson(ctx, error.status, { error: { code: error.code, message: error.message, ...(error.details ? { details: error.details } : {}) }, correlationId: ctx.correlationId })
  }
  // Log the type and correlation ID only: messages can contain query values.
  // Name and code only (e.g. a PostgreSQL error code): messages can contain query values.
  const code = error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : ''
  console.error('platform: unexpected error', ctx.correlationId, error instanceof Error ? error.name : 'unknown', code)
  if (process.env.PLATFORM_DEBUG_ERRORS === '1') console.error(error)
  return sendJson(ctx, 500, { error: { code: 'internal', message: 'Something went wrong. Please try again.' }, correlationId: ctx.correlationId })
}

// ---------------------------------------------------------------- input helpers

export function text(value: unknown, field: string, { min = 1, max = 200 } = {}) {
  // eslint-disable-next-line no-control-regex
  const v = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim() : ''
  if (v.length < min || v.length > max) throw new ApiError(400, 'invalid_input', `Check ${field}.`, { field })
  return v
}

export function email(value: unknown, field = 'email') {
  const v = text(value, field, { max: 254 }).toLowerCase()
  if (!/^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(v)) throw new ApiError(400, 'invalid_input', 'Enter an email address in the format name@example.com.', { field })
  return v
}
