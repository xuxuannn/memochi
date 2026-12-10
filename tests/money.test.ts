import { describe, it, expect } from 'vitest'
import { parseAmountInput, formatMoney, toMyrMinor } from '../src/lib/money'

describe('parseAmountInput', () => {
  it.each([
    ['12.5', 1250],
    ['12.50', 1250],
    ['12', 1200],
    ['10+2.5', 1250],
    ['0.1+0.2', 30],
    ['20-7.5', 1250],
    ['2.5×3', 750],
    ['1+2×3', 700],
    [' 12.5 ', 1250],
    ['1,200', 120000],
  ])('%s → %i', (input, expected) => {
    expect(parseAmountInput(input)).toBe(expected)
  })

  it.each(['abc', '-5', '', '12.345', '5-10', '0', '1++2', '+', '1.2.3'])('rejects %s', (input) => {
    expect(parseAmountInput(input)).toBeNull()
  })
})

describe('formatMoney', () => {
  it('formats CNY with ¥ and thousands separators', () => {
    expect(formatMoney(120000, 'CNY')).toBe('¥1,200.00')
  })
  it('formats MYR with RM and a space', () => {
    expect(formatMoney(1250, 'MYR')).toBe('RM 12.50')
  })
  it('formats negatives with a leading minus', () => {
    expect(formatMoney(-1250, 'MYR')).toBe('-RM 12.50')
  })
})

describe('toMyrMinor', () => {
  it('converts CNY using the rate', () => {
    expect(toMyrMinor(10000, 'CNY', 0.65)).toBe(6500)
  })
  it('keeps MYR as is', () => {
    expect(toMyrMinor(999, 'MYR', 1)).toBe(999)
  })
  it('rounds to the nearest cent', () => {
    expect(toMyrMinor(333, 'CNY', 0.6543)).toBe(218)
  })
})
