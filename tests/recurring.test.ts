import { describe, it, expect } from 'vitest'
import { nextOccurrence } from '../src/lib/recurring'

describe('nextOccurrence', () => {
  it('monthly on the 15th, from 12/10 → 12/15', () => {
    expect(nextOccurrence({ freq: 'monthly', day: 15 }, '2026-12-10')).toBe('2026-12-15')
  })
  it('monthly is strictly after the given date', () => {
    expect(nextOccurrence({ freq: 'monthly', day: 15 }, '2026-12-15')).toBe('2027-01-15')
  })
  it('monthly rule on day 31 falls on last day of short months', () => {
    expect(nextOccurrence({ freq: 'monthly', day: 31 }, '2027-01-31')).toBe('2027-02-28')
    expect(nextOccurrence({ freq: 'monthly', day: 31 }, '2028-01-31')).toBe('2028-02-29')
    expect(nextOccurrence({ freq: 'monthly', day: 31 }, '2027-03-31')).toBe('2027-04-30')
  })
  it('does not drift after a short month', () => {
    expect(nextOccurrence({ freq: 'monthly', day: 31 }, '2027-02-28')).toBe('2027-03-31')
  })
  it('weekly on Monday (day=1)', () => {
    // 2026-12-10 is a Thursday
    expect(nextOccurrence({ freq: 'weekly', day: 1 }, '2026-12-10')).toBe('2026-12-14')
    expect(nextOccurrence({ freq: 'weekly', day: 1 }, '2026-12-14')).toBe('2026-12-21')
  })
  it('weekly on Sunday (day=7)', () => {
    expect(nextOccurrence({ freq: 'weekly', day: 7 }, '2026-12-10')).toBe('2026-12-13')
  })
  it('yearly on a month + day', () => {
    expect(nextOccurrence({ freq: 'yearly', day: 15, month: 3 }, '2026-12-10')).toBe('2027-03-15')
    expect(nextOccurrence({ freq: 'yearly', day: 15, month: 12 }, '2026-12-10')).toBe('2026-12-15')
  })
  it('yearly on Feb 29 falls on Feb 28 in non-leap years', () => {
    expect(nextOccurrence({ freq: 'yearly', day: 29, month: 2 }, '2026-12-10')).toBe('2027-02-28')
  })
})

import { postDueRecurring, firstOccurrenceFrom } from '../src/lib/recurring'
import type { RecurringRule } from '../src/lib/types'

describe('postDueRecurring', () => {
  const rule: RecurringRule = {
    id: 'r1', name: 'Spotify', freq: 'monthly', day: 3, next_on: '2026-10-03', active: true,
    template: { kind: 'expense', amount_minor: 1590, currency: 'MYR', account_id: 'bank', category_id: 'sub-music' },
  }
  let i = 0
  const newId = () => `n${i++}`
  const fx = () => 1

  it('posts every missed occurrence up to today and moves next_on past today', () => {
    const { newTxns, updatedRules } = postDueRecurring([rule], [], '2026-12-10', fx, newId)
    expect(newTxns.map((t) => t.occurred_on)).toEqual(['2026-10-03', '2026-11-03', '2026-12-03'])
    expect(newTxns[0]).toMatchObject({ source: 'recurring', recurring_id: 'r1', amount_minor: 1590, note: 'Spotify' })
    expect(updatedRules[0].next_on).toBe('2027-01-03')
  })
  it('does not post twice for the same rule and day', () => {
    const existing = [{ recurring_id: 'r1', occurred_on: '2026-10-03' }]
    const { newTxns } = postDueRecurring([rule], existing, '2026-10-03', fx, newId)
    expect(newTxns).toHaveLength(0)
  })
  it('skips paused rules and rules not yet due', () => {
    const paused = { ...rule, active: false }
    const later = { ...rule, id: 'r2', next_on: '2026-12-20' }
    const { newTxns, updatedRules } = postDueRecurring([paused, later], [], '2026-12-10', fx, newId)
    expect(newTxns).toHaveLength(0)
    expect(updatedRules).toHaveLength(0)
  })
})

describe('firstOccurrenceFrom', () => {
  it('counts today when the rule falls on today', () => {
    expect(firstOccurrenceFrom({ freq: 'monthly', day: 10 }, '2026-12-10')).toBe('2026-12-10')
    expect(firstOccurrenceFrom({ freq: 'monthly', day: 9 }, '2026-12-10')).toBe('2027-01-09')
  })
})
