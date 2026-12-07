/** Staff workspace shell and the Milestone A screens: Today, Staff and Audit log. */
import React, { useCallback, useEffect, useState } from 'react'
import { Link, NavLink, Route, Routes } from 'react-router-dom'
import { v1, type Me } from './api'
import { Card, ErrorBox, Field, Logo, StepHeading, formatDateTime } from './ui'
import { AppointmentDetail, AppointmentList } from './Appointments'
import Availability from './Availability'

const ROLE_LABELS: Record<string, string> = { owner: 'Clinic owner', clinician: 'Clinician', administrator: 'Administrator', finance: 'Finance' }
const ROLE_IDS = Object.keys(ROLE_LABELS)
const roleText = (roles: string[]) => roles.map((r) => ROLE_LABELS[r] ?? r).join(', ') || 'No role'

export default function Workspace({ me, onSignOut }: { me: Me; onSignOut: () => void }) {
  const has = (cap: string) => me.capabilities.includes(cap)
  const nav = [
    { to: '/admin', label: 'Today', end: true, show: true },
    { to: '/admin/appointments', label: 'Appointments', show: has('appointments.read') },
    { to: '/admin/availability', label: 'Availability', show: has('availability.manage') },
    { to: '/admin/staff', label: 'Staff', show: has('staff.manage') },
    { to: '/admin/audit', label: 'Audit log', show: has('audit.read') },
  ].filter((n) => n.show)

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <Logo />
          <div className="flex items-center gap-4 text-base">
            <span className="text-ink-muted">
              {me.name} · {roleText(me.roles)}
            </span>
            <button type="button" className="btn-outline !min-h-[40px] !px-4 !py-1" onClick={onSignOut}>
              Sign out
            </button>
          </div>
        </div>
        <nav aria-label="Workspace" className="mx-auto max-w-6xl px-4">
          <ul className="flex gap-1 overflow-x-auto">
            {nav.map((n) => (
              <li key={n.to}>
                <NavLink
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) => `block border-b-4 px-4 py-3 text-base font-semibold ${isActive ? 'border-navy text-navy' : 'border-transparent text-ink-muted hover:text-navy'}`}
                >
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8">
        <Routes>
          <Route index element={<Today me={me} />} />
          {has('appointments.read') && <Route path="appointments" element={<AppointmentList />} />}
          {has('appointments.read') && <Route path="appointments/:id" element={<AppointmentDetail me={me} />} />}
          {has('availability.manage') && <Route path="availability" element={<Availability me={me} />} />}
          {has('staff.manage') && <Route path="staff" element={<Staff me={me} />} />}
          {has('audit.read') && <Route path="audit" element={<Audit />} />}
          <Route path="*" element={<StepHeading>Page not found</StepHeading>} />
        </Routes>
      </main>
    </div>
  )
}

function Today({ me }: { me: Me }) {
  const [engine, setEngine] = useState<string | null>(null)
  const [counts, setCounts] = useState<{ awaitingConfirmation: number; today: number; failedMessages: number; practitionerConfigured: boolean } | null>(null)
  useEffect(() => {
    v1<{ engine: string }>('GET', 'booking/config').then((r) => r.ok && setEngine(r.data.engine))
    v1<typeof counts>('GET', 'staff/overview').then((r) => r.ok && setCounts(r.data))
  }, [])
  const engineText: Record<string, string> = {
    off: 'Online booking is switched off. Patients can send a request at /book.',
    pilot: 'Pilot: only approved testers can book online (at /book?via=pilot). Everyone else sends a request.',
    native: 'Patients book online on this site.',
  }
  const tiles = counts
    ? [
        { n: counts.awaitingConfirmation, label: 'awaiting confirmation', to: '/admin/appointments?status=awaiting_confirmation', show: me.capabilities.includes('appointments.read') },
        { n: counts.today, label: 'appointments today', to: '/admin/appointments', show: me.capabilities.includes('appointments.read') },
        { n: counts.failedMessages, label: 'emails failed', to: '/admin/appointments', show: me.capabilities.includes('communications.manage') },
      ].filter((t) => t.show)
    : []
  return (
    <>
      <StepHeading>Today</StepHeading>
      {tiles.length > 0 && (
        <ul className="mt-6 grid gap-4 sm:grid-cols-3">
          {tiles.map((t) => (
            <li key={t.label}>
              <Link to={t.to} className={`block rounded-2xl border bg-white p-5 hover:border-navy ${t.n > 0 && t.label === 'emails failed' ? 'border-[#A4231A]' : 'border-line'}`}>
                <span className="block font-display text-4xl text-navy">{t.n}</span>
                <span className="text-base">{t.label}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {counts && !counts.practitionerConfigured && me.capabilities.includes('availability.manage') && (
        <p className="mt-4 text-base">
          Online booking isn’t set up yet. <Link to="/admin/availability" className="text-link">Add the practitioner and working hours</Link>.
        </p>
      )}
      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <Card>
          <h2 className="text-lg font-semibold">Booking route</h2>
          <p className="mt-2 text-base">{engine ? engineText[engine] : 'Checking…'}</p>
        </Card>
        <Card>
          <h2 className="text-lg font-semibold">Your access</h2>
          <p className="mt-2 text-base">{roleText(me.roles)}. Authenticator app: on.</p>
        </Card>
      </div>
    </>
  )
}

type StaffRow = { id: string; name: string; email: string; active: boolean; mfaEnabled: boolean; roles: string[]; lastActiveAt: string | null }

function Staff({ me }: { me: Me }) {
  const [rows, setRows] = useState<StaffRow[] | null>(null)
  const [error, setError] = useState<{ message: string; correlationId?: string } | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const load = useCallback(async () => {
    const res = await v1<{ users: StaffRow[] }>('GET', 'staff/users')
    if (res.ok) setRows(res.data.users)
    else setError({ message: res.message, correlationId: res.correlationId })
  }, [])
  useEffect(() => {
    void load()
  }, [load])

  async function act(path: string, body: unknown, success: string) {
    setError(null)
    setNotice(null)
    const res = await v1<unknown>('POST', path, body)
    if (!res.ok) return setError({ message: res.message, correlationId: res.correlationId })
    setNotice(success)
    await load()
  }

  return (
    <>
      <StepHeading>Staff</StepHeading>
      <p className="mt-2 text-base text-ink-muted">Each person has their own account. Only clinicians can record clinical decisions.</p>
      <div role="status" className="mt-4 text-base font-semibold text-[#1c6b3a]">
        {notice}
      </div>
      <ErrorBox message={error?.message ?? null} correlationId={error?.correlationId} />
      <AddStaff
        onAdded={(emailSent) => {
          setError(null)
          setNotice(emailSent ? 'Added. They’ve been emailed a link to set their password.' : 'Added, but the email didn’t send. Use “Send password link” to try again.')
          void load()
        }}
      />
      <h2 className="mt-10 text-xl font-semibold">Everyone</h2>
      {!rows ? (
        <p className="mt-3" role="status">Loading…</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {rows.map((row) => (
            <StaffItem key={row.id} row={row} self={row.id === me.id} act={act} />
          ))}
        </ul>
      )}
    </>
  )
}

function AddStaff({ onAdded }: { onAdded: (emailSent: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [roles, setRoles] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  if (!open)
    return (
      <button type="button" className="btn-navy mt-6" onClick={() => setOpen(true)}>
        Add someone
      </button>
    )
  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const res = await v1<{ emailSent: boolean }>('POST', 'staff/users', { name, email, roles })
    setBusy(false)
    if (!res.ok) return setError(res.message)
    setOpen(false)
    setName('')
    setEmail('')
    setRoles([])
    onAdded(res.data.emailSent)
  }
  return (
    <Card className="mt-6 max-w-xl">
      <h2 className="text-xl font-semibold">Add someone</h2>
      <form onSubmit={submit} noValidate>
        <Field id="staff-name" label="Full name" value={name} onChange={setName} autoComplete="off" />
        <Field id="staff-email" label="Work email address" type="email" value={email} onChange={setEmail} autoComplete="off" />
        <RolePicker id="new" value={roles} onChange={setRoles} />
        <ErrorBox message={error} />
        <div className="mt-6 flex gap-3">
          <button type="submit" className="btn-navy" disabled={busy}>
            {busy ? 'Adding…' : 'Add and email a link'}
          </button>
          <button type="button" className="btn-outline" onClick={() => setOpen(false)}>
            Cancel
          </button>
        </div>
      </form>
    </Card>
  )
}

function RolePicker({ id, value, onChange }: { id: string; value: string[]; onChange: (v: string[]) => void }) {
  return (
    <fieldset className="mt-5">
      <legend className="field-label">Roles</legend>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {ROLE_IDS.map((role) => (
          <label key={role} className="flex min-h-[44px] items-center gap-3 rounded-xl border border-line px-3">
            <input
              id={`${id}-${role}`}
              type="checkbox"
              className="h-5 w-5 shrink-0"
              checked={value.includes(role)}
              onChange={() => onChange(value.includes(role) ? value.filter((r) => r !== role) : [...value, role])}
            />
            {ROLE_LABELS[role]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function StaffItem({ row, self, act }: { row: StaffRow; self: boolean; act: (path: string, body: unknown, success: string) => Promise<void> }) {
  const [editing, setEditing] = useState<'roles' | 'deactivate' | null>(null)
  const [roles, setRoles] = useState(row.roles)
  const [reason, setReason] = useState('')
  return (
    <li>
      <Card className={row.active ? '' : 'opacity-70'}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold">
              {row.name} {self && <span className="text-base font-normal text-ink-muted">(you)</span>}
            </p>
            <p className="text-base text-ink-muted">{row.email}</p>
            <p className="mt-1 text-base">
              {roleText(row.roles)} · {row.active ? (row.mfaEnabled ? 'Active' : 'Hasn’t finished setting up') : 'Deactivated'}
              {row.lastActiveAt && ` · Last active ${formatDateTime(row.lastActiveAt)}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {row.active && (
              <>
                <button type="button" className="btn-outline !min-h-[40px] !px-4 !py-1" onClick={() => setEditing(editing === 'roles' ? null : 'roles')} aria-expanded={editing === 'roles'}>
                  Change roles<span className="sr-only"> for {row.name}</span>
                </button>
                <button type="button" className="btn-outline !min-h-[40px] !px-4 !py-1" onClick={() => act(`staff/users/${row.id}/password-link`, {}, `Password link sent to ${row.name}.`)}>
                  Send password link<span className="sr-only"> to {row.name}</span>
                </button>
                <button type="button" className="btn-outline !min-h-[40px] !px-4 !py-1" onClick={() => setEditing(editing === 'deactivate' ? null : 'deactivate')} aria-expanded={editing === 'deactivate'}>
                  Deactivate<span className="sr-only"> {row.name}</span>
                </button>
              </>
            )}
            {!row.active && (
              <button type="button" className="btn-outline !min-h-[40px] !px-4 !py-1" onClick={() => act(`staff/users/${row.id}/reactivate`, {}, `${row.name} can sign in again.`)}>
                Reactivate<span className="sr-only"> {row.name}</span>
              </button>
            )}
          </div>
        </div>
        {editing === 'roles' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void act(`staff/users/${row.id}/roles`, { roles }, `Roles updated for ${row.name}.`).then(() => setEditing(null))
            }}
          >
            <RolePicker id={row.id} value={roles} onChange={setRoles} />
            <button type="submit" className="btn-navy mt-4">
              Save roles
            </button>
          </form>
        )}
        {editing === 'deactivate' && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              void act(`staff/users/${row.id}/deactivate`, { reason }, `${row.name} has been deactivated and signed out everywhere.`).then(() => setEditing(null))
            }}
          >
            <Field id={`reason-${row.id}`} label="Reason (kept in the audit log)" value={reason} onChange={setReason} maxLength={300} />
            <button type="submit" className="btn-navy mt-4">
              Deactivate and sign out everywhere
            </button>
          </form>
        )}
      </Card>
    </li>
  )
}

type AuditEvent = { id: string; occurredAt: string; actorType: string; actorName: string | null; action: string; subjectType: string | null; subjectId: string | null; outcome: string; reason: string | null }

function Audit() {
  const [events, setEvents] = useState<AuditEvent[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const load = useCallback(async (before?: string) => {
    setLoading(true)
    const res = await v1<{ events: AuditEvent[]; next: string | null }>('GET', `staff/audit${before ? `?before=${before}` : ''}`)
    setLoading(false)
    if (!res.ok) return setError(res.message)
    setEvents((prev) => (before ? [...prev, ...res.data.events] : res.data.events))
    setNext(res.data.next)
  }, [])
  useEffect(() => {
    void load()
  }, [load])
  return (
    <>
      <StepHeading>Audit log</StepHeading>
      <p className="mt-2 text-base text-ink-muted">Every sign-in, change and access refusal, newest first. Entries can’t be edited or deleted.</p>
      <ErrorBox message={error} />
      <div className="mt-6 overflow-x-auto">
        <table className="w-full min-w-[720px] border-collapse text-left text-base">
          <caption className="sr-only">Audit events</caption>
          <thead>
            <tr className="border-b border-line">
              <th scope="col" className="py-2 pr-4">When</th>
              <th scope="col" className="py-2 pr-4">Who</th>
              <th scope="col" className="py-2 pr-4">What</th>
              <th scope="col" className="py-2 pr-4">Outcome</th>
              <th scope="col" className="py-2">Reason</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.id} className="border-b border-line align-top">
                <td className="py-2 pr-4 whitespace-nowrap">{formatDateTime(e.occurredAt)}</td>
                <td className="py-2 pr-4">{e.actorName ?? (e.actorType === 'anonymous' ? 'Not signed in' : e.actorType)}</td>
                <td className="py-2 pr-4 font-mono text-sm">{e.action}</td>
                <td className="py-2 pr-4">{e.outcome}</td>
                <td className="py-2">{e.reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {loading && <p role="status" className="mt-3">Loading…</p>}
      {!loading && !events.length && !error && <p className="mt-3">No events yet.</p>}
      {next && !loading && (
        <button type="button" className="btn-outline mt-4" onClick={() => load(next)}>
          Show older
        </button>
      )}
    </>
  )
}
