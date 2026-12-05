/**
 * Appointment request: the minimal administrative data collected before a suitability check.
 * No clinical information is requested here; health history is taken only through the
 * clinic's approved intake route after contact. Shared by the browser form and the server
 * endpoint (server/booking-request.ts) so both validate identically.
 */

export const REQUEST_TYPES = [
  { id: 'new', label: 'First consultation (new patient)' },
  { id: 'follow-up', label: 'Follow-up (I have seen the clinic before)' },
] as const

export const AVAILABILITY_OPTIONS = [
  { id: 'weekday-morning', label: 'Weekday mornings' },
  { id: 'weekday-afternoon', label: 'Weekday afternoons' },
  { id: 'weekday-evening', label: 'Weekday evenings' },
  { id: 'weekend', label: 'Weekends' },
] as const

export const CONTACT_OPTIONS = [
  { id: 'email', label: 'Email' },
  { id: 'phone', label: 'Phone call' },
] as const

/** "How did you first hear about us?" Optional. Reported only in aggregate. */
export const SOURCE_OPTIONS = [
  { id: 'instagram', label: 'Instagram' },
  { id: 'facebook', label: 'Facebook' },
  { id: 'google', label: 'Google' },
  { id: 'referral', label: 'Recommended by someone' },
  { id: 'other', label: 'Other' },
  { id: 'prefer-not', label: 'Prefer not to say' },
] as const

export type BookingRequest = {
  requestId: string
  type: 'new' | 'follow-up'
  name: string
  email: string
  phone: string
  contactPreference: 'email' | 'phone' | ''
  availability: string[]
  source: string
  campaignCode: string
}

export type FieldErrors = Partial<Record<'name' | 'email' | 'phone' | 'type', string>>

const ids = <T extends readonly { id: string }[]>(list: T) => list.map((o) => o.id) as string[]

// eslint-disable-next-line no-control-regex
const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '')

export const isEmail = (value: string) => value.length <= 254 && /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(value)
const isPhone = (value: string) => /^\+?[0-9 ()-]{7,20}$/.test(value)

/** Field-level checks with messages that say how to fix the problem. */
export function validateRequest(r: Pick<BookingRequest, 'name' | 'email' | 'phone' | 'contactPreference' | 'type'>): FieldErrors {
  const errors: FieldErrors = {}
  if (!r.name.trim()) errors.name = 'Enter your name so we know who to reply to.'
  if (!r.email.trim()) errors.email = 'Enter your email address.'
  else if (!isEmail(r.email.trim())) errors.email = 'Enter an email address in the format name@example.com.'
  if (r.phone.trim() && !isPhone(r.phone.trim())) errors.phone = 'Enter a phone number using digits only, for example 07700 900123.'
  if (r.contactPreference === 'phone' && !r.phone.trim()) errors.phone = 'Enter a phone number, or choose email as your contact preference.'
  if (!r.type) errors.type = 'Choose the type of appointment.'
  return errors
}

/**
 * Rebuilds a request from untrusted input, keeping known option ids and length-limited text.
 * Returns null if it is not a valid request. Campaign codes survive only if pre-approved.
 */
export function sanitizeRequest(raw: unknown, approvedCampaignCodes: string[] = []): BookingRequest | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  const request: BookingRequest = {
    requestId: typeof r.requestId === 'string' && /^[a-zA-Z0-9-]{8,64}$/.test(r.requestId) ? r.requestId : '',
    type: r.type === 'follow-up' ? 'follow-up' : r.type === 'new' ? 'new' : ('' as never),
    name: clean(r.name, 80),
    email: clean(r.email, 254).toLowerCase(),
    phone: clean(r.phone, 20),
    contactPreference: r.contactPreference === 'phone' ? 'phone' : r.contactPreference === 'email' ? 'email' : '',
    availability: Array.isArray(r.availability) ? ids(AVAILABILITY_OPTIONS).filter((id) => (r.availability as unknown[]).includes(id)) : [],
    source: typeof r.source === 'string' && ids(SOURCE_OPTIONS).includes(r.source) ? r.source : '',
    campaignCode: typeof r.campaignCode === 'string' && approvedCampaignCodes.includes(r.campaignCode) ? r.campaignCode : '',
  }
  if (!request.requestId || !request.type) return null
  if (Object.keys(validateRequest(request)).length) return null
  return request
}

export const labelOf = (list: readonly { id: string; label: string }[], id: string) => list.find((o) => o.id === id)?.label ?? ''

/** Short reference shown to the person and included in the clinic's notification. */
export const referenceFor = (requestId: string) => requestId.replace(/-/g, '').slice(0, 6).toUpperCase()
