/** Staff: appointment agenda and appointment detail with confirm, cancel and attendance. */
import React, { useCallback, useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { v1, type Me } from './api'
import { Card, ErrorBox, Field, StepHeading, formatDateTime } from './ui'

const STATUS: Record<string, string> = {
  awaiting_confirmation: 'Awaiting confirmation',
  confirmed: 'Confirmed',
  completed: 'Attended',
  cancelled: 'Cancelled',
  no_show: 'Did not attend',
}
const STATUS_STYLE: Record<string, string> = {
  awaiting_confirmation: 'bg-[#fff3d6] text-[#5c3b00]',
  confirmed: 'bg-[#e3f3e8] text-[#1c5b33]',
  completed: 'bg-paper text-ink-muted',
  cancelled: 'bg-paper text-ink-muted line-through',
  no_show: 'bg-paper text-[#A4231A]',
}
const MESSAGE: Record<string, string> = {
  patient_booked: 'Booking received (patient)',
  patient_confirmed: 'Confirmation (patient)',
  patient_cancelled: 'Cancellation (patient)',
  clinic_booked: 'New booking alert (clinic)',
  clinic_cancelled: 'Cancellation alert (clinic)',
}
const price = (p: number) => (p === 0 ? 'Free' : `£${(p / 100).toFixed(p % 100 ? 2 : 0)}`)
const ukDay = (iso: string) => new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/London' }).format(new Date(iso))
const ukTime = (iso: string) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' }).format(new Date(iso))

export function StatusPill({ status }: { status: string }) {
  return <span className={`inline-block rounded-full px-3 py-0.5 text-sm font-semibold ${STATUS_STYLE[status] ?? ''}`}>{STATUS[status] ?? status}</span>
}

type Row = { id: string; reference: string; startsAt: string; status: string; version: number; service: string; patientName?: string; modality: string }

export function AppointmentList() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const [rows, setRows] = useState<Row[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    setRows(null)
    void v1<{ appointments: Row[] }>('GET', `staff/appointments${status ? `?status=${status}` : ''}`).then((r) => (r.ok ? setRows(r.data.appointments) : setError(r.message)))
  }, [status])
  const byDay = (rows ?? []).reduce<Record<string, Row[]>>((acc, r) => ((acc[ukDay(r.startsAt)] ??= []).push(r), acc), {})
  return (
    <>
      <StepHeading>Appointments</StepHeading>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label htmlFor="status-filter" className="text-base font-semibold">
          Show
        </label>
        <select id="status-filter" className="field-input !mt-0 !w-auto" value={status} onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})}>
          <option value="">All from yesterday, next 60 days</option>
          {Object.entries(STATUS).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
      </div>
      <ErrorBox message={error} />
      {!rows && !error && <p role="status" className="mt-6">Loading…</p>}
      {rows && !rows.length && <p className="mt-6">No appointments here.</p>}
      {Object.entries(byDay).map(([day, list]) => (
        <section key={day} className="mt-8" aria-label={day}>
          <h2 className="text-lg font-semibold">{day}</h2>
          <ul className="mt-2 space-y-2">
            {list.map((r) => (
              <li key={r.id}>
                <Link to={`/admin/appointments/${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl border border-line bg-white px-4 py-3 hover:border-navy">
                  <span className="w-14 font-semibold">{ukTime(r.startsAt)}</span>
                  <span className="min-w-[10rem] flex-1">
                    {r.patientName ?? 'Patient'} <span className="text-ink-muted">· {r.service}</span>
                  </span>
                  <span className="text-sm text-ink-muted">{r.reference}</span>
                  <StatusPill status={r.status} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </>
  )
}

type Detail = {
  appointment: {
    id: string
    reference: string
    startsAt: string
    endsAt: string
    status: string
    version: number
    service: string
    modality: string
    pricePence: number
    durationMinutes: number
    practitioner: string
    policyText: string | null
    policyVersion: number | null
    patientName?: string
    email?: string
    phone?: string
    preferredContact?: string | null
    cancelReason: string | null
    cancelledBy: string | null
    createdAt: string
  }
  events: { id: string; occurredAt: string; actorType: string; actorName: string | null; event: string; detail: Record<string, unknown> }[]
  messages: { id: string; template: string; status: string; attempts: number; lastError: string | null; updatedAt: string }[]
}

export function AppointmentDetail({ me }: { me: Me }) {
  const { id } = useParams()
  const [data, setData] = useState<Detail | null>(null)
  const [error, setError] = useState<{ message: string; correlationId?: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [mode, setMode] = useState<'confirm' | 'cancel' | null>(null)
  const [note, setNote] = useState('')
  const [reason, setReason] = useState('')
  const [notify, setNotify] = useState(true)
  const [busy, setBusy] = useState(false)
  const can = (c: string) => me.capabilities.includes(c)
  const load = useCallback(async () => {
    const r = await v1<Detail>('GET', `staff/appointments/${id}`)
    if (r.ok) setData(r.data)
    else setError({ message: r.message, correlationId: r.correlationId })
  }, [id])
  useEffect(() => {
    void load()
  }, [load])

  async function act(path: string, body: Record<string, unknown>, success: string) {
    if (!data) return
    setBusy(true)
    setError(null)
    setNotice(null)
    const r = await v1<unknown>('POST', `staff/appointments/${id}/${path}`, { version: data.appointment.version, ...body })
    setBusy(false)
    if (!r.ok) {
      setError({ message: r.message, correlationId: r.correlationId })
      if (r.code === 'changed') await load()
      return
    }
    setMode(null)
    setNotice(success)
    await load()
  }

  if (!data)
    return error ? <ErrorBox message={error.message} correlationId={error.correlationId} /> : <p role="status">Loading…</p>
  const a = data.appointment
  const started = new Date(a.startsAt) <= new Date()
  const open = a.status === 'awaiting_confirmation' || a.status === 'confirmed'

  return (
    <>
      <p>
        <Link to="/admin/appointments" className="text-link text-base">
          ← All appointments
        </Link>
      </p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <StepHeading>
          {a.reference}
        </StepHeading>
        <StatusPill status={a.status} />
      </div>
      <div role="status" className="mt-3 font-semibold text-[#1c6b3a]">
        {notice}
      </div>
      <ErrorBox message={error?.message ?? null} correlationId={error?.correlationId} />

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Appointment</h2>
          <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-base">
            <dt className="text-ink-muted">When</dt>
            <dd>{formatDateTime(a.startsAt)} – {ukTime(a.endsAt)}</dd>
            <dt className="text-ink-muted">Service</dt>
            <dd>{a.service}, {a.durationMinutes} min, {a.modality}</dd>
            <dt className="text-ink-muted">Fee quoted</dt>
            <dd>{price(a.pricePence)}</dd>
            <dt className="text-ink-muted">Practitioner</dt>
            <dd>{a.practitioner}</dd>
            <dt className="text-ink-muted">Terms</dt>
            <dd>{a.policyVersion ? `Cancellation policy v${a.policyVersion}` : 'None recorded'}</dd>
            {a.cancelReason && (
              <>
                <dt className="text-ink-muted">Cancelled</dt>
                <dd>By {a.cancelledBy}: {a.cancelReason}</dd>
              </>
            )}
          </dl>
        </Card>
        {a.patientName !== undefined && (
          <Card>
            <h2 className="text-lg font-semibold">Patient</h2>
            <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-base">
              <dt className="text-ink-muted">Name</dt>
              <dd>{a.patientName}</dd>
              <dt className="text-ink-muted">Email</dt>
              <dd className="break-all"><a className="text-link" href={`mailto:${a.email}`}>{a.email}</a></dd>
              <dt className="text-ink-muted">Phone</dt>
              <dd><a className="text-link" href={`tel:${a.phone?.replace(/\s/g, '')}`}>{a.phone}</a></dd>
              <dt className="text-ink-muted">Prefers</dt>
              <dd>{a.preferredContact ?? 'No preference'}</dd>
            </dl>
          </Card>
        )}
      </div>

      {can('appointments.manage') && (
        <Card className="mt-5">
          <h2 className="text-lg font-semibold">Actions</h2>
          {a.status === 'awaiting_confirmation' && (
            <p className="mt-1 text-base text-ink-muted">Check suitability and send the payment link first. Confirming emails the patient their confirmation and a calendar file.</p>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            {a.status === 'awaiting_confirmation' && (
              <button type="button" className="btn-navy" onClick={() => setMode(mode === 'confirm' ? null : 'confirm')} aria-expanded={mode === 'confirm'}>
                Confirm appointment
              </button>
            )}
            {open && (
              <button type="button" className="btn-outline" onClick={() => setMode(mode === 'cancel' ? null : 'cancel')} aria-expanded={mode === 'cancel'}>
                Cancel appointment
              </button>
            )}
            {a.status === 'confirmed' && started && (
              <>
                <button type="button" className="btn-outline" disabled={busy} onClick={() => act('outcome', { outcome: 'completed' }, 'Marked as attended.')}>
                  Mark attended
                </button>
                <button type="button" className="btn-outline" disabled={busy} onClick={() => act('outcome', { outcome: 'no_show' }, 'Marked as did not attend.')}>
                  Mark did not attend
                </button>
              </>
            )}
            {!open && a.status !== 'confirmed' && <p className="text-base text-ink-muted">No actions: this appointment is closed.</p>}
          </div>
          {mode === 'confirm' && (
            <form
              className="mt-4 max-w-xl"
              onSubmit={(e) => {
                e.preventDefault()
                void act('confirm', { note }, 'Confirmed. The patient has been emailed.')
              }}
            >
              <Field id="confirm-note" label="Message to include (optional)" hint="For example how they’ll receive the video link. Don’t include passwords or medical details." value={note} onChange={setNote} maxLength={1000} />
              <button type="submit" className="btn-navy mt-4" disabled={busy}>
                {busy ? 'Confirming…' : 'Confirm and email the patient'}
              </button>
            </form>
          )}
          {mode === 'cancel' && (
            <form
              className="mt-4 max-w-xl"
              onSubmit={(e) => {
                e.preventDefault()
                void act('cancel', { reason, notify }, notify ? 'Cancelled. The patient has been emailed and the time is free again.' : 'Cancelled. The time is free again.')
              }}
            >
              <Field id="cancel-reason" label="Reason (kept in the record, not sent to the patient)" value={reason} onChange={setReason} maxLength={300} />
              <label className="mt-4 flex items-center gap-3 text-base">
                <input type="checkbox" className="h-5 w-5" checked={notify} onChange={(e) => setNotify(e.target.checked)} />
                Email the patient that it’s cancelled
              </label>
              <p className="mt-2 text-base text-ink-muted">Refunds are handled separately: cancelling doesn’t refund a payment.</p>
              <button type="submit" className="btn-navy mt-4" disabled={busy}>
                {busy ? 'Cancelling…' : 'Cancel appointment'}
              </button>
            </form>
          )}
        </Card>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Timeline</h2>
          <ol className="mt-3 space-y-2 text-base">
            {data.events.map((e) => (
              <li key={e.id}>
                <span className="text-ink-muted">{formatDateTime(e.occurredAt)}</span> · {e.event.replace('appointment.', '').replace('_', ' ')} by{' '}
                {e.actorName ?? e.actorType}
                {typeof e.detail.noticeMinutes === 'number' && ` (${Math.floor(e.detail.noticeMinutes / 60)} h notice${e.detail.fullRefundUnderPolicy ? ', full refund under terms' : ', under 24 h'})`}
              </li>
            ))}
          </ol>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Emails</h2>
          <ul className="mt-3 space-y-2 text-base">
            {data.messages.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-2">
                <span>{MESSAGE[m.template] ?? m.template}:</span>
                <strong>{m.status === 'accepted' ? 'sent' : m.status}</strong>
                {m.lastError && m.status !== 'accepted' && <span className="text-ink-muted">({m.lastError})</span>}
                {m.status === 'failed' && can('communications.manage') && (
                  <button
                    type="button"
                    className="text-link"
                    onClick={async () => {
                      const r = await v1<{ sent: boolean }>('POST', `staff/messages/${m.id}/retry`, {})
                      setNotice(r.ok ? (r.data.sent ? 'Email sent.' : 'Queued to try again.') : null)
                      if (!r.ok) setError({ message: r.message })
                      await load()
                    }}
                  >
                    Try again
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  )
}
