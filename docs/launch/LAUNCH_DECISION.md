# Launch decision, 5 December 2026

**Live site runs in preview mode (owner decision, 5 December 2026).** The owner chose to put the rebuilt site on the live domain before the essential facts are confirmed, with no marketing. `vercel.json` sets `"buildCommand": "SITE_MODE=preview npm run build"`, so the live site matches the local preview: draft facts show with visible "unconfirmed" marks, every page is `noindex, nofollow` and `robots.txt` disallows all crawling. No ads or campaigns have started.

To switch to the real production build (verified facts only, indexable, release check enforced), delete that `buildCommand` line once the release check passes (36 unverified essential facts today).

## Consultation ads → **Hold**

| Blocker | Action remaining | Responsible |
|---|---|---|
| Clinician name, exact role, registration and scope unverified | Supply them with a public register link; set them `verified` in `clinic.ts` | Clinician |
| Provider legal entity, address, regulatory status (CQC applicability) and indemnity unconfirmed | Assess with an adviser; record the outcome | Owner with regulatory adviser |
| No verified prices, extras, payment timing or cancellation terms | Confirm the fee list and booking terms | Owner |
| Booking route not live or monitored | Set `BOOKING_INBOX` and `RESEND_API_KEY` in Vercel, name the responsible person and response time, then do one staff test send | Owner and the named responsible person |
| Privacy notice, complaints and booking terms not approved; lawful basis, DPIA and processor terms unconfirmed | Review the data-flow register and approve the policy pages | Owner with privacy adviser |
| Ad account eligibility and healthcare advertising rules unchecked | Check Meta and Google eligibility and certification; review copy against CAP and MHRA guidance | Owner |
| Real-device and Instagram in-app browser checks not done (only WebKit/iPhone emulation was possible here) | Test on an iPhone and an Android phone, including inside Instagram | Owner or tester |

## Free-report ads → **Hold**

The consultation blockers above that affect the whole site also apply: provider identity, clinician, privacy notice and the ad account. The report has these blockers as well:

| Blocker | Action remaining | Responsible |
|---|---|---|
| Questionnaire, scoring fixtures, sample report and urgent signposting not clinically approved | Review the wording and `tests/fixtures/mrs-fixtures.json`; set the `clinical.*` approvals | Clinician |
| Menopause Rating Scale version and permission to use unverified | Confirm the licence or permission | Owner |
| Email provider retention, sending domain and transfer basis unverified; old `report_leads` list unresolved | Check Resend settings; decide whether to delete or honour the old list | Owner with privacy adviser |
| Intended purpose and medical-device software classification not reviewed | Get an appropriate review of whether the questionnaire counts as medical-device software | Owner |

## What was tested
- Lint, types, 45 unit tests and 84 browser tests in Chrome at 390 and 1440 px. All passed (4 skipped by design).
- Real API handlers ran against mocked email and Redis, with synthetic data.
- axe found 0 accessibility violations on 18 routes plus the report views.
- No third-party requests, cookies or storage were found.
- The production-build block works.
- Lighthouse mobile: median performance 98–99 and accessibility 100 on the three ad pages.
- Screenshots at 4 widths were inspected and defects fixed.

Details are in [TEST_REPORT.md](TEST_REPORT.md). Evidence-based score: 48/100.

## What remains unverified
- Safari/WebKit, real phones and the Instagram in-app browser.
- Real email delivery, the real inbox, Redis and Vercel.
- Direct scheduler mode, cancellation and rescheduling.
- Screen reader, zoom and forced-colours checks by hand.

- Hosting and provider log retention.
- Clinical accuracy.
- Usability sessions (none were run).
