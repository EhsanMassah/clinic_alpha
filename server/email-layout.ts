import logo from '../images/clinic-alpha-email.png'
import { CLINIC } from '../src/config/clinic'
import { esc } from './http'

export type EmailBlock =
  | { kind: 'p'; text: string }
  | { kind: 'h2'; text: string }
  | { kind: 'box'; label: string; value: string; lines?: string[] }
  | { kind: 'link'; label: string; href: string }

/**
 * Branded patient email. Lets the mail client choose foreground and background together,
 * including in clients that strip styles or force dark mode. Only the logo has a fixed canvas.
 */
export function brandedEmail(opts: { subject: string; title: string; name: string; blocks: EmailBlock[]; inbox: string }) {
  const { subject, title, name, blocks, inbox } = opts
  const phone = CLINIC.provider.phone
  const number = phone.status === 'verified' ? phone.value : null

  const textBlocks = blocks.map((b) =>
    b.kind === 'box' ? [b.label + ' ' + b.value, ...(b.lines ?? [])].join('\n') : b.kind === 'link' ? b.label + ': ' + b.href : b.text
  )
  const text = [title, 'Hello ' + name + ',', ...textBlocks, 'The Clinic Alpha team', inbox, number, 'https://clinicalpha.co.uk']
    .filter(Boolean)
    .join('\n\n')

  const body = blocks
    .map((b) => {
      if (b.kind === 'p') return `<p>${esc(b.text)}</p>`
      if (b.kind === 'h2') return `<h2 style="font-size:21px;line-height:1.35;margin:24px 0 8px">${esc(b.text)}</h2>`
      if (b.kind === 'link') return `<p><a style="text-decoration:underline;font-weight:bold" href="${esc(b.href)}">${esc(b.label)}</a></p>`
      return `<p style="border:2px solid;border-radius:8px;padding:12px 16px">${esc(b.label)}<br>
<strong style="font-size:22px;letter-spacing:2px">${esc(b.value)}</strong>${(b.lines ?? []).map((l) => '<br>' + esc(l)).join('')}</p>`
    })
    .join('\n')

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
<h1 style="font-family:Georgia,serif;font-size:28px;line-height:1.25;margin:22px 0">${esc(title)}</h1>
<p>Hello ${esc(name)},</p>
${body}
<p>The Clinic Alpha team</p>
<p style="border-top:1px solid;padding-top:16px;line-height:1.9">
<a style="text-decoration:underline" href="mailto:${esc(inbox)}">${esc(inbox)}</a>${number ? '<br><a style="text-decoration:underline" href="tel:' + esc(number.replace(/\s/g, '')) + '">' + esc(number) + '</a>' : ''}
<br><a style="text-decoration:underline" href="https://clinicalpha.co.uk">clinicalpha.co.uk</a></p>
</td></tr></table></td></tr></table></body></html>`
  const attachments: { filename: string; content: string; content_id?: string; content_type: string }[] = [
    { filename: 'clinic-alpha.png', content: logo, content_id: 'clinic-alpha-logo', content_type: 'image/png' },
  ]
  return { subject, text, html, attachments }
}

/** Plain notification for the clinic inbox: a heading, a table of details and a footnote. */
export function clinicEmail(heading: string, rows: [string, string][], note: string) {
  const html = `<div style="font-family:Arial,sans-serif;font-size:15px;color:#192433">
<p><b>${esc(heading)}</b></p>
<table cellpadding="6" style="border-collapse:collapse">${rows.map(([k, v]) => `<tr><td style="color:#4B5566">${esc(k)}</td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>
<p style="color:#4B5566">${esc(note)}</p></div>`
  const text = [heading, '', ...rows.map(([k, v]) => `${k}: ${v}`), '', note].join('\n')
  return { html, text }
}
