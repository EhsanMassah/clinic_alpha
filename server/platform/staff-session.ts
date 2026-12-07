/**
 * Resolves the signed-in staff member for a request and enforces capabilities.
 * Checked on every staff request: valid session, active account, enrolled MFA, role capability.
 */
import { getPool } from './db'
import { staffAuth } from './auth'
import { audit } from './audit'
import { ApiError, type Ctx } from './http'
import { capabilitiesFor, isRole, type Capability, type Role } from './permissions'

export type Staff = {
  id: string
  name: string
  email: string
  mfaEnabled: boolean
  roles: Role[]
  capabilities: Set<Capability>
}

export async function loadRoles(userId: string): Promise<Role[]> {
  const rows = (await getPool().query('select role from staff_roles where staff_user_id = $1 order by role', [userId])).rows
  return rows.map((r) => r.role).filter(isRole)
}

/** The current staff member, or null when not signed in. Does not check MFA or capabilities. */
export async function currentStaff(ctx: Ctx): Promise<Staff | null> {
  const session = await staffAuth().api.getSession({ headers: ctx.headers })
  if (!session?.user) return null
  const user = session.user as typeof session.user & { active?: boolean | null; twoFactorEnabled?: boolean | null }
  if (user.active === false) return null
  const roles = await loadRoles(user.id)
  return { id: user.id, name: user.name, email: user.email, mfaEnabled: Boolean(user.twoFactorEnabled), roles, capabilities: capabilitiesFor(roles) }
}

/**
 * Requires a signed-in, MFA-enrolled staff member holding `capability`.
 * Denials are audited (without request contents).
 */
export async function requireStaff(ctx: Ctx, capability?: Capability): Promise<Staff> {
  const staff = await currentStaff(ctx)
  if (!staff) throw new ApiError(401, 'signed_out', 'Please sign in.')
  if (!staff.mfaEnabled) throw new ApiError(403, 'mfa_required', 'Set up your authenticator app to continue.')
  if (capability && !staff.capabilities.has(capability)) {
    await audit(getPool(), {
      actorType: 'staff',
      actorId: staff.id,
      action: 'staff.access_denied',
      outcome: 'denied',
      reason: capability,
      correlationId: ctx.correlationId,
      ip: ctx.ip,
      metadata: { route: ctx.route.replace(/[0-9a-f-]{16,}/gi, ':id') },
    })
    throw new ApiError(403, 'forbidden', 'Your role doesn’t allow this.')
  }
  return staff
}
