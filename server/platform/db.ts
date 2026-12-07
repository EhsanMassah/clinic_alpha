/**
 * PostgreSQL access. PostgreSQL owns scheduling, approvals, money and notification state.
 *
 * Production: DATABASE_URL points at a pooled connection string (e.g. Neon or Supabase pooler,
 * London region), so serverless functions do not exhaust connections.
 * Local and tests: scripts/local-db.mjs runs PGlite (real PostgreSQL compiled to WebAssembly)
 * behind a socket server and sets DATABASE_URL, so the same driver and SQL are exercised.
 */
import pg from 'pg'

export type Db = pg.Pool
export type Tx = pg.PoolClient
export type Queryable = Pick<pg.Pool, 'query'> | Pick<pg.PoolClient, 'query'>

let pool: pg.Pool | null = null

export function getPool(): pg.Pool {
  if (pool) return pool
  const connectionString = process.env.DATABASE_URL
  if (!connectionString) throw new NotConfiguredError('DATABASE_URL')
  pool = new pg.Pool({
    connectionString,
    max: Number(process.env.DATABASE_POOL_MAX || 5),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    // Fail fast instead of holding a function open on a stuck query.
    statement_timeout: 10_000,
    ssl: /sslmode=require|neon\.tech|supabase\.co/.test(connectionString) ? { rejectUnauthorized: true } : undefined,
  })
  pool.on('error', () => console.error('db: idle client error'))
  return pool
}

/** For tests: close and forget the pool. */
export async function closePool() {
  const p = pool
  pool = null
  await p?.end()
}

/** A required setting is missing. `setting` is the variable's NAME (never its value). */
export class NotConfiguredError extends Error {
  constructor(public setting?: string) {
    super(setting ? `${setting} is not set` : 'not configured')
  }
}

/**
 * Runs `fn` in a transaction. State changes and their audit and outbox rows must be written
 * through the same client so they commit or roll back together.
 */
export async function withTransaction<T>(fn: (tx: Tx) => Promise<T>, isolation: 'read committed' | 'repeatable read' | 'serializable' = 'read committed'): Promise<T> {
  const client = await getPool().connect()
  try {
    await client.query(`begin isolation level ${isolation}`)
    const result = await fn(client)
    await client.query('commit')
    return result
  } catch (error) {
    await client.query('rollback').catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

/** PostgreSQL error codes the domain layer turns into user-facing outcomes. */
export const PG = {
  uniqueViolation: '23505',
  exclusionViolation: '23P01',
  foreignKeyViolation: '23503',
  checkViolation: '23514',
  serializationFailure: '40001',
} as const

export const pgCode = (error: unknown) => (error && typeof error === 'object' && 'code' in error ? String((error as { code: unknown }).code) : '')
