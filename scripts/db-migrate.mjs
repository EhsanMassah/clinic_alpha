/**
 * Applies db/migrations/*.sql in order, once each, inside a transaction per file.
 *
 *   DATABASE_URL=... node scripts/db-migrate.mjs          apply pending migrations
 *   DATABASE_URL=... node scripts/db-migrate.mjs --status print applied and pending
 *
 * Use the direct (non-pooled) connection string for migrations. An advisory lock stops two
 * runs at once. A changed checksum for an applied file is an error: write a new migration
 * instead of editing an old one. Prints no connection details.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import pg from 'pg'

const dir = resolve(dirname(fileURLToPath(import.meta.url)), '../db/migrations')
const LOCK = 7_406_211

export function listMigrations() {
  return readdirSync(dir)
    .filter((f) => /^\d{4}_[a-z0-9_]+\.sql$/.test(f))
    .sort()
    .map((file) => {
      const sql = readFileSync(resolve(dir, file), 'utf8')
      return { version: file.slice(0, 4), name: file, sql, checksum: createHash('sha256').update(sql).digest('hex') }
    })
}

export async function migrate(connectionString, { log = console.log, statusOnly = false } = {}) {
  const client = new pg.Client({ connectionString })
  await client.connect()
  try {
    await client.query('select pg_advisory_lock($1)', [LOCK])
    await client.query(`create table if not exists schema_migrations (
      version text primary key, name text not null, checksum text not null, applied_at timestamptz not null default now())`)
    const applied = new Map((await client.query('select version, checksum from schema_migrations')).rows.map((r) => [r.version, r.checksum]))
    const pending = []
    for (const m of listMigrations()) {
      if (!applied.has(m.version)) pending.push(m)
      else if (applied.get(m.version) !== m.checksum) throw new Error(`Migration ${m.name} was edited after it was applied. Add a new migration instead.`)
    }
    if (statusOnly) {
      log(`[db] applied: ${applied.size}, pending: ${pending.map((m) => m.name).join(', ') || 'none'}`)
      return pending.length
    }
    for (const m of pending) {
      await client.query('begin')
      try {
        await client.query(m.sql)
        await client.query('insert into schema_migrations (version, name, checksum) values ($1, $2, $3)', [m.version, m.name, m.checksum])
        await client.query('commit')
        log(`[db] applied ${m.name}`)
      } catch (error) {
        await client.query('rollback')
        throw new Error(`${m.name} failed: ${error.message}`)
      }
    }
    if (!pending.length) log('[db] up to date')
    return pending.length
  } finally {
    await client.query('select pg_advisory_unlock($1)', [LOCK]).catch(() => undefined)
    await client.end()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL
  if (!url) {
    console.error('Set DATABASE_URL (or DATABASE_URL_UNPOOLED) first.')
    process.exit(1)
  }
  migrate(url, { statusOnly: process.argv.includes('--status') }).catch((error) => {
    console.error('[db]', error.message)
    process.exit(1)
  })
}
