# Test report

Date: 5 December 2026. Branch `rebuild/menopause-launch`, uncommitted working tree on top of `f8e1aba`.
Environment: macOS, Node 26.4, Google Chrome 158 (installed copy), Playwright 1.56.1.

**What "tested" means here.** Tests ran against the built site served by `scripts/local-server.mjs`. That server runs the **real** API handlers, but replaces Resend and Upstash with in-memory mocks. All data was synthetic: "Testy Synthetic" and `@example.test` addresses. No real email was sent, no real inbox or scheduler was contacted, and nothing was deployed.

## 1. Results

| Check | Command | Result |
|---|---|---|
| Lint | `npm run lint` | Pass, 0 problems. The original branch had 7 errors; they are fixed. |
| Types (browser + server) | `npm run typecheck` | Pass. The original branch had 5 errors; they are fixed. Server code is now type-checked too. |
| Unit tests | `npm test` | **45/45 pass** (6 files) |
| Browser tests | `npm run test:e2e` | **84 pass, 4 skipped by design** (88 total, Chrome at 390 and 1440 px) |
| Lighthouse (mobile, 3 runs × 3 pages) | `npx lighthouse@12` | Median performance 98–99, accessibility 100, best practices 100. See section 4. |
| Preview build | `npm run build` | Pass; 0 indexable URLs; robots `Disallow: /` |
| Production build | `SITE_MODE=production npm run build` | **Blocked as intended**: exit 1 with 36 unverified essential facts. No preview markers, test-adapter text or banned phrases in production output. |
| API behaviour | curl against the local server | Booking: success, duplicate, wrong origin (403), honeypot, provider failure (502), Redis down (503), unconfigured inbox (503) and rate limit (6th request → 429). Report email: success, provider failure. Contact: success with inbox notification, validation. |

### Unit tests (`tests/unit/`)
- **Fact gating**: verified, draft and missing in both modes. The config holds no verified clinician identity or prices, and clinical flags and marketing are off.
- **MRS sums**: 4 arithmetic fixtures (`tests/fixtures/mrs-fixtures.json`, **pending clinician approval**). The tests check 11 items and the domain maxima.
- **Questionnaire step validation**: error keys are element ids, and a complete synthetic questionnaire passes every step.
- **Server sanitiser**: rejects incomplete or out-of-range answers, unknown ids and over-length text.
- **Booking**: validation messages, sanitising, and campaign codes accepted only from the pre-approved list.
- **URL hygiene**: utm, click ids and email-like values are stripped; neutral codes are kept in memory only. Sensitive-path detection; origin check.
- **Report email**: discreet subject; no stage, severity bands or discussion points; no marketing; urgent help included.
- **Release check**: blocks on missing essentials; banned phrase list.

### Browser tests (`tests/e2e/`)
**Booking**
- Every appointment link on 13 public routes resolves to `/book` or `/book?type=follow-up`.
- A successful request shows "No appointment has been booked yet, and you have not been charged", and exactly one email reaches the inbox, with no clinical content.
- The error summary receives focus and links to the field, which gets `aria-invalid`.
- On provider failure the entries are kept, and a retry succeeds without sending a duplicate.
- With the inbox unconfigured, an honest "unavailable" state appears and no email is sent.
- Duplicates, cross-origin posts and honeypot posts send nothing extra, and responses are `no-store`.

**Free report**
- The privacy notice and urgent help appear before the first question.
- Validation links work.
- The full flow works on mobile and desktop: complete → review → edit from review returns to review → report.
- No stage or severity text appears. The URL carries no answers. The print layout is used for printing.
- The bleeding-after-menopause answer triggers the urgent banner.
- Reset asks for confirmation.
- Email: the address is confirmed before sending; the subject is discreet; the second send fails, an error is shown and the report stays usable.

**Privacy**
- Zero third-party requests across 18 routes plus a full questionnaire.
- No cookies, localStorage or sessionStorage.
- Tracking parameters are stripped. Security headers are present.
- Preview builds are `noindex`.

**Accessibility**
- axe-core (WCAG 2.0/2.1/2.2 A and AA rules) finds **0 violations** on 18 routes plus the review and report views, at both widths.
- Mobile menu: opens from the keyboard, covers the viewport, traps focus, closes with Escape and returns focus.
- The skip link works.

**Visual accessibility** (`visual-a11y.spec.ts`)
- No horizontal scrolling at 320 px on any route or the review step (reflow, WCAG 1.4.10).
- No overflow with the WCAG 1.4.12 text-spacing override.
- In forced-colours mode the decorative background is removed and buttons keep a border.
- Reduced motion stops the background animation.
- At 200% zoom (720 px) the first action is still reachable.

**Content**
- A crawl of every internal link found no 404 pages, with one H1 and one `main` per page.
- No legacy claims or £ prices in visible copy.
- The contact form needs no marketing consent and notifies the inbox.

## 2. Defects found during testing and fixed

| Defect | Fix |
|---|---|
| Mobile menu was clipped inside the sticky header (the header's backdrop blur created a containing block). The original keyboard test missed it. | Menu is rendered in a portal to `<body>`; the test now also asserts that the menu covers the full viewport height. |
| "Menu" button overflowed the screen at 320 px | Below 360 px the label is visually hidden (still announced) and the padding is tighter |
| Sample-report label contrast 4.4:1 (axe) | Colour token darkened; the label now uses navy |
| Production build still carried a held-article preview note | Gated on preview mode; the release-check scan now passes |
| Production mode showed empty "Price/Length" labels, an empty FAQ heading and an anonymous clinician panel | All hidden when no verified value exists |
| CLS 0.67 on lazily loaded routes (footer jumped) | Loading fallback reserves the viewport height; CLS is now ≤0.027 |
| Report email subtitle said "for GP consultation" and page 2 was titled "points for discussion" while discussion points were off | Wording aligned |
| Contact enquiries were saved to Redis with no notification, so the "contact us" fallback was a dead end | Inbox notification added; a failed notification does not lose the enquiry |
| Local server: reset did not restore the booking inbox | Fixed (test infrastructure only) |
| The first pass replaced the original brand look (gradient, liquid background, glass cards, amber buttons) with a flat palette | Original palette, background and surfaces restored centrally; contrast re-checked with axe and Lighthouse (100) |
| Desktop navigation labels wrapped at 1440 px, and the appointment button was crowded at 1024 px | No-wrap labels; short "Appointments" label between 1024 and 1279 px |
| Homepage 7 px too wide at 320 px (free-report panel) | Grid children allowed to shrink; covered by the new reflow test |
| CSP blocked a small font that Vite had inlined as a `data:` URL (console error) | Fonts are never inlined; the two main fonts are preloaded |
| Hashed assets had no long-term caching | `vercel.json` now sets one-year immutable caching on `/assets/*` |
| "If you need help now" box stretched to the full column height | Box sized to its content |

## 3. Screenshots

- `screenshots/before/`: the original site, 7 routes at 320/390/768/1440 px. On mobile the cookie banner covered half the screen, and no offer, price or clinician was visible.
- `screenshots/after/`: 12 routes at 320/390/768/1440 px (viewport), with full pages at 390 and 1440.
- `screenshots/after/states/`: booking sent, failed, unavailable and validation errors; questionnaire intro, step error, symptoms, review, report, email confirm and print layout; mobile menu; 404.
- `screenshots/production-mode-blocked/`: how a production build looks with every unverified fact hidden. It is useful for seeing what disappears; it is not releasable.

All screenshots show the preview build with visible fact markers. None show a real person or real data.

## 4. Performance

### Lighthouse 12, mobile preset (simulated slow 4G, 4× CPU), served locally with gzip and the vercel.json headers

| Page | Performance (3 runs) | Median | Accessibility | Best practices | SEO* | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|---|---|
| home | 99, 99, 99 | **99** | 100 | 100 | 69 | 1.4 s | 2.0 s | 0 ms | 0.000 |
| menopause-assessment | 98, 98, 98 | **98** | 100 | 100 | 69 | 1.5 s | 2.3 s | 0 ms | 0.000 |
| menopause-consultation | 99, 99, 99 | **99** | 100 | 100 | 69 | 1.4 s | 2.1 s | 0 ms | 0.000 |

\*SEO is 69 in preview builds only because they are deliberately `noindex`. The production-mode build scored **SEO 100** (`evidence/lighthouse/production-mode-seo-consultation.json`). The raw reports are in `docs/launch/evidence/lighthouse/`. The brief's targets of performance ≥90 and accessibility ≥95 are met on all three pages. These were measured against the local server, not Vercel's edge network, so repeat them on the protected preview deployment.

### Throttled lab timings (`scripts/perf-lab.mjs`, Chrome devtools throttling, median of 3)

| Route | FCP (ms) | LCP (ms) | CLS | Transferred (KB) |
|---|---|---|---|---|
| / | 720 | 1888 | 0.027 | 368 |
| /menopause-consultation | 716 | 2124 | 0.003 | 374 |
| /fees | 716 | 716 | 0.000 | 372 |
| /menopause-assessment | 712 | 712 | 0.000 | 439 |
| /book | 712 | 2240 | 0.000 | 384 |

These timings are from before gzip was added to the local server. INP needs real interactions and field data. Everything here is an estimate until real traffic exists.

## 5. Not tested (unverified)

- **Safari / WebKit, iOS and Android devices, and the Instagram in-app browser.** None were available. The WebKit browser download stalled at the unpacking step twice and was cancelled. A `PW_WEBKIT=1` iPhone project is ready in `playwright.config.ts` for a machine where WebKit installs. Only desktop Chrome with mobile viewports was used; this is emulation, not a real device.
- **Real email delivery** (Resend), real inbox monitoring, spam placement and rendering in mail clients.
- **Real Upstash Redis and Vercel functions.** Only mocks and the local runner were used.
- **Direct booking mode with a real scheduler**, rescheduling, cancellation and out-of-hours handling. These depend on the clinic's processes and booking terms (missing).
- Screen readers (VoiceOver, NVDA) were not used. Reflow, zoom, text spacing, forced colours and reduced motion are covered by automated checks only.
- Hosting log contents and retention, and provider retention settings.
- Clinical accuracy of any wording, scoring fixtures or urgent signposting. These need clinician review.
- Human usability sessions. The script is ready (`USABILITY_SCRIPT.md`); no sessions were run, and no participants or results are reported.

## 6. Scorecard (evidence only)

Points are awarded only for evidence that exists today. Design judgement is listed separately. A high score could not override a blocker anyway.

| Dimension | Max | Score | Evidence | Deductions |
|---|---:|---:|---|---|
| Clinical identity and trust | 20 | **4** | Fact system, text-first clinician panel, registration link slot; no fabricated identity | No verified clinician name, role, registration, scope, provider entity or regulatory status (−16) |
| Service and fee clarity | 15 | **5** | Fees page, inclusions/extras structure, example total, one offer line repeated near every button | No verified prices, extras, payment timing or cancellation terms (−10) |
| Appointment experience | 20 | **12** | Request route tested end-to-end with honest states, retry, duplicate protection, returning-patient path, unavailable state | Inbox not configured or monitored; no real send; response time unknown; direct mode and cancellation untested (−8) |
| Free report | 15 | **9** | Accessible, private (no storage, no third parties), useful without email or booking; print, PDF and text; tested flows | Not clinically reviewed; MRS permission and fixtures unapproved; urgent wording unapproved (−6) |
| Visual design, accessibility and speed | 15 | **13** | Original brand look restored; screens inspected at 4 widths and defects fixed; axe clean; Lighthouse median 98–99 performance and 100 accessibility; reflow, text-spacing, forced-colours and keyboard tests | No screen reader, WebKit or real-device tests; no usability sessions (−2) |
| Privacy, promotion and operational readiness | 15 | **5** | No trackers; data-flow and claims register drafted; measurement template; operating guide | Register not reviewed; lawful basis, DPIA and processor terms unconfirmed; policies unapproved; no monitored inbox (−10) |
| **Total** | **100** | **48** | | **Critical blockers open: see LAUNCH_DECISION.md** |

**Design judgement (not scored).** The structure, hierarchy and states are built to the brief. Most deductions above are missing owner facts and approvals, not missing features. Once those are supplied and verified, the score should be reassessed from new evidence. No projected score is claimed.

## 7. Playwright browser cache

The first stalled `npx playwright install` appears to have removed previously cached Playwright browsers. The cache now holds `chromium-1234` and its headless shell. The tests here use installed Google Chrome, so they are unaffected. To add Playwright's own browsers on a good connection, run `npx playwright install chromium webkit`.
