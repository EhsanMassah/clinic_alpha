/**
 * Release check. Fails (exit 1) when the site is not fit for public release:
 *  - an essential fact in src/config/clinic.ts is not verified;
 *  - interpretive questionnaire outputs are on without recorded clinical approval;
 *  - marketing email is on (no unsubscribe process exists yet);
 *  - a production build in dist/ contains preview markers, test-adapter text or banned legacy claims.
 *
 *   npm run release-check            # facts and configuration
 *   npm run release-check -- --dist  # also scan dist/ (after a production build)
 *
 * Runs automatically at the end of `npm run build` when SITE_MODE resolves to production.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { allFacts, isVerified, loadClinic, root } from './load-clinic.mjs'

/** Legacy or unsupported claims that must never reach a public page. Case-insensitive. */
export const BANNED = [
  'grounded nervous systems',
  'luminous hormone health',
  'alpha method',
  'rituals',
  'open booking popup',
  'black friday',
  '50% off',
  'join thousands',
  'refreshed every week',
  'hormone reset playbook',
  '12-week orbit',
  'voices from the alpha community',
  'supporting partners',
  'dr. sara malik',
  'dr. ali rahman',
  'jane doe',
  '92%',
  'complimentary 15-minute discovery call',
]

const PREVIEW_MARKERS = ['pending-mark', 'preview-note', 'Preview build: not for public use', 'Test adapter: nothing is sent']

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}

export async function runReleaseCheck({ scanDist = false } = {}) {
  const clinic = await loadClinic()
  const problems = []
  const warnings = []

  for (const { path, fact } of allFacts(clinic)) {
    if (fact.essential && !isVerified(fact)) problems.push(`Essential fact not verified: ${path} (${fact.label}). Ask: ${fact.ask}`)
    else if (!fact.essential && fact.status === 'draft') warnings.push(`Optional draft hidden in production: ${path} (${fact.label})`)
  }
  for (const flag of ['showSeverityBands', 'showDiscussionPoints', 'showCycleStage']) {
    if (clinic.clinical[flag] && !isVerified(clinic.clinical.questionnaireApproved)) {
      problems.push(`clinical.${flag} is on but clinical.questionnaireApproved is not verified`)
    }
  }
  if (clinic.features.marketingEmail) problems.push('features.marketingEmail is on: confirm an unsubscribe process and separate consent before enabling')

  if (scanDist) {
    const dist = resolve(root, 'dist')
    if (!existsSync(dist)) problems.push('dist/ not found: run a production build first')
    else {
      for (const file of walk(dist).filter((f) => /\.(html|js|xml|txt)$/.test(f))) {
        const text = readFileSync(file, 'utf8')
        const lower = text.toLowerCase()
        for (const marker of PREVIEW_MARKERS) if (text.includes(marker)) problems.push(`${file.replace(root + '/', '')}: contains preview marker "${marker}"`)
        for (const phrase of BANNED) if (lower.includes(phrase)) problems.push(`${file.replace(root + '/', '')}: contains banned phrase "${phrase}"`)
      }
    }
  }
  return { problems, warnings }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { problems, warnings } = await runReleaseCheck({ scanDist: process.argv.includes('--dist') })
  for (const w of warnings) console.log(`  note  ${w}`)
  if (problems.length) {
    console.error(`\n[release-check] FAILED: ${problems.length} blocking item(s)\n`)
    for (const p of problems) console.error(`  ✗ ${p}`)
    console.error('\nSee docs/launch/OWNER_CHECKLIST.md. Production release is blocked until these are resolved.')
    process.exit(1)
  }
  console.log('[release-check] passed')
}
