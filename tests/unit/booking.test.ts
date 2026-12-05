import { describe, expect, it } from 'vitest'
import { referenceFor, sanitizeRequest, validateRequest } from '../../src/booking/request'

const valid = {
  requestId: 'req-test-1234567890',
  type: 'new',
  name: 'Testy Synthetic',
  email: 'testy@example.test',
  phone: '',
  contactPreference: 'email',
  availability: ['weekday-morning', 'made-up'],
  source: 'google',
  campaignCode: '',
}

describe('validateRequest', () => {
  it('explains how to fix each problem', () => {
    const errors = validateRequest({ name: '', email: 'nope', phone: 'abc', contactPreference: 'email', type: 'new' })
    expect(errors.name).toMatch(/Enter your name/)
    expect(errors.email).toMatch(/name@example.com/)
    expect(errors.phone).toMatch(/digits/)
  })
  it('needs a phone number when phone is the preferred contact', () => {
    expect(validateRequest({ name: 'A', email: 'a@b.test', phone: '', contactPreference: 'phone', type: 'new' }).phone).toBeTruthy()
  })
})

describe('sanitizeRequest', () => {
  it('keeps known values only', () => {
    const r = sanitizeRequest(valid)!
    expect(r.availability).toEqual(['weekday-morning'])
    expect(r.source).toBe('google')
    expect(Object.keys(r).sort()).toEqual(['availability', 'campaignCode', 'contactPreference', 'email', 'name', 'phone', 'requestId', 'source', 'type'])
  })
  it('drops campaign codes that are not pre-approved', () => {
    expect(sanitizeRequest({ ...valid, campaignCode: 'utm_source=facebook' })!.campaignCode).toBe('')
    expect(sanitizeRequest({ ...valid, campaignCode: 'A01' }, ['A01'])!.campaignCode).toBe('A01')
  })
  it('strips markup and control characters from text', () => {
    expect(sanitizeRequest({ ...valid, name: 'Testy <b>Bold</b>\u0007' })!.name).toBe('Testy b Bold /b')
  })
  it('rejects requests without a valid id or type, or with invalid fields', () => {
    expect(sanitizeRequest({ ...valid, requestId: 'x' })).toBeNull()
    expect(sanitizeRequest({ ...valid, type: 'vip' })).toBeNull()
    expect(sanitizeRequest({ ...valid, email: 'bad' })).toBeNull()
    expect(sanitizeRequest(null)).toBeNull()
  })
  it('makes a short reference from the request id', () => {
    expect(referenceFor('abc-def-123')).toBe('ABCDEF')
  })
})
