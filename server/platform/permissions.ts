/**
 * Staff roles and capabilities. Every staff endpoint names the capability it needs; the server
 * checks it on every request (server/platform/staff-session.ts). The UI hides what a person
 * cannot do, but never relies on that.
 *
 * Owning the account does not imply access to clinical reasoning: only the clinician role
 * holds clinical capabilities. A person can hold several roles (e.g. owner + clinician).
 * The matrix is documented in docs/platform/ROLE_MATRIX.md and tested in tests/platform.
 */

export const ROLES = ['owner', 'clinician', 'administrator', 'finance'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Clinic owner',
  clinician: 'Clinician',
  administrator: 'Administrator',
  finance: 'Finance',
}

export const CAPABILITIES = {
  'staff.manage': 'Add staff, change roles, deactivate accounts',
  'audit.read': 'Read the audit log',
  'settings.manage': 'Change services, prices, policies and booking rules',
  'availability.manage': 'Edit working hours, leave and blocked time',
  'requests.read': 'See booking requests (administrative details only)',
  'requests.assign': 'Assign requests and follow up administratively',
  'requests.review': 'Record a clinical suitability decision',
  'clinical.read': 'Read clinical review notes',
  'invitations.issue': 'Send a booking invitation for an approved request',
  'appointments.read': 'See the calendar and appointments',
  'appointments.manage': 'Book, move, cancel and mark appointments',
  'patients.read': 'See patient contact details and visit history',
  'payments.read': 'See payments, refunds and reconciliation',
  'payments.refund': 'Issue refunds',
  'communications.manage': 'See delivery history, resend messages, manage bounces',
  'reports.read': 'See activity and finance reports',
  'exports.run': 'Download data exports',
} as const

export type Capability = keyof typeof CAPABILITIES

const MATRIX: Record<Role, Capability[]> = {
  owner: ['staff.manage', 'audit.read', 'settings.manage', 'availability.manage', 'requests.read', 'requests.assign', 'appointments.read', 'appointments.manage', 'patients.read', 'payments.read', 'communications.manage', 'reports.read', 'exports.run'],
  clinician: ['requests.read', 'requests.review', 'clinical.read', 'invitations.issue', 'appointments.read', 'availability.manage', 'patients.read'],
  administrator: ['requests.read', 'requests.assign', 'invitations.issue', 'appointments.read', 'appointments.manage', 'availability.manage', 'patients.read', 'communications.manage'],
  finance: ['payments.read', 'payments.refund', 'reports.read', 'exports.run'],
}

export const isRole = (value: unknown): value is Role => typeof value === 'string' && (ROLES as readonly string[]).includes(value)

export function capabilitiesFor(roles: readonly Role[]): Set<Capability> {
  return new Set(roles.flatMap((role) => MATRIX[role] ?? []))
}

export const can = (roles: readonly Role[], capability: Capability) => capabilitiesFor(roles).has(capability)

/** Role → capabilities, for documentation and the staff workspace. */
export const roleMatrix = () => MATRIX
