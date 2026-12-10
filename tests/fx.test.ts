import { describe, it, expect } from 'vitest'
import { fxFor, fxToMyr, DEFAULT_CNY_TO_MYR } from '../src/lib/fx'

const rates = [
  { on_date: '2026-12-08', cny_to_myr: 0.61 },
  { on_date: '2026-12-10', cny_to_myr: 0.63 },
  { on_date: '2026-12-05', cny_to_myr: 0.6 },
]

describe('fxFor', () => {
  it('returns the rate of that day', () => {
    expect(fxFor('2026-12-10', rates)).toBe(0.63)
  })
  it('falls back to latest earlier rate', () => {
    expect(fxFor('2026-12-09', rates)).toBe(0.61)
    expect(fxFor('2026-12-20', rates)).toBe(0.63)
  })
  it('uses the earliest rate when the date is before all records', () => {
    expect(fxFor('2026-01-01', rates)).toBe(0.6)
  })
  it('uses a default when there are no rates at all', () => {
    expect(fxFor('2026-12-10', [])).toBe(DEFAULT_CNY_TO_MYR)
  })
})

describe('fxToMyr', () => {
  it('is 1 for MYR', () => {
    expect(fxToMyr('MYR', '2026-12-10', rates)).toBe(1)
  })
  it('looks up the CNY rate', () => {
    expect(fxToMyr('CNY', '2026-12-09', rates)).toBe(0.61)
  })
})
