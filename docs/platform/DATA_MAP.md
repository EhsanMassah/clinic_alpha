# Data map

This is the personal data the platform holds. It extends [../launch/DATA_FLOW_AND_CLAIMS_REGISTER.md](../launch/DATA_FLOW_AND_CLAIMS_REGISTER.md), which covers the public site, the questionnaire, the request form and the contact form.

**Retention periods and lawful bases are not decided (decisions D10 and D11).** Where a period is shown, it is the build's current behaviour, not an approved policy. Treat appointment metadata as sensitive: an appointment with a menopause clinic reveals health information.

## Built now (Milestone A)

| Data | Purpose | Where | Who can see it | Retention now | Deletion path |
|---|---|---|---|---|---|
| Staff name, work email, password hash (scrypt), TOTP secret (encrypted), backup codes (encrypted) | Staff sign-in | PostgreSQL `staff_*` | Owner sees name, email, roles and status. Nobody sees hashes or secrets | While the account exists; deactivated accounts are kept for the audit trail | Needs a decision: anonymise deactivated accounts after N years |
| Staff sessions: token, IP address, browser user agent, expiry | Keeping staff signed in; security review | PostgreSQL `staff_sessions` | Not shown in the UI | Up to 12 hours; deleted on sign-out, password reset or deactivation. Expired rows are not yet purged | Planned cleanup job (B) |
| Sign-in rate-limit counters | Stop password guessing | PostgreSQL `staff_rate_limits` | Nobody | Overwritten in short windows | Planned cleanup job (B) |
| Audit events: actor ID, action, subject ID, outcome, reason, keyed hash of IP or email, correlation ID | Accountability, investigations | PostgreSQL `audit_events` (append-only) | Owner (`audit.read`); reading is itself audited | Indefinite until decided (D10) | Needs a decision; deletion would require a supervised migration |
| Staff password-link emails | Account setup | Resend (processor) and the staff member's inbox | Recipient | Resend's retention setting (unverified) | Resend dashboard |
| Services, prices, policy versions, synthetic practitioner | Catalogue | PostgreSQL | Staff | Kept as history | Not personal data |

## Existing items to fix before live use

- The privacy notice says appointment requests and contact messages are kept for 1 month and then deleted by the admin team.
  - Appointment requests are not stored by the website at all; they go only to the inbox.
  - Contact messages are stored in the Redis list `contact_submissions` with **no automatic expiry**.
  - Until a cleanup job exists (planned, Milestone B), the one-month deletion is a manual task. It is listed in the operating guide.

## Planned (Milestones B to D), to be confirmed before collection starts

| Data | Purpose | Where | Access | Proposed retention (needs approval) |
|---|---|---|---|---|
| Patient name, email, phone, date of birth (if needed for eligibility), country | Booking and contact | PostgreSQL `patients`, `patient_contacts` | Clinician, administrator, owner | To be set by owner and adviser (D10) |
| Request: service, preferred times, status, reference | Booking workflow | `booking_requests` | Same | Unsuccessful requests: short (proposal: 1 month, as now) |
| Suitability outcome (approved, declined, more information) and permitted reason code | Booking workflow | `review_decisions` | Outcome: admin and clinician. Clinical notes: clinician only | Follows the clinical record schedule |
| Appointment times, format, status history | Care delivery | `appointments`, `appointment_versions` | Clinician, administrator, owner | Follows the appointment record schedule |
| Payment references, amounts, refund records. Never card data | Finance | `payments`, `refunds` (Stripe holds the card) | Finance, owner (read) | Financial records schedule (accountant advice) |
| Message log: template, recipient, status. No bodies | Delivery tracking | `notification_outbox`, `delivery_attempts` | Administrator, owner | Proposal: 12 months |

Not collected through the platform: symptom narratives, clinical documents, health questionnaire answers. Those need Phase 2 and 3 controls and clinical sign-off.

## Suppliers (processors)

| Supplier | Role | Region | Agreement |
|---|---|---|---|
| Vercel | Hosting and functions | Function region not yet pinned (should be London, `lhr1`) | To confirm |
| Database provider (D1) | Ledger | Proposal: London | To confirm |
| Resend | Email | To confirm | To confirm |
| Upstash | Rate limits, contact list | To confirm | To confirm |
| Stripe (Milestone D) | Payments | UK/EU entity | To confirm, with merchant eligibility |
