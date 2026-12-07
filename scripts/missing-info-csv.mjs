/**
 * Writes docs/launch/MISSING_INFORMATION.csv: every piece of information the website still
 * needs, ranked from essential to nice to have, with blank columns for the answer.
 * Built from src/config/clinic.ts (unverified facts) plus decisions that live outside it.
 *
 *   npm run missing-info
 *
 * Re-run after confirming facts: confirmed items drop off the list.
 */
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { allFacts, isVerified, loadClinic, root } from './load-clinic.mjs'

const clinic = await loadClinic()

const SECTION = {
  provider: 'Clinic and provider',
  clinician: 'Clinician',
  appointments: 'Appointments and fees',
  booking: 'Booking and operations',
  policies: 'Privacy and policies',
  clinical: 'Clinical approval',
  assessment: 'Free symptom report',
  faqs: 'Frequently asked questions',
  features: 'Site features',
}
const SECTION_ORDER = Object.keys(SECTION)

const WHO = {
  provider: 'Owner',
  clinician: 'Clinician',
  appointments: 'Owner',
  booking: 'Owner',
  policies: 'Owner with privacy adviser',
  clinical: 'Clinician',
  assessment: 'Owner',
  faqs: 'Owner and clinician',
  features: 'Owner',
}

const blocksText = (blocks) => {
  const both = blocks.includes('consultation-ads') && blocks.includes('report-ads')
  if (both) return 'Both campaigns'
  if (blocks.includes('consultation-ads')) return 'Consultation ads'
  if (blocks.includes('report-ads')) return 'Free-report ads'
  return 'No'
}

/** Lower tier = more important. */
function tierFor(fact) {
  const b = fact.blocks ?? []
  if (fact.essential && b.includes('consultation-ads') && b.includes('report-ads')) return 1
  if (fact.essential && b.includes('consultation-ads')) return 2
  if (fact.essential && b.includes('report-ads')) return 3
  if (fact.essential) return 4
  if (b.length) return 5
  return 7
}

const draftValue = (fact) => {
  if (fact.status !== 'draft' || fact.value === null || fact.value === undefined) return ''
  return typeof fact.value === 'object' ? JSON.stringify(fact.value) : String(fact.value)
}

const rows = allFacts(clinic)
  .filter(({ fact }) => !isVerified(fact))
  .map(({ path, fact }) => {
    const top = path.split('.')[0]
    return {
      tier: tierFor(fact),
      section: SECTION[top] ?? top,
      sectionIndex: SECTION_ORDER.indexOf(top),
      item: fact.label,
      question: fact.ask,
      status: fact.status === 'draft' ? 'Draft (unconfirmed)' : 'Missing',
      draft: draftValue(fact),
      usedIn: fact.usedIn,
      blocks: blocksText(fact.blocks ?? []),
      fallback: fact.fallback,
      who: WHO[top] ?? 'Owner',
      key: path,
      answer: fact.ownerAnswer ?? '',
    }
  })

// Decisions that are not a single website fact but still have to be settled.
const EXTRA = [
  [1, 'Booking and operations', 'Monitored appointment inbox', 'Which inbox receives appointment requests, who monitors it, and when? (Set BOOKING_INBOX and RESEND_API_KEY in Vercel, then do one staff test send.)', 'Booking page, request emails', 'Both campaigns', '/book shows "requests unavailable"', 'Owner and responsible person', 'Vercel environment: BOOKING_INBOX', 'zeinab@clinicalpha.co.uk, monitored 9am to 6pm, 7 days a week. Still to do: set BOOKING_INBOX in Vercel and send one test request.'],
  [1, 'Privacy and policies', 'Lawful basis and DPIA', 'What is the UK GDPR Art. 6 basis and Art. 9 condition for the emailed report and appointment requests? Is a DPIA needed?', 'Privacy notice, data-flow register', 'Both campaigns', 'Privacy notice shows marked gaps', 'Owner with privacy adviser', 'docs/launch/DATA_FLOW_AND_CLAIMS_REGISTER.md', 'Not known yet'],
  [1, 'Privacy and policies', 'Processor agreements and transfers', 'Are data processing agreements in place with Vercel, Resend, Upstash (and Contentful if used)? What safeguards cover international transfers?', 'Privacy notice', 'Both campaigns', 'Not stated', 'Owner with privacy adviser', 'Privacy notice'],
  [1, 'Advertising', 'Ad account eligibility', 'Are the Meta and Google ad accounts eligible to advertise this service in the UK? Is healthcare advertiser certification needed?', 'Campaign handoff', 'Both campaigns', 'No ads run', 'Owner', 'docs/launch/CAMPAIGN_HANDOFF.md', 'Yes, eligible as long as the ads do not advertise a medicine. The treatment service can be advertised.'],
  [1, 'Testing', 'Real-device checks', 'Check both ad pages on a real iPhone (Safari), an Android phone (Chrome) and inside the Instagram in-app browser: forms, print/save, email step.', 'Test report', 'Both campaigns', 'Only desktop Chrome emulation tested', 'Owner or tester', 'docs/launch/TEST_REPORT.md'],
  [2, 'Booking and operations', 'Contact enquiries inbox and retention', 'Which inbox receives contact-form enquiries (CONTACT_INBOX, or the booking inbox)? How long are saved enquiries kept before deletion?', 'Contact page, privacy notice', 'Consultation ads', 'Enquiries saved; notification goes to booking inbox if set', 'Owner and responsible person', 'Vercel environment: CONTACT_INBOX', 'zeinab@clinicalpha.co.uk; kept 1 month, then deleted by the admin team. Still to do: set CONTACT_INBOX in Vercel.'],
  [3, 'Free symptom report', 'Report email provider settings', 'Confirm the Resend sending domain, how long sent reports are kept, and the transfer basis. Send one real test report to a staff inbox.', 'Report email step, privacy notice', 'Free-report ads', 'Email step shows marked retention gap', 'Owner', 'policies.emailProviderRetention'],
  [3, 'Clinical approval', 'Medical-device software review', 'Has the questionnaire\'s intended purpose been reviewed for medical-device software classification?', 'Free symptom report', 'Free-report ads', 'Not reviewed', 'Owner with regulatory adviser', 'docs/launch/LAUNCH_DECISION.md', 'Not reviewed yet'],
  [3, 'Privacy and policies', 'Old marketing email list', 'The previous site may have collected marketing opt-ins in Redis (report_leads). Delete it, or keep it with a working unsubscribe?', 'Data-flow register', 'Free-report ads', 'No new sign-ups collected', 'Owner with privacy adviser', 'Upstash Redis: report_leads'],
  [6, 'Testing', 'Hosting log retention', 'How long does Vercel keep request logs, and do they record full URLs including ad parameters?', 'Data-flow register', 'No', 'Not stated', 'Owner', 'docs/launch/DATA_FLOW_AND_CLAIMS_REGISTER.md'],
  [6, 'Testing', 'Usability sessions', 'Run the five-person usability script and record real results.', 'Test report', 'No (strongly advised)', 'Not run', 'Owner', 'docs/launch/USABILITY_SCRIPT.md'],
  [7, 'Articles', 'Held articles', 'Approve, rewrite or retire the three held articles; give a real author and clinical reviewer for each.', 'Articles pages', 'No', 'Hidden in production', 'Clinician reviewer', 'src/data/articles.ts (review field)'],
].map(([tier, section, item, question, usedIn, blocks, fallback, who, key, answer = '']) => ({
  tier,
  section,
  sectionIndex: 99,
  item,
  question,
  status: 'Decision needed',
  draft: '',
  usedIn,
  blocks,
  fallback,
  who,
  key,
  answer,
}))

const all = [...rows, ...EXTRA].sort((a, b) => a.tier - b.tier || a.sectionIndex - b.sectionIndex || a.section.localeCompare(b.section))

// Simple three-level priority for the person filling it in.
const PRIORITY = (tier) => (tier === 1 ? '1 - Essential' : tier <= 6 ? '2 - Needed before ads' : '3 - Nice to have')

// Only information someone can write down; testing tasks live in the test report instead.
const fillable = all.filter((r) => r.section !== 'Testing')

const HEADERS = ['#', 'Priority', 'Topic', 'What we need', 'Question', 'Old site said (confirm or correct)', 'Your answer']
const esc = (v) => {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}
const plainDraft = (v) => {
  if (!v) return ''
  try {
    const parsed = JSON.parse(v)
    return Array.isArray(parsed) ? parsed.join('; ') : v
  } catch {
    return v
  }
}
const lines = [
  HEADERS.join(','),
  ...fillable.map((r, i) => [i + 1, PRIORITY(r.tier), r.section, r.item, r.question, plainDraft(r.draft), r.answer].map(esc).join(',')),
]
// BOM so Excel opens the file as UTF-8 (pound signs, curly quotes).
writeFileSync(resolve(root, 'docs/launch/MISSING_INFORMATION.csv'), '﻿' + lines.join('\r\n') + '\r\n')
const count = (label) => fillable.filter((r) => PRIORITY(r.tier) === label).length
console.log(`[missing-info] ${fillable.length} items: essential ${count('1 - Essential')}, needed before ads ${count('2 - Needed before ads')}, nice to have ${count('3 - Nice to have')}`)
