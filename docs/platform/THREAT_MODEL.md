# Threat model

**Assets:**
- who is seeking menopause care (appointment metadata is sensitive);
- contact details;
- clinicians' suitability decisions;
- money;
- staff accounts;
- the audit trail.

**Actors:**
- patients;
- other patients;
- staff in each role;
- former staff;
- outside attackers;
- email link scanners;
- compromised suppliers.

Status:
- **Done** means built and tested.
- **Planned** means designed, with the milestone in brackets.
- **Open** means it needs an owner decision or an external check.

| # | Threat | Mitigation | Status |
|---|---|---|---|
| T1 | Staff password guessed or reused | 12+ character passwords; mandatory TOTP MFA; sign-in limited to 10 attempts per 15 minutes per IP; sign-in outcomes audited | Done |
| T2 | Stolen session cookie | HttpOnly, SameSite=Strict, Secure, host-only cookies; 12-hour lifetime, refreshed while active; revoked on password reset and deactivation | Done. Inactivity timeout shorter than 12 hours: open (D3) |
| T3 | Cross-site request forgery | SameSite=Strict, Origin allowlist, JSON content type required | Done |
| T4 | A former employee keeps access | Deactivation deletes their sessions and blocks new ones (database hook) | Done |
| T5 | Locked out of the clinic | Last-owner guard under a row lock; backup codes | Done |
| T6 | An administrator approves a patient clinically | `requests.review` is clinician-only and checked on the server. Owner role has no clinical access | Matrix done; endpoint (B) |
| T7 | Patient A reads or changes patient B's data | Every patient endpoint checks ownership on the server; IDs are random; no data is disclosed by reference alone | Partial: manage links expose no contact details and are random, hashed and revocable; staff reads require roles and are audited. Patient accounts (Phase 2) |
| T8 | An email link is forwarded, scanned or leaked | Tokens stored as hashes, single-purpose, expiring, revocable. A GET never consumes or changes anything. Tokens are exchanged for a short session and removed from the address bar | Done for staff links and booking manage links (fragment token, GET changes nothing, revoked on cancel, expire after the appointment) |
| T9 | Price or ID tampered with in the browser | The server takes the fee from the service version and ignores browser amounts; only times it would offer are accepted | Done for booking; payment amounts (D) |
| T10 | Double booking under concurrency | PostgreSQL exclusion constraint on `tstzrange` per practitioner over blocking states; 409 with alternatives | Done: exclusion constraint on appointments and blocks; five-way race test passes in PGlite; parallel test on real PostgreSQL pending |
| T11 | Forged, replayed or out-of-order payment webhooks | Signature checked on raw bytes, unique event IDs, authoritative re-fetch from Stripe, transactional fulfilment | Planned (D) |
| T12 | Money taken but slot lost | Hold and checkout expiry coordinated; late payment goes to reconciliation exceptions, staff alert and refund path | Planned (D) |
| T13 | Spam or abuse of public forms | Honeypot, IP and email rate limits, idempotency keys with payload hashes | Done for booking: honeypot, 5 per hour per connection, 3 per day per email, idempotency key with payload hash |
| T14 | Sensitive data in logs, analytics or URLs | Errors log only type and correlation ID; IPs and emails in the audit log are keyed hashes; no analytics on booking or staff pages; staff tokens removed from the URL | Done for platform code. Vercel log retention: open |
| T15 | Audit trail altered | Append-only trigger | Done in the application. A least-privilege database role in production is open (D1) |
| T16 | Search engines index private pages | `noindex` headers and meta on `/admin` and the API; `robots.txt` disallows them. Access control is the real protection | Done |
| T17 | Supplier compromise or outage (Vercel, database, Resend, Stripe) | Least privilege, rotated secrets, outbox retries, reconciliation, backups and restore rehearsal | Planned (B–E). Processor agreements: open (D11) |
| T18 | Card data exposure | Card details are only ever entered in Stripe's embedded fields; nothing card-related touches clinic code, storage or logs | Planned (D) |
| T19 | Database superuser bypasses controls | Separate migration role and application role; restricted console access | Open (D1) |
| T20 | TOTP code replayed within its 30-second window | Better Auth's own handling; replay prevention not yet verified | Open: test before pilot |
