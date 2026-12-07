# Change summary: menopause launch rebuild

Branch `rebuild/menopause-launch`. Nothing has been deployed, no ads have started and no real email has been sent. Production builds are deliberately blocked until the owner checklist is complete.

## What changed

**Two clear paths.** Every page now leads to one of two places: private consultations (`/menopause-consultation`, `/fees`, then `/book`), or the free symptom report (`/menopause-assessment`). The homepage follows the brief's order, sections A–G.

**Facts come from one place.** `src/config/clinic.ts` holds every fact about the clinic: clinician, fees, provider, policies and approvals. Each fact is marked `verified`, `draft` or `missing`.
- Preview builds show drafts and gaps with visible marks.
- Production builds show verified facts only.
- `npm run release-check` fails while any essential fact is unverified. There are 15 of these as of 7 Dec 2026.
- No prices, names, titles or registration numbers were invented.

**Booking tells the truth.** The site uses request mode, "Request an appointment", by default.
- The form collects administrative details only.
- The server sends the request to `BOOKING_INBOX` and confirms only after the email provider has accepted it.
- Duplicate requests are rejected, and the form has rate limiting, an origin check and a spam trap.
- The confirmation says plainly that nothing is booked or charged yet.
- When the inbox is not configured or the provider fails, the page says so and offers another route.
- Direct mode (an external scheduler) is ready behind `booking.mode`.
- A test adapter exists for local demos. It cannot be built into production.

**Free report.**
- A privacy notice and urgent-help information come before the first question.
- Visitors get a review step, error summaries linked to fields, back and edit, and a confirmed reset.
- The report is available as accessible text plus print/PDF, with no email needed.
- Emailing it is optional: the address must be confirmed first, the subject is discreet ("Your Clinic Alpha summary"), and nothing goes to a mailing list.
- Stage labels, severity bands and "points for discussion" are switched off until a clinician approves them (`clinical.*` flags).
- An optional "Would you like to talk it through?" link leads to the consultation page.

**Removed.**
- Black Friday and webinar promotions, testimonials and outcome statistics.
- Partner logos, fake bylines, the newsletter and the "Alpha Method" copy.
- Calendly pop-ups, the unconditional GA4 tag and Google Fonts.
- The release check scans for these phrases so they cannot return.

**Privacy and security.**
- No third-party requests at all: fonts are self-hosted, and analytics stays off until configured and consented.
- Tracking parameters (utm, fbclid, gclid) are stripped from the address bar.
- Security headers and a CSP are set. `/book` and `/api` are `no-store` and `noindex`.
- Preview builds are `noindex` and have an empty sitemap.
- The contact form now also notifies the inbox (`CONTACT_INBOX` or `BOOKING_INBOX`), so enquiries are not left unread.

**Look and feel.** The Clinic Alpha identity is kept (Fraunces and Plus Jakarta Sans, self-hosted and preloaded; deep navy; glass surfaces; pill buttons; uppercase letter-spaced labels and navigation), in a restrained, luxury palette:
- Ivory and sand background with a slow, tonal moving wash (champagne, mist and sand; no hue shifting). It stays still when reduced motion is requested.
- Deep navy type and gradient feature panels.
- Champagne-gold accents and ivory-to-champagne primary buttons.
- Misty blue-grey for quiet highlights.
- Tokens live in `tailwind.config.cjs` and the top of `src/styles/tailwind.css`. Contrast is checked by axe and Lighthouse (accessibility 100).

**Accessibility.** WCAG 2.2 AA checks run on every route at 390 and 1440 px. The site has a skip link, one `main` and one H1 per page, a focus-trapped mobile menu, 44 px targets, and support for forced colours and reduced motion.

## Update, 7 Dec 2026: owner answers applied

The owner's answers sheet is applied to `src/config/clinic.ts`. Release blockers have gone down from 38 to 15.

**Verified and now shown:**
- **Clinician:** Mrs Zeinab Kalabi, Pharmacist prescriber, GPhC 2216936; speaks English.
- **Fees and format:** first consultation £195, 45 minutes, online video. Follow-up £165, 20 minutes, video or telephone. Inclusions and extras for both are confirmed, and one appointment can be booked on its own.
- **Appointment terms:** same clinician at follow-up; payment link after the suitability check; 24-hour cancellation; what happens if the service is unsuitable; plan within 48 hours (sent to the GP with consent).
- **Service area and eligibility:** adults 18+ in the UK and the UAE.
- **Contact:** zeinab@clinicalpha.co.uk, phone +44 7774 705901, replies 9am to 6pm, 7 days a week.
- **Operations:** reply within 1 working day; requests and messages kept for 1 month; replies to report emails are read.
- **Intro call:** optional 15-minute call at no charge.
- **Other:** questionnaire takes about 5 minutes; three FAQs answered.

**Drafts:**
- BMS training wording
- Complaints wording
- Urgent-wording approval (approver named, approval not recorded)
- FAQ answers on follow-up and rescheduling

**Still open:** see `MISSING_INFORMATION.csv`. Where the owner gave a partial answer, it now appears in the "Your answer" column.

**Booking mode:** the sheet says "request", but the owner later asked for Pabau direct booking. Direct mode is kept, and the suitability check and payment link are described as happening after a time is chosen.

## Update, 7 Dec 2026: online booking

- **Booking runs through Pabau.** `booking.mode` is `direct` and `booking.schedulerUrl` points to the Pabau menopause category. The copied link's `_gl` and `consent_state=granted` parameters were removed so the site never pre-grants cookie consent or passes analytics IDs.
- **`/book` order:** fees, then eligibility checks for new patients, then "See available times". The button to the scheduler appears only after each eligibility point is confirmed (`booking.eligibility`, draft until confirmed). There is also a not-eligible route with signposting. Follow-ups go straight to the scheduler.
- **Other routes:** WhatsApp is shown as an additional route on `/book` and `/contact`. The request form stays available as a fallback at `/book?via=request`.
- **Mobile:** a persistent "Book appointment" bar shows on every page except `/book` and the questionnaire. The homepage's main action is now booking, and the fees section comes straight after the opening, with the free report lower down.
- **Questionnaire:** the report ends with an optional consultation panel with fees and a "Book appointment" link (`/book?from=report`). Questionnaire answers are never passed to the booking system.
- **Privacy and patient information:**
  - The privacy notice now covers the booking system, clinical records and WhatsApp.
  - There is a new `/patient-information` page.
  - New essential facts: `policies.bookingSystemPrivacy` (the Pabau account belongs to The Surrey Park Clinic, so the controller needs confirming) and `policies.clinicalRecords`.
- **Claims:** articles held for clinical review are hidden in every build, because the live site runs in preview mode.
- **Availability message:** "Appointments available this week. Don't wait to get started." is on `/menopause-consultation` (`booking.availabilityMessage`). Switch it off whenever there are no slots this week.

## Routes

| Route | Purpose |
|---|---|
| `/` | Homepage (A–G) |
| `/menopause-consultation` | Private consultation landing page (ad destination) |
| `/fees` | Fees, inclusions, extras, example total |
| `/about` | Clinician profile (text-first until a real portrait is supplied) |
| `/how-it-works` | Request → appointment → plan |
| `/book`, `/book?type=follow-up` | Fees, eligibility, then the Pabau scheduler (noindex). `?via=request` opens the request form |
| `/patient-information` | Patient information |
| `/menopause-assessment` | Free symptom report (ad destination) |
| `/contact` | Administrative contact |
| `/articles`, `/articles/:slug` | Articles (held until clinically reviewed) |
| `/privacy`, `/cookies`, `/complaints`, `/booking-terms`, `/accessibility` | Policies (content needs owner and adviser approval) |
| anything else | 404 page |

## Run the preview locally

```bash
npm install
npm run build                 # preview mode: marked facts, noindex
npm run serve:local           # http://127.0.0.1:4300 with mocked Resend + Redis
```

`scripts/local-server.mjs` serves `dist/` with the `vercel.json` headers and runs the real API handlers. They talk to in-memory mocks, so nothing leaves the machine. Use `/__mock/outbox` to see "sent" emails and `/__mock/control` to simulate failures.

For a UI-only demo without any server, run `BOOKING_ADAPTER=test npm run dev`. Emails ending `@fail.test` or `@unavailable.test` show the failure states.

## Commands

| Command | What it does |
|---|---|
| `npm run lint` | ESLint |
| `npm run typecheck` | Types for `src/` and `server/` |
| `npm test` | 45 unit tests (Vitest) |
| `npm run test:e2e` | 88 browser tests (Playwright, Chrome at 390 and 1440 px; build first). `PW_WEBKIT=1` adds a WebKit/iPhone 13 project |
| `npm run release-check` | Fails while essential facts are unverified |
| `npm run owner-checklist` | Regenerates `OWNER_CHECKLIST.md` from the config |
| `npm run screenshots -- <url> <dir>` | Screenshots at 320/390/768/1440 (`scripts/screenshots-states.mjs` for booking and report states) |
| `node scripts/perf-lab.mjs <url>` | Throttled lab timings (FCP, LCP, CLS) |
| `SITE_MODE=production npm run build` | Production build; exits 1 until the release check passes |

## Environment variables (names only)

| Name | Used by | Notes |
|---|---|---|
| `SITE_MODE` / `VERCEL_ENV` | build | Production only when `production` |
| `BOOKING_ADAPTER=test` | build | Local demo adapter; ignored in production |
| `RESEND_API_KEY` | booking, report, contact | Server only |
| `RESEND_API_URL` | booking, report, contact | Test override only |
| `BOOKING_INBOX` | booking (required), contact fallback | Monitored appointment inbox |
| `CONTACT_INBOX` | contact | Optional; defaults to `BOOKING_INBOX` |
| `BOOKING_FROM_EMAIL`, `REPORT_FROM_EMAIL`, `CONTACT_FROM_EMAIL`, `REPORT_REPLY_TO` | email senders | Must be on a verified Resend domain |
| `REPORT_KV_REST_API_URL`, `REPORT_KV_REST_API_TOKEN` | rate limits, duplicate markers, contact list | Upstash Redis |
| `ALLOWED_ORIGINS` | API origin check | Comma-separated extra origins (e.g. a protected preview URL) |
| `VITE_CONTENTFUL_*` | articles | Optional; local article data is used otherwise |

## Launch documents

- [OWNER_CHECKLIST.md](OWNER_CHECKLIST.md): outstanding decisions
- [LAUNCH_DECISION.md](LAUNCH_DECISION.md): campaign decisions
- [TEST_REPORT.md](TEST_REPORT.md): evidence and scorecard
- [DATA_FLOW_AND_CLAIMS_REGISTER.md](DATA_FLOW_AND_CLAIMS_REGISTER.md)
- [CAMPAIGN_HANDOFF.md](CAMPAIGN_HANDOFF.md) and [weekly-measurement-template.csv](weekly-measurement-template.csv)
- [OPERATING_GUIDE.md](OPERATING_GUIDE.md)
- [USABILITY_SCRIPT.md](USABILITY_SCRIPT.md)
- Screenshots: `screenshots/before/`, `screenshots/after/` (states in `after/states/`), `screenshots/production-mode-blocked/`
