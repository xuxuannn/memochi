import type { Currency, FxRate } from './types.ts'

/** Used only when no rate has ever been fetched (e.g. brand-new local mode). */
export const DEFAULT_CNY_TO_MYR = 0.6

/**
 * CNY→MYR rate for `date`: that day's rate, else the latest earlier one,
 * else the earliest one we have. Never throws, so recording never fails.
 */
export function fxFor(date: string, rates: FxRate[]): number {
  if (rates.length === 0) return DEFAULT_CNY_TO_MYR
  let best: FxRate | null = null
  let earliest: FxRate = rates[0]
  for (const r of rates) {
    if (r.on_date < earliest.on_date) earliest = r
    if (r.on_date <= date && (!best || r.on_date > best.on_date)) best = r
  }
  return (best ?? earliest).cny_to_myr
}

export function fxToMyr(cur: Currency, date: string, rates: FxRate[]): number {
  return cur === 'MYR' ? 1 : fxFor(date, rates)
}
