# Operating guide

For the person who looks after the website. Every public fact lives in `src/config/clinic.ts`. Change it there, never in page files.

## Change a fee or any other fact
1. Edit the fact. For example, in `appointments.initial.priceGbp` set `value: 180, status: 'verified', source: 'Owner, email 2027-01-10'`. Use the real figure and the real source.
2. Run `npm run owner-checklist && npm run release-check && npm test`.
3. Check the preview (`npm run build && npm run serve:local`) on `/`, `/fees`, `/menopause-consultation` and `/book`. The price appears everywhere automatically.
4. Update any live ads that mention the old price **before** releasing the change.

## Availability and booking mode
- **Online booking** (live): patients choose a time on `/book`. Set working hours, rules and days off in `/admin` → Availability, and confirm each booking there after the suitability check and payment link. To close online booking, set `BOOKING_ENGINE=off` in Vercel and redeploy; see [../platform/BOOKING_SWITCH.md](../platform/BOOKING_SWITCH.md).
- **Requests**: when online booking is closed, or a patient can't find a time (`/book?via=request`), requests arrive in `BOOKING_INBOX`. Reply within the response time stated in `booking.responseTime`. If you are away, change that response time or add days off in `/admin`. Never leave a promise you cannot meet.
- **Inbox down or unmonitored:** remove `BOOKING_INBOX` in Vercel and redeploy. `/book` then shows "Online requests are unavailable right now" with the contact alternatives. Pause consultation ads.
- **Contact enquiries** are emailed to `CONTACT_INBOX` (or `BOOKING_INBOX`) and also kept in the Redis list `contact_submissions`. Clear that list according to the retention period you choose.

## Promotions
There are none on the site now. Any future offer needs: the full terms, a start and end date, the same price shown on `/fees`, and the claims register updated. Add it as a fact with an end date. Remove it on the end date, and check ads the same day. Never show "limited time" without a real end date.

## Publish a reviewed article
In `src/data/articles.ts`, or in Contentful, set `review.status: 'approved'` and fill in `reviewedBy`, `reviewedOn` and the references, plus a real author. Held articles stay hidden in production and show a "being reviewed" page.

## Release (production)
1. All checks pass on the branch: `npm run lint && npm run typecheck && npm test && npm run build && npm run test:e2e`.
2. `SITE_MODE=production npm run build` succeeds, which means the release check passed.
3. Deploy a Vercel **preview** with the production env vars and protection on. Smoke test it:
   - every page loads;
   - one request with a staff address arrives in the inbox;
   - one report email to a staff address arrives with the discreet subject;
   - the 404 page works;
   - `robots.txt` allows marketing pages.
4. Promote to production in Vercel. Repeat the smoke test on the live domain. Record the date, the commit and who approved it.

Configuration keys are listed in [CHANGE_SUMMARY.md](CHANGE_SUMMARY.md). Secrets live only in Vercel, never in the repository.

## Rollback
In Vercel → Deployments, choose the previous production deployment → "Promote to production" (instant). Then pause any ads pointing at changed pages and fix the problem on a branch. If a fact was wrong, correct it in `clinic.ts` and release again.

## Routine checks
- **Weekly:** fill in the measurement sheet; check the inbox response times; clear test entries.
- **Monthly:** run `npm run release-check`, test the booking and report flows once, and review the Redis contact list.
- **Yearly, or when guidance changes:** clinician review of urgent signposting, the questionnaire and articles.
