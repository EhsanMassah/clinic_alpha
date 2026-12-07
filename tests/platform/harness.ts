/**
 * Test harness for the platform API: a real PostgreSQL (PGlite) with migrations and seed data,
 * the real request handler on a local HTTP server, a mock email provider that records messages,
 * and a cookie-keeping client per simulated person. Synthetic data only.
 */
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { randomBytes } from 'node:crypto'
import pg from 'pg'
// @ts-expect-error plain ESM script without types
import { startLocalDatabase } from '../../scripts/local-db.mjs'
// @ts-expect-error plain ESM script without types
import { bootstrapOwner } from '../../scripts/staff-bootstrap.mjs'
import { createOTP } from '@better-auth/utils/otp'
import { base32 } from '@better-auth/utils/base32'

export type Email = { to: string[]; subject: string; text: string; html: string; reply_to?: string; attachments?: unknown[] }

export type Platform = {
  base: string
  db: pg.Pool
  emails: Email[]
  /** Return true for messages the mock provider should reject with a 500. */
  failEmail: { when: ((m: Email) => boolean) | null }
  client: () => Client
  stop: () => Promise<void>
}

const listen = (server: Server) => new Promise<number>((resolve) => server.listen(0, '127.0.0.1', () => resolve((server.address() as AddressInfo).port)))

export async function startPlatform(): Promise<Platform> {
  const emails: Email[] = []
  const failEmail: Platform['failEmail'] = { when: null }
  const seenKeys = new Set<string>()
  const resend = createServer((req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', () => {
      const message = JSON.parse(body) as Email
      if (failEmail.when?.(message)) {
        res.statusCode = 500
        return res.end('{}')
      }
      // Like Resend: a repeated idempotency key is not delivered twice.
      const key = String(req.headers['idempotency-key'] ?? '')
      if (key && seenKeys.has(key)) {
        res.statusCode = 409
        return res.end('{}')
      }
      if (key) seenKeys.add(key)
      emails.push(message)
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ id: 'mock-' + emails.length }))
    })
  })
  const resendPort = await listen(resend)

  const dbPort = 40_000 + Math.floor(Math.random() * 10_000)
  const local = await startLocalDatabase({ port: dbPort })

  const app = createServer()
  const appPort = await listen(app)
  const base = `http://127.0.0.1:${appPort}`
  Object.assign(process.env, {
    DATABASE_URL: local.url,
    // PGlite's socket server can't interleave queries from several connections; real PostgreSQL can.
    DATABASE_POOL_MAX: '1',
    STAFF_AUTH_SECRET: randomBytes(32).toString('base64url'),
    STAFF_AUTH_URL: base,
    SITE_URL: base,
    ALLOWED_ORIGINS: base,
    RESEND_API_KEY: 'test-key',
    RESEND_API_URL: `http://127.0.0.1:${resendPort}`,
    BOOKING_INBOX: 'clinic@inbox.test',
    BOOKING_ENGINE: 'legacy',
    CRON_SECRET: 'test-cron-secret-0123456789abcdef',
  })
  const { handler } = await import('../../server/platform/app')
  app.on('request', (req, res) => {
    // Same rewrites as vercel.json.
    const url = new URL(req.url ?? '/', base)
    const m = url.pathname.match(/^\/api\/v1\/(.*)$/) ?? url.pathname.match(/^\/api\/(staff\/auth\/.*)$/)
    if (!m) {
      res.statusCode = 404
      return res.end()
    }
    url.searchParams.set('route', m[1])
    req.url = '/api/platform?' + url.searchParams.toString()
    void handler(req, res)
  })

  const db = new pg.Pool({ connectionString: local.url, max: 2 })
  return {
    base,
    db,
    emails,
    failEmail,
    client: () => new Client(base),
    async stop() {
      const { closePool } = await import('../../server/platform/db')
      const { resetStaffAuth } = await import('../../server/platform/auth')
      const { setClock } = await import('../../server/platform/clock')
      setClock(null)
      await closePool()
      resetStaffAuth()
      await db.end()
      await new Promise((r) => app.close(r))
      await new Promise((r) => resend.close(r))
      await local.stop()
    },
  }
}

/** A browser-like client: keeps cookies and sends the site's Origin header. */
export class Client {
  cookies = new Map<string, string>()
  /** Each simulated person connects from their own address, as on the real site. */
  ip = `198.51.100.${Math.floor(Math.random() * 250) + 1}, 10.0.0.${Math.floor(Math.random() * 250) + 1}`
  constructor(private base: string) {}

  async request(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
    const response = await fetch(this.base + path, {
      method,
      redirect: 'manual',
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        origin: this.base,
        'x-forwarded-for': this.ip,
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join('; '),
        ...headers,
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    })
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(';')
      const i = pair.indexOf('=')
      const name = pair.slice(0, i)
      const value = pair.slice(i + 1)
      if (!value || /max-age=0/i.test(cookie)) this.cookies.delete(name)
      else this.cookies.set(name, value)
    }
    const text = await response.text()
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    let json: any = null
    try {
      json = text ? JSON.parse(text) : null
    } catch {
      json = null
    }
    return { status: response.status, json, headers: response.headers }
  }
  get = (path: string) => this.request('GET', path)
  post = (path: string, body: unknown = {}, headers?: Record<string, string>) => this.request('POST', path, body, headers)

  signIn(email: string, password: string) {
    return this.post('/api/staff/auth/sign-in/email', { email, password })
  }

  /** Enrols TOTP for the signed-in person and returns the secret for later sign-ins. */
  async enrolMfa(password: string) {
    const enabled = await this.post('/api/staff/auth/two-factor/enable', { password })
    if (enabled.status !== 200) throw new Error('enable failed ' + enabled.status + JSON.stringify(enabled.json))
    const secret = new URL(enabled.json.totpURI).searchParams.get('secret')!
    const verify = await this.post('/api/staff/auth/two-factor/verify-totp', { code: await totp(secret) })
    if (verify.status !== 200) throw new Error('verify failed ' + verify.status + JSON.stringify(verify.json))
    return { secret, backupCodes: enabled.json.backupCodes as string[] }
  }
}

/** Current code from the base32 secret in the otpauth URI, as an authenticator app would. */
export const totp = (secret: string) => createOTP(base32.decode(secret)).totp()

export const OWNER = { email: 'owner@example.test', name: 'Synthetic Owner', password: 'synthetic-owner-pass-1' }

export async function createOwner(platform: Platform) {
  await bootstrapOwner(process.env.DATABASE_URL, OWNER)
  const owner = platform.client()
  const signIn = await owner.signIn(OWNER.email, OWNER.password)
  if (signIn.status !== 200) throw new Error('owner sign-in failed')
  const { secret } = await owner.enrolMfa(OWNER.password)
  return { owner, secret }
}

/** Follows the emailed set-password link the way a person would, then sets a password. */
export async function setPasswordFromEmail(platform: Platform, to: string, password: string) {
  const email = [...platform.emails].reverse().find((e) => e.to.includes(to))
  if (!email) throw new Error('no email to ' + to)
  const link = email.text.match(/https?:\/\/\S+\/api\/staff\/auth\/reset-password\/\S+/)?.[0]
  if (!link) throw new Error('no link in email')
  const person = platform.client()
  const redirect = await person.request('GET', new URL(link).pathname + new URL(link).search)
  const token = new URL(redirect.headers.get('location')!, platform.base).searchParams.get('token')!
  const reset = await person.post('/api/staff/auth/reset-password', { newPassword: password, token })
  if (reset.status !== 200) throw new Error('reset failed ' + reset.status)
  return { redirect }
}
