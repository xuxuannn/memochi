import { describe, it, expect } from 'vitest'
import { accountBalanceMinor, budgetProgress, assetSummary, goalProgress, dailyTotals, heatLevel, majorCategoryId } from '../src/lib/ledger'
import type { Account, Budget, Category, Transaction, SavingsGoal, GoalDeposit } from '../src/lib/types'

const acc = (id: string, currency: 'MYR' | 'CNY', opening = 0): Account => ({
  id, name: id, currency, group: currency === 'CNY' ? 'cny' : 'cash', opening_minor: opening, sort: 0, archived: false,
})
const cash = acc('cash', 'MYR', 10000)
const tng = acc('tng', 'MYR', 5000)
const alipay = acc('alipay', 'CNY', 100000)

const cat = (id: string, parent: string | null = null): Category => ({
  id, kind: 'expense', parent_id: parent, name: id, icon: '', color: '', sort: 0, last_account_id: null,
})
const categories = [cat('food'), cat('food-meal', 'food'), cat('food-drink', 'food'), cat('transport'), cat('transport-taxi', 'transport')]

let n = 0
const tx = (p: Partial<Transaction>): Transaction => ({
  id: `t${n++}`, kind: 'expense', amount_minor: 0, currency: 'MYR', account_id: 'cash',
  occurred_on: '2026-12-10', fx_to_myr: 1, source: 'manual', ...p,
})

describe('accountBalanceMinor', () => {
  it('subtracts expenses and adds income', () => {
    const txns = [tx({ amount_minor: 1250 }), tx({ kind: 'income', amount_minor: 3000 })]
    expect(accountBalanceMinor(cash, txns)).toBe(10000 - 1250 + 3000)
  })
  it('ignores other accounts', () => {
    expect(accountBalanceMinor(tng, [tx({ amount_minor: 1250 })])).toBe(5000)
  })
  it('moves money on transfer: one side down, the other up', () => {
    const t = tx({ kind: 'transfer', amount_minor: 2000, account_id: 'cash', to_account_id: 'tng' })
    expect(accountBalanceMinor(cash, [t])).toBe(8000)
    expect(accountBalanceMinor(tng, [t])).toBe(7000)
  })
  it('uses to_amount_minor for a cross-currency transfer', () => {
    const t = tx({ kind: 'transfer', amount_minor: 6500, account_id: 'cash', to_account_id: 'alipay', to_amount_minor: 10000 })
    expect(accountBalanceMinor(cash, [t])).toBe(3500)
    expect(accountBalanceMinor(alipay, [t])).toBe(110000)
  })
})

describe('majorCategoryId', () => {
  it('maps a 小类 to its 大类 and keeps a 大类', () => {
    expect(majorCategoryId('food-meal', categories)).toBe('food')
    expect(majorCategoryId('food', categories)).toBe('food')
  })
})

describe('budgetProgress', () => {
  const budgets: Budget[] = [
    { id: 'b1', category_id: 'food', month_limit_minor: 10000 },
    { id: 'b0', category_id: null, month_limit_minor: 100000 },
  ]
  const progress = (txns: Transaction[], id: string | null = 'food') =>
    budgetProgress(id, '2026-12', txns, budgets, categories)

  it('sums 小类 spending under its 大类, using each txn own fx', () => {
    const txns = [
      tx({ amount_minor: 1000, category_id: 'food-meal' }),
      tx({ amount_minor: 1000, currency: 'CNY', account_id: 'alipay', fx_to_myr: 0.6, category_id: 'food-drink' }),
      tx({ amount_minor: 500, category_id: 'transport-taxi' }),
    ]
    const p = progress(txns)
    expect(p.spentMyr).toBe(1600)
    expect(p.limitMyr).toBe(10000)
    expect(p.remainingMyr).toBe(8400)
  })
  it('ignores other months, income and transfers', () => {
    const txns = [
      tx({ amount_minor: 1000, category_id: 'food-meal', occurred_on: '2026-11-30' }),
      tx({ kind: 'income', amount_minor: 1000, category_id: 'food-meal' }),
      tx({ kind: 'transfer', amount_minor: 1000, to_account_id: 'tng' }),
    ]
    expect(progress(txns).spentMyr).toBe(0)
  })
  it('79% → ok, 80% → warn, 100% → warn, 101% → over', () => {
    expect(progress([tx({ amount_minor: 7900, category_id: 'food' })]).level).toBe('ok')
    expect(progress([tx({ amount_minor: 8000, category_id: 'food' })]).level).toBe('warn')
    expect(progress([tx({ amount_minor: 10000, category_id: 'food' })]).level).toBe('warn')
    expect(progress([tx({ amount_minor: 10100, category_id: 'food' })]).level).toBe('over')
  })
  it('total budget (null) counts every expense', () => {
    const txns = [tx({ amount_minor: 1000, category_id: 'food-meal' }), tx({ amount_minor: 500, category_id: 'transport-taxi' })]
    const p = progress(txns, null)
    expect(p.spentMyr).toBe(1500)
    expect(p.limitMyr).toBe(100000)
  })
  it('without a budget the limit is 0 and level stays ok', () => {
    const p = progress([tx({ amount_minor: 500, category_id: 'transport-taxi' })], 'transport')
    expect(p.limitMyr).toBe(0)
    expect(p.level).toBe('ok')
  })
})

describe('assetSummary', () => {
  it('gives separate RM and ¥ totals plus everything in RM at today’s rate', () => {
    const s = assetSummary([cash, tng, alipay], [], 0.65)
    expect(s.myrTotal).toBe(15000)
    expect(s.cnyTotal).toBe(100000)
    expect(s.allInMyr).toBe(15000 + 65000)
  })
})

describe('goalProgress', () => {
  const goal: SavingsGoal = { id: 'g', name: '旅行', target_minor: 100000, account_id: null, due_on: null }
  it('sums deposits when no account is linked', () => {
    const deposits: GoalDeposit[] = [
      { id: 'd1', goal_id: 'g', amount_minor: 20000, occurred_on: '2026-12-01' },
      { id: 'd2', goal_id: 'other', amount_minor: 99999, occurred_on: '2026-12-01' },
    ]
    expect(goalProgress(goal, deposits, [], [], 0.65)).toEqual({ savedMyr: 20000, leftMyr: 80000 })
  })
  it('uses the linked account balance (converted to RM)', () => {
    const g = { ...goal, account_id: 'alipay' }
    expect(goalProgress(g, [], [alipay], [], 0.65)).toEqual({ savedMyr: 65000, leftMyr: 35000 })
  })
  it('never reports a negative amount left', () => {
    const g = { ...goal, target_minor: 1000, account_id: 'cash' }
    expect(goalProgress(g, [], [cash], [], 1).leftMyr).toBe(0)
  })
})

describe('dailyTotals', () => {
  it('gives expense and income per day, transfers excluded', () => {
    const txns = [
      tx({ amount_minor: 1000, occurred_on: '2026-12-01' }),
      tx({ amount_minor: 1000, currency: 'CNY', fx_to_myr: 0.5, occurred_on: '2026-12-01' }),
      tx({ kind: 'income', amount_minor: 5000, occurred_on: '2026-12-02' }),
      tx({ kind: 'transfer', amount_minor: 9999, to_account_id: 'tng', occurred_on: '2026-12-02' }),
      tx({ amount_minor: 7777, occurred_on: '2026-11-30' }),
    ]
    const d = dailyTotals(txns, '2026-12')
    expect(d['2026-12-01']).toEqual({ expenseMyr: 1500, incomeMyr: 0 })
    expect(d['2026-12-02']).toEqual({ expenseMyr: 0, incomeMyr: 5000 })
    expect(d['2026-11-30']).toBeUndefined()
  })
})

describe('heatLevel', () => {
  it('没花钱 = 0', () => {
    expect(heatLevel(0, 5000)).toBe(0)
    expect(heatLevel(100, 0)).toBe(0)
  })
  it('花得越多越深，最多那天 = 4', () => {
    expect(heatLevel(1, 10000)).toBe(1)
    expect(heatLevel(4000, 10000)).toBe(2)
    expect(heatLevel(7000, 10000)).toBe(3)
    expect(heatLevel(10000, 10000)).toBe(4)
  })
})

describe('全部折合 can leave accounts out', () => {
  it('skips accounts with in_total = false, keeps ones without the field', () => {
    const cash = { ...acc('cash', 'MYR', 5000), in_total: false }
    const bank = acc('bank', 'MYR', 10000)
    const alipay = { ...acc('ali', 'CNY', 2000), in_total: false }
    const s = assetSummary([cash, bank, alipay], [], 0.6)
    expect(s.myrTotal).toBe(10000)
    expect(s.cnyTotal).toBe(0)
    expect(s.allInMyr).toBe(10000)
  })
})

describe('assets vs liabilities', () => {
  it('positive balances are assets, negative ones are liabilities (in MYR)', () => {
    const bank = acc('bank', 'MYR', 10000)
    const card = acc('card', 'MYR', -3000)
    const ali = acc('ali', 'CNY', 1000)
    const s = assetSummary([bank, card, ali], [], 0.6)
    expect(s.assetsMyr).toBe(10600)
    expect(s.liabilitiesMyr).toBe(3000)
    expect(s.allInMyr).toBe(7600)
  })
})
