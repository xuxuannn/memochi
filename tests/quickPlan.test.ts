import { describe, expect, it } from 'vitest'
import { plusHour, quickDueDate, slotStart, swipeResult } from '../src/lib/quickPlan'

describe('quickDueDate', () => {
  // 2026-12-11 is a Friday
  it('today / tomorrow / none', () => {
    expect(quickDueDate('today', '2026-12-11')).toBe('2026-12-11')
    expect(quickDueDate('tomorrow', '2026-12-11')).toBe('2026-12-12')
    expect(quickDueDate('none', '2026-12-11')).toBeNull()
  })
  it('weekend is the coming Saturday, or today on a Saturday, and Saturday when asked on Sunday is next week', () => {
    expect(quickDueDate('weekend', '2026-12-11')).toBe('2026-12-12')
    expect(quickDueDate('weekend', '2026-12-12')).toBe('2026-12-12')
    expect(quickDueDate('weekend', '2026-12-13')).toBe('2026-12-13')
  })
  it('next week is the next Monday', () => {
    expect(quickDueDate('nextweek', '2026-12-11')).toBe('2026-12-14')
    expect(quickDueDate('nextweek', '2026-12-14')).toBe('2026-12-21')
    expect(quickDueDate('nextweek', '2026-12-31')).toBe('2027-01-04')
  })
})

describe('swipeResult', () => {
  it('needs enough sideways distance', () => {
    expect(swipeResult(40, 0)).toBeNull()
    expect(swipeResult(90, 5)).toBe('right')
    expect(swipeResult(-90, 5)).toBe('left')
  })
  it('ignores mostly vertical scrolls', () => expect(swipeResult(90, 80)).toBeNull())
})

describe('time slots', () => {
  it('rounds a tap down to the half hour', () => {
    expect(slotStart(9 * 60 + 44)).toBe('09:30')
    expect(slotStart(-5)).toBe('00:00')
    expect(slotStart(24 * 60 + 10)).toBe('23:30')
  })
  it('adds an hour without passing midnight', () => {
    expect(plusHour('09:30')).toBe('10:30')
    expect(plusHour('23:30')).toBe('23:59')
  })
})
