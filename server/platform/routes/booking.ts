/**
 * Patient booking endpoints (native booking). All are refused in legacy mode.
 *
 *   GET  availability?type=new|follow-up        free times for the booking window (no personal data)
 *   POST appointments                           { idempotencyKey, type, date, time, name, email, phone, preferredContact?, website }
 *   POST appointments/manage                    { token }                    the patient's booking
 *   POST appointments/manage/cancel             { token, confirm: true }     cancel after seeing the consequences
 */
import { getPool } from '../db'
import { ApiError, type Ctx } from '../http'
import { rateLimit } from '../rate-limit'
import { resolveToken } from '../tokens'
import { hasHours, utcOffsetLabel, isAppointmentType, sanitizeDetails, validateDetails } from '../../../src/booking/schedule'
import { assertNativeBookingAllowed } from '../booking/engine'
import { availability, assertTime } from '../booking/schedule-store'
import { bookOnline, cancelAppointment, publicView } from '../booking/appointments'
import { formatGbp } from '../booking/templates'

export const bookingRoutes = [
  {
    method: 'GET',
    path: /^availability$/,
    async handler(ctx: Ctx) {
      assertNativeBookingAllowed()
      const type = ctx.query.type ?? 'new'
      if (!isAppointmentType(type)) throw new ApiError(400, 'invalid_input', 'Unknown appointment type.')
      const { service, settings, days } = await availability(getPool(), type)
      if (!service || !settings || !hasHours(settings)) return { configured: false, days: [] }
      return {
        configured: true,
        timeZone: 'Europe/London',
        service: { name: service.name, pricePence: service.pricePence, price: formatGbp(service.pricePence), durationMinutes: service.durationMinutes, modalities: service.modalities },
        days: days.map((d) => ({ date: d.date, times: d.times.map((t) => ({ time: t, offset: utcOffsetLabel(d.date, t) })) })),
      }
    },
  },
  {
    method: 'POST',
    path: /^appointments$/,
    async handler(ctx: Ctx) {
      const body = (await ctx.body()) as Record<string, unknown>
      // Honeypot: real people never fill the hidden "website" field. Answer like a success, store nothing.
      if (typeof body.website === 'string' && body.website.trim()) return { ok: true }
      const raw = { name: String(body.name ?? ''), email: String(body.email ?? ''), phone: String(body.phone ?? '') }
      const details = sanitizeDetails(raw)
      if (!details) throw new ApiError(400, 'invalid_input', 'Please check your details.', { fields: validateDetails(raw) })
      assertNativeBookingAllowed(details.email)
      const { idempotencyKey, type, date, time, preferredContact } = body
      if (typeof idempotencyKey !== 'string' || !/^[a-zA-Z0-9-]{8,64}$/.test(idempotencyKey)) throw new ApiError(400, 'invalid_input', 'Please reload the page and try again.')
      if (!isAppointmentType(type)) throw new ApiError(400, 'invalid_input', 'Choose an appointment type.', { field: 'type' })
      if (typeof date !== 'string') throw new ApiError(400, 'invalid_input', 'Choose a date.', { field: 'date' })
      await rateLimit(getPool(), 'book:ip', ctx.ip, 5, 3600)
      await rateLimit(getPool(), 'book:email', details.email, 3, 86400)
      const result = await bookOnline(
        { idempotencyKey, type, date, time: assertTime(String(time ?? '')), details, preferredContact: preferredContact === 'phone' ? 'phone' : preferredContact === 'email' ? 'email' : null },
        ctx.ip
      )
      return { ok: true, duplicate: result.duplicate, appointment: result.appointment }
    },
  },
  {
    method: 'POST',
    path: /^appointments\/manage$/,
    async handler(ctx: Ctx) {
      await rateLimit(getPool(), 'manage:ip', ctx.ip, 30, 3600)
      const id = await resolveToken(getPool(), 'manage_appointment', ((await ctx.body()) as Record<string, unknown>).token)
      if (!id) throw new ApiError(404, 'link_invalid', 'This link has expired or is no longer valid.')
      return { appointment: await publicView(getPool(), id) }
    },
  },
  {
    method: 'POST',
    path: /^appointments\/manage\/cancel$/,
    async handler(ctx: Ctx) {
      await rateLimit(getPool(), 'manage:ip', ctx.ip, 30, 3600)
      const body = (await ctx.body()) as Record<string, unknown>
      if (body.confirm !== true) throw new ApiError(400, 'confirm_required', 'Confirm that you want to cancel.')
      const id = await resolveToken(getPool(), 'manage_appointment', body.token)
      if (!id) throw new ApiError(404, 'link_invalid', 'This link has expired or is no longer valid.')
      const result = await cancelAppointment(id, { type: 'patient' })
      return { ok: true, fullRefundUnderPolicy: result.fullRefundUnderPolicy, appointment: await publicView(getPool(), id) }
    },
  },
] as const
