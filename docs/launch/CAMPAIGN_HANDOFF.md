# Campaign handoff

**No campaign may start yet.** Both campaign routes are on **Hold**; see [LAUNCH_DECISION.md](LAUNCH_DECISION.md). This document is ready for when the blockers are cleared. It does not authorise any spending.

## Final destination URLs

| Campaign | URL | Screenshots (preview build) |
|---|---|---|
| Consultation (Meta and Google) | `https://clinicalpha.co.uk/menopause-consultation` | `screenshots/after/menopause-consultation-*` |
| Free report (Meta) | `https://clinicalpha.co.uk/menopause-assessment` | `screenshots/after/menopause-assessment-*`, `screenshots/after/states/quiz-*` |

Optional neutral code: `?c=A01`, and so on. A code only works after it is added to `campaignCodes` in `src/config/clinic.ts`. Unknown codes and every other parameter are stripped on arrival. A code is held in memory only and travels nowhere except the optional booking request. **Never put audience, symptom or targeting words in a code.** Use only meaningless codes such as A01, A02.

## Proposed words

Service-focused language only. Nothing should imply knowledge of the viewer's health, promote prescription-only medicines (including HRT by name in ads), promise outcomes or create urgency. Replace bracketed items only with verified facts.

### 1. Instagram and Facebook: free report education
- **Visual:** the illustrative sample report on a phone, with its "Illustrative sample, not real data" label visible.
- **Primary text:** "A free way to organise menopause symptoms and questions before a GP appointment. Answer a few questions, then print or save your summary."
- **Headline:** "Get your free symptom summary"
- **Button:** Learn more
- **Destination:** `/menopause-assessment`
- **Measure:** reports completed (if a privacy-safe count is approved, otherwise "unavailable"), optional consultation interest and attended first visits where attribution exists.

### 2. Instagram and Facebook: clinician introduction
- **Visual:** a short captioned video of **the actual clinician** explaining a first visit. Never stock footage or a generated person.
- **Primary text:** "Private online menopause consultations. Meet [clinician name], [role], see the fee and find out what an appointment covers."
- **Headline:** "Private menopause consultations: [price]"
- **Button:** Learn more
- **Destination:** `/menopause-consultation`
- **Measure:** requests, confirmed appointments and attended first visits.

### 3. Google Search: consultation intent
- **Headlines:** "Private Menopause Consultations" · "See Fees And Appointment Details" · "Meet Your Clinician Online"
- **Description:** "See fees, appointment details and your clinician's experience. Request an appointment online."
- **Destination:** `/menopause-consultation`
- **Measure:** cost per attended new patient.

## Preflight checks (all must pass before spending)

- [ ] `npm run release-check` passes, and a production build succeeds.
- [ ] The first screen of each destination matches the advert's promise: price, clinician and format are visible on the consultation page; "free" and "no booking needed" are visible on the report page.
- [ ] Ad copy, visuals and destination have been reviewed against the CAP Code (sections 3 and 12), MHRA medicines advertising guidance, and the Meta and Google healthcare policies current at the time.
- [ ] The ad account is eligible to advertise this service, with any healthcare certification needed for UK targeting. The owner checks this in the ad accounts.
- [ ] No pixel, Conversions API, enhanced conversions, customer lists or health-based audiences are configured. Ads Manager or Google Ads must not report site events.
- [ ] The destination has been tested on a real iPhone and Android phone, **inside the Instagram in-app browser**: form fields, print/save, the email step and the request form.
- [ ] Someone is monitoring `BOOKING_INBOX` and the response time on the site is achievable.
- [ ] Neutral campaign codes (if used) are added to `campaignCodes` and listed in the weekly sheet.
- [ ] Budget, end date and the person responsible are written down. Promotions have an expiry date: see the operating guide.

## Measurement without an advertising pixel

Use the weekly template [weekly-measurement-template.csv](weekly-measurement-template.csv). Sources:

| Metric | Source | Notes |
|---|---|---|
| Spend, impressions, clicks | Ad platform totals | Platform figures only; never joined to site data |
| Aggregate visits | **Unavailable**: analytics is off | Do not add tracking just to fill this column |
| Reports completed | **Unavailable** unless a privacy-safe count is approved | Email sends are not completions: most people print instead |
| Appointment requests | Count of request emails in `BOOKING_INBOX` | Includes "How did you first hear about us?" (optional) |
| Confirmed new bookings | Clinic's booking records | Distinct from requests |
| First visits attended | Clinic records | Distinct from confirmed |
| Cancellations / no-shows | Clinic records | |
| Unknown attribution | Requests with no answer or "prefer not to say" | Record honestly; never guess |

Reporting rules:
- Keep it internal and leave out patient identifiers.
- Suppress any cell under 5, and any breakdown that could reveal an individual.
- Self-reported attribution lags and is incomplete. Say so on every report.

Formulas:
- **Acquisition cost** = channel spend ÷ attributable new patients who attended. If none, write "insufficient data". Also show total spend and total new attendances separately.
- **Booking attendance** = attended first visits ÷ confirmed first visits due in the same period.
- **Affordable acquisition cost** = expected collected fees over the chosen period − variable costs − clinician time − the contribution the clinic wants to keep. Start with the initial appointment fee alone.

**First experiments.** Compare the report route with the consultation route on attended first visits and cost, not clicks. Change one thing at a time (for example portrait versus clinician video). Keep price and care identical. Record sample sizes and time to book. Do not declare a winner from a handful of cases.
