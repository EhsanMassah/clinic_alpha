# Finishing the website setup

These instructions cover two things:

1. Getting website emails to arrive at zeinab@clinicalpha.co.uk.
2. Removing the red marks and letting search engines list the site.

Online booking on the site is set up separately: see [../platform/BOOKING_SWITCH.md](../platform/BOOKING_SWITCH.md).

---

## Part 1: Send website emails to zeinab@clinicalpha.co.uk

### What this fixes

The website sends three kinds of email itself. Until the settings below are in place, none of them reach the clinic:

| Email | When it is sent | Setting that controls where it goes |
|---|---|---|
| Appointment request | Someone can't find a time online and sends a request instead (`/book?via=request`) | `BOOKING_INBOX` |
| Contact message | Someone uses the form on the Contact page | `CONTACT_INBOX` |
| Reply to a report email | Someone emails their symptom report to themselves, then presses Reply | `REPORT_REPLY_TO` |

### Before you start

1. Sign in to [Resend](https://resend.com).
2. Open **Domains** and check that `clinicalpha.co.uk` shows **Verified**.
   - The website sends from `bookings@clinicalpha.co.uk` and `reports@clinicalpha.co.uk`, so the domain must be verified.
   - If it isn't, follow Resend's instructions to add the DNS records, then wait for it to verify.

### Steps

1. Go to [vercel.com](https://vercel.com) and open the **clinic_alpha** project.
2. Open **Settings**, then **Environment Variables**.
3. Add these three. For each one, tick **Production**, and **Preview** too if you also test on preview links.

   | Key | Value |
   |---|---|
   | `BOOKING_INBOX` | `zeinab@clinicalpha.co.uk` |
   | `CONTACT_INBOX` | `zeinab@clinicalpha.co.uk` |
   | `REPORT_REPLY_TO` | `zeinab@clinicalpha.co.uk` |

4. On the same page, check that these already exist and have values. Don't change them if they do.
   - `RESEND_API_KEY`: the key from Resend (**API Keys**).
   - `REPORT_KV_REST_API_URL` and `REPORT_KV_REST_API_TOKEN`: the Upstash database connection.
5. **Redeploy.** New settings only apply to a new deployment.
   1. Open **Deployments**.
   2. On the latest one, click **⋯**.
   3. Choose **Redeploy**.
   4. Wait for it to show **Ready**.

### Test all three emails

Use your own name and email address for these tests.

1. **Appointment request**
   - Open `https://clinicalpha.co.uk/book?via=request`.
   - Fill in the form and press **Send request**.
   - You should see "We've received your request" with a reference.
   - An email with the same reference should arrive at zeinab@clinicalpha.co.uk.
2. **Contact message**
   - Open `https://clinicalpha.co.uk/contact`.
   - Send a short message.
   - It should arrive at zeinab@clinicalpha.co.uk.
3. **Report reply**
   - Complete the questionnaire at `https://clinicalpha.co.uk/menopause-assessment`.
   - Choose **Email it to me**.
   - When the report arrives in your own inbox, press **Reply** and send "test".
   - The reply should arrive at zeinab@clinicalpha.co.uk.

Delete the test messages afterwards. Requests and contact messages are kept for one month.

### If a test fails

| What you see | Likely cause | What to do |
|---|---|---|
| "Online requests are unavailable right now" | `BOOKING_INBOX` or `RESEND_API_KEY` is missing, or you didn't redeploy | Check step 3 and step 4, then redeploy |
| "Your request was not sent" | Resend refused the email | In Resend, open **Logs** to see why. Usually the domain isn't verified or the API key is wrong |
| The page says it was sent, but nothing arrives | The email was delivered somewhere else, or filtered | Check spam. Check the setting's spelling in Vercel, then the Resend **Logs** |
| A reply to the report goes to reports@clinicalpha.co.uk, not info@ | `REPORT_REPLY_TO` is missing | Add it and redeploy. Reports emailed before the change still reply to reports@ |

---

## Part 2: Red marks and search engines

### Why they are there

The live site runs in **preview mode**, set by this line in `vercel.json`:

```json
"buildCommand": "SITE_MODE=preview npm run build",
```

In preview mode:

- Every detail the clinic hasn't confirmed yet is shown with a mark:
  - **red** means missing, for example "[Legal entity delivering care]";
  - **yellow** means a draft that is waiting for approval.
- Every page tells search engines not to list it. The sitemap is empty, so Google won't show the site in results.

This is deliberate. It stops an unfinished site from being found and from showing guesses as facts.

### Step 1: Fill in the missing details (removes the red marks one by one)

1. Work through [ACTION_PLAN.csv](ACTION_PLAN.csv), starting with the items marked **1 - Essential**.
2. Send the answers to Claude. Claude updates `src/config/clinic.ts` and marks each item as confirmed.
3. Push the update. Each confirmed item then shows normally, with no mark.

These 15 items still block the public version:

- **The clinic:**
  - legal entity
  - correspondence address
  - provider registration status (CQC)
- **The clinician:**
  - scope of practice
  - biography
- **Data and privacy:**
  - privacy contact and controller
  - how long Resend keeps sent emails
  - how long online booking records are kept
  - where clinical records are kept
- **Policies:**
  - complaints process
  - approval of the policy pages
- **Clinical approvals:**
  - urgent-help wording sign-off
  - questionnaire and report sign-off
  - Menopause Rating Scale permission
  - topics list sign-off

Run `npm run release-check` at any time. It lists whatever is still outstanding.

### Step 2: Switch to public mode (removes all marks and lets Google list the site)

Do this only when `npm run release-check` prints **passed**.

1. In `vercel.json`, delete this line:
   ```json
   "buildCommand": "SITE_MODE=preview npm run build",
   ```
2. Commit and push to `main`. Vercel then builds the site in **production mode**:
   - no marks anywhere;
   - optional details that are still unconfirmed are left out, not marked;
   - pages are open to search engines, and the sitemap lists them.
3. In [Google Search Console](https://search.google.com/search-console), add `clinicalpha.co.uk` if it isn't there already. Then submit `https://clinicalpha.co.uk/sitemap.xml`.

**Safety check:** if anything essential is still unconfirmed, the production build stops with a list of what's missing. Vercel then keeps the previous version live, so the site can't go public half-finished by mistake.

---

## Keep doing every week

- **Availability.** Check in `/admin` → Availability that the hours and days off are still right. The "Appointments available this week" message now appears only when there really are free times this week.
- **Inbox.** Check zeinab@clinicalpha.co.uk during the advertised hours: 9am to 6pm, 7 days a week.
