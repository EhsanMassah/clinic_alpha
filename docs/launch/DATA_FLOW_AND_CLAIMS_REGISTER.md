# Data-flow and claims register

Status: **draft for owner, privacy adviser and clinician review**. It was compiled from the code on branch `rebuild/menopause-launch`. Provider-side settings marked *unverified* were not inspected: Vercel log retention, Resend retention, Upstash region, and backups. The lawful bases below are proposals, not legal advice.

## 1. Data flows

### 1a. Free symptom report (`/menopause-assessment`)

| Stage | Data | Where it lives | Retention | Recipients | Notes |
|---|---|---|---|---|---|
| Answering | Name (optional), date of birth, height/weight (optional), periods, bleeding, 11 symptom ratings, impact, conditions, family history, lifestyle, medication, HRT, free-text questions | Browser memory (React state) only | Until the tab is closed or reset | Nobody | Nothing is written to cookies, localStorage or sessionStorage. A browser test checks this. A warning appears before leaving with unsaved answers. |
| On-screen report, print, PDF | Same | Browser; any PDF the person saves | Person's control | Nobody | No server involved |
| Optional email | Answers plus email address | Sent once to `/api/send-report` (Vercel function), then to Resend | Function: request not stored by the code. **Vercel request logs: unverified.** **Resend sent-message copy: unverified** (`policies.emailProviderRetention`) | The person's inbox; Resend as processor | Subject "Your Clinic Alpha summary". Not added to any list. Errors are logged without answers or addresses. |
| Rate limiting | SHA-256 hash of IP; hash of email | Upstash Redis `report_rl:*` | 1 hour (IP), 24 hours (email), auto-expiring | Nobody | Hashes are not reversible in practice, but are still personal data |
| Legacy list | Email addresses with marketing opt-in from the **previous** site | Upstash Redis `report_leads` (if present) | **Unknown: owner to review** | n/a | New additions are off (`features.marketingEmail: false`). The owner should decide whether to delete the existing list or honour it with a working unsubscribe. |

Proposed lawful basis: Art. 6(1)(b) or (f) for sending the report the person asked for. Art. 9(2)(a) explicit consent covers the health data in the email; the confirm step makes that consent explicit. **Owner and privacy adviser to confirm, and to decide on a DPIA.** A DPIA is likely advisable because the service processes health data online.

### 1b. Appointment request (`/book`)

| Stage | Data | Where | Retention | Recipients |
|---|---|---|---|---|
| Form | Request type, name, email, phone (optional), contact preference, availability, "how did you hear" (optional), neutral campaign code (only if pre-approved) | Browser memory | Session | Nobody |
| Submit | Same plus a random request ID | `/api/booking-request`, then Resend, then `BOOKING_INBOX` | **Inbox retention: owner policy** (`policies.requestRetention`). Resend copy unverified. | Clinic appointment inbox |
| Duplicate marker | Random request ID only | Redis `booking_req:{id}` | 24 hours | Nobody |
| Rate limit | IP hash | Redis `booking_rl:ip:*` | 1 hour | Nobody |

There is no clinical information here: the form tells people not to include any. Proposed basis: Art. 6(1)(b), steps before entering a contract.

### 1c. Contact form (`/contact`)

| Data | Where | Retention | Recipients |
|---|---|---|---|
| Name, email, enquiry type, message | Redis list `contact_submissions` (existing integration, kept) **and** an email notification to `CONTACT_INBOX` / `BOOKING_INBOX` | **Redis list has no expiry: owner to set a retention period and clear it** | Clinic inbox |

The form asks people not to include symptoms or medical details. Proposed basis: Art. 6(1)(f), replying to enquiries.

### 1d. Site-wide

| Item | Status |
|---|---|
| Analytics | Off (`features.analyticsId: null`). If enabled it is consent-gated, never loads on `/menopause-assessment`, `/book` or `/contact`, and the consent banner only appears when analytics is configured. |
| Advertising tags, pixels, session replay, heatmaps, remarketing, enhanced conversions, server-side forwarding | None present. Tested: zero third-party requests on every route. |
| Cookies | None set (tested). The cookie page states this. |
| Fonts | Self-hosted (no Google Fonts request). |
| Articles | Contentful only if `VITE_CONTENTFUL_*` is set. These are browser requests to Contentful, allowed by the CSP. |
| URL parameters | utm/fbclid/gclid and any unknown parameters are stripped from the address bar on load. **Vercel access logs still record the original URL (unverified retention).** |
| Hosting | Vercel (functions, static files, logs). **Region, log retention and transfer safeguards unverified.** |
| Processors | Vercel, Resend, Upstash, and Contentful if used. **Data processing agreements and international transfer safeguards to be confirmed by the owner.** |

### 1e. Rights and requests

People can ask for access, correction or deletion through `policies.privacyContact`, which is **missing**. Because the report is not stored, there is nothing to retrieve beyond provider copies; the privacy notice should say this once it is verified.

## 2. Claims register

Every public claim, with its evidence, owner and review date. **Wording marked "pending" is preview-only and blocked from production until verified.**

| Wording (where) | Type | Evidence / source | Owner | Status | Review by |
|---|---|---|---|---|---|
| "Private online menopause consultations" (title, H1s) | Service description | Owner to confirm the service model (`provider.serviceArea`, `appointments.initial.format`) | Owner | Pending (draft) | Before release |
| "Perimenopause and menopause care, with time to talk" (home H1) | Service description | Depends on the confirmed appointment length (draft 45 min) | Owner | Pending | Before release |
| Clinician name, role, registration | Professional identity | Public register entry (`clinician.registration.url`) | Clinician | Missing | Before release |
| "Your first appointment is a conversation, not a checklist…" | Service description | Owner confirms format and inclusions | Owner + clinician | Pending | Before release |
| What you can discuss (topic list) | Scope | `clinician.scope`, `clinical.serviceScopeApproved` | Clinician | Pending | Before release |
| Fees, inclusions, extras | Price | Owner price list | Owner | Missing | Before release, then each fee change |
| "Nothing is booked or paid yet" (request mode) | Process | Code behaviour (tested) and `appointments.paymentTiming` | Owner | Behaviour verified; timing missing | Before release |
| Response time for requests | Service level | `booking.responseTime` | Responsible person | Missing | Before release |
| Free report: "summary you can take to your GP", "free", "no obligation to book" | Product | Code behaviour (tested: no booking needed, no marketing consent) | Owner | Behaviour verified | Each change |
| Menopause Rating Scale wording, scale and attribution (Heinemann et al. 2003) | Clinical instrument | **Version and permission to use (`clinical.mrsPermission`) unverified** | Clinician / owner | Missing | Before report ads |
| Urgent signposting: 999, NHS 111, Samaritans 116 123; post-menopausal bleeding and low-mood prompts | Safety | NHS guidance; **clinician approval missing** (`clinical.urgentSignpostingApproved`) | Clinician | Pending | Before release, then yearly |
| "We don't save your answers" (report) | Privacy | Code: no database write (verified in code and tests). Provider copies are described separately. | Owner + privacy adviser | Code verified; provider retention unverified | Before report ads |
| "Messages are not monitored for urgent medical issues" | Safety / operations | `policies.replyMonitoring` | Owner | Missing | Before release |
| Articles (3) | Education | Fake bylines removed; held until reviewed | Clinician reviewer | Held (hidden in production) | Per article |
| Organization / Person / Service structured data | SEO | Generated only from verified facts | Owner | Automatic | Each release |

**Removed claims.** No longer on the site, and blocked by the release check: "Grounded nervous systems", "Luminous hormone health", "Alpha Method", "rituals", Black Friday and 50% off, "Join thousands", "92%", testimonials, partner logos (GPhC, IFM, BMS), "Dr Sara Malik", "Dr Ali Rahman", "Jane Doe", the free 15-minute discovery call, and the webinar.
