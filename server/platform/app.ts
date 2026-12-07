/** Request routing for the platform function (entry: server/platform.ts). */
import { NotConfiguredError } from './db'
import { bookingEngine, databaseConfigured } from './config'
import { ApiError, assertSameOrigin, createCtx, sendError, sendJson, type Ctx } from './http'
import { handleStaffAuth } from './auth-route'
import { staffRoutes } from './routes/staff'
import { bookingRoutes } from './routes/booking'
import { staffBookingRoutes } from './routes/staff-booking'
import { jobRoutes } from './routes/jobs'

/* eslint-disable @typescript-eslint/no-explicit-any */

type Route = { method: string; path: RegExp; skipOriginCheck?: boolean; handler: (ctx: Ctx, params: string[]) => Promise<unknown> }

const publicRoutes: Route[] = [
  {
    method: 'GET',
    path: /^booking\/config$/,
    // Tells the booking page which route is live. Safe to expose: no personal data.
    async handler() {
      return { engine: bookingEngine() }
    },
  },
]

const routes: Route[] = [...publicRoutes, ...(bookingRoutes as unknown as Route[]), ...(staffRoutes as unknown as Route[]), ...(staffBookingRoutes as unknown as Route[]), ...(jobRoutes as unknown as Route[])]

export async function handler(req: any, res: any) {
  const ctx = createCtx(req, res)
  try {
    if (!databaseConfigured() && ctx.route !== 'booking/config') throw new NotConfiguredError('DATABASE_URL')
    if (ctx.route.startsWith('staff/auth/')) return await handleStaffAuth(ctx, ctx.route.slice('staff/auth/'.length))
    const matches = routes.filter((r) => r.path.test(ctx.route))
    if (!matches.length) throw new ApiError(404, 'not_found', 'Not found.')
    const route = matches.find((r) => r.method === ctx.method)
    if (!route) throw new ApiError(405, 'method_not_allowed', 'Method not allowed.')
    if (!route.skipOriginCheck) assertSameOrigin(ctx)
    const result = await route.handler(ctx, (ctx.route.match(route.path) ?? []).slice(1))
    return sendJson(ctx, 200, result)
  } catch (error) {
    if (error instanceof NotConfiguredError) {
      console.error('platform: not configured', error.setting ?? 'unknown setting')
      return sendError(ctx, new ApiError(503, 'not_configured', 'This service isn’t set up yet.', error.setting ? { missing: error.setting } : undefined))
    }
    return sendError(ctx, error)
  }
}

