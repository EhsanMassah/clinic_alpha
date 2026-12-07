/**
 * Append-only audit trail. Write audit events through the same transaction as the change they
 * describe. Never put message bodies, clinical content, tokens or full email addresses in
 * `metadata` or `reason`.
 */
import { createHash } from 'crypto'
import type { Queryable } from './db'

export type AuditEvent = {
  actorType: 'staff' | 'patient' | 'system' | 'anonymous'
  actorId?: string | null
  action: string
  subjectType?: string
  subjectId?: string
  outcome: 'success' | 'denied' | 'failure'
  reason?: string
  correlationId?: string
  ip?: string
  metadata?: Record<string, string | number | boolean | null>
}

/** Keyed hash so stored values can't be reversed with a lookup table of all IP addresses. */
export const pseudonymise = (value: string) =>
  createHash('sha256')
    .update((process.env.STAFF_AUTH_SECRET || 'local') + ':' + value)
    .digest('hex')
    .slice(0, 32)

export async function audit(db: Queryable, event: AuditEvent) {
  await db.query(
    `insert into audit_events (actor_type, actor_id, action, subject_type, subject_id, outcome, reason, correlation_id, ip_hash, metadata)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
    [
      event.actorType,
      event.actorId ?? null,
      event.action,
      event.subjectType ?? null,
      event.subjectId ?? null,
      event.outcome,
      event.reason?.slice(0, 500) ?? null,
      event.correlationId ?? null,
      event.ip ? pseudonymise(event.ip) : null,
      JSON.stringify(event.metadata ?? {}),
    ]
  )
}
