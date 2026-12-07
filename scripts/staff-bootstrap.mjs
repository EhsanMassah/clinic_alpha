/**
 * Creates the FIRST clinic owner account. Refuses if any owner already exists: after that,
 * owners add staff in the workspace (Staff → Add someone).
 *
 *   DATABASE_URL=... node scripts/staff-bootstrap.mjs --email owner@clinicalpha.co.uk --name "Full Name"
 *
 * Asks for the password without echoing it (12+ characters). The owner then signs in at /admin
 * and must enrol an authenticator app before doing anything else. Nothing secret is printed.
 */
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { hashPassword } from 'better-auth/crypto'

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`)
  return i > 0 ? process.argv[i + 1] : undefined
}

function askHidden(question) {
  return new Promise((resolve) => {
    process.stdout.write(question)
    const stdin = process.stdin
    stdin.setRawMode?.(true)
    stdin.resume()
    let value = ''
    const onData = (buf) => {
      for (const ch of buf.toString('utf8')) {
        if (ch === '\r' || ch === '\n') {
          stdin.setRawMode?.(false)
          stdin.pause()
          stdin.off('data', onData)
          process.stdout.write('\n')
          return resolve(value)
        }
        if (ch === '\u0003') process.exit(1)
        if (ch === '\u007f') value = value.slice(0, -1)
        else value += ch
      }
    }
    stdin.on('data', onData)
  })
}

export async function bootstrapOwner(connectionString, { email, name, password }) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email ?? '')) throw new Error('Give --email')
  if (!name?.trim()) throw new Error('Give --name')
  if (!password || password.length < 12) throw new Error('The password needs at least 12 characters.')
  const client = new pg.Client({ connectionString })
  await client.connect()
  try {
    await client.query('begin')
    await client.query('lock table staff_roles in exclusive mode')
    if ((await client.query(`select 1 from staff_roles where role = 'owner'`)).rowCount) throw new Error('An owner already exists. Add staff from the workspace instead.')
    const id = randomBytes(16).toString('base64url')
    await client.query(`insert into staff_users (id, name, email, "emailVerified", active, "twoFactorEnabled") values ($1, $2, $3, false, true, false)`, [id, name.trim(), email.toLowerCase()])
    await client.query(`insert into staff_accounts (id, "accountId", "providerId", "userId", password, "updatedAt") values ($1, $2, 'credential', $2, $3, now())`, [randomBytes(16).toString('base64url'), id, await hashPassword(password)])
    await client.query(`insert into staff_roles (staff_user_id, role) values ($1, 'owner')`, [id])
    await client.query(`insert into audit_events (actor_type, action, subject_type, subject_id, outcome) values ('system', 'staff.owner_bootstrapped', 'staff_user', $1, 'success')`, [id])
    await client.query('commit')
    return id
  } catch (error) {
    await client.query('rollback')
    throw error
  } finally {
    await client.end()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.DATABASE_URL) {
    console.error('Set DATABASE_URL first.')
    process.exit(1)
  }
  const password = process.env.STAFF_BOOTSTRAP_PASSWORD || (await askHidden('Password for the new owner (not shown): '))
  bootstrapOwner(process.env.DATABASE_URL, { email: arg('email'), name: arg('name'), password })
    .then(() => console.log('[staff] Owner created. Sign in at /admin and set up an authenticator app.'))
    .catch((error) => {
      console.error('[staff]', error.message)
      process.exit(1)
    })
}
