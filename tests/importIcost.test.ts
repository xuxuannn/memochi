import { buildImport, danglingRefs, defaultMapping, parseIcostSheet, rebaseMapping } from '../src/lib/importIcost'
import { seededSnapshot } from '../src/data/localBackend'
import { accountBalanceMinor } from '../src/lib/ledger'

// Made-up rows in the shape of an iCost export (not real data).
const H = ['日期', '类型', '金额', '一级分类', '二级分类', '账户1', '账户2', '备注', '货币', '标签', '账本']
const SHEET: unknown[][] = [
  H,
  ['2026/06/28 12:00:00', '支出', -12.5, '下肚', '正餐', 'TNG eWallet', null, '午餐', 'MYR', null, 'Meee'],
  ['2026/06/28 15:00:00', '支出', -3.2, '下肚', '饮料', 'TNG eWallet', null, null, 'MYR', null, 'Meee'],
  ['2026/06/29 08:00:00', '支出', -2, '交通出行', '收费站', 'TNG eWallet', null, null, 'MYR', null, 'Meee'],
  ['2026/06/29 09:00:00', '支出', -18, '开心快乐', '游戏', '微信钱包', null, '战令', 'CNY', null, 'Meee'],
  ['2026/06/30 10:00:00', '支出', -40, '恋爱', '吃饭', 'Maybank', null, null, 'MYR', null, 'Meee'],
  ['2026/07/01 01:00:00', '转账', 200, '转账', null, 'Maybank', 'TNG eWallet', null, 'MYR', null, 'Meee'],
  ['2026/07/02 21:00:00', '收入', 1000, '家庭生活费', null, 'Maybank', null, null, 'MYR', null, 'Meee'],
  ['2026/07/03 19:00:00', '退款入账', 30, '日常购物', '其他购物', 'TNG eWallet', null, null, 'MYR', null, 'Meee'],
  ['2026/07/04 03:00:00', '借入', 200, '转账', null, '姐姐', 'TNG eWallet', null, 'MYR', null, 'Meee'],
  ['2026/07/05 12:00:00', '还款', 200, '转账', null, 'TNG eWallet', '姐姐', null, 'MYR', null, 'Meee'],
  ['2026/07/06 12:00:00', '支出', -6, '下肚', '正餐', 'TNG eWallet', null, null, 'MYR', null, 'Meee'],
  ['2026/07/06 12:00:00', '支出', -6, '下肚', '正餐', 'TNG eWallet', null, null, 'MYR', null, 'Meee'],
  ['2026/07/07 12:00:00', '支出', 'abc', '下肚', '正餐', 'TNG eWallet', null, null, 'MYR', null, 'Meee'],
]

let n = 0
const id = () => `id${++n}`
const fx = (cur: string) => (cur === 'CNY' ? 0.6 : 1)

function run(existingTxns: { import_ref?: string | null }[] = []) {
  const s = seededSnapshot()
  const { rows, errors } = parseIcostSheet(SHEET)
  const mapping = defaultMapping(rows, s.accounts, s.categories)
  const plan = buildImport(rows, { accounts: s.accounts, categories: s.categories, transactions: existingTxns }, mapping, fx, id)
  return { s, rows, errors, mapping, plan }
}

it('reads rows, turns amounts into 分, and reports bad rows instead of guessing', () => {
  const { rows, errors } = run()
  expect(rows).toHaveLength(12)
  expect(rows[0]).toMatchObject({ date: '2026-06-28', amount_minor: 1250, type: '支出' })
  expect(errors).toEqual(['第 14 行：金额看不懂'])
})

it('rejects a file that is not an iCost export', () => {
  expect(parseIcostSheet([['Date', 'Amount']]).errors[0]).toContain('不像 iCost')
})

it('maps accounts: aliases to existing ones, new banks and people created', () => {
  const { s, mapping } = run()
  const tng = s.accounts.find((a) => a.name === "Touch 'n Go")!
  const wx = s.accounts.find((a) => a.name === '微信支付')!
  expect(mapping.accounts['TNG eWallet']).toEqual({ to: tng.id })
  expect(mapping.accounts['微信钱包']).toEqual({ to: wx.id })
  expect(mapping.accounts['Maybank']).toEqual({ create: { name: 'Maybank', currency: 'MYR', group: 'ewallet_bank' } })
  expect(mapping.accounts['姐姐']).toEqual({ create: { name: '姐姐', currency: 'MYR', group: 'other' } })
})

it('maps categories: known ones to Memochi 大类, the rest kept under their own name', () => {
  const { s, mapping } = run()
  const major = (name: string, kind = 'expense') => s.categories.find((c) => c.name === name && !c.parent_id && c.kind === kind)!.id
  expect(mapping.categories['expense|下肚']).toEqual({ to: major('餐饮') })
  expect(mapping.categories['expense|交通出行']).toEqual({ to: major('交通') })
  expect(mapping.categories['expense|恋爱']).toEqual({ create: '恋爱' })
  expect(mapping.categories['income|家庭生活费']).toEqual({ create: '家庭生活费' })
  expect(mapping.categories['income|退款']).toEqual({ to: major('退款', 'income') })
})

it('builds expenses, income, refunds and transfers (借入 / 还款 are transfers with the person)', () => {
  const { s, plan } = run()
  expect(plan.counts).toEqual({ expense: 7, income: 2, transfer: 3 })
  const cats = [...s.categories, ...plan.categories]
  const name = (cid: string | null | undefined) => cats.find((c) => c.id === cid)?.name
  const lunch = plan.transactions[0]
  expect(name(lunch.category_id)).toBe('正餐')
  expect(lunch).toMatchObject({ kind: 'expense', amount_minor: 1250, currency: 'MYR', occurred_on: '2026-06-28', source: 'import', note: '午餐' })
  expect(name(plan.transactions[3].category_id)).toBe('游戏') // new 小类 under 娱乐
  expect(plan.transactions[3]).toMatchObject({ currency: 'CNY', fx_to_myr: 0.6 })
  const refund = plan.transactions[7]
  expect(refund).toMatchObject({ kind: 'income', note: '原：日常购物/其他购物' })
  expect(name(refund.category_id)).toBe('退款')
  // the sister lent 200 and was paid back: her account ends at 0
  const sister = plan.accounts.find((a) => a.name === '姐姐')!
  expect(accountBalanceMinor(sister, plan.transactions)).toBe(0)
  const tng = s.accounts.find((a) => a.name === "Touch 'n Go")!
  expect(accountBalanceMinor(tng, plan.transactions)).toBe(-1250 - 320 - 200 + 20000 + 3000 + 20000 - 20000 - 600 - 600)
})

it('importing the same file twice adds nothing the second time (identical rows both kept the first time)', () => {
  const first = run()
  expect(first.plan.transactions.filter((t) => t.occurred_on === '2026-07-06')).toHaveLength(2)
  const again = run(first.plan.transactions)
  expect(again.plan.transactions).toHaveLength(0)
  expect(again.plan.skipped).toBe(12)
})

describe('stale screen', () => {
  it('re-points choices at same-named accounts in fresh data, so nothing dangles', () => {
    const shown = seededSnapshot()
    const { rows } = parseIcostSheet(SHEET)
    const m = defaultMapping(rows, shown.accounts, shown.categories)
    // the same defaults, created again with new ids (e.g. after a cleanup in another tab)
    const fresh = { ...shown, accounts: shown.accounts.map((a) => ({ ...a, id: 'new-' + a.id })), transactions: [] }
    const plan = buildImport(rows, fresh, rebaseMapping(m, shown, fresh), fx, id)
    expect(danglingRefs(plan, fresh)).toEqual([])
    expect(plan.accounts.map((a) => a.name)).not.toContain('Touch \'n Go')
  })
})
