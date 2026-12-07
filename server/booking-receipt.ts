import { CLINIC } from '../src/config/clinic'
import { brandedEmail } from './email-layout'

/** Receipt for an appointment request sent through the fallback request form. */
export function bookingReceipt(name: string, reference: string, followUp: boolean, inbox: string) {
  const timing = CLINIC.booking.responseTime
  const when = timing.status === 'verified' && timing.value ? ' ' + timing.value : ''
  const next = followUp
    ? 'We’ll contact you' + when + ' to arrange a time for your follow-up.'
    : 'We’ll contact you' + when + ' to check whether the service is right for you. If it is, we’ll send a link so you can choose a time.'
  return brandedEmail({
    subject: 'Clinic Alpha | Request received (' + reference + ')',
    title: 'We’ve received your appointment request',
    name,
    inbox,
    blocks: [
      { kind: 'p', text: 'Your appointment is awaiting confirmation. No time has been reserved and you haven’t been charged.' },
      { kind: 'box', label: 'Your reference', value: reference },
      { kind: 'h2', text: 'What happens next?' },
      { kind: 'p', text: next },
      { kind: 'p', text: 'If you need to change your request, reply to this email and quote your reference. Please leave medical details out of your reply.' },
    ],
  })
}
