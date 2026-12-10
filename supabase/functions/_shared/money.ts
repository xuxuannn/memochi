import type { Currency } from './types.ts'

/** "12.5" → 1250. Returns null for anything that is not a plain decimal with ≤ 2 places. */
function parseMoneyToken(tok: string): number | null {
  const m = /^(\d+)(?:\.(\d{1,2}))?$/.exec(tok)
  if (!m) return null
  const whole = Number(m[1])
  const frac = Number((m[2] ?? '').padEnd(2, '0'))
  return whole * 100 + frac
}

/**
 * Parses what the user typed on the keypad into minor units (分).
 * Supports + - × (also * and x). × binds tighter than + and -.
 * All arithmetic is on integers, so 0.1+0.2 is exactly 30.
 * Returns null for invalid input or a result ≤ 0.
 */
export function parseAmountInput(s: string): number | null {
  const input = s.replace(/[\s,，]/g, '').replace(/[*xX]/g, '×')
  if (!input || !/^[\d.+\-×]+$/.test(input)) return null
  if (/^[+\-×]|[+\-×]$|[+\-×]{2,}/.test(input)) return null

  let total = 0
  for (const term of input.match(/[+-]?[^+-]+/g) ?? []) {
    const sign = term.startsWith('-') ? -1 : 1
    const factors = term.replace(/^[+-]/, '').split('×')
    let value = parseMoneyToken(factors[0])
    if (value === null) return null
    for (const f of factors.slice(1)) {
      const k = parseMoneyToken(f) // multiplier in hundredths
      if (k === null) return null
      value = Math.round((value * k) / 100)
    }
    total += sign * value
  }
  return total > 0 ? total : null
}

const SYMBOL: Record<Currency, string> = { MYR: 'RM ', CNY: '¥' }

export function currencySymbol(cur: Currency): string {
  return SYMBOL[cur].trim()
}

/** formatMoney(1250,'MYR') → "RM 12.50"; formatMoney(120000,'CNY') → "¥1,200.00" */
export function formatMoney(minor: number, cur: Currency, opts: { decimals?: boolean } = {}): string {
  const decimals = opts.decimals ?? true
  const abs = Math.abs(minor)
  const whole = Math.floor(abs / 100)
  const frac = String(abs % 100).padStart(2, '0')
  const body = whole.toLocaleString('en-US') + (decimals ? `.${frac}` : '')
  return `${minor < 0 ? '-' : ''}${SYMBOL[cur]}${body}`
}

/** Converts an amount in `cur` to MYR minor units, rounded to the nearest 分. */
export function toMyrMinor(minor: number, cur: Currency, fxToMyr: number): number {
  if (cur === 'MYR') return minor
  return Math.round(minor * fxToMyr)
}

/** Minor units → the string shown on the keypad ("12.5" stays as typed elsewhere). */
export function minorToInput(minor: number): string {
  const whole = Math.floor(minor / 100)
  const frac = minor % 100
  return frac === 0 ? String(whole) : `${whole}.${String(frac).padStart(2, '0')}`
}
