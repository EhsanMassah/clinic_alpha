import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getMigrations } from 'better-auth/db/migration'
import { OWNER, createOwner, setPasswordFromEmail, startPlatform, totp, type Client, type Platform } from './harness'

let platform: Platform
let owner: Client
let ownerSecret: string

beforeAll(async () => {
  platform = await startPlatform()
  ;({ owner, secret: ownerSecret } = await createOwner(platform))
}, 60_000)

afterAll(async () => platform?.stop())

describe('schema', () => {
  it('matches what Better Auth expects (no drift between migrations and auth config)', async () => {
    const { staffAuthOptions } = await import('../../server/platform/auth')
    const { toBeCreated, toBeAdded } = await getMigrations(staffAuthOptions(platform.db) as never)
    expect(toBeCreated).toEqual([])
    expect(toBeAdded).toEqual([])
  })

  it('keeps the audit log append-only', async () => {
    await expect(platform.db.query(`update audit_events set reason = 'x'`)).rejects.toThrow(/append-only/)
    await expect(platform.db.query(`delete from audit_events`)).rejects.toThrow(/append-only/)
  })

  it('stores prices in pence from the clinic facts', async () => {
    const rows = (await platform.db.query(`select s.code, v.price_pence from services s join service_versions v on v.service_id = s.id order by s.code`)).rows
    expect(rows).toEqual([
      { code: 'follow-up', price_pence: 16500 },
      { code: 'initial-consultation', price_pence: 19500 },
      { code: 'intro-call', price_pence: 0 },
    ])
  })
})

describe('booking engine flag', () => {
  it('defaults to off (online booking closed, request form only)', async () => {
    const res = await platform.client().get('/api/v1/booking/config')
    expect(res.json).toEqual({ engine: 'off' })
    expect(res.headers.get('cache-control')).toContain('no-store')
  })
})

describe('staff sign-in and MFA', () => {
  it('refuses public sign-up and turning MFA off', async () => {
    const anon = platform.client()
    expect((await anon.post('/api/staff/auth/sign-up/email', { email: 'x@example.test', password: 'whatever-long-pass', name: 'X' })).status).toBe(404)
    expect((await owner.post('/api/staff/auth/two-factor/disable', { password: OWNER.password })).status).toBe(404)
  })

  it('requires the authenticator code once MFA is enrolled, and audits both steps', async () => {
    const person = platform.client()
    const first = await person.signIn(OWNER.email, OWNER.password)
    expect(first.json.twoFactorRedirect).toBe(true)
    expect((await person.get('/api/v1/staff/me')).status).toBe(401)
    expect((await person.post('/api/staff/auth/two-factor/verify-totp', { code: '000000' })).status).not.toBe(200)
    expect((await person.post('/api/staff/auth/two-factor/verify-totp', { code: await totp(ownerSecret) })).status).toBe(200)
    const me = await person.get('/api/v1/staff/me')
    expect(me.json).toMatchObject({ email: OWNER.email, mfaEnabled: true, roles: ['owner'] })
    expect(me.json.capabilities).not.toContain('requests.review')
    expect(me.json.capabilities).not.toContain('clinical.read')
    const actions = (await platform.db.query(`select action, outcome from audit_events where action like 'staff.sign_in%' order by id`)).rows
    expect(actions).toEqual(expect.arrayContaining([{ action: 'staff.sign_in.password_ok_mfa_pending', outcome: 'success' }, { action: 'staff.sign_in.mfa', outcome: 'failure' }, { action: 'staff.sign_in.mfa', outcome: 'success' }]))
  })

  it('rejects a wrong password without revealing whether the account exists', async () => {
    const a = await platform.client().signIn(OWNER.email, 'wrong-password-123')
    const b = await platform.client().signIn('nobody@example.test', 'wrong-password-123')
    expect(a.status).toBe(401)
    expect(b.status).toBe(401)
    expect(a.json.message).toBe(b.json.message)
  })

  it('refuses state changes from another website', async () => {
    const res = await owner.post('/api/v1/staff/users', { name: 'A', email: 'a@example.test', roles: ['finance'] }, { origin: 'https://evil.example' })
    expect(res.status).toBe(403)
  })
})

describe('staff management', () => {
  const ADMIN = { email: 'admin@example.test', name: 'Synthetic Administrator', password: 'synthetic-admin-pass-1' }
  let admin: Client

  it('adds a person, who sets their own password from the email and must enrol MFA', async () => {
    const created = await owner.post('/api/v1/staff/users', { name: ADMIN.name, email: ADMIN.email, roles: ['administrator'] })
    expect(created.status).toBe(200)
    expect(created.json.emailSent).toBe(true)
    const mail = platform.emails.at(-1)!
    expect(mail.subject).not.toMatch(/token|password reset/i)
    const { redirect } = await setPasswordFromEmail(platform, ADMIN.email, ADMIN.password)
    expect(redirect.status).toBe(302)
    expect(redirect.headers.get('location')).toMatch(/\/admin\/set-password\?token=/)

    admin = platform.client()
    expect((await admin.signIn(ADMIN.email, ADMIN.password)).status).toBe(200)
    const blocked = await admin.get('/api/v1/staff/roles')
    expect(blocked.status).toBe(403)
    expect(blocked.json.error.code).toBe('mfa_required')
    await admin.enrolMfa(ADMIN.password)
    expect((await admin.get('/api/v1/staff/roles')).status).toBe(200)
  })

  it('a used set-password link cannot be reused', async () => {
    const mail = [...platform.emails].reverse().find((e) => e.to.includes(ADMIN.email))!
    const link = new URL(mail.text.match(/https?:\/\/\S+\/api\/staff\/auth\/reset-password\/\S+/)![0])
    const redirect = await platform.client().request('GET', link.pathname + link.search)
    expect(redirect.headers.get('location')).toMatch(/error=INVALID_TOKEN/)
  })

  it('an administrator cannot manage staff or read the audit log; the denial is audited', async () => {
    expect((await admin.get('/api/v1/staff/users')).status).toBe(403)
    expect((await admin.get('/api/v1/staff/audit')).status).toBe(403)
    expect((await admin.post('/api/v1/staff/users', { name: 'X', email: 'x@example.test', roles: ['owner'] })).status).toBe(403)
    const denied = (await platform.db.query(`select reason from audit_events where action = 'staff.access_denied' order by id`)).rows.map((r) => r.reason)
    expect(denied).toEqual(expect.arrayContaining(['staff.manage', 'audit.read']))
  })

  it('never leaves the clinic without an active owner', async () => {
    const me = (await owner.get('/api/v1/staff/me')).json
    const demote = await owner.post(`/api/v1/staff/users/${me.id}/roles`, { roles: ['clinician'] })
    expect(demote.status).toBe(409)
    expect(demote.json.error.code).toBe('last_owner')
    expect((await owner.post(`/api/v1/staff/users/${me.id}/deactivate`, { reason: 'Testing the guard' })).status).toBe(409)
    // Owner + clinician is allowed, and grants clinical capabilities only through the clinician role.
    expect((await owner.post(`/api/v1/staff/users/${me.id}/roles`, { roles: ['owner', 'clinician'] })).status).toBe(200)
    expect((await owner.get('/api/v1/staff/me')).json.capabilities).toContain('requests.review')
  })

  it('deactivating someone ends their sessions and blocks sign-in', async () => {
    const list = (await owner.get('/api/v1/staff/users')).json.users
    const target = list.find((u: { email: string }) => u.email === ADMIN.email)
    expect((await owner.post(`/api/v1/staff/users/${target.id}/deactivate`, { reason: 'Left the clinic' })).status).toBe(200)
    expect((await admin.get('/api/v1/staff/me')).status).toBe(401)
    const again = await platform.client().signIn(ADMIN.email, ADMIN.password)
    expect(again.status).not.toBe(200)
    const event = (await platform.db.query(`select reason from audit_events where action = 'staff.user.deactivated'`)).rows[0]
    expect(event.reason).toBe('Left the clinic')
  })

  it('reading the audit log is itself audited and shows no secrets', async () => {
    const res = await owner.get('/api/v1/staff/audit')
    expect(res.status).toBe(200)
    expect(JSON.stringify(res.json)).not.toMatch(/synthetic-admin-pass|synthetic-owner-pass|token=/)
    expect(JSON.stringify(res.json)).not.toContain(ADMIN.email)
    const reads = (await platform.db.query(`select count(*)::int n from audit_events where action = 'audit.read'`)).rows[0].n
    expect(reads).toBeGreaterThan(0)
  })
})

describe('configuration errors', () => {
  it('names a missing or too-short sign-in secret instead of failing with a generic error', async () => {
    const { resetStaffAuth } = await import('../../server/platform/auth')
    const saved = process.env.STAFF_AUTH_SECRET
    try {
      for (const value of [undefined, 'too-short']) {
        if (value === undefined) delete process.env.STAFF_AUTH_SECRET
        else process.env.STAFF_AUTH_SECRET = value
        resetStaffAuth()
        const res = await platform.client().get('/api/v1/staff/me')
        expect(res.status).toBe(503)
        expect(res.json.error).toMatchObject({ code: 'not_configured', details: { missing: 'STAFF_AUTH_SECRET' } })
        expect(JSON.stringify(res.json)).not.toContain('too-short')
      }
    } finally {
      process.env.STAFF_AUTH_SECRET = saved
      resetStaffAuth()
    }
  })
})
