# Decisions

## 1. Decision register: what the owner needs to decide

Each line gives the default the build uses until you decide. "Blocks" says whether the item stops staging (testing with synthetic people) or live launch (real patients). Nothing here has been invented: where a fact is unknown, the build either asks for it or keeps it switched off.

| # | Decision | Default used now | Impact | Owner | Blocks |
|---|---|---|---|---|---|
| D1 | Database provider and region | **Decided 7 Dec 2026: Neon via Vercel, London region** (`clinic-alpha-bookings`). Check backups and point-in-time restore on the chosen Neon plan | Holds all bookings, approvals, money and audit records | Owner (cost), Ehsan (setup) | Staging |
| D2 | Vercel plan | Unknown. **The Hobby plan is for non-commercial use**, so a clinic needs Pro. Pro also allows frequent cron jobs | Reminders, reconciliation, function limits | Owner | Staging (jobs), live |
| D3 | Staff domain | `/admin` on the main site during development. Proposal: `admin.clinicalpha.co.uk` | Cookie isolation, phishing resistance | Owner | Live |
| D4 | Payment processor | Stripe Embedded Checkout (proposal). Not connected | Merchant eligibility for a private health service, fees, payouts | Owner | Milestone D, live |
| D5 | Working days, hours, holidays, response cut-off and cover when Zeinab is away | **None**. Native booking shows no times until these are entered. Inbox hours (9am–6pm, 7 days) are **not** used as appointment hours | Availability, the "1 working day" promise | Zeinab, owner | Staging (synthetic hours used), live |
| D6 | Hold length and invitation expiry | 15-minute checkout hold, 48-hour invitation (staging values) | Patient experience, slot waste | Owner | Live |
| D7 | Late cancellation, late changes, clinic cancellations, exceptions | Published rule only: full refund with ≥24 hours' notice, no refund for missed appointments. Anything else goes to staff review | Refunds and disputes | Owner | Live |
| D8 | Can follow-ups reuse a previous approval? | **No**: every paid request needs review | Clinician workload | Zeinab | Live |
| D9 | Free introductory call | Exists (£0, 15 min, administrative) but **not self-schedulable** | Bypasses checkout when enabled | Owner | No |
| D10 | Retention periods: unsuccessful enquiries, appointment records, financial records, audit logs, clinical records | Nothing is deleted automatically yet. The current one-month promise for requests and contact messages is not yet enforced in code (see DATA_MAP) | Legal compliance, privacy notice | Owner with privacy adviser | Live |
| D11 | Lawful basis, special-category condition, DPIA, controller/processor roles, ICO registration, UK/UAE scope | Not decided | Whether processing is lawful | Owner with privacy adviser | Live |
| D12 | Video service for consultations | None. No join links are generated or promised | Joining instructions in confirmations | Owner, Zeinab | Live |
| D13 | Invoices: legal entity, numbering, VAT treatment | Receipts only from the payment processor; no invoices issued | Finance, tax | Owner with accountant | Live |
| D15 | Pilot testers | None (`PILOT_TESTER_EMAILS` empty) | Who can try native booking in pilot mode | Owner | Pilot |
| D17 | Unconfirmed bookings: should they lapse if the clinic doesn't confirm, or the patient doesn't pay, within a set time? | **No automatic lapse.** Staff confirm or cancel each one | Times can stay held | Owner | Live |
| D19 | How long booking records are kept, and Neon's data processing agreement (`policies.bookingRecords`) | Marked gap in preview | Privacy notice | Owner with privacy adviser | Public version |
| D16 | Recurring costs | None incurred. Expected: database (free tier possible for staging), Vercel Pro, Stripe per-transaction fees. Check current prices before signing up | Budget | Owner | Staging |

## 2. Decision log: technical choices already made

| Date | Decision | Why | Alternatives considered |
|---|---|---|---|
| 7 Dec 2026 | Removed the Redis-based booking prototype started earlier the same day | The brief makes PostgreSQL the owner of scheduling, approvals and money. The time-zone rules (`src/booking/schedule.ts`) and the shared email layout were kept | Keeping Redis for bookings (no constraints, no transactions, no durable ledger) |
| 7 Dec 2026 | PostgreSQL via the maintained `pg` driver, plain SQL migrations with checksums | Smallest dependency, works with every managed provider and pooler, SQL stays readable for review | An ORM (more abstraction, harder to review constraints) |
| 7 Dec 2026 | PGlite (real PostgreSQL in WebAssembly) behind a socket server for local work and tests | No Docker or PostgreSQL on this machine. Exercises the same driver, SQL, exclusion constraints and triggers | Mocks (would not prove constraints). **Gap:** transactions run one at a time, so race tests must also run against a real server |
| 7 Dec 2026 | Better Auth (MIT, self-hosted) with TOTP two-factor authentication for staff | Maintained, stores accounts in the clinic's own database, MFA, rate limiting and session revocation built in, no per-user fees | Clerk or Auth0 (accounts held by a third party, per-user costs); writing our own (the brief asks for a maintained implementation) |
| 7 Dec 2026 | Roles and capabilities are the clinic's own, not Better Auth's | Explicit, testable matrix; owner role has no clinical access | Better Auth admin plugin (coarser) |
| 7 Dec 2026 | MFA is mandatory: staff without an enrolled authenticator can do nothing except enrol; disabling MFA is blocked | Staff will see patient data | Optional MFA |
| 7 Dec 2026 | Staff are added by an owner; public sign-up is blocked | No self-service staff accounts | Invitations by code |
| 7 Dec 2026 | Staff password links are emailed directly, not through the outbox | The link carries a one-time secret that must not be stored | Outbox (would persist the secret) |
| 7 Dec 2026 | One Vercel function (`api/platform.js`) serves `/api/v1/*` and `/api/staff/auth/*` via rewrites | Shares one warm database pool; well under function-count limits | One function per endpoint |
| 7 Dec 2026 | `BOOKING_ENGINE` = legacy / pilot / native, read on the server, default legacy | Disabled routes refuse calls even if someone calls the API directly. Independent of `SITE_MODE` | A front-end flag (bypassable) |
| 7 Dec 2026 | Audit log is append-only, enforced by a database trigger | Tamper resistance inside the application. **Gap:** a database superuser can still bypass it; production should use a separate least-privilege application role | Application-only rule |
| 7 Dec 2026 | `/admin` pages are exempt from the site's URL clean-up | The set-password page must read its token. It removes the token from the address bar itself | Allowing long values for every route |
| 7 Dec 2026 | **Scheduling brought forward:** the owner asked for the clinic's own booking on `/book`, ahead of the request/approval queue | Patients book a time directly; it is held as "awaiting confirmation" and staff confirm after the suitability check and payment by link, matching the published process | Requests first, then invitations (the brief's order) |
| 7 Dec 2026 | Appointment status `awaiting_confirmation` stands in for `pending_payment` until Stripe is added | Payment is by link and recorded outside the system for now | Building payments first |
| 7 Dec 2026 | Allocations table with a GiST exclusion constraint over practitioner and `tstzrange`, for appointments and staff blocks alike | The database, not application code, guarantees no overlap, including for concurrent requests | Per-slot locks; application checks |
| 7 Dec 2026 | Manage links carry the token in the URL fragment (`#t=`) and the page removes it at once; GET never changes anything; cancel needs an explicit POST with `confirm: true` | Fragments aren't sent to servers, logs or referrers; link scanners can't cancel | Query-string tokens |
| 7 Dec 2026 | Link tokens are created when an email is sent, never stored in plain text | Outbox rows can be retried without keeping secrets | Storing tokens in the outbox |
| 7 Dec 2026 | Emails are sent straight after each change and retried by `/api/v1/jobs/dispatch` (CRON_SECRET). No cron entry in `vercel.json` yet | A frequent cron entry would break deployments on the Hobby plan (D2) | Adding the cron now |
| 7 Dec 2026 | Local and test databases use a single connection | PGlite's socket server interleaves protocol messages from several connections. Real PostgreSQL doesn't, so parallel race tests must run on staging | Several local connections |
| 7 Dec 2026 | Rate limits for booking (5 per hour per connection, 3 per day per email) and manage links (30 per hour) are stored in PostgreSQL | Testable in one place; keyed hashes only | Redis |
| 7 Dec 2026 | Each booking creates a new patient record; records are never merged by email or phone | Shared household inboxes; merging is a reviewed task for later | Matching by email |
| 7 Dec 2026 | The external scheduler was removed from the codebase at the owner's request. `BOOKING_ENGINE` values are now `native`, `pilot` and `off` (`legacy` is read as `off`); with booking off, `/book` shows the request form | One booking system, no third-party booking pages | Keeping the external link as a fallback |
| 7 Dec 2026 | Internal review notes ("Preview only" boxes) are no longer shown on the site; the owner checklist and ACTION_PLAN.csv carry them | Visitors shouldn't see notes about the site's own status | Showing them in preview mode |
