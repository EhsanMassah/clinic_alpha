# Plan and status

Online booking on clinicalpha.co.uk has been live since 7 December 2026. Each milestone ends with tests, documents and a short demonstration.

| Milestone | Scope | Status |
|---|---|---|
| **A. Discovery and foundation** | Repository map, decision register, threat model, data map, architecture, environment plan; feature flag; migrations; staff authentication with MFA; roles; audit log; seed data | **Built and tested locally** (7 Dec 2026). Not deployed: needs a database (D1) |
| C. Scheduling (**brought forward** at the owner's request, 7 Dec 2026: online booking on `/book`) | Patients, practitioner hours, days off and rules; slot allocations with a PostgreSQL exclusion constraint; patient time picker; bookings awaiting confirmation; manage and cancel links; staff appointments and availability screens; outbox with retries; `BOOKING_ENGINE` switch | **Live** since 7 Dec 2026 (Neon, London; `BOOKING_ENGINE=native`). See [BOOKING_SWITCH.md](BOOKING_SWITCH.md). Holds with expiry come with payments (D) |
| B. Request to approval | Durable requests, staff review queue (clinician decisions), invitations. Now optional: native booking already holds the time and staff confirm after the suitability check | Next, if wanted |
| D. Payments and fulfilment | Stripe Embedded Checkout, signed webhooks, payment ledger, confirmation, refunds, reminders, reconciliation | Planned; needs a Stripe account (D4) |
| E. Operations and pilot | Remaining admin workflows, reporting and exports, accessibility and security review, restore rehearsal, policy updates, cutover and rollback runbooks, staging walkthrough | Planned |

## Milestones A and C: what was run

| Command | Result (7 Dec 2026, macOS, Node 26, Chrome) |
|---|---|
| `npm run typecheck`, `npm run lint` | Pass |
| `npm test` | 88 pass, including 32 platform API tests against PostgreSQL (PGlite): 14 staff, 18 booking |
| `npm run build` (preview mode) | Pass |
| `npm run test:e2e` | 105 pass, 7 skipped by design. Includes native booking (choose a time, book, cancel from the email link) at phone and desktop widths, the staff flow (confirm a booking, availability), axe scans, and the request form when online booking is off |
| `npm run release-check` | Still fails on the existing **content** blockers (legal entity, address and others). This is unrelated to the platform and reported honestly |

## Acceptance matrix (brief §13)

The status column has three values:
- **Pass:** automated and passing.
- **Partial:** some of the scenario passes; the rest is in a later milestone.
- **Not started:** belongs to a later milestone.

Anything that needs external access is marked **pending** until it is actually performed.

| # | Scenario | Status |
|---|---|---|
| 01 | Single request: one durable record, one alert, one receipt | Pass for bookings: one appointment, one clinic alert, one patient email sharing the reference; a repeat returns the original (B adds requests) |
| 02 | Same idempotency key twice, or with changed content | Pass for bookings: same key returns the original; changed content is refused (409) |
| 03 | Receipt failure, then retry without duplicates | Pass: failed patient email leaves the booking intact; the jobs endpoint retries; the clinic alert is not duplicated |
| 04 | Unapproved, declined or expired invitations can't pay; an administrator can't act as clinician | Partial: role matrix and server check pass; invitation paths (B, C) |
| 05 | Concurrent competition for overlapping slots | Pass in PGlite: five people, one slot, exactly one booking; buffers across durations; staff blocks. Truly parallel test against a real PostgreSQL server: pending staging |
| 06 | Clock changes, UAE display, boundaries, holidays, notice, horizon | Pass: UK spring and autumn changes, UTC offset shown, local-time equivalent shown for other time zones, notice, horizon, days off, end of day |
| 07 | Price or ID tampering | Partial: a price sent by the browser is ignored (stored fee comes from the service version); times not offered are refused; manage tokens are random and hashed. Payment amounts (D) |
| 08 | Test payment with bank authentication; closing the browser early | Not started (D), pending Stripe test account |
| 09 | Forged, duplicate or out-of-order webhooks | Not started (D) |
| 10 | Abandoned checkout; late charge on a lost slot | Not started (D) |
| 11 | Free introductory call path; follow-up fee and format | Partial: follow-up books at £165, 20 minutes; intro call is not self-schedulable |
| 12 | Reschedule keeps the original on failure | Not started (E) |
| 13 | Cancellation at, just before and just after 24 hours; refunds | Partial: at, one minute before and one minute after the 24-hour mark tested with a frozen clock; cancellation recorded separately from refunds. Refund handling (D) |
| 14 | Bounces visible; stale links stop working; scanners can't consume links | Partial: failed emails visible with retry; cancelled bookings' links stop working; opening a link changes nothing (POST needed). Bounce webhooks (E) |
| 15 | Cross-patient isolation, permissions, sessions, MFA recovery, CSRF, input, exports, logs | Partial: staff permissions, MFA, CSRF origin check, deactivation, audit, rate limits pass; manage links show no contact details; viewing an appointment is audited. Backup-code sign-in not yet tested |
| 16 | Backup restore and reconciliation | Not started (E), pending database |
| 17 | Devices, assistive technology, zoom, dark mode | Partial: axe-clean staff screens, keyboard focus moves to each step; real devices pending |
| 18 | Legacy routes, contact, assessment, robots, sitemap | Pass: full existing suite; with booking off `/book` shows the request form and the API refuses bookings; pilot keeps the request form for everyone else |
| 19 | Clean build from documented commands; bundles regenerated | Pass locally; a clean-clone check is pending in CI |
| 20 | Staging demonstration to the owner | Pending: staging needs D1 and D2 |

## Next executable step

1. **Owner:** choose the database provider and the Vercel plan (D1, D2), check Zeinab's hours in `/admin` → Availability and confirm the items in docs/launch/ACTION_PLAN.csv.
2. **Build:** Milestone D (Stripe test mode: checkout after confirmation, webhooks, refunds) or B (review queue), whichever the owner wants first. Both are developed and tested against PGlite.
