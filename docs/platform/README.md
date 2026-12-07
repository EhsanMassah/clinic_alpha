# Clinic Alpha platform

This is Clinic Alpha's own booking, payments and practice-management system. It is being built in milestones. Online booking on clinicalpha.co.uk has been live since 7 December 2026.

| Document | What it covers |
|---|---|
| [PLAN.md](PLAN.md) | Milestones, current status, acceptance matrix |
| [DECISIONS.md](DECISIONS.md) | Owner decisions needed (decision register) and technical decision log |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Diagram, components, data model, state machines, API contracts |
| [ROLE_MATRIX.md](ROLE_MATRIX.md) | Staff roles and what each can do |
| [THREAT_MODEL.md](THREAT_MODEL.md) | What could go wrong and how it is prevented |
| [DATA_MAP.md](DATA_MAP.md) | Every personal-data field: purpose, location, access, retention, deletion |
| [ENVIRONMENTS.md](ENVIRONMENTS.md) | Local, staging and production setup, environment variables, costs |
| [BOOKING_SWITCH.md](BOOKING_SWITCH.md) | Turning online booking on or off, pilot mode, smoke test and rollback |

## Repository map

| Path | What it is |
|---|---|
| `src/pages`, `src/components` | Public website (React, Vite, Tailwind). `/book` offers online booking when `BOOKING_ENGINE` allows it, otherwise the request form. |
| `src/booking/NativeBooking.tsx`, `src/pages/ManageBooking.tsx`, `src/booking/engine.ts` | Native booking flow, the manage/cancel page, and the client for the booking switch and API. |
| `server/platform/booking/` | Booking rules (`appointments.ts`), schedule reading (`schedule-store.ts`), outbox (`outbox.ts`), email templates (`templates.ts`), engine gate. |
| `src/config/clinic.ts` | Every public fact (prices, durations, policies) with verified/draft/missing status. Seeds the service catalogue. |
| `src/booking/request.ts`, `adapter.ts` | Existing request form (`/book?via=request`). Unchanged. |
| `src/booking/schedule.ts` | UK-time availability rules shared by browser and server (DST-aware). |
| `src/admin/` | Staff workspace at `/admin`: sign-in, authenticator setup, Today, Appointments, Availability, Staff, Audit log. |
| `server/*.ts` | Existing functions: report email, appointment request, receipts. `api/contact.ts` is compiled by Vercel directly. |
| `server/platform.ts` | Entry for the platform function, bundled to `api/platform.js`. |
| `server/platform/` | Platform code: `db.ts` (PostgreSQL), `auth.ts` (Better Auth + TOTP), `permissions.ts`, `audit.ts`, `http.ts`, `routes/`. |
| `db/migrations/` | SQL migrations, applied in order by `scripts/db-migrate.mjs`. Never edit an applied file. |
| `scripts/local-db.mjs` | Isolated PostgreSQL (PGlite) for development and tests. |
| `scripts/db-seed.mjs` | Services and prices from `clinic.ts` (in pence) and one synthetic practitioner. |
| `scripts/staff-bootstrap.mjs` | Creates the first clinic owner. Refuses if one exists. |
| `scripts/local-server.mjs` | Local stand-in for Vercel with mock email and Redis and a local database. Used by browser tests. |
| `tests/unit`, `tests/platform`, `tests/e2e` | Unit tests; API tests against real PostgreSQL; browser tests (Playwright). |
| `api/*.js` | GENERATED bundles. Rebuild with `npm run build:api` and commit them with their sources. |

## Run it locally

```bash
npm install
npm run build              # builds API bundles, site, SEO pages
npm run serve:local        # http://127.0.0.1:4300 with mock email and a local database
```

The local server creates an in-memory database with synthetic data. To create a staff owner, use the test-only endpoint `POST /__mock/staff-owner`, or run a database yourself:

```bash
npm run db:local                                    # terminal 1: PGlite on 127.0.0.1:55432
DATABASE_URL=postgres://postgres@127.0.0.1:55432/postgres \
  npm run staff:bootstrap -- --email you@example.test --name "Your Name"
```

## Checks

```bash
npm run lint && npm run typecheck
npm test                   # unit + platform API tests (starts its own PostgreSQL)
npm run build && npm run test:e2e
npm run release-check      # content release blockers (separate from the platform)
```
