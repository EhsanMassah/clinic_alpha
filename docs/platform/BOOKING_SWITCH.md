# Online booking switch, pilot and rollback

**Who it's for:** the person who manages Vercel and the clinic owner.

**What it controls:** one setting in Vercel, `BOOKING_ENGINE`, decides whether patients can book a time on clinicalpha.co.uk. The server enforces it, so a closed booking can't be used even through direct calls to the booking system.

| Value | What patients see on `/book` |
|---|---|
| `native` (live since 7 Dec 2026) | Online booking: choose a type, then a day, then a time, then enter details. The booking waits for the clinic's confirmation. |
| `pilot` | The request form for everyone. Approved testers can book at `/book?via=pilot`, and only with an email address listed in `PILOT_TESTER_EMAILS`. |
| `off` (the default if the setting is missing) | The request form only: patients send their usual availability and the clinic replies. The old value `legacy` means the same. |

To change it: in Vercel, open **Settings → Environment Variables**, edit `BOOKING_ENGINE` and **Redeploy**.

## Before relying on online booking

1. **Working hours.** In `/admin` → Availability, check that the hours, rules and days off match Zeinab's real availability. Patients can book any time shown.
2. **Privacy.** Confirm `policies.bookingRecords` (how long booking records are kept, and Neon's data processing agreement). Until then it shows as a marked gap in the privacy notice.
3. **Emails.**
   - Check that `BOOKING_INBOX`, `RESEND_API_KEY` and `BOOKING_FROM_EMAIL` are set.
   - On the Hobby plan, check **Today** in `/admin` once a day for failed emails and press **Try again**.
   - On Pro, ask Claude to add a cron entry for `/api/v1/jobs/dispatch`. **Don't add one on Hobby**: Hobby allows only daily cron jobs and refuses the deployment.

## Smoke test after any change

1. Book with a staff email address.
2. Check that the patient email and the clinic alert arrive.
3. Confirm the booking in `/admin` and check the confirmation email arrives.
4. Cancel it from the email link and check the time is free again.

## Closing online booking (rollback)

1. Set `BOOKING_ENGINE=off` and redeploy. `/book` shows the request form at once, and new online bookings are refused.
2. Bookings already made **stay** in `/admin`. Honour them: confirm or cancel each one, and email the patients if needed.
3. Nothing is deleted.

## Not included yet

| Missing | What happens instead |
|---|---|
| Card payment | Payment is by link after the suitability check. Stripe comes in Milestone D |
| Reminders | Planned in Milestone E |
| Rescheduling in one step | Patients cancel and book again, or call |
| Booking by staff on a patient's behalf | Planned in Milestone E |
| Several practitioners | One active practitioner only |
