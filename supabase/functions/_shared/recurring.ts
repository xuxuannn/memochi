import type { RecurringRule, Transaction } from './types.ts'
import type { RecurringFreq } from './types.ts'
import { addDays, daysInMonth, fmtDate, isoWeekday, parseDate } from './dates.ts'

export interface RuleTiming {
  freq: RecurringFreq
  day: number
  month?: number | null
}

/** The rule's date in a given month, clamped to the month's last day (31 → 28/29/30). */
function clampedDate(y: number, m: number, day: number): string {
  return fmtDate(y, m, Math.min(day, daysInMonth(y, m)))
}

/** The first date strictly after `after` on which the rule falls. */
export function nextOccurrence(rule: RuleTiming, after: string): string {
  const { y, m } = parseDate(after)
  switch (rule.freq) {
    case 'monthly': {
      const same = clampedDate(y, m, rule.day)
      if (same > after) return same
      return m === 12 ? clampedDate(y + 1, 1, rule.day) : clampedDate(y, m + 1, rule.day)
    }
    case 'weekly': {
      const diff = (rule.day - isoWeekday(after) + 7) % 7 || 7
      return addDays(after, diff)
    }
    case 'yearly': {
      const month = rule.month ?? 1
      const same = clampedDate(y, month, rule.day)
      return same > after ? same : clampedDate(y + 1, month, rule.day)
    }
  }
}

/** All occurrence dates from `nextOn` up to and including `until`. */
export function dueOccurrences(rule: RuleTiming, nextOn: string, until: string): { dates: string[]; nextOn: string } {
  const dates: string[] = []
  let cur = nextOn
  while (cur <= until && dates.length < 400) {
    dates.push(cur)
    cur = nextOccurrence(rule, cur)
  }
  return { dates, nextOn: cur }
}

export function describeRule(rule: RuleTiming): string {
  const wd = ['一', '二', '三', '四', '五', '六', '日']
  switch (rule.freq) {
    case 'monthly':
      return rule.day >= 31 ? '每月最后一天' : `每月 ${rule.day} 号`
    case 'weekly':
      return `每周${wd[rule.day - 1]}`
    case 'yearly':
      return `每年 ${rule.month ?? 1} 月 ${rule.day} 日`
  }
}

/**
 * Catch-up for fixed deductions: every occurrence up to `today` becomes a
 * transaction (skipping any already posted for that rule + date), and each
 * rule's next_on moves past today.
 */
export function postDueRecurring(
  rules: RecurringRule[],
  existing: Pick<Transaction, 'recurring_id' | 'occurred_on'>[],
  today: string,
  fxFor: (cur: Transaction['currency'], date: string) => number,
  newId: () => string,
): { newTxns: Transaction[]; updatedRules: RecurringRule[] } {
  const posted = new Set(existing.filter((t) => t.recurring_id).map((t) => `${t.recurring_id}|${t.occurred_on}`))
  const newTxns: Transaction[] = []
  const updatedRules: RecurringRule[] = []
  for (const rule of rules) {
    if (!rule.active || rule.next_on > today) continue
    const { dates, nextOn } = dueOccurrences(rule, rule.next_on, today)
    for (const d of dates) {
      if (posted.has(`${rule.id}|${d}`)) continue
      const t = rule.template
      newTxns.push({
        id: newId(), kind: t.kind, amount_minor: t.amount_minor, currency: t.currency, account_id: t.account_id,
        category_id: t.category_id, occurred_on: d, note: t.note ?? rule.name, fx_to_myr: fxFor(t.currency, d),
        source: 'recurring', recurring_id: rule.id,
      })
    }
    updatedRules.push({ ...rule, next_on: nextOn })
  }
  return { newTxns, updatedRules }
}

/** next_on for a newly created rule: today counts if the rule falls on today. */
export function firstOccurrenceFrom(rule: RuleTiming, today: string): string {
  return nextOccurrence(rule, addDays(today, -1))
}
