/**
 * GET|POST jobs/dispatch: sends due outbox messages and tidies expired rows.
 * Called by Vercel Cron (which sends `Authorization: Bearer $CRON_SECRET`) or an operator.
 * Not a link: it changes nothing a person could trigger by following a URL without the secret.
 */
import { timingSafeEqual } from 'crypto'
import { getPool } from '../db'
import { ApiError, type Ctx } from '../http'
import { now } from '../clock'
import { dispatch } from '../booking/outbox'

function authorised(ctx: Ctx) {
  const secret = process.env.CRON_SECRET
  const given = ctx.headers.get('authorization') ?? ''
  if (!secret || secret.length < 24) return false
  const expected = Buffer.from(`Bearer ${secret}`)
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), expected)
}

async function run(ctx: Ctx) {
  if (!authorised(ctx)) throw new ApiError(401, 'unauthorised', 'Not allowed.')
  const sent = await dispatch({ limit: 50 })
  const db = getPool()
  const at = now()
  const tidied = {
    sessions: (await db.query(`delete from staff_sessions where "expiresAt" < $1`, [at])).rowCount,
    rateLimits: (await db.query(`delete from rate_limit_counters where window_start < $1::timestamptz - interval '2 days'`, [at])).rowCount,
    tokens: (await db.query(`delete from access_tokens where expires_at < $1::timestamptz - interval '30 days'`, [at])).rowCount,
  }
  return { sent, tidied }
}

export const jobRoutes = [
  { method: 'GET', path: /^jobs\/dispatch$/, skipOriginCheck: true, handler: run },
  { method: 'POST', path: /^jobs\/dispatch$/, skipOriginCheck: true, handler: run },
] as const
