/**
 * The clinic platform API: one Vercel function serving
 *   /api/v1/*           booking and staff endpoints (rewritten to /api/platform?route=...)
 *   /api/staff/auth/*   staff sign-in (Better Auth), rewritten to /api/platform?route=staff/auth/...
 *
 * SOURCE FILE. Vercel runs the bundled copy at api/platform.js, rebuilt by `npm run build:api`.
 * One function keeps a single warm database pool and stays well inside function-count limits.
 *
 * Environment: DATABASE_URL, STAFF_AUTH_SECRET, STAFF_AUTH_URL, SITE_URL, BOOKING_ENGINE,
 * PILOT_TESTER_EMAILS, RESEND_API_KEY, BOOKING_INBOX, BOOKING_FROM_EMAIL, ALLOWED_ORIGINS.
 * See docs/platform/ENVIRONMENTS.md.
 */
import { handler } from './platform/app'

module.exports = handler
