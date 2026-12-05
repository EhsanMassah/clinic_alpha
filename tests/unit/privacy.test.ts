import { describe, expect, it } from 'vitest'
import { cleanSearch } from '../../src/privacy/urlHygiene'
import { isSensitivePath } from '../../src/privacy/analytics'
import { originAllowed } from '../../server/http'

describe('cleanSearch', () => {
  it('removes ad click ids, utm tags and free text', () => {
    const r = cleanSearch('/', '?utm_source=fb&fbclid=abc&gclid=1&email=a@b.test&score=21')
    expect(r.search).toBe('')
    expect(r.changed).toBe(true)
  })
  it('keeps only the allowed booking type', () => {
    expect(cleanSearch('/book', '?type=follow-up&utm_campaign=x').search).toBe('?type=follow-up')
  })
  it('rejects values that could carry personal data', () => {
    expect(cleanSearch('/book', '?type=someone@example.test').search).toBe('')
  })
  it('captures only pre-approved neutral campaign codes', () => {
    expect(cleanSearch('/', '?c=A01', ['A01']).campaignCode).toBe('A01')
    expect(cleanSearch('/', '?c=menopause-hrt', ['A01']).campaignCode).toBeNull()
    expect(cleanSearch('/', '?c=A01', ['A01']).search).toBe('')
  })
  it('leaves a clean URL unchanged', () => {
    expect(cleanSearch('/fees', '').changed).toBe(false)
  })
})

describe('sensitive paths (never tracked, no consent banner)', () => {
  it.each(['/menopause-assessment', '/book', '/contact', '/book/'])('%s', (path) => expect(isSensitivePath(path.replace(/\/$/, ''))).toBe(true))
  it('does not treat public pages as sensitive', () => expect(isSensitivePath('/fees')).toBe(false))
})

describe('originAllowed', () => {
  const req = (origin: string | undefined, host = 'clinicalpha.co.uk') => ({ headers: { origin, host } })
  it('allows the clinic site and same-host previews', () => {
    expect(originAllowed(req('https://clinicalpha.co.uk'), '')).toBe(true)
    expect(originAllowed(req('https://preview-abc.vercel.app', 'preview-abc.vercel.app'), '')).toBe(true)
  })
  it('blocks other sites and missing origins', () => {
    expect(originAllowed(req('https://evil.example'), '')).toBe(false)
    expect(originAllowed(req(undefined), '')).toBe(false)
    expect(originAllowed(req('not a url', 'x'), '')).toBe(false)
  })
})
