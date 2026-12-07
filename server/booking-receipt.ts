import logo from '../images/clinic-alpha-email.png'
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
  // Let the mail client choose foreground and background together, including in
  // clients that strip styles or force dark mode. Only the logo has a fixed canvas.
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<meta name="supported-color-schemes" content="light dark">
<style>
  :root { color-scheme: light dark; supported-color-schemes: light dark; }
  @media (max-width: 480px) { .content { padding: 18px !important; } }
</style>
</head>
<body style="margin:0;padding:0">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;table-layout:fixed">
<tr><td class="content" align="left" style="padding:28px;font-family:Arial,sans-serif;font-size:17px;line-height:1.6;overflow-wrap:anywhere;word-break:break-word">
<img src="cid:clinic-alpha-logo" width="96" height="96" alt="Clinic Alpha" style="display:block;border:0;border-radius:12px">
<h1 style="font-family:Georgia,serif;font-size:28px;line-height:1.25;margin:22px 0">${title}</h1>
<p>Hello ${esc(name)},</p><p>${status}</p>
<p style="border:2px solid;border-radius:8px;padding:12px 16px">Your reference<br>
<strong style="font-size:22px;letter-spacing:2px">${esc(reference)}</strong></p>
<h2 style="font-size:21px;line-height:1.35;margin:24px 0 8px">What happens next?</h2>
<p>${esc(next)}</p><p>${help}</p><p>The Clinic Alpha team</p>
<p style="border-top:1px solid;padding-top:16px;line-height:1.9">
<a style="text-decoration:underline" href="mailto:${esc(inbox)}">${esc(inbox)}</a>${number ? '<br><a style="text-decoration:underline" href="tel:' + esc(number.replace(/\s/g, '')) + '">' + esc(number) + '</a>' : ''}
<br><a style="text-decoration:underline" href="https://clinicalpha.co.uk">clinicalpha.co.uk</a></p>
</td></tr></table></td></tr></table></body></html>`
  const attachments = [{ filename: 'clinic-alpha.png', content: logo, content_id: 'clinic-alpha-logo', content_type: 'image/png' }]
  return { subject, text, html, attachments }
}
