/**
 * Staff accounts and the audit log (Milestone A).
 *
 *   GET  staff/me                              signed-in staff member (no MFA needed, so the UI can prompt enrolment)
 *   GET  staff/users                           staff.manage
 *   POST staff/users                           staff.manage   { name, email, roles[] }
 *   POST staff/users/:id/roles                 staff.manage   { roles[] }
 *   POST staff/users/:id/deactivate            staff.manage   { reason }
 *   POST staff/users/:id/reactivate            staff.manage
 *   POST staff/users/:id/password-link         staff.manage   send a set-password email
 *   GET  staff/audit?before=&subjectType=&subjectId=   audit.read
 *   GET  staff/roles                           any staff: role → capability matrix
 */
import { randomBytes } from 'crypto'
import { getPool, withTransaction, type Tx } from '../db'
import { staffAuth } from '../auth'
import { audit } from '../audit'
import { staffBaseUrl } from '../config'
import { ApiError, email, text, type Ctx } from '../http'
import { CAPABILITIES, ROLES, ROLE_LABELS, isRole, roleMatrix, type Role } from '../permissions'
import { currentStaff, requireStaff, type Staff } from '../staff-session'

const publicStaff = (s: Staff) => ({ id: s.id, name: s.name, email: s.email, mfaEnabled: s.mfaEnabled, roles: s.roles, capabilities: [...s.capabilities].sort() })

function parseRoles(value: unknown): Role[] {
  if (!Array.isArray(value) || !value.every(isRole)) throw new ApiError(400, 'invalid_input', 'Choose roles from the list.', { field: 'roles' })
  return [...new Set(value)]
}

/** Locks every active owner row, then refuses a change that would leave no active owner. */
async function assertOwnerRemains(tx: Tx, losingOwnerId: string) {
  const owners = (
    await tx.query(
      `select r.staff_user_id from staff_roles r join staff_users u on u.id = r.staff_user_id
       where r.role = 'owner' and u.active for update of r`
    )
  ).rows.map((r) => r.staff_user_id as string)
  if (owners.includes(losingOwnerId) && owners.length <= 1)
    throw new ApiError(409, 'last_owner', 'This is the only active clinic owner. Make someone else an owner first.')
}

async function sendPasswordLink(userEmail: string) {
  try {
    await staffAuth().api.requestPasswordReset({ body: { email: userEmail, redirectTo: `${staffBaseUrl()}/admin/set-password` } })
    return true
  } catch {
    return false
  }
}

export const staffRoutes = [
  {
    method: 'GET',
    path: /^staff\/me$/,
    async handler(ctx: Ctx) {
      const staff = await currentStaff(ctx)
      if (!staff) throw new ApiError(401, 'signed_out', 'Please sign in.')
      return publicStaff(staff)
    },
  },
  {
    method: 'GET',
    path: /^staff\/roles$/,
    async handler(ctx: Ctx) {
      await requireStaff(ctx)
      return { roles: ROLES.map((role) => ({ role, label: ROLE_LABELS[role], capabilities: roleMatrix()[role] })), capabilities: CAPABILITIES }
    },
  },
  {
    method: 'GET',
    path: /^staff\/users$/,
    async handler(ctx: Ctx) {
      const actor = await requireStaff(ctx, 'staff.manage')
      const rows = (
        await getPool().query(
          `select u.id, u.name, u.email, u.active, coalesce(u."twoFactorEnabled", false) as "mfaEnabled", u."createdAt" as "createdAt",
                  coalesce(array_agg(r.role order by r.role) filter (where r.role is not null), '{}') as roles,
                  (select max(s."updatedAt") from staff_sessions s where s."userId" = u.id) as "lastActiveAt"
           from staff_users u left join staff_roles r on r.staff_user_id = u.id
           group by u.id order by u.active desc, u.name`
        )
      ).rows
      await audit(getPool(), { actorType: 'staff', actorId: actor.id, action: 'staff.users.list', outcome: 'success', correlationId: ctx.correlationId })
      return { users: rows }
    },
  },
  {
    method: 'POST',
    path: /^staff\/users$/,
    async handler(ctx: Ctx) {
      const actor = await requireStaff(ctx, 'staff.manage')
      const body = (await ctx.body()) as Record<string, unknown>
      const name = text(body.name, 'name', { max: 120 })
      const address = email(body.email)
      const roles = parseRoles(body.roles)
      if (!roles.length) throw new ApiError(400, 'invalid_input', 'Choose at least one role.', { field: 'roles' })
      const auth = staffAuth()
      const context = await auth.$context
      if (await context.internalAdapter.findUserByEmail(address)) throw new ApiError(409, 'exists', 'A staff account with this email already exists.')
      // The account starts with a random password nobody knows; the person sets their own from the email.
      const user = await context.internalAdapter.createUser({ name, email: address, emailVerified: false, active: true } as never, { method: 'admin' })
      await context.internalAdapter.linkAccount({ userId: user.id, providerId: 'credential', accountId: user.id, password: await context.password.hash(randomBytes(32).toString('base64url')) })
      await withTransaction(async (tx) => {
        for (const role of roles) await tx.query('insert into staff_roles (staff_user_id, role, granted_by) values ($1, $2, $3)', [user.id, role, actor.id])
        await audit(tx, { actorType: 'staff', actorId: actor.id, action: 'staff.user.created', subjectType: 'staff_user', subjectId: user.id, outcome: 'success', correlationId: ctx.correlationId, metadata: { roles: roles.join(',') } })
      })
      const emailSent = await sendPasswordLink(address)
      await audit(getPool(), { actorType: 'staff', actorId: actor.id, action: 'staff.user.password_link', subjectType: 'staff_user', subjectId: user.id, outcome: emailSent ? 'success' : 'failure', correlationId: ctx.correlationId })
      return { id: user.id, emailSent }
    },
  },
  {
    method: 'POST',
    path: /^staff\/users\/([A-Za-z0-9_-]{8,64})\/roles$/,
    async handler(ctx: Ctx, [id]: string[]) {
      const actor = await requireStaff(ctx, 'staff.manage')
      const roles = parseRoles(((await ctx.body()) as Record<string, unknown>).roles)
      await withTransaction(async (tx) => {
        const user = (await tx.query('select id from staff_users where id = $1 for update', [id])).rows[0]
        if (!user) throw new ApiError(404, 'not_found', 'Staff account not found.')
        if (!roles.includes('owner')) await assertOwnerRemains(tx, id)
        const before = (await tx.query('select role from staff_roles where staff_user_id = $1', [id])).rows.map((r) => r.role)
        await tx.query('delete from staff_roles where staff_user_id = $1 and not (role = any($2))', [id, roles])
        for (const role of roles) await tx.query('insert into staff_roles (staff_user_id, role, granted_by) values ($1, $2, $3) on conflict do nothing', [id, role, actor.id])
        await audit(tx, { actorType: 'staff', actorId: actor.id, action: 'staff.user.roles_changed', subjectType: 'staff_user', subjectId: id, outcome: 'success', correlationId: ctx.correlationId, metadata: { before: before.sort().join(','), after: [...roles].sort().join(',') } })
      })
      return { ok: true }
    },
  },
  {
    method: 'POST',
    path: /^staff\/users\/([A-Za-z0-9_-]{8,64})\/deactivate$/,
    async handler(ctx: Ctx, [id]: string[]) {
      const actor = await requireStaff(ctx, 'staff.manage')
      const reason = text(((await ctx.body()) as Record<string, unknown>).reason, 'reason', { min: 3, max: 300 })
      await withTransaction(async (tx) => {
        const user = (await tx.query('select id from staff_users where id = $1 for update', [id])).rows[0]
        if (!user) throw new ApiError(404, 'not_found', 'Staff account not found.')
        await assertOwnerRemains(tx, id)
        await tx.query('update staff_users set active = false, "updatedAt" = now() where id = $1', [id])
        await tx.query('delete from staff_sessions where "userId" = $1', [id])
        await audit(tx, { actorType: 'staff', actorId: actor.id, action: 'staff.user.deactivated', subjectType: 'staff_user', subjectId: id, outcome: 'success', reason, correlationId: ctx.correlationId })
      })
      return { ok: true }
    },
  },
  {
    method: 'POST',
    path: /^staff\/users\/([A-Za-z0-9_-]{8,64})\/reactivate$/,
    async handler(ctx: Ctx, [id]: string[]) {
      const actor = await requireStaff(ctx, 'staff.manage')
      await withTransaction(async (tx) => {
        const updated = await tx.query('update staff_users set active = true, "updatedAt" = now() where id = $1', [id])
        if (!updated.rowCount) throw new ApiError(404, 'not_found', 'Staff account not found.')
        await audit(tx, { actorType: 'staff', actorId: actor.id, action: 'staff.user.reactivated', subjectType: 'staff_user', subjectId: id, outcome: 'success', correlationId: ctx.correlationId })
      })
      return { ok: true }
    },
  },
  {
    method: 'POST',
    path: /^staff\/users\/([A-Za-z0-9_-]{8,64})\/password-link$/,
    async handler(ctx: Ctx, [id]: string[]) {
      const actor = await requireStaff(ctx, 'staff.manage')
      const user = (await getPool().query('select email, active from staff_users where id = $1', [id])).rows[0]
      if (!user) throw new ApiError(404, 'not_found', 'Staff account not found.')
      if (!user.active) throw new ApiError(409, 'inactive', 'Reactivate the account first.')
      const emailSent = await sendPasswordLink(user.email)
      await audit(getPool(), { actorType: 'staff', actorId: actor.id, action: 'staff.user.password_link', subjectType: 'staff_user', subjectId: id, outcome: emailSent ? 'success' : 'failure', correlationId: ctx.correlationId })
      if (!emailSent) throw new ApiError(502, 'email_failed', 'The email could not be sent. Check the email settings and try again.')
      return { ok: true }
    },
  },
  {
    method: 'GET',
    path: /^staff\/audit$/,
    async handler(ctx: Ctx) {
      const actor = await requireStaff(ctx, 'audit.read')
      const before = /^\d+$/.test(ctx.query.before ?? '') ? Number(ctx.query.before) : null
      const subjectType = /^[a-z_]{2,40}$/.test(ctx.query.subjectType ?? '') ? ctx.query.subjectType : null
      const subjectId = /^[A-Za-z0-9_-]{1,64}$/.test(ctx.query.subjectId ?? '') ? ctx.query.subjectId : null
      const rows = (
        await getPool().query(
          `select a.id, a.occurred_at as "occurredAt", a.actor_type as "actorType", a.actor_id as "actorId", u.name as "actorName",
                  a.action, a.subject_type as "subjectType", a.subject_id as "subjectId", a.outcome, a.reason, a.correlation_id as "correlationId", a.metadata
           from audit_events a left join staff_users u on u.id = a.actor_id
           where ($1::bigint is null or a.id < $1) and ($2::text is null or a.subject_type = $2) and ($3::text is null or a.subject_id = $3)
           order by a.id desc limit 100`,
          [before, subjectType, subjectId]
        )
      ).rows
      // Reading the audit log is itself recorded.
      await audit(getPool(), { actorType: 'staff', actorId: actor.id, action: 'audit.read', outcome: 'success', correlationId: ctx.correlationId, metadata: { subjectType, count: rows.length } })
      return { events: rows, next: rows.length === 100 ? String(rows[rows.length - 1].id) : null }
    },
  },
] as const
