/**
 * Email templates for native booking. Rendered at send time from the current appointment, so a
 * message never shows stale details. Subjects are neutral: no symptoms, conditions or service
 * labels that reveal why someone is booking. Link tokens are created here, at send time.
 */
import { CLINIC } from '../../../src/config/clinic'
import { brandedEmail, clinicEmail, type EmailBlock } from '../../email-layout'
import { siteUrl, staffBaseUrl } from '../config'

export type AppointmentView = {
  id: string
  reference: string
  serviceName: string
  serviceCode: string
  startsAt: Date
  endsAt: Date
  durationMinutes: number
  modality: string
  pricePence: number
  status: string
  patientName: string
  policyText: string | null
}

const MODALITY: Record<string, string> = { video: 'online video', telephone: 'telephone', in_person: 'in person' }

export const formatGbp = (pence: number) => (pence === 0 ? 'Free' : `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`)

/** "Tuesday 9 December 2026, 10:00 UK time (UTC+0)" */
export function formatInstant(at: Date) {
  const day = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' }).format(at)
  const time = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/London' }).format(at)
  const offset = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', timeZoneName: 'shortOffset' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? ''
  return `${day}, ${time} UK time (${offset === 'GMT' ? 'UTC+0' : offset.replace('GMT', 'UTC')})`
}

const describe = (a: AppointmentView) => `${a.serviceName}, ${a.durationMinutes} minutes, ${MODALITY[a.modality] ?? a.modality}`
const firstName = (name: string) => name.split(' ')[0] || name
const verified = (fact: { status: string; value: unknown }) => (fact.status === 'verified' && typeof fact.value === 'string' ? fact.value : null)
const manageUrl = (token: string) => `${siteUrl()}/book/manage#t=${token}`

function box(a: AppointmentView): EmailBlock {
  return { kind: 'box', label: 'Your reference', value: a.reference, lines: [formatInstant(a.startsAt), describe(a), `Fee: ${formatGbp(a.pricePence)}`] }
}

export function patientBooked(a: AppointmentView, inbox: string, manageToken: string) {
  const response = verified(CLINIC.booking.responseTime)
  return brandedEmail({
    subject: `Clinic Alpha | Appointment booked, awaiting confirmation (${a.reference})`,
    title: 'Your appointment time is reserved',
    name: firstName(a.patientName),
    inbox,
    blocks: [
      { kind: 'p', text: 'Your appointment is awaiting confirmation. You haven’t been charged.' },
      box(a),
      { kind: 'h2', text: 'What happens next?' },
      {
        kind: 'p',
        text: `We check the service is right for you and reply${response ? ' ' + response : ''} with a payment link. Your appointment is confirmed when you receive our confirmation email.`,
      },
      ...(a.policyText ? [{ kind: 'p' as const, text: 'Cancelling: ' + a.policyText }] : []),
      { kind: 'link', label: 'View or cancel this appointment', href: manageUrl(manageToken) },
      { kind: 'p', text: 'Please leave medical details out of any reply to this email.' },
    ],
  })
}

export function patientConfirmed(a: AppointmentView, inbox: string, manageToken: string, note: string | null) {
  const email = brandedEmail({
    subject: `Clinic Alpha | Appointment confirmed (${a.reference})`,
    title: 'Your appointment is confirmed',
    name: firstName(a.patientName),
    inbox,
    blocks: [
      box(a),
      ...(note ? [{ kind: 'h2' as const, text: 'Message from the clinic' }, { kind: 'p' as const, text: note }] : []),
      { kind: 'p', text: 'A calendar file is attached so you can add the appointment to your calendar.' },
      { kind: 'p', text: 'Please join from somewhere private where you can talk freely.' },
      ...(a.policyText ? [{ kind: 'p' as const, text: 'Cancelling: ' + a.policyText }] : []),
      { kind: 'link', label: 'View or cancel this appointment', href: manageUrl(manageToken) },
    ],
  })
  email.attachments.push({ filename: 'clinic-alpha-appointment.ics', content: Buffer.from(ics(a)).toString('base64'), content_type: 'text/calendar' })
  return email
}

export function patientCancelled(a: AppointmentView, inbox: string, by: 'patient' | 'clinic') {
  return brandedEmail({
    subject: `Clinic Alpha | Appointment cancelled (${a.reference})`,
    title: 'Your appointment has been cancelled',
    name: firstName(a.patientName),
    inbox,
    blocks: [
      { kind: 'box', label: 'Cancelled appointment', value: a.reference, lines: [formatInstant(a.startsAt), describe(a)] },
      { kind: 'p', text: by === 'patient' ? 'You cancelled this appointment online.' : 'The clinic has cancelled this appointment. If you didn’t expect this, reply to this email.' },
      { kind: 'p', text: 'If you have already paid, we’ll contact you about your refund in line with our cancellation terms.' },
      { kind: 'link', label: 'Book another time', href: `${siteUrl()}/book${a.serviceCode === 'follow-up' ? '?type=follow-up' : ''}` },
    ],
  })
}

const adminLink = (a: AppointmentView) => `${staffBaseUrl()}/admin/appointments/${a.id}`

/** Staff alert: minimal identifying information and a link into the signed-in workspace. */
export function clinicBooked(a: AppointmentView) {
  return {
    subject: `New booking ${a.reference}`,
    ...clinicEmail(
      'A new appointment was booked online',
      [
        ['Reference', a.reference],
        ['When', formatInstant(a.startsAt)],
        ['Appointment', describe(a)],
      ],
      `It’s awaiting confirmation. Check suitability, send the payment link, then confirm it: ${adminLink(a)}`
    ),
  }
}

export function clinicCancelled(a: AppointmentView, noticeMinutes: number, fullRefundUnderPolicy: boolean) {
  const hours = Math.floor(noticeMinutes / 60)
  return {
    subject: `Booking ${a.reference} cancelled`,
    ...clinicEmail(
      'A patient cancelled their appointment online',
      [
        ['Reference', a.reference],
        ['When', formatInstant(a.startsAt)],
        ['Notice given', `${hours} hours ${noticeMinutes % 60} minutes`],
        ['Policy outcome', fullRefundUnderPolicy ? 'At least 24 hours’ notice: full refund under the published terms' : 'Less than 24 hours’ notice: check the terms before any refund'],
      ],
      `The time is free again. If the patient has paid, handle the refund and record it. Details: ${adminLink(a)}`
    ),
  }
}

const icsDate = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')

/** Neutral event title; no service or health wording in calendars that others may see. */
export function ics(a: AppointmentView) {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Clinic Alpha//Booking//EN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${a.id}@clinicalpha.co.uk`,
    `DTSTAMP:${icsDate(new Date())}`,
    `DTSTART:${icsDate(a.startsAt)}`,
    `DTEND:${icsDate(a.endsAt)}`,
    'SUMMARY:Clinic Alpha appointment',
    `DESCRIPTION:Reference ${a.reference}`,
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n')
}
