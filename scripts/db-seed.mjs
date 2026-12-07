/**
 * Seeds services, prices and the cancellation policy from src/config/clinic.ts, plus one
 * SYNTHETIC practitioner for development. Safe to run repeatedly: existing rows are kept.
 *
 *   DATABASE_URL=... node scripts/db-seed.mjs [--no-synthetic]
 *
 * Use --no-synthetic for staging and production. Real practitioners and staff are added by the
 * owner in the staff workspace (or scripts/staff-bootstrap.mjs for the first owner).
 * Prices are stored in integer pence. A price in clinic.ts that differs from the current
 * service version is NOT applied silently: the script reports it and stops, so a deliberate
 * new service version can be added through the workspace.
 */
import { fileURLToPath } from 'node:url'
import pg from 'pg'
import { loadClinic } from './load-clinic.mjs'

const verifiedValue = (fact) => (fact && fact.status === 'verified' ? fact.value : null)

export async function seed(connectionString, { log = console.log, synthetic = true } = {}) {
  const CLINIC = await loadClinic()
  const a = CLINIC.appointments
  const cancellation = verifiedValue(a.cancellation)
  const intro = verifiedValue(a.introCall)
  const services = [
    { code: 'initial-consultation', name: 'Initial consultation', selfSchedulable: true, requiresReview: true, pence: verifiedValue(a.initial.priceGbp) * 100, minutes: verifiedValue(a.initial.durationMinutes), modalities: ['video'] },
    { code: 'follow-up', name: 'Follow-up', selfSchedulable: true, requiresReview: true, pence: verifiedValue(a.followUp.priceGbp) * 100, minutes: verifiedValue(a.followUp.durationMinutes), modalities: ['video', 'telephone'] },
    // Administrative, free, never self-scheduled unless the clinic switches it on.
    ...(intro ? [{ code: 'intro-call', name: 'Introductory call', selfSchedulable: false, requiresReview: false, pence: intro.priceGbp * 100, minutes: intro.minutes, modalities: ['telephone', 'video'] }] : []),
  ]
  for (const s of services) if (!Number.isInteger(s.pence) || !Number.isInteger(s.minutes)) throw new Error(`Service ${s.code} has no verified price or duration in clinic.ts`)

  const client = new pg.Client({ connectionString })
  await client.connect()
  try {
    await client.query('begin')
    let policyId = null
    if (cancellation) {
      const existing = await client.query(`select id, body from policy_versions where policy_key = 'cancellation' order by version desc limit 1`)
      if (existing.rows[0]?.body === cancellation) policyId = existing.rows[0].id
      else {
        const version = (existing.rowCount ? (await client.query(`select max(version) v from policy_versions where policy_key = 'cancellation'`)).rows[0].v : 0) + 1
        policyId = (
          await client.query(
            `insert into policy_versions (policy_key, version, title, body, effective_from) values ('cancellation', $1, 'Cancellation and rescheduling', $2, now()) returning id`,
            [version, cancellation]
          )
        ).rows[0].id
        log(`[seed] cancellation policy v${version}`)
      }
    }
    for (const s of services) {
      const row = (
        await client.query(
          `insert into services (code, name, self_schedulable, requires_review) values ($1, $2, $3, $4)
           on conflict (code) do update set name = excluded.name returning id`,
          [s.code, s.name, s.selfSchedulable, s.requiresReview]
        )
      ).rows[0]
      const current = (await client.query(`select version, price_pence, duration_minutes from service_versions where service_id = $1 order by version desc limit 1`, [row.id])).rows[0]
      if (!current) {
        await client.query(
          `insert into service_versions (service_id, version, price_pence, duration_minutes, modalities, cancellation_policy_id) values ($1, 1, $2, $3, $4, $5)`,
          [row.id, s.pence, s.minutes, s.modalities, s.pence > 0 ? policyId : null]
        )
        log(`[seed] ${s.code}: £${(s.pence / 100).toFixed(2)}, ${s.minutes} min`)
      } else if (current.price_pence !== s.pence || current.duration_minutes !== s.minutes) {
        throw new Error(`${s.code}: clinic.ts (${s.pence}p, ${s.minutes} min) differs from service version ${current.version} (${current.price_pence}p, ${current.duration_minutes} min). Add a new service version deliberately in the staff workspace.`)
      }
    }
    if (synthetic) {
      const exists = await client.query(`select 1 from practitioners where display_name = 'Synthetic Practitioner'`)
      if (!exists.rowCount) {
        const p = (await client.query(`insert into practitioners (display_name, professional_body, registration_number) values ('Synthetic Practitioner', 'TEST', 'TEST-0000') returning id`)).rows[0]
        await client.query(`insert into practitioner_services (practitioner_id, service_id) select $1, id from services`, [p.id])
        // SYNTHETIC hours for development and tests only. Real hours are entered by the clinic.
        await client.query(`insert into practitioner_schedules (practitioner_id) values ($1)`, [p.id])
        for (let weekday = 1; weekday <= 5; weekday++)
          await client.query(`insert into availability_rules (practitioner_id, weekday, start_local, end_local) values ($1, $2, '09:00', '17:00')`, [p.id, weekday])
        log('[seed] synthetic practitioner (Mon–Fri 09:00–17:00, synthetic hours)')
      }
    }
    await client.query('commit')
  } catch (error) {
    await client.query('rollback')
    throw error
  } finally {
    await client.end()
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.DATABASE_URL) {
    console.error('Set DATABASE_URL first.')
    process.exit(1)
  }
  seed(process.env.DATABASE_URL, { synthetic: !process.argv.includes('--no-synthetic') }).catch((error) => {
    console.error('[seed]', error.message)
    process.exit(1)
  })
}
