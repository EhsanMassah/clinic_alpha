/** Fixed-window rate limits stored in PostgreSQL, keyed by a keyed hash (never a raw IP or email). */
import { pseudonymise } from './audit'
import type { Queryable } from './db'
import { ApiError } from './http'
import { now } from './clock'

export async function rateLimit(db: Queryable, scope: string, identity: string, limit: number, windowSeconds: number) {
  const key = `${scope}:${pseudonymise(identity)}`
  const at = now()
  const row = (
    await db.query(
      `insert into rate_limit_counters (key, window_start, count) values ($1, $2, 1)
       on conflict (key) do update set
         count = case when rate_limit_counters.window_start < $2::timestamptz - make_interval(secs => $3) then 1 else rate_limit_counters.count + 1 end,
         window_start = case when rate_limit_counters.window_start < $2::timestamptz - make_interval(secs => $3) then $2 else rate_limit_counters.window_start end
       returning count`,
      [key, at, windowSeconds]
    )
  ).rows[0]
  if (row.count > limit) throw new ApiError(429, 'rate_limited', 'Too many attempts from this connection. Please try again later or contact the clinic.')
}
