/**
 * Isolated local PostgreSQL for development and tests: PGlite (PostgreSQL compiled to
 * WebAssembly) behind a socket server, so the production `pg` driver and SQL are exercised.
 *
 *   node scripts/local-db.mjs [port] [--persist]     run a database until stopped
 *
 * In-memory by default; --persist keeps data in .local-db/ (git-ignored). Holds synthetic data
 * only. Limitation: transactions run one at a time, so true parallel-transaction races must
 * also be run against a real PostgreSQL server (see docs/platform/TEST_PLAN.md).
 */
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'
import { PGLiteSocketServer } from '@electric-sql/pglite-socket'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { migrate } from './db-migrate.mjs'
import { seed } from './db-seed.mjs'

export async function startLocalDatabase({ port = 55432, persist = false, withSeed = true, log = () => {} } = {}) {
  const dataDir = persist ? resolve(fileURLToPath(new URL('..', import.meta.url)), '.local-db') : undefined
  const db = await PGlite.create({ dataDir, extensions: { btree_gist } })
  // Several client connections share one PGlite session; the server runs one transaction at a time.
  const server = new PGLiteSocketServer({ db, port, host: '127.0.0.1', maxConnections: 20 })
  await server.start()
  const url = `postgres://postgres@127.0.0.1:${port}/postgres`
  await migrate(url, { log })
  if (withSeed) await seed(url, { log })
  return {
    url,
    async stop() {
      await server.stop()
      await db.close()
    },
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.argv.find((a) => /^\d+$/.test(a)) || 55432)
  const local = await startLocalDatabase({ port, persist: process.argv.includes('--persist'), log: console.log })
  console.log(`[local-db] ready on 127.0.0.1:${port} (synthetic data only). DATABASE_URL=${local.url}`)
}
