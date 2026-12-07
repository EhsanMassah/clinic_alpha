# Plan and status

Live booking stays on Pabau throughout. Each milestone ends with tests, documents and a short demonstration.

| Milestone | Scope | Status |
|---|---|---|
| **A. Discovery and foundation** | Repository map, decision register, threat model, data map, architecture, environment plan; feature flag; migrations; staff authentication with MFA; roles; audit log; seed data | **Built and tested locally** (7 Dec 2026). Not deployed: needs a database (D1) |
| B. Request to approval | Durable requests (idempotent, backwards-compatible `/api/booking-request`), patients and contacts, outbox and dispatcher, staff review queue (clinician decisions), scoped invitation tokens, request emails | Next |
| C. Scheduling | Availability rules and exceptions, exclusion-constraint allocations, holds, invitations into slot choice, staff calendar, accessible patient time picker, race test | Planned |
| D. Payments and fulfilment | Stripe Embedded Checkout, signed webhooks, payment ledger, confirmation, refunds, reminders, reconciliation | Planned; needs a Stripe account (D4) |
| E. Operations and pilot | Remaining admin workflows, reporting and exports, accessibility and security review, restore rehearsal, policy updates, cutover and rollback runbooks, staging walkthrough | Planned |

## Milestone A: what was run

| Command | Result (7 Dec 2026, macOS, Node 26, Chrome) |
|---|---|
| `npm run typecheck`, `npm run lint` | Pass |
| `npm test` | 70 pass. This covers 14 platform API tests against PostgreSQL (PGlite) and 11 new unit tests for slot rules and permissions |
| `npm run build` (preview mode) | Pass |
| `npm run test:e2e` | 99 pass, 7 skipped by design. Includes the new staff workspace flow with an axe scan; existing booking, report and contact tests unchanged |
| `npm run release-check` | Still fails on the existing **content** blockers (legal entity, address and others). This is unrelated to the platform and reported honestly |

## Acceptance matrix (brief §13)

The status column has three values:
- **Pass:** automated and passing.
- **Partial:** some of the scenario passes; the rest is in a later milestone.
- **Not started:** belongs to a later milestone.

Anything that needs external access is marked **pending** until it is actually performed.

| # | Scenario | Status |
|---|---|---|
| 01 | Single request: one durable record, one alert, one receipt | Not started (B) |
| 02 | Same idempotency key twice, or with changed content | Not started (B) |
| 03 | Receipt failure, then retry without duplicates | Not started (B) |
| 04 | Unapproved, declined or expired invitations can't pay; an administrator can't act as clinician | Partial: role matrix and server check pass; invitation paths (B, C) |
| 05 | Concurrent competition for overlapping slots | Partial: exclusion constraint proven in PGlite; race test against real PostgreSQL pending (C) |
| 06 | Clock changes, UAE display, boundaries, holidays, notice, horizon | Partial: UK spring and autumn changes, buffers, notice and blocked days pass; UAE display and holiday rules (C) |
| 07 | Price or ID tampering | Not started (D) |
| 08 | Test payment with bank authentication; closing the browser early | Not started (D), pending Stripe test account |
| 09 | Forged, duplicate or out-of-order webhooks | Not started (D) |
| 10 | Abandoned checkout; late charge on a lost slot | Not started (D) |
| 11 | Free introductory call path; follow-up fee and format | Partial: catalogue seeded in pence with intro call not self-schedulable |
| 12 | Reschedule keeps the original on failure | Not started (E) |
| 13 | Cancellation at, just before and just after 24 hours; refunds | Not started (D, E) |
| 14 | Bounces visible; stale links stop working; scanners can't consume links | Partial: staff set-password GET doesn't consume; a used link fails |
| 15 | Cross-patient isolation, permissions, sessions, MFA recovery, CSRF, input, exports, logs | Partial: staff permissions, MFA, CSRF origin check, deactivation and audit pass; backup-code sign-in and patient isolation not yet tested (B onwards) |
| 16 | Backup restore and reconciliation | Not started (E), pending database |
| 17 | Devices, assistive technology, zoom, dark mode | Partial: axe-clean staff screens, keyboard focus moves to each step; real devices pending |
| 18 | Legacy routes, contact, assessment, robots, sitemap, Pabau | Pass: full existing suite unchanged; `/admin` disallowed and noindexed |
| 19 | Clean build from documented commands; bundles regenerated | Pass locally; a clean-clone check is pending in CI |
| 20 | Staging demonstration to the owner | Pending: staging needs D1 and D2 |

## Next executable step

1. **Owner:** choose the database provider and the Vercel plan (D1, D2), then set up staging using [ENVIRONMENTS.md](ENVIRONMENTS.md). Your Milestone A staff workspace can then be tried on a preview URL.
2. **Build (Milestone B):** migration `0002` (patients, requests, review decisions, access tokens, outbox), the durable request path behind `BOOKING_ENGINE`, the review queue and invitations. B doesn't need the database to be provisioned, because it is developed and tested against PGlite.
