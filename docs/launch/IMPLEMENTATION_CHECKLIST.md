# Implementation checklist

Written before building, from the repository audit on 5 December 2026. Branch: `rebuild/menopause-launch`.

## What the audit found

| Area | Finding |
|---|---|
| Stack | Vite 6 + React 18 + TypeScript + Tailwind 3, React Router 6, client-rendered SPA. `scripts/seo-postbuild.mjs` writes a static HTML shell per route. Hosted on Vercel (`vercel.json` rewrites to `index.html`). npm. |
| Content | Copy hard-coded in components. Articles from Contentful when `VITE_CONTENTFUL_*` set, else `src/data/articles.ts`. Route metadata in `src/config/seo.json`. |
| Forms and mail | `api/contact.ts` writes to Upstash Redis list `contact_submissions`. `api/send-report.js` (bundled from `server/send-report.ts`) emails the report through Resend, rate-limited with Redis, and saves opt-in leads to `report_leads`. |
| Analytics | GA4 (`G-690NG8VQQT`) loads unconditionally on every page from `index.html`, including the questionnaire and report, before any choice. The "We use cookies" banner has no reject option and blocks nothing. |
| Booking | Every "Book" button opens WhatsApp in a new tab with a prefilled message. The contact page also offers a "complimentary 15-minute discovery call" and an "Open booking popup" button. How it works describes screening, then a booking link, then a 45-minute consultation and a three-month programme. Three inconsistent promises. |
| Legacy content | Black Friday "50% off – Appointments in November" panel, January webinar promo and RSVP, "92% / 3x / 78%" outcome stats, two unattributed testimonials, partner logos (BMS, GPhC, IFM) presented as "Supporting partners", "Alpha Method", "rituals", "grounded nervous systems", "luminous hormone health", "Join thousands", "refreshed every week", inactive newsletter that pretends to send, dead "Explore" controls, functional-medicine FAQ copy. |
| Articles | Three local articles carry bylines that cannot be verified ("Dr. Sara Malik, GP & Menopause Specialist", "Dr. Ali Rahman, Functional Medicine", "Jane Doe, Nutrition & Recovery Coach") and clinical claims without references. |
| Questionnaire | Strong existing tool. MRS wording and scoring intact. Report adds a STRAW+10 "cycle stage" label, MRS severity bands and rule-based "points for discussion" with treatment-adjacent wording; none has recorded clinician approval. Full report only available by email; on-screen version is a blurred teaser. "Your answers are never stored" claim does not account for the email provider's copy. Email subject names menopause. |
| Accessibility | Nested `<main>` elements on most pages; skip link target sometimes missing; uppercase widely tracked labels; multicolour animated background; parallax; contrast of `text-brand-deep/70` on glass panels marginal. |
| Baseline quality | `npm run lint`: 7 errors. `tsc --noEmit`: 5 errors (Contentful types). No tests. Build passes. |

## Plan

1. [x] Branch, install, baseline lint/types/build, baseline screenshots.
2. [ ] One typed source of facts (`src/config/clinic.ts`) with verified/draft/missing status, essential flag, where it is used and what to ask. Preview builds show unknowns visibly; production builds hide unverified optional content; `npm run release-check` fails on missing essentials.
3. [ ] Site mode: preview by default (noindex, robots disallow, visible markers); production only when `VERCEL_ENV=production` or `SITE_MODE=production`.
4. [ ] Design tokens: warm paper `#FAF8F5`, ink `#192433`, navy `#16284B`, restrained peach/pale blue. Remove liquid background, glass, parallax, tracked capitals. Self-host fonts. Resize logo.
5. [ ] Header (Consultations, Fees, Meet your clinician, Free symptom report, Articles, one appointment action), mobile menu, footer with identity, policies and urgent-care line. Sticky mobile appointment bar off forms and the questionnaire.
6. [ ] Homepage in brief order A–G with text-first clinician fallback.
7. [ ] New `/menopause-consultation`, `/fees`, `/book` (shared booking entry, new and follow-up), policy pages (`/privacy`, `/cookies`, `/complaints`, `/booking-terms`, `/accessibility`). Rewrite `/about`, `/how-it-works`, `/contact`, 404.
8. [ ] Booking: request mode (suitability check first) with a server endpoint, clear "not yet reserved" acknowledgement, failure and unavailable states; direct-scheduling branch for when a scheduler is approved; clearly labelled local test adapter that cannot run in production.
9. [ ] Questionnaire: new intro, privacy notice before collection, review step, error summary, reset, interruption warning, on-screen full report with print/save, optional email with discreet subject and accurate storage wording, no marketing opt-in, rule-based labels behind a clinician-approval flag.
10. [ ] Articles: review status, held articles kept at their URLs but noindexed and out of lists, no unverified bylines.
11. [ ] Privacy: GA removed from `index.html`; optional analytics only via consent module, disabled by default and never on sensitive routes; tracking parameters stripped from the address bar; security headers in `vercel.json`.
12. [ ] SEO: new titles/descriptions, verified-only structured data, sitemap without held or private pages.
13. [ ] Tests: Vitest unit (facts gating, scoring fixtures, sanitisation, booking validation), Playwright e2e against a local Vercel-like server with mocked Resend and Redis (journeys, links, privacy requests, axe), screenshots at 320/390/768/1440.
14. [ ] Docs: owner checklist, data-flow and claims register, test report and scorecard, campaign handoff and weekly template, operating guide, usability script, change summary.
