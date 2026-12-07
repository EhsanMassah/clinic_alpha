import { migrate } from './db-migrate.mjs'
import { seed } from './db-seed.mjs'

if (process.env.VERCEL_ENV === 'production') {
  const direct = process.env.DATABASE_URL_UNPOOLED
  const host = new URL(direct).hostname
  if (!host.endsWith('.eu-west-2.aws.neon.tech') || host.includes('-pooler.')) {
    throw new Error('Expected the direct London Neon connection')
  }
  try {
    await migrate(direct)
    if (await migrate(direct, { statusOnly: true })) throw new Error('Pending migrations')
    await seed(direct, { synthetic: false })
  } catch (error) {
    console.error('Database setup failed', error.code || error.name)
    process.exitCode = 1
  }
}
