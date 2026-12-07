/**
 * Account emails for staff (set or reset password). Sent directly through Resend because the
 * link contains a one-time secret that must not be stored in the outbox. Failures are thrown so
 * the person who asked sees that the email was not sent and can try again.
 */
import { brandedEmail } from '../email-layout'

export async function sendStaffAuthEmail(to: string, name: string, url: string) {
  const apiKey = process.env.RESEND_API_KEY
  if (!apiKey) throw new Error('email not configured')
  const inbox = process.env.BOOKING_INBOX || 'zeinab@clinicalpha.co.uk'
  const message = brandedEmail({
    subject: 'Clinic Alpha | Set your staff password',
    title: 'Set your Clinic Alpha staff password',
    name: name.split(' ')[0] || name,
    inbox,
    blocks: [
      { kind: 'p', text: 'Use the link below to set a password for the Clinic Alpha staff workspace. It works once and expires in 1 hour.' },
      { kind: 'link', label: 'Set your password', href: url },
      { kind: 'p', text: 'After setting your password you’ll be asked to add Clinic Alpha to an authenticator app.' },
      { kind: 'p', text: 'If you weren’t expecting this email, you can ignore it. Nobody can use the link without access to your inbox.' },
    ],
  })
  const response = await fetch((process.env.RESEND_API_URL || 'https://api.resend.com') + '/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(8000),
    body: JSON.stringify({ from: process.env.BOOKING_FROM_EMAIL || 'Clinic Alpha <bookings@clinicalpha.co.uk>', to: [to], reply_to: inbox, ...message }),
  })
  if (!response.ok) throw new Error(`email provider ${response.status}`)
}
