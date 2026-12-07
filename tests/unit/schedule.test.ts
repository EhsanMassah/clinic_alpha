import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, cellsFor, existsInLondon, freeSlots, londonToUtc, sanitizeSettings, utcOffsetLabel, type ScheduleSettings } from '../../src/booking/schedule'

const settings = (over: Partial<ScheduleSettings> = {}): ScheduleSettings => ({
  ...DEFAULT_SETTINGS,
  weeklyHours: { ...DEFAULT_SETTINGS.weeklyHours, sun: [{ start: '00:00', end: '04:00' }], wed: [{ start: '09:00', end: '12:00' }] },
  minNoticeHours: 0,
  ...over,
})

describe('UK time', () => {
  it('converts winter and summer wall-clock times', () => {
    expect(londonToUtc('2026-12-09', '10:00').toISOString()).toBe('2026-12-09T10:00:00.000Z')
    expect(londonToUtc('2027-06-09', '10:00').toISOString()).toBe('2027-06-09T09:00:00.000Z')
    expect(utcOffsetLabel('2026-12-09', '10:00')).toBe('UTC+0')
    expect(utcOffsetLabel('2027-06-09', '10:00')).toBe('UTC+1')
  })
  it('skips times that do not exist when clocks go forward (28 Mar 2027)', () => {
    expect(existsInLondon('2027-03-28', '01:30')).toBe(false)
    const [day] = freeSlots({ settings: settings(), minutes: 30, busy: new Map(), dates: ['2027-03-28'], now: new Date('2027-03-01T00:00:00Z') })
    expect(day.times).not.toContain('01:00')
    expect(day.times).not.toContain('01:30')
    expect(day.times).toContain('00:00')
    expect(day.times).toContain('02:00')
  })
  it('offers a repeated autumn time once (25 Oct 2026, 01:30 happens twice)', () => {
    const [day] = freeSlots({ settings: settings(), minutes: 30, busy: new Map(), dates: ['2026-10-25'], now: new Date('2026-10-01T00:00:00Z') })
    expect(day.times.filter((t) => t === '01:30')).toHaveLength(1)
  })
})

describe('free times', () => {
  const wed = '2026-12-09'
  const now = new Date('2026-12-01T00:00:00Z')
  it('respects buffers and different durations', () => {
    const busy = new Map([[wed, new Set(cellsFor('10:00', 45, 15))]])
    const [day] = freeSlots({ settings: settings(), minutes: 20, busy, dates: [wed], now })
    // 10:00-11:00 is taken (45 min + 15 buffer); a 20-minute slot needs 20+15 free before it.
    expect(day.times).toEqual(['09:00', '11:00', '11:30'])
  })
  it('respects minimum notice, blocked dates and the end of the day', () => {
    expect(freeSlots({ settings: settings({ blockedDates: [wed] }), minutes: 45, busy: new Map(), dates: [wed], now })[0].times).toEqual([])
    const late = new Date('2026-12-09T10:10:00Z')
    expect(freeSlots({ settings: settings({ minNoticeHours: 1 }), minutes: 45, busy: new Map(), dates: [wed], now: late })[0].times).toEqual([])
    expect(freeSlots({ settings: settings(), minutes: 45, busy: new Map(), dates: [wed], now })[0].times).toEqual(['09:00', '09:30', '10:00', '10:30', '11:00'])
  })
  it('rejects malformed settings', () => {
    const s = sanitizeSettings({ weeklyHours: { mon: [{ start: '10:07', end: '12:00' }, { start: '13:00', end: '12:00' }] }, stepMinutes: 20, horizonDays: 9999 })
    expect(s.weeklyHours.mon).toEqual([])
    expect(s.stepMinutes).toBe(30)
    expect(s.horizonDays).toBe(42)
  })
})
