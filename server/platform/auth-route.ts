/**
 * Passes /api/staff/auth/* to Better Auth, limited to the endpoints the staff workspace uses.
 * Sign-up, disabling two-factor and anything else are refused. Sign-in outcomes are audited.
 */
import { getPool } from './db'
import { STAFF_AUTH_BASE_PATH, staffAuth } from './auth'
import { audit, pseudonymise } from './audit'
import { staffBaseUrl } from './config'
import { ApiError, readRawBody, type Ctx } from './http'

const ALLOWED: Record<string, 'GET' | 'POST'> = {
  'get-session': 'GET',
  'sign-in/email': 'POST',
  'sign-out': 'POST',
  'two-factor/enable': 'POST',
  'two-factor/get-totp-uri': 'POST',
  'two-factor/verify-totp': 'POST',
  'two-factor/verify-backup-code': 'POST',
  'two-factor/generate-backup-codes': 'POST',
  'request-password-reset': 'POST',
  'reset-password': 'POST',
  'change-password': 'POST',
  'list-sessions': 'GET',
  'revoke-other-sessions': 'POST',
}

const AUDITED: Record<string, string> = {
  'sign-in/email': 'staff.sign_in.password',
  'two-factor/verify-totp': 'staff.sign_in.mfa',
  'two-factor/verify-backup-code': 'staff.sign_in.backup_code',
  'two-factor/enable': 'staff.mfa.enrol_started',
  'reset-password': 'staff.password.reset',
  'change-password': 'staff.password.change',
  'sign-out': 'staff.sign_out',
}

export async function handleStaffAuth(ctx: Ctx, path: string) {
  // The emailed link: GET /reset-password/<token>?callbackURL=... only checks the token and
  // redirects to the set-password page. It never consumes the token (link scanners are safe).
  const isResetCallback = ctx.method === 'GET' && /^reset-password\/[A-Za-z0-9_-]{10,64}$/.test(path)
  if (!isResetCallback && ALLOWED[path] !== ctx.method) throw new ApiError(404, 'not_found', 'Not found.')

  const search = new URLSearchParams(ctx.query).toString()
  const url = `${staffBaseUrl()}${STAFF_AUTH_BASE_PATH}/${path}${search ? '?' + search : ''}`
  const body = ctx.method === 'POST' ? await readRawBody(ctx.req, 8_000) : undefined
  const headers = new Headers(ctx.headers)
  headers.delete('content-length')
  const response = await staffAuth().handler(new Request(url, { method: ctx.method, headers, body }))

  const action = AUDITED[path]
  if (action) {
    let json: Record<string, unknown> | null = null
    try {
      json = (await response.clone().json()) as Record<string, unknown>
    } catch {
      json = null
    }
    const user = (json?.user ?? null) as { id?: string } | null
    let submittedEmail = ''
    try {
      submittedEmail = String((JSON.parse(body || '{}') as { email?: string }).email ?? '').toLowerCase()
    } catch {
      submittedEmail = ''
    }
    await audit(getPool(), {
      actorType: user?.id ? 'staff' : 'anonymous',
      actorId: user?.id ?? null,
      action: json?.twoFactorRedirect ? 'staff.sign_in.password_ok_mfa_pending' : action,
      outcome: response.ok ? 'success' : response.status === 429 ? 'denied' : 'failure',
      correlationId: ctx.correlationId,
      ip: ctx.ip,
      metadata: { status: response.status, ...(submittedEmail ? { emailHash: pseudonymise(submittedEmail) } : {}) },
    })
  }

  const { res } = ctx
  res.statusCode = response.status
  response.headers.forEach((value, key) => {
    if (key !== 'set-cookie' && key !== 'content-length' && key !== 'content-encoding') res.setHeader(key, value)
  })
  const cookies = response.headers.getSetCookie()
  if (cookies.length) res.setHeader('Set-Cookie', cookies)
  res.setHeader('Cache-Control', 'no-store, private')
  res.setHeader('X-Robots-Tag', 'noindex, nofollow')
  res.setHeader('X-Correlation-Id', ctx.correlationId)
  res.end(Buffer.from(await response.arrayBuffer()))
}
