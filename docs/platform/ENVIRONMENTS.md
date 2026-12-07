# Environments

| | Local and tests | Staging | Production |
|---|---|---|---|
| Purpose | Development and automated tests | Owner walkthroughs and pilot rehearsal, synthetic people only | Real patients, after approval |
| Database | PGlite, in memory (`scripts/local-db.mjs`) | Separate managed PostgreSQL database or branch | Managed PostgreSQL, London, point-in-time restore |
| `BOOKING_ENGINE` | Tests switch it | `pilot` | `native` (since 7 Dec 2026) |
| Email | Mock (records messages, sends nothing) | Resend, restricted to allowlisted test addresses | Resend |
| Payments | Mock (Milestone D) | Stripe **test mode** | Stripe live, after approval |
| `SITE_MODE` | preview | preview | preview until `release-check` passes and the owner approves indexing |
| Secrets | Random for each run | Vercel Preview environment | Vercel Production environment |

Secrets live only in Vercel environment settings or a password manager, never in Git or chat. Staging and production must use different values for every secret below.

## Environment variables

| Name | Needed by | Purpose |
|---|---|---|
| `DATABASE_URL` | Platform | **Pooled** PostgreSQL connection string (with `sslmode=require`) |
| `DATABASE_URL_UNPOOLED` | Migrations | Direct connection for `npm run db:migrate` |
| `DATABASE_POOL_MAX` | Platform (optional) | Connections per function instance (default 5) |
| `STAFF_AUTH_SECRET` | Platform | 32+ random characters. Signs staff sessions and encrypts TOTP secrets. **Changing it signs everyone out and breaks enrolled authenticators** |
| `STAFF_AUTH_URL` | Platform | Origin of the staff workspace, e.g. `https://clinicalpha.co.uk` now, `https://admin.clinicalpha.co.uk` later |
| `SITE_URL` | Platform | Origin of the patient site |
| `BOOKING_ENGINE` | Platform | `native` (online booking), `pilot` (testers only) or `off` (request form only; default) |
| `PILOT_TESTER_EMAILS` | Platform | Comma-separated emails allowed in pilot mode |
| `ALLOWED_ORIGINS` | All functions | Extra trusted origins (preview URLs) |
| `RESEND_API_KEY`, `BOOKING_FROM_EMAIL`, `BOOKING_INBOX`, `CONTACT_INBOX`, `REPORT_REPLY_TO` | Existing and platform | Email. Production currently routes the inboxes to zeinab@clinicalpha.co.uk |
| `REPORT_KV_REST_API_URL`, `REPORT_KV_REST_API_TOKEN` | Existing | Upstash Redis (active store). Do not use the detached `customer_leads` index |
| `CRON_SECRET` | Platform | 24+ random characters. Lets Vercel Cron (or an operator) call `/api/v1/jobs/dispatch` to retry emails and tidy expired rows |
| Planned: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `VITE_STRIPE_PUBLISHABLE_KEY`, `RESEND_WEBHOOK_SECRET` | Milestones D and E | Payments, delivery events |

## Setting up staging (once decision D1 is made)

1. Create the database (London region) and copy both connection strings into Vercel's **Preview** environment.
2. Add `STAFF_AUTH_SECRET` (generate it: `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`), `STAFF_AUTH_URL`, `SITE_URL` and `BOOKING_ENGINE=pilot`.
3. From your machine, apply the migrations and seed the catalogue without synthetic people:
   - `DATABASE_URL_UNPOOLED=... npm run db:migrate`
   - `DATABASE_URL=... npm run db:seed -- --no-synthetic`
4. Create the first owner: `DATABASE_URL=... npm run staff:bootstrap -- --email ... --name "..."`.
5. Deploy the branch. Sign in at `/admin` and set up the authenticator.
6. To turn online booking on or off, follow [BOOKING_SWITCH.md](BOOKING_SWITCH.md).
7. Production follows the same steps with separate values, only after approval.

## Rolling back the database

Migrations only move forward. To undo a change, write a new migration that reverses it, and test it on a copy first. Never run destructive SQL against production by hand. For data loss, restore to a point in time into a **new** branch or database, reconcile it, then switch over. Never restore over newer transactions.

## Costs

None have been incurred. Expected recurring costs, to check against current price lists before signing up (decision D16):
- a managed PostgreSQL plan (free tiers suit staging; production needs backups and restore);
- Vercel Pro, because the Hobby plan is non-commercial;
- Stripe fees per payment.
