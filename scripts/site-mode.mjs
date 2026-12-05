/** 'production' only for Vercel production deploys or an explicit SITE_MODE=production. */
export function resolveSiteMode(env = process.env) {
  if (env.SITE_MODE === 'production' || env.SITE_MODE === 'preview') return env.SITE_MODE
  return env.VERCEL_ENV === 'production' ? 'production' : 'preview'
}
