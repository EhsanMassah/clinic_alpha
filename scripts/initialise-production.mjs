import { createHash, randomBytes } from 'node:crypto'
import { bootstrapOwner } from './staff-bootstrap.mjs'

if (process.env.VERCEL_ENV === 'production') {
  const email = process.env.INITIAL_OWNER_EMAIL || ''
  const direct = process.env.DATABASE_URL_UNPOOLED
  if (!new URL(direct).hostname.endsWith('.eu-west-2.aws.neon.tech') ||
      createHash('sha256').update(email).digest('hex') !== 'a011840f9ff27270bcd9089ee6e9cc238d30f2ce31378549eb4dc36bcadb19e7') {
    throw new Error('Check production database and initial owner configuration')
  }
  try {
    await bootstrapOwner(direct, {
      email,
      name: 'Ehsan Mansouri',
      password: randomBytes(48).toString('base64url'),
    })
    console.log('First owner created. Send the one-time password setup email.')
  } catch (error) {
    console.error('First owner setup stopped', error.message.startsWith('An owner already exists') ? 'owner exists' : error.code || error.name)
    process.exitCode = 1
  }
}
