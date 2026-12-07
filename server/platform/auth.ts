/**
 * Staff authentication: Better Auth (maintained, MIT) with TOTP two-factor authentication.
 *
 * - Accounts live in the clinic's own PostgreSQL (staff_* tables), so the clinic keeps control.
 * - Public sign-up is disabled. The owner adds staff; each person sets their own password from
 *   an emailed link and must enrol an authenticator app before they can do anything else.
 * - Session cookies are HttpOnly, SameSite=Strict and host-only, so admin.clinicalpha.co.uk
 *   cookies are never sent to the patient site. Sessions expire after 12 hours, or sooner when
 *   idle, and are revoked when a password is reset or the person is deactivated.
 * - Roles and capabilities are the clinic's own (server/platform/permissions.ts), not Better Auth's.
 */
import { betterAuth, type BetterAuthOptions } from 'better-auth'
import { twoFactor } from 'better-auth/plugins/two-factor'
import type pg from 'pg'
import { NotConfiguredError, getPool } from './db'
import { isLocalHttp, staffBaseUrl, trustedOrigins } from './config'
import { sendStaffAuthEmail } from './staff-email'

export const STAFF_AUTH_BASE_PATH = '/api/staff/auth'
const HOUR = 60 * 60

export function staffAuthOptions(pool: pg.Pool) {
  return {
    appName: 'Clinic Alpha',
    database: pool,
    secret: process.env.STAFF_AUTH_SECRET,
    baseURL: staffBaseUrl(),
    basePath: STAFF_AUTH_BASE_PATH,
    trustedOrigins: trustedOrigins(),
    telemetry: { enabled: false },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: HOUR,
      revokeSessionsOnPasswordReset: true,
      // Contains a one-time secret, so it is sent directly rather than stored in the outbox.
      sendResetPassword: async ({ user, url }) => {
        await sendStaffAuthEmail(user.email, user.name, url)
      },
    },
    user: {
      modelName: 'staff_users',
      additionalFields: {
        active: { type: 'boolean', required: false, defaultValue: true, input: false },
      },
    },
    session: {
      modelName: 'staff_sessions',
      expiresIn: 12 * HOUR,
      updateAge: HOUR / 2,
      freshAge: 10 * 60,
    },
    // Deactivated staff can never start a session, even with a correct password.
    databaseHooks: {
      session: {
        create: {
          before: async (session) => {
            const row = (await pool.query('select active from staff_users where id = $1', [session.userId])).rows[0]
            return row?.active === true ? undefined : false
          },
        },
      },
    },
    account: { modelName: 'staff_accounts' },
    verification: { modelName: 'staff_verifications' },
    rateLimit: {
      enabled: true,
      storage: 'database',
      modelName: 'staff_rate_limits',
      window: 60,
      max: 60,
      customRules: {
        '/sign-in/email': { window: 15 * 60, max: 10 },
        '/two-factor/verify-totp': { window: 15 * 60, max: 10 },
        '/two-factor/verify-backup-code': { window: 15 * 60, max: 5 },
        '/request-password-reset': { window: HOUR, max: 5 },
      },
    },
    advanced: {
      cookiePrefix: 'ca_staff',
      useSecureCookies: !isLocalHttp(),
      defaultCookieAttributes: { sameSite: 'strict', httpOnly: true, path: '/' },
      ipAddress: { ipAddressHeaders: ['x-forwarded-for', 'x-real-ip'] },
    },
    plugins: [
      twoFactor({
        issuer: 'Clinic Alpha',
        schema: { twoFactor: { modelName: 'staff_two_factors' } },
        backupCodeOptions: { amount: 10, length: 10 },
      }),
    ],
  } satisfies BetterAuthOptions
}

function create(pool: pg.Pool) {
  return betterAuth(staffAuthOptions(pool))
}

export type StaffAuth = ReturnType<typeof create>

let instance: StaffAuth | null = null

export function staffAuth(): StaffAuth {
  // Missing or too short (fewer than 32 characters): report the setting's name, never its value.
  if (!process.env.STAFF_AUTH_SECRET || process.env.STAFF_AUTH_SECRET.length < 32) throw new NotConfiguredError('STAFF_AUTH_SECRET')
  if (!instance) instance = create(getPool())
  return instance
}

/** For tests. */
export function resetStaffAuth() {
  instance = null
}
