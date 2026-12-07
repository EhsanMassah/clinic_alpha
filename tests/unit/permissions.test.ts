import { describe, expect, it } from 'vitest'
import { ROLES, can, capabilitiesFor, roleMatrix } from '../../server/platform/permissions'

describe('staff permission matrix', () => {
  it('only clinicians hold clinical capabilities; ownership alone never does', () => {
    for (const role of ROLES) {
      expect(can([role], 'requests.review'), role).toBe(role === 'clinician')
      expect(can([role], 'clinical.read'), role).toBe(role === 'clinician')
    }
  })
  it('administrators cannot impersonate clinicians, refund or manage staff', () => {
    expect(can(['administrator'], 'requests.review')).toBe(false)
    expect(can(['administrator'], 'payments.refund')).toBe(false)
    expect(can(['administrator'], 'staff.manage')).toBe(false)
  })
  it('finance sees money but not patients or requests', () => {
    expect(can(['finance'], 'payments.refund')).toBe(true)
    expect(can(['finance'], 'patients.read')).toBe(false)
    expect(can(['finance'], 'requests.read')).toBe(false)
  })
  it('combines roles', () => {
    const caps = capabilitiesFor(['owner', 'clinician'])
    expect(caps.has('staff.manage') && caps.has('requests.review')).toBe(true)
  })
  it('matches the documented matrix', () => {
    expect(roleMatrix()).toMatchSnapshot()
  })
})
