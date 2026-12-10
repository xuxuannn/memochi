import { describe, it, expect } from 'vitest'
import { transactionsToCsv } from '../src/lib/exportData'
import type { Account, Category, Transaction } from '../src/lib/types'

const accounts: Account[] = [
  { id: 'tng', name: "Touch 'n Go", currency: 'MYR', group: 'ewallet_bank', opening_minor: 0, sort: 0, archived: false },
  { id: 'ali', name: '支付宝', currency: 'CNY', group: 'cny', opening_minor: 0, sort: 1, archived: false },
]
const categories: Category[] = [
  { id: 'food', kind: 'expense', parent_id: null, name: '餐饮', icon: '餐', color: 'peach', sort: 0, last_account_id: null },
  { id: 'meal', kind: 'expense', parent_id: 'food', name: '正餐', icon: '正', color: 'peach', sort: 0, last_account_id: null },
]
const txns: Transaction[] = [
  { id: '1', kind: 'expense', amount_minor: 1250, currency: 'MYR', account_id: 'tng', category_id: 'meal', occurred_on: '2026-12-10', note: '午餐, 和同学', fx_to_myr: 1, source: 'manual' },
  { id: '2', kind: 'expense', amount_minor: 5000, currency: 'CNY', account_id: 'ali', category_id: 'food', occurred_on: '2026-12-09', fx_to_myr: 0.62, source: 'ai' },
]

describe('transactionsToCsv', () => {
  const csv = transactionsToCsv(txns, categories, accounts)
  const lines = csv.replace('﻿', '').split('\r\n')
  it('has a header and one line per transaction, oldest first', () => {
    expect(lines).toHaveLength(3)
    expect(lines[1].startsWith('2026-12-09')).toBe(true)
  })
  it('splits 大类 and 小类, quotes commas, converts to RM', () => {
    expect(lines[2]).toBe('2026-12-10,支出,12.50,MYR,Touch \'n Go,,,餐饮,正餐,"午餐, 和同学",1,12.50,手动')
    expect(lines[1]).toBe('2026-12-09,支出,50,CNY,支付宝,,,餐饮,,,0.62,31,AI')
  })
})
