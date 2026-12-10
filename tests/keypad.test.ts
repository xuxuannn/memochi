import { describe, it, expect } from 'vitest'
import { pressKey } from '../src/components/Keypad'

const type = (keys: string[]) => keys.reduce(pressKey, '')

describe('pressKey', () => {
  it('builds numbers and limits to 2 decimals', () => {
    expect(type(['1', '2', '.', '5', '0', '9'])).toBe('12.50')
  })
  it('starts a lone dot with 0', () => {
    expect(type(['.', '5'])).toBe('0.5')
  })
  it('does not allow two dots in one number', () => {
    expect(type(['1', '.', '.', '2'])).toBe('1.2')
  })
  it('replaces a trailing operator instead of stacking them', () => {
    expect(type(['5', '+', '−'])).toBe('5-')
  })
  it('ignores an operator at the start', () => {
    expect(type(['+', '5'])).toBe('5')
  })
  it('drops a leading zero', () => {
    expect(type(['0', '7'])).toBe('7')
  })
  it('backspace removes the last character', () => {
    expect(type(['1', '2', '⌫'])).toBe('1')
  })
})
