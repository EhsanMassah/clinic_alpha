/**
 * Transactional outbox. Messages are queued in the same transaction as the change that causes
 * them and sent by `dispatch()`, which claims rows with a lease (FOR UPDATE SKIP LOCKED), so a
 * crashed sender's work is picked up again and two senders never take the same row.
 *
 * dispatch() runs straight after a booking change (so emails arrive promptly) and from the
 * authenticated jobs endpoint (catch-up and retries). The provider's idempotency key is the
 * outbox id, so an uncertain send that is retried is not delivered twice.
 */
import { getPool, type Queryable } from '../db'
import { now } from '../clock'
import { issueToken } from '../tokens'
import { audit } from '../audit'
import { clinicBooked, clinicCancelled, patientBooked, patientCancelled, patientConfirmed, type AppointmentView } from './templates'

export type Template = 'patient_booked' | 'patient_confirmed' | 'patient_cancelled' | 'clinic_booked' | 'clinic_cancelled'

const MAX_ATTEMPTS = 6
const BACKOFF_SECONDS = [60, 300, 1800, 7200, 21600]

export async function enqueue(
  tx: Queryable,
  m: { logicalKey: string; template: Template; recipientRole: 'patient' | 'clinic'; to: string; appointmentId: string; payload?: Record<string, unknown> }
): Promise<string | null> {
  const row = (
    await tx.query(
      `insert into notification_outbox (logical_key, template, recipient_role, to_address, subject_type, subject_id, payload)
       values ($1, $2, $3, $4, 'appointment', $5, $6) on conflict (logical_key) do nothing returning id`,
      [m.logicalKey, m.template, m.recipientRole, m.to, m.appointmentId, JSON.stringify(m.payload ?? {})]
    )
  ).rows[0]
  return row?.id ?? null
}

export async function appointmentView(db: Queryable, id: string): Promise<AppointmentView | null> {
  const r = (
    await db.query(
      `select a.id, a.reference, s.name as "serviceName", s.code as "serviceCode", a.starts_at as "startsAt", a.ends_at as "endsAt",
              a.duration_minutes as "durationMinutes", a.modality, a.price_pence as "pricePence", a.status, p.full_name as "patientName",
              pv.body as "policyText"
       from appointments a join services s on s.id = a.service_id join patients p on p.id = a.patient_id
       left join policy_versions pv on pv.id = a.cancellation_policy_id where a.id = $1`,
      [id]
    )
  ).rows[0]
  return r ? { ...r, startsAt: new Date(r.startsAt), endsAt: new Date(r.endsAt) } : null
}

type Row = { id: string; template: Template; to_address: string; subject_id: string; payload: Record<string, unknown>; attempts: number }

async function render(row: Row) {
  const db = getPool()
  const a = await appointmentView(db, row.subject_id)
  if (!a) return { skip: 'appointment missing' }
  const inbox = process.env.BOOKING_INBOX || ''
  // Never send patient messages that no longer match the appointment.
  if (a.status === 'cancelled' && (row.template === 'patient_booked' || row.template === 'patient_confirmed')) return { skip: 'appointment cancelled' }
  // A manage link valid until the appointment ends. Created now; only its hash is stored.
  const manage = async () => issueToken(db, 'manage_appointment', a.id, a.endsAt)
  switch (row.template) {
    case 'patient_booked':
      return { message: patientBooked(a, inbox, await manage()) }
    case 'patient_confirmed':
      return { message: patientConfirmed(a, inbox, await manage(), (row.payload.note as string) || null) }
    case 'patient_cancelled':
      return { message: patientCancelled(a, inbox, row.payload.by === 'patient' ? 'patient' : 'clinic') }
    case 'clinic_booked':
      return { message: clinicBooked(a) }
    case 'clinic_cancelled':
      return { message: clinicCancelled(a, Number(row.payload.noticeMinutes ?? 0), Boolean(row.payload.fullRefundUnderPolicy)) }
  }
}

async function send(row: Row, message: Record<string, unknown>) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) return { outcome: 'retry' as const, error: 'email not configured' }
  const inbox = process.env.BOOKING_INBOX
  try {
    const response = await fetch((process.env.RESEND_API_URL || 'https://api.resend.com') + '/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json', 'Idempotency-Key': row.id },
      signal: AbortSignal.timeout(8000),
      body: JSON.stringify({
        from: process.env.BOOKING_FROM_EMAIL || 'Clinic Alpha <bookings@clinicalpha.co.uk>',
        to: [row.to_address],
        ...(inbox ? { reply_to: inbox } : {}),
        ...message,
      }),
    })
    const body = (await response.json().catch(() => ({}))) as { id?: string }
    // 409 from an idempotency key means an earlier attempt was accepted.
    if (response.ok || response.status === 409) return { outcome: 'accepted' as const, status: response.status, providerId: body.id ?? null }
    if (response.status === 429 || response.status >= 500) return { outcome: 'retry' as const, status: response.status, error: `provider ${response.status}` }
    return { outcome: 'failed' as const, status: response.status, error: `provider rejected (${response.status})` }
  } catch {
    return { outcome: 'retry' as const, error: 'network or timeout' }
  }
}

/** Sends due messages (or just `ids`). Returns how many were accepted, retried and failed. */
export async function dispatch(opts: { ids?: string[]; limit?: number } = {}) {
  const db = getPool()
  const at = now()
  const claimed = (
    await db.query(
      `with due as (
         select id from notification_outbox
         where ((status = 'queued' and next_attempt_at <= $1) or (status = 'sending' and lease_until < $1))
           and ($2::uuid[] is null or id = any($2))
         order by next_attempt_at limit $3 for update skip locked)
       update notification_outbox o set status = 'sending', lease_until = $1::timestamptz + interval '2 minutes', attempts = o.attempts + 1, updated_at = $1
       from due where o.id = due.id
       returning o.id, o.template, o.to_address, o.subject_id, o.payload, o.attempts`,
      [at, opts.ids ?? null, opts.limit ?? 20]
    )
  ).rows as Row[]

  const counts = { accepted: 0, retry: 0, failed: 0, cancelled: 0 }
  for (const row of claimed) {
    let result: { outcome: 'accepted' | 'retry' | 'failed' | 'cancelled'; status?: number; providerId?: string | null; error?: string }
    try {
      const rendered = await render(row)
      result = 'skip' in rendered && rendered.skip ? { outcome: 'cancelled', error: rendered.skip } : await send(row, (rendered as { message: Record<string, unknown> }).message)
    } catch {
      result = { outcome: 'retry', error: 'render failed' }
    }
    if (result.outcome === 'retry' && row.attempts >= MAX_ATTEMPTS) result = { ...result, outcome: 'failed' }
    counts[result.outcome]++
    const status = { accepted: 'accepted', retry: 'queued', failed: 'failed', cancelled: 'cancelled' }[result.outcome]
    const delay = BACKOFF_SECONDS[Math.min(row.attempts - 1, BACKOFF_SECONDS.length - 1)]
    await db.query(
      `update notification_outbox set status = $2, provider_message_id = coalesce($3, provider_message_id), last_error = $4,
         lease_until = null, next_attempt_at = case when $2 = 'queued' then $5::timestamptz + make_interval(secs => $6) else next_attempt_at end, updated_at = $5
       where id = $1`,
      [row.id, status, result.providerId ?? null, result.error ?? null, now(), delay]
    )
    await db.query(`insert into delivery_attempts (outbox_id, outcome, http_status, error) values ($1, $2, $3, $4)`, [row.id, result.outcome, result.status ?? null, result.error ?? null])
    if (result.outcome === 'failed') await audit(db, { actorType: 'system', action: 'message.failed', subjectType: 'notification', subjectId: row.id, outcome: 'failure', reason: result.error })
  }
  return counts
}
