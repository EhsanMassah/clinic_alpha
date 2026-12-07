/**
 * Single-purpose access tokens. The secret goes only into an email link (in the URL fragment, so it
 * never reaches server logs or referrers); the database keeps its SHA-256. Reading a token never
 * consumes or changes anything: changes need an explicit POST from the page.
 */
import { createHash, randomBytes } from 'crypto'
import type { Queryable } from './db'
import { now } from './clock'

export type TokenPurpose = 'manage_appointment'

export const hashToken = (secret: string) => createHash('sha256').update(secret).digest('hex')

export async function issueToken(db: Queryable, purpose: TokenPurpose, subjectId: string, expiresAt: Date) {
  const secret = randomBytes(32).toString('base64url')
  await db.query(`insert into access_tokens (token_hash, purpose, subject_type, subject_id, expires_at) values ($1, $2, 'appointment', $3, $4)`, [
    hashToken(secret),
    purpose,
    subjectId,
    expiresAt,
  ])
  return secret
}

/** The subject of a live token, or null. Records when it was last used. */
export async function resolveToken(db: Queryable, purpose: TokenPurpose, secret: unknown): Promise<string | null> {
  if (typeof secret !== 'string' || !/^[A-Za-z0-9_-]{40,60}$/.test(secret)) return null
  const row = (
    await db.query(
      `update access_tokens set last_used_at = $3 where token_hash = $1 and purpose = $2 and revoked_at is null and expires_at > $3 returning subject_id`,
      [hashToken(secret), purpose, now()]
    )
  ).rows[0]
  return row?.subject_id ?? null
}

export async function revokeTokens(db: Queryable, subjectId: string) {
  await db.query(`update access_tokens set revoked_at = $2 where subject_id = $1 and revoked_at is null`, [subjectId, now()])
}
