import { CLINIC } from '../src/config/clinic'
import { esc } from './http'

export function bookingReceipt(name: string, reference: string, followUp: boolean, inbox: string) {
  const timing = CLINIC.booking.responseTime
  const when = timing.status === 'verified' && timing.value ? ' ' + timing.value : ''
  const next = followUp
    ? 'We’ll contact you' + when + ' to arrange a time for your follow-up.'
    : 'We’ll contact you' + when + ' to check whether the service is right for you. If it is, we’ll send a link so you can choose a time.'
  const phone = CLINIC.provider.phone
  const number = phone.status === 'verified' ? phone.value : null
  const title = 'We’ve received your appointment request'
  const status = 'Your appointment is awaiting confirmation. No time has been reserved and you haven’t been charged.'
  const help = 'If you need to change your request, reply to this email and quote your reference. Please leave medical details out of your reply.'
  const subject = 'Clinic Alpha | Request received (' + reference + ')'
  const text = [title, 'Hello ' + name + ',', status, 'Reference ' + reference, next, help,
    'Clinic Alpha', inbox, number, 'https://clinicalpha.co.uk'].filter(Boolean).join('\n\n')
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f2f5f6;color:#192433">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:22px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-top:5px solid #193451">
<tr><td style="padding:28px;font:16px/1.6 Arial,sans-serif;color:#192433">
<img src="https://clinicalpha.co.uk/clinicalpha-logo.png" width="84" height="84" alt="Clinic Alpha" style="display:block">
<h1 style="font:30px/1.2 Georgia,serif;color:#193451;margin:22px 0">${title}</h1>
<p>Hello ${esc(name)},</p><p>${status}</p>
<p style="background:#edf4f4;padding:15px 18px">Your reference &nbsp; <strong style="letter-spacing:2px">${esc(reference)}</strong></p>
<h2 style="font:22px Georgia,serif;margin:24px 0 8px">What happens next?</h2>
<p>${esc(next)}</p><p>${help}</p><p>The Clinic Alpha team</p>
<p style="border-top:1px solid #d9e1e5;padding-top:18px;font-size:15px">
<a href="mailto:${esc(inbox)}">${esc(inbox)}</a>${number ? '<br><a href="tel:' + esc(number.replace(/\s/g, '')) + '">' + esc(number) + '</a>' : ''}
<br><a href="https://clinicalpha.co.uk">clinicalpha.co.uk</a></p>
</td></tr></table></td></tr></table></body></html>`
  return { subject, text, html }
}
