# Architecture

## Overview

```
 Patient browser                         Staff browser (/admin → admin.clinicalpha.co.uk)
   │  clinicalpha.co.uk (static React)        │  HttpOnly SameSite=Strict session cookie + TOTP
   ▼                                          ▼
 Vercel ── /api/booking-request, /api/send-report, /api/contact   (existing, unchanged)
   │
   └── /api/v1/*, /api/staff/auth/*  ──rewrite──►  api/platform.js  (one function)
                                                      │  router → capability check → domain service
                                                      │  every change + its audit row + outbox job
                                                      │  in ONE transaction
                         ┌────────────────────────────┼─────────────────────────────┐
                         ▼                            ▼                             ▼
                 PostgreSQL (London)          Upstash Redis                 Resend (email)
                 ledger, staff, audit,        short-lived rate limits       via outbox worker
                 outbox, payments             (existing)                    (Milestone B)
                         ▲
                         │ signed webhooks (Milestone D)          Stripe (Milestone D)
                         └──────────────── api/platform.js ◄──────  embedded checkout
```

- **Online booking is switched by `BOOKING_ENGINE`** (`native`, `pilot` or `off`; `off` is the default and `/book` then shows the request form). Booking endpoints refuse every call when it is off, and in pilot mode they refuse anyone not on the tester list.
- **`SITE_MODE`** (content marks and indexing) is independent. A booking release never changes indexing.
- **Jobs.** Nothing relies on in-memory timers or work after a response. Jobs are rows in `scheduled_jobs` and `notification_outbox`, claimed with a lease (`for update skip locked`). The dispatcher runs from Vercel Cron, an authenticated endpoint. Cron frequency depends on the Vercel plan (decision D2).

## Data model

Status: **Built** means it is in a migration now. Planned tables are in the milestone that needs them, so each migration can be reviewed with its feature.

| Area | Tables | Status |
|---|---|---|
| Staff identity | `staff_users`, `staff_sessions`, `staff_accounts`, `staff_verifications`, `staff_two_factors`, `staff_rate_limits` (Better Auth), `staff_roles` | Built (0001) |
| Catalogue | `practitioners`, `services`, `service_versions` (price in pence, duration, modalities, policy), `practitioner_services`, `policy_versions` | Built (0001) |
| Audit | `audit_events` (append-only trigger) | Built (0001) |
| Patients | `patients` (with preferred contact), `patient_contacts` (verified flag; one email can belong to several people) | Built (0002) |
| Requests | `booking_requests` (idempotency key + payload hash, public reference unique), `review_decisions` (clinician only), `request_events` | B |
| Tokens | `access_tokens` (SHA-256 of secret, purpose `manage_appointment`, subject, expiry, revoked, last used) | Built (0002) |
| Messages | `notification_outbox` (unique logical key, lease, backoff), `delivery_attempts` | Built (0002). `provider_events` (delivery webhooks): E |
| Scheduling | `practitioner_schedules` (notice, horizon, buffer, step), `availability_rules` (local wall-clock), `availability_exceptions` (days off), `slot_allocations` (tstzrange, **GiST exclusion** per practitioner over held/confirmed), `appointments` (fee, duration, format, policy snapshot; version), `appointment_events`, `rate_limit_counters` | Built (0002). `invitations`: B |
| Money | `quotes` (snapshot of fee, duration, modality, policy version), `checkout_attempts`, `payments`, `payment_events` (immutable, unique provider event ID), `refunds`, `reconciliation_exceptions` | D |
| Operations | `scheduled_jobs`, `consent_records`, `acknowledgements`, `migration_source_map` | B–E |
| Clinical | Only in Phase 3, with its own governance | Not planned for Phase 1 |

Conventions:
- Instants are stored as `timestamptz`. Recurring hours are local wall-clock rules plus a time zone.
- Money is stored as integer pence, GBP only.
- Every state change writes its audit row and outbox job in the same transaction.
- Concurrent edits are caught with version columns.

## State machines

Each is enforced in code with an allowed-transition table, and in tests.

```
Request      submitted → under_review → needs_information → under_review
                                      → approved | declined ; any open state → withdrawn
Invitation   issued → redeemed | expired | revoked
Allocation   held → confirmed | released | expired
Appointment  awaiting_confirmation → confirmed → completed | no_show ; awaiting_confirmation | confirmed → cancelled
             (pending_payment replaces awaiting_confirmation when Stripe is added)
Payment      unpaid → processing → paid | failed      (refunds and disputes: separate records)
Notification queued → sending → accepted → delivered | bounced | failed
```

These are independent facts: approval, reservation, payment and email delivery. A failed email never undoes an accepted request or a settled payment.

## API contracts

Errors always use the shape `{ "error": { "code", "message", "details?" }, "correlationId" }`. They never include stack traces or anyone else's data. Every response is `no-store, private` and `noindex`. Any POST must come from a trusted Origin with a JSON body.

### Built (Milestone A)

| Method and path | Who | Request → response | Errors |
|---|---|---|---|
| `GET /api/v1/booking/config` | Anyone | → `{ engine: "off" \| "pilot" \| "native" }` | none |
| `POST /api/staff/auth/sign-in/email` | Anyone | `{ email, password }` → session cookie, or `{ twoFactorRedirect: true }` | 401 (same message whether or not the account exists), 429 after 10 tries in 15 min |
| `POST /api/staff/auth/two-factor/verify-totp` | Mid sign-in | `{ code }` → session cookie | 401, 429 |
| `POST /api/staff/auth/two-factor/verify-backup-code` | Mid sign-in | `{ code }` → session | 401, 429 |
| `POST /api/staff/auth/two-factor/enable` | Signed in | `{ password }` → `{ totpURI, backupCodes }` (shown once) | 400 |
| `GET /api/staff/auth/reset-password/:token` | Email link | Checks the token and redirects to `/admin/set-password?token=`. **Does not consume it** | Redirect with `error=INVALID_TOKEN` |
| `POST /api/staff/auth/reset-password` | Anyone with token | `{ newPassword, token }` → ends all sessions | 400 |
| `POST /api/staff/auth/sign-out` | Signed in | → clears cookie | none |
| Everything else under `/api/staff/auth` (sign-up, disable 2FA, …) | none | → 404 | none |
| `GET /api/v1/staff/me` | Signed in (MFA not yet required) | → `{ id, name, email, mfaEnabled, roles, capabilities }` | 401 |
| `GET /api/v1/staff/roles` | Staff | → roles and capability matrix | 401, 403 `mfa_required` |
| `GET /api/v1/staff/users` | `staff.manage` | → `{ users: [...] }` | 401, 403 |
| `POST /api/v1/staff/users` | `staff.manage` | `{ name, email, roles[] }` → `{ id, emailSent }` | 400, 409 `exists` |
| `POST /api/v1/staff/users/:id/roles` | `staff.manage` | `{ roles[] }` → `{ ok }` | 404, 409 `last_owner` |
| `POST /api/v1/staff/users/:id/deactivate` | `staff.manage` | `{ reason }` → ends their sessions | 404, 409 `last_owner` |
| `POST /api/v1/staff/users/:id/reactivate` | `staff.manage` | → `{ ok }` | 404 |
| `POST /api/v1/staff/users/:id/password-link` | `staff.manage` | → emails a 1-hour link | 404, 409 `inactive`, 502 `email_failed` |
| `GET /api/v1/staff/audit?before&subjectType&subjectId` | `audit.read` | → 100 newest events plus a cursor. The read is itself audited | 401, 403 |

### Built (scheduling)

Patient endpoints are refused with 404 `booking_unavailable` unless `BOOKING_ENGINE` is `native`, or `pilot` with an allowed email.

| Method and path | Who | Request → response | Errors |
|---|---|---|---|
| `GET /api/v1/availability?type=new\|follow-up` | Anyone (native/pilot) | → `{ configured, timeZone, service: { name, pricePence, durationMinutes, modalities }, days: [{ date, times: [{ time, offset }] }] }` | 404 |
| `POST /api/v1/appointments` | Anyone (native/pilot) | `{ idempotencyKey, type, date, time, name, email, phone, preferredContact?, website }` → `{ ok, duplicate, appointment }`. Fee always from the service version | 400 (with `details.fields`), 404, 409 `slot_unavailable` (with `details.alternatives`), 409 `idempotency_conflict`, 429 |
| `POST /api/v1/appointments/manage` | Holder of an emailed link | `{ token }` → booking without contact details, with notice and policy outcome | 404 `link_invalid`, 429 |
| `POST /api/v1/appointments/manage/cancel` | Holder of an emailed link | `{ token, confirm: true }` → cancelled; time released; links revoked | 400 `confirm_required`, 404, 409 `too_late` |
| `GET /api/v1/staff/overview` | Staff | → counts: awaiting confirmation, today, failed emails | 401, 403 |
| `GET /api/v1/staff/appointments?from&to&status` | `appointments.read` | → agenda (names only with `patients.read`) | 401, 403 |
| `GET /api/v1/staff/appointments/:id` | `appointments.read` | → appointment, contacts (with `patients.read`), timeline, email statuses. Audited | 404 |
| `POST /api/v1/staff/appointments/:id/confirm` | `appointments.manage` | `{ version, note? }` → confirmation email with calendar file | 409 `changed`, 409 `invalid_transition` |
| `POST /api/v1/staff/appointments/:id/cancel` | `appointments.manage` | `{ version, reason, notify }` | 409 |
| `POST /api/v1/staff/appointments/:id/outcome` | `appointments.manage` | `{ version, outcome: completed\|no_show }` (after start only) | 409 `not_started` |
| `GET` / `POST /api/v1/staff/availability` | `availability.manage` | hours and rules → `{ ok, conflicts }` (bookings now outside hours) | 400, 409 `no_practitioner` |
| `POST /api/v1/staff/availability/days-off`, `…/days-off/:id/delete` | `availability.manage` | `{ date, label }` → `{ ok, conflicts }` | 400, 404 |
| `POST /api/v1/staff/practitioners` | `settings.manage` | `{ displayName }` (one active practitioner) | 409 `exists` |
| `POST /api/v1/staff/messages/:id/retry` | `communications.manage` | → `{ ok, sent }` | 409 `not_failed` |
| `GET\|POST /api/v1/jobs/dispatch` | `Authorization: Bearer $CRON_SECRET` | → `{ sent, tidied }` | 401 |

### Planned

The paths follow the brief and are adapted to the `/api/v1` prefix. Each is documented here when built.

| Milestone | Endpoints |
|---|---|
| B | `POST /api/booking-request` (kept backwards-compatible; in pilot/native mode also writes a durable request), `POST /api/v1/invitations/exchange`, `GET /api/v1/staff/requests`, `POST /api/v1/staff/requests/:id/decision` (clinician only), `POST /api/v1/staff/requests/:id/invite`, `POST /api/v1/jobs/dispatch` (cron secret) |
| C | `GET /api/v1/availability`, `POST /api/v1/holds`, `POST /api/v1/staff/appointments`, availability and exception settings |
| D | `POST /api/v1/checkout`, `GET /api/v1/booking/status`, `POST /api/v1/webhooks/stripe` (raw body, signature), `POST /api/v1/staff/payments/:id/refund` |
| E | `POST /api/v1/booking/reschedule`, `POST /api/v1/booking/cancel` (preview, then confirm), `POST /api/v1/webhooks/resend`, reporting and export endpoints |
