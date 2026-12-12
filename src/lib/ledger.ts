import type { Account, Budget, Category, GoalDeposit, SavingsGoal, Transaction } from './types'
import { toMyrMinor } from './money'
import { monthOf } from './dates'

export function accountBalanceMinor(account: Pick<Account, 'id' | 'opening_minor'>, txns: Transaction[]): number {
  let bal = account.opening_minor
  for (const t of txns) {
    if (t.kind === 'expense' && t.account_id === account.id) bal -= t.amount_minor
    else if (t.kind === 'income' && t.account_id === account.id) bal += t.amount_minor
    else if (t.kind === 'transfer') {
      if (t.account_id === account.id) bal -= t.amount_minor
      if (t.to_account_id === account.id) bal += t.to_amount_minor ?? t.amount_minor
    }
  }
  return bal
}

export function majorCategoryId(categoryId: string | null | undefined, categories: Category[]): string | null {
  if (!categoryId) return null
  const c = categories.find((x) => x.id === categoryId)
  return c?.parent_id ?? categoryId
}

export type BudgetLevel = 'ok' | 'warn' | 'over'

export interface BudgetProgress {
  spentMyr: number
  limitMyr: number
  remainingMyr: number
  level: BudgetLevel
}

export function budgetLevel(spent: number, limit: number): BudgetLevel {
  if (limit <= 0) return 'ok'
  if (spent > limit) return 'over'
  if (spent * 100 >= limit * 80) return 'warn'
  return 'ok'
}

/** Sum of a month's income/expense in MYR (each txn at its own fx), optionally for one 大类. */
export function monthTotalMyr(
  kind: 'expense' | 'income',
  month: string,
  txns: Transaction[],
  categories: Category[],
  majorId: string | null = null,
): { totalMyr: number; count: number } {
  let totalMyr = 0
  let count = 0
  for (const t of txns) {
    if (t.kind !== kind || monthOf(t.occurred_on) !== month) continue
    if (majorId !== null && majorCategoryId(t.category_id, categories) !== majorId) continue
    totalMyr += toMyrMinor(t.amount_minor, t.currency, t.fx_to_myr)
    count++
  }
  return { totalMyr, count }
}

/** categoryId = a 大类 id, or null for the whole-month budget. */
export function budgetProgress(
  categoryId: string | null,
  month: string,
  txns: Transaction[],
  budgets: Budget[],
  categories: Category[],
): BudgetProgress {
  const spentMyr = monthTotalMyr('expense', month, txns, categories, categoryId).totalMyr
  const limitMyr = budgets.find((b) => b.category_id === categoryId)?.month_limit_minor ?? 0
  return { spentMyr, limitMyr, remainingMyr: limitMyr - spentMyr, level: budgetLevel(spentMyr, limitMyr) }
}

export function accountBalanceMyr(account: Account, txns: Transaction[], todayFx: number): number {
  return toMyrMinor(accountBalanceMinor(account, txns), account.currency, todayFx)
}

/** 这个账户算不算进全部折合（没设过 = 算）。 */
export function countsInTotal(a: Pick<Account, 'in_total'>): boolean {
  return a.in_total !== false
}

/** Totals of the accounts that count in 全部折合 (see countsInTotal). */
export function assetSummary(accounts: Account[], txns: Transaction[], todayFx: number) {
  let myrTotal = 0
  let cnyTotal = 0
  // 资产 = 余额是正的账户；负债 = 余额是负的账户（欠款、信用卡），都折成马币
  let assetsMyr = 0
  let liabilitiesMyr = 0
  for (const a of accounts) {
    if (!countsInTotal(a)) continue
    const bal = accountBalanceMinor(a, txns)
    if (a.currency === 'CNY') cnyTotal += bal
    else myrTotal += bal
    const inMyr = toMyrMinor(bal, a.currency, todayFx)
    if (inMyr >= 0) assetsMyr += inMyr
    else liabilitiesMyr -= inMyr
  }
  return { myrTotal, cnyTotal, allInMyr: myrTotal + toMyrMinor(cnyTotal, 'CNY', todayFx), assetsMyr, liabilitiesMyr }
}

export function goalProgress(
  goal: SavingsGoal,
  deposits: GoalDeposit[],
  accounts: Account[],
  txns: Transaction[],
  todayFx: number,
): { savedMyr: number; leftMyr: number } {
  let savedMyr = 0
  const linked = goal.account_id ? accounts.find((a) => a.id === goal.account_id) : undefined
  if (linked) savedMyr = accountBalanceMyr(linked, txns, todayFx)
  else savedMyr = deposits.filter((d) => d.goal_id === goal.id).reduce((s, d) => s + d.amount_minor, 0)
  return { savedMyr, leftMyr: Math.max(0, goal.target_minor - savedMyr) }
}

export interface DayTotal {
  expenseMyr: number
  incomeMyr: number
}

export function dailyTotals(txns: Transaction[], month: string): Record<string, DayTotal> {
  const out: Record<string, DayTotal> = {}
  for (const t of txns) {
    if (t.kind === 'transfer' || monthOf(t.occurred_on) !== month) continue
    const day = (out[t.occurred_on] ??= { expenseMyr: 0, incomeMyr: 0 })
    const v = toMyrMinor(t.amount_minor, t.currency, t.fx_to_myr)
    if (t.kind === 'expense') day.expenseMyr += v
    else day.incomeMyr += v
  }
  return out
}

/** Per-大类 totals for a month (pie chart), largest first. */
export function categoryBreakdown(
  kind: 'expense' | 'income',
  month: string,
  txns: Transaction[],
  categories: Category[],
): { categoryId: string; totalMyr: number }[] {
  const map = new Map<string, number>()
  for (const t of txns) {
    if (t.kind !== kind || monthOf(t.occurred_on) !== month) continue
    const major = majorCategoryId(t.category_id, categories) ?? 'none'
    map.set(major, (map.get(major) ?? 0) + toMyrMinor(t.amount_minor, t.currency, t.fx_to_myr))
  }
  return [...map.entries()].map(([categoryId, totalMyr]) => ({ categoryId, totalMyr })).sort((a, b) => b.totalMyr - a.totalMyr)
}

/** 0 = 没花钱; 1–4 = 越大花得越多（相对这个月花最多的那天）。 */
export function heatLevel(expenseMyr: number, maxExpenseMyr: number): 0 | 1 | 2 | 3 | 4 {
  if (expenseMyr <= 0 || maxExpenseMyr <= 0) return 0
  return Math.min(4, Math.max(1, Math.ceil((expenseMyr / maxExpenseMyr) * 4))) as 1 | 2 | 3 | 4
}
