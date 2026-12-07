# Switching /book from Pabau to the clinic's own booking

**Who it's for:** the person who manages Vercel and the clinic owner.

**What changes:**
- `/book` shows the clinic's own calendar instead of a link to Pabau.
- Patients choose a time, and the booking waits for confirmation.
- The clinic checks suitability, sends a payment link and confirms in `/admin`.

**What it relies on:** one setting, `BOOKING_ENGINE`.

| Value | What patients see |
|---|---|
| `legacy` (default) | The Pabau link. The new booking system refuses all bookings, including direct API calls. |
| `pilot` | The Pabau link for everyone. Approved testers can book at `/book?via=pilot`, and only with an email address listed in `PILOT_TESTER_EMAILS`. |
| `native` | The new booking on `/book`. Pabau is no longer linked. |

## Before you start (needs the owner)

1. **Database and staging are set up.** Follow [ENVIRONMENTS.md](ENVIRONMENTS.md): database (decision D1), migrations, catalogue seed with `--no-synthetic`, first owner, authenticator.
2. **Practitioner and hours.** In `/admin` → Availability, add the practitioner as patients should see their name. Then enter the real working hours, rules and days off (decision D5). Until hours exist, `/book` shows "No online times available right now" with the request form.
3. **Wording and privacy.**
   - Confirm `policies.nativeBookingRecords` in `src/config/clinic.ts`: where booking records are kept and for how long (decisions D10 and D11).
   - In native mode, the privacy notice and patient information pages switch to the native wording automatically.
4. **Emails.**
   - `BOOKING_INBOX`, `RESEND_API_KEY` and `BOOKING_FROM_EMAIL` are set.
   - Set `CRON_SECRET`, a random value of at least 24 characters, so failed emails are retried.
   - Add a cron job for `/api/v1/jobs/dispatch` once the Vercel plan allows frequent runs (decision D2): add `"crons": [{ "path": "/api/v1/jobs/dispatch", "schedule": "*/5 * * * *" }]` to `vercel.json`.
   - **Don't add it on the Hobby plan.** Hobby only allows daily cron jobs and refuses the deployment.
   - Until then, emails are sent straight after each booking, and staff can retry a failed one from the appointment page.

## Pilot (recommended first)

1. Set `BOOKING_ENGINE=pilot` and `PILOT_TESTER_EMAILS=you@…,colleague@…` in Vercel. Redeploy.
2. Testers book at `https://clinicalpha.co.uk/book?via=pilot` with their own addresses. Check:
   - the patient email and the clinic alert arrive;
   - `/admin` → Appointments shows the booking;
   - Confirm sends the confirmation with a calendar file;
   - the email link lets the tester cancel;
   - the time becomes free again.
3. **Don't let real patients book the same times in Pabau and here.** During the pilot, either:
   - block in Pabau the times you test with, or
   - add matching days off here for times already booked in Pabau.

   The two systems do not talk to each other.

## Switch over

1. **Freeze Pabau:** turn off online booking in Pabau, or leave only the days you've already filled. Export future Pabau appointments (decision D14).
2. **Reserve those times here.** Until the import tool exists (Milestone E), enter them as days off, or ask Claude to insert blocks for the exported times.
3. Set `BOOKING_ENGINE=native` and redeploy.
4. **Smoke test on the live site:**
   - book a test appointment with a staff address;
   - check both emails;
   - confirm it in `/admin`;
   - cancel it from the email link;
   - check the time is free again.
5. Watch `/admin` → Today for failed emails over the first days.

## Roll back

1. Set `BOOKING_ENGINE=legacy` and redeploy. `/book` goes back to Pabau at once, and new native bookings are refused.
2. Bookings already made here **stay** in `/admin`. Honour them: confirm or cancel each one, and email the patients if needed. Before reopening those times in Pabau, block them there.
3. Nothing is deleted by rolling back.

## Not included yet

| Missing | What happens instead |
|---|---|
| Card payment | Payment is by link after the suitability check. Stripe comes in Milestone D |
| Reminders | Planned in Milestone E |
| Rescheduling in one step | Patients cancel and book again, or call |
| Booking by staff on a patient's behalf | Planned in Milestone E |
| Several practitioners | One active practitioner only |
| Importing Pabau appointments | Manual blocks for now |
