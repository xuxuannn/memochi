// 导入旧账：iCost 导出的 Excel（收支账单）。
// Columns used: 日期 类型 金额 一级分类 二级分类 账户1 账户2 备注 货币. Everything else is ignored.
import type { Account, AccountGroup, Category, CategoryKind, Currency, Transaction, TxnKind } from './types'
import { PALETTE } from './defaults'

export interface IcostRow {
  line: number
  /** 'YYYY-MM-DD HH:MM:SS' as written in the file */
  at: string
  date: string
  type: string
  /** always positive, in 分 */
  amount_minor: number
  cat1: string | null
  cat2: string | null
  acc1: string | null
  acc2: string | null
  note: string | null
  currency: Currency
}

const COLS = { at: '日期', type: '类型', amount: '金额', cat1: '一级分类', cat2: '二级分类', acc1: '账户1', acc2: '账户2', note: '备注', currency: '货币' } as const

const pad = (n: number) => String(n).padStart(2, '0')
const text = (v: unknown) => (v === null || v === undefined || String(v).trim() === '' ? null : String(v).trim())

function toAt(v: unknown): string | null {
  if (v instanceof Date && !Number.isNaN(v.getTime())) {
    // Excel dates carry no time zone: read the wall-clock parts as written
    return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())} ${pad(v.getUTCHours())}:${pad(v.getUTCMinutes())}:${pad(v.getUTCSeconds())}`
  }
  const m = /^(\d{4})[/-](\d{1,2})[/-](\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(String(v ?? '').trim())
  if (!m) return null
  return `${m[1]}-${pad(+m[2])}-${pad(+m[3])} ${pad(+(m[4] ?? 0))}:${m[5] ?? '00'}:${m[6] ?? '00'}`
}

/** Turns the sheet (first row = headers) into checked rows. Bad rows are reported, not guessed. */
export function parseIcostSheet(sheet: unknown[][]): { rows: IcostRow[]; errors: string[] } {
  const header = (sheet[0] ?? []).map((h) => String(h ?? '').trim())
  const idx = Object.fromEntries(Object.entries(COLS).map(([k, name]) => [k, header.indexOf(name)])) as Record<keyof typeof COLS, number>
  const missing = (['at', 'type', 'amount', 'cat1', 'acc1'] as const).filter((k) => idx[k] < 0).map((k) => COLS[k])
  if (missing.length) return { rows: [], errors: [`这不像 iCost 的导出文件：缺少「${missing.join('」「')}」这几列`] }

  const rows: IcostRow[] = []
  const errors: string[] = []
  sheet.slice(1).forEach((r, i) => {
    const line = i + 2
    if (!r || r.every((c) => text(c) === null)) return
    const get = (k: keyof typeof COLS) => (idx[k] >= 0 ? r[idx[k]] : null)
    const at = toAt(get('at'))
    const amount = typeof get('amount') === 'number' ? (get('amount') as number) : Number(String(get('amount') ?? '').replace(/,/g, ''))
    const cur = (text(get('currency')) ?? 'MYR').toUpperCase()
    const type = text(get('type')) ?? ''
    if (!at) return errors.push(`第 ${line} 行：日期看不懂`)
    if (!Number.isFinite(amount) || amount === 0) return errors.push(`第 ${line} 行：金额看不懂`)
    if (cur !== 'MYR' && cur !== 'CNY') return errors.push(`第 ${line} 行：货币 ${cur} 不支持（只支持 MYR / CNY）`)
    if (!KIND_OF[type]) return errors.push(`第 ${line} 行：类型「${type}」不认识`)
    if (!text(get('acc1'))) return errors.push(`第 ${line} 行：没有账户`)
    rows.push({
      line, at, date: at.slice(0, 10), type, amount_minor: Math.round(Math.abs(amount) * 100),
      cat1: text(get('cat1')), cat2: text(get('cat2')), acc1: text(get('acc1')), acc2: text(get('acc2')), note: text(get('note')),
      currency: cur as Currency,
    })
  })
  return { rows, errors }
}

/** iCost 类型 → Memochi kind. 借入 / 还款 move money between you and a person, so they are transfers. */
const KIND_OF: Record<string, { kind: TxnKind; refund?: boolean }> = {
  支出: { kind: 'expense' },
  收入: { kind: 'income' },
  退款入账: { kind: 'income', refund: true },
  转账: { kind: 'transfer' },
  借入: { kind: 'transfer' },
  还款: { kind: 'transfer' },
  借出: { kind: 'transfer' },
  收款: { kind: 'transfer' },
}

// ── mapping ────────────────────────────────────────────────────────

export type AccountTarget = { to: string } | { create: { name: string; currency: Currency; group: AccountGroup } }
export type CategoryTarget = { to: string } | { create: string }
export interface ImportMapping {
  accounts: Record<string, AccountTarget>
  /** key: `${kind}|${一级分类}` */
  categories: Record<string, CategoryTarget>
}

const norm = (s: string) => s.toLowerCase().replace(/[\s'’.\-_]/g, '')
const ACCOUNT_ALIAS: Record<string, string[]> = {
  "Touch 'n Go": ['tngewallet', 'tng', 'touchngo', 'touchngoewallet'],
  现金: ['cash', '现金'],
  微信支付: ['微信钱包', '微信', 'wechat', 'wechatpay'],
  支付宝: ['alipay', '支付宝'],
}
const BANKISH = /bank|maybank|cimb|rhb|hong ?leong|ambank|bsn|uob|ocbc|hsbc|affin|alliance|gxbank|boost|grab|shopee|银行/i

const CATEGORY_ALIAS: Record<CategoryKind, Record<string, string>> = {
  expense: { 下肚: '餐饮', 吃喝: '餐饮', 餐饮: '餐饮', 交通出行: '交通', 交通: '交通', 医疗: '医疗', 日常购物: '购物', 购物: '购物', 开心快乐: '娱乐', 娱乐: '娱乐', 学习: '学习', 个人日用品: '日用', 日用: '日用' },
  income: { 红包: '红包', '红包/礼物': '红包', '退款/返现': '退款', 退款: '退款', 其他收入: '其他收入', 兼职: '兼职', 奖学金: '奖学金', 零用钱: '零用钱' },
}
const SUB_ALIAS: Record<string, string> = {
  零食: '小食', 甜品: '小食', 食品采购: '买菜', 食材采购: '买菜', 公共交通: '公交地铁', 加油站: '油费', 停车费: '停车',
  '诊所/医院': '看病', 服饰: '衣服', 鞋子: '鞋包', 数码产品: '数码', 护肤用品: '护肤', 会员订阅: '订阅',
}

/** Category used for 退款入账 rows. */
const REFUND_KEY = 'income|退款'

export function categoryKey(r: IcostRow): string | null {
  const k = KIND_OF[r.type]
  if (!k || k.kind === 'transfer') return null
  if (k.refund) return REFUND_KEY
  return `${k.kind}|${r.cat1 ?? '其他'}`
}

/** A first guess: same name or a known alias → that account / 大类; otherwise create it with the iCost name. */
export function defaultMapping(rows: IcostRow[], accounts: Account[], categories: Category[]): ImportMapping {
  const accounts_: ImportMapping['accounts'] = {}
  const names = new Set(rows.flatMap((r) => [r.acc1, r.acc2]).filter(Boolean) as string[])
  for (const n of names) {
    const exact = accounts.find((a) => norm(a.name) === norm(n))
    const aliasName = Object.entries(ACCOUNT_ALIAS).find(([, list]) => list.includes(norm(n)))?.[0]
    const alias = aliasName ? accounts.find((a) => a.name === aliasName) : undefined
    const hit = exact ?? alias
    if (hit) { accounts_[n] = { to: hit.id }; continue }
    const used = rows.filter((r) => r.acc1 === n || r.acc2 === n)
    const cny = used.filter((r) => r.currency === 'CNY').length > used.length / 2
    const group: AccountGroup = cny ? 'cny' : BANKISH.test(n) ? 'ewallet_bank' : 'other'
    accounts_[n] = { create: { name: n, currency: cny ? 'CNY' : 'MYR', group } }
  }

  const cats: ImportMapping['categories'] = {}
  for (const key of new Set(rows.map(categoryKey).filter(Boolean) as string[])) {
    const [kind, name] = key.split('|') as [CategoryKind, string]
    const majors = categories.filter((c) => c.kind === kind && !c.parent_id)
    const want = CATEGORY_ALIAS[kind][name] ?? name
    const hit = majors.find((c) => c.name === name) ?? majors.find((c) => c.name === want)
    cats[key] = hit ? { to: hit.id } : { create: name }
  }
  return { accounts: accounts_, categories: cats }
}

// ── building the records ───────────────────────────────────────────

function fnv(s: string, seed: number): string {
  let h = seed >>> 0
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h.toString(36)
}

/** Same row → same ref, so importing the same file twice skips what is already there. */
export function importRefs(rows: IcostRow[]): string[] {
  const seen = new Map<string, number>()
  return rows.map((r) => {
    const body = [r.at, r.type, r.amount_minor, r.cat1, r.cat2, r.acc1, r.acc2, r.note, r.currency].join('|')
    const n = (seen.get(body) ?? 0) + 1
    seen.set(body, n)
    return `icost:${fnv(body, 2166136261)}${fnv(body, 0x9747b28c)}#${n}`
  })
}

export interface ImportPlan {
  accounts: Account[]
  categories: Category[]
  /** categories that already existed but now remember an account */
  touchedCategories: Category[]
  transactions: Transaction[]
  skipped: number
  counts: Record<TxnKind, number>
}

export function buildImport(
  rows: IcostRow[],
  existing: { accounts: Account[]; categories: Category[]; transactions: Pick<Transaction, 'import_ref'>[] },
  mapping: ImportMapping,
  fx: (cur: Currency, date: string) => number,
  newId: () => string,
): ImportPlan {
  const newAccounts: Account[] = []
  const accId = new Map<string, string>()
  let sort = Math.max(-1, ...existing.accounts.map((a) => a.sort)) + 1
  const createdByName = new Map<string, Account>()
  for (const [old, t] of Object.entries(mapping.accounts)) {
    if ('to' in t) { accId.set(old, t.to); continue }
    const same = existing.accounts.find((a) => a.name === t.create.name) ?? createdByName.get(t.create.name)
    if (same) { accId.set(old, same.id); continue }
    const a: Account = { id: newId(), name: t.create.name, currency: t.create.currency, group: t.create.group, opening_minor: 0, sort: sort++, archived: false }
    newAccounts.push(a)
    createdByName.set(a.name, a)
    accId.set(old, a.id)
  }
  const allAccounts = [...existing.accounts, ...newAccounts]

  const newCats: Category[] = []
  const allCats = () => [...existing.categories, ...newCats]
  const majorOf = new Map<string, string>()
  let color = existing.categories.filter((c) => !c.parent_id).length
  for (const [key, t] of Object.entries(mapping.categories)) {
    const kind = key.split('|')[0] as CategoryKind
    if ('to' in t) { majorOf.set(key, t.to); continue }
    const same = allCats().find((c) => c.kind === kind && !c.parent_id && c.name === t.create)
    if (same) { majorOf.set(key, same.id); continue }
    const sortN = allCats().filter((c) => c.kind === kind && !c.parent_id).length
    const c: Category = { id: newId(), kind, parent_id: null, name: t.create, icon: t.create[0], color: PALETTE[color++ % PALETTE.length], sort: sortN, last_account_id: null }
    newCats.push(c)
    majorOf.set(key, c.id)
  }

  /** 小类 under a 大类: same name, a known alias, or a new one. No 二级分类 → the 大类 itself. */
  function subId(majorId: string, name: string | null): string {
    if (!name) return majorId
    const subs = allCats().filter((c) => c.parent_id === majorId)
    const hit = subs.find((s) => s.name === name) ?? subs.find((s) => s.name === SUB_ALIAS[name])
    if (hit) return hit.id
    const major = allCats().find((c) => c.id === majorId)!
    const c: Category = { id: newId(), kind: major.kind, parent_id: majorId, name, icon: name[0], color: major.color, sort: subs.length, last_account_id: null }
    newCats.push(c)
    return c.id
  }

  const refs = importRefs(rows)
  const done = new Set(existing.transactions.map((t) => t.import_ref).filter(Boolean))
  const txns: Transaction[] = []
  const counts: Record<TxnKind, number> = { expense: 0, income: 0, transfer: 0 }
  const lastAcc = new Map<string, { at: string; acc: string }>()
  let skipped = 0

  rows.forEach((r, i) => {
    if (done.has(refs[i])) { skipped++; return }
    const k = KIND_OF[r.type]
    const from = accId.get(r.acc1!)!
    const base = {
      id: newId(), amount_minor: r.amount_minor, currency: r.currency, occurred_on: r.date,
      fx_to_myr: fx(r.currency, r.date), source: 'import' as const, import_ref: refs[i], created_at: r.at.replace(' ', 'T') + '+08:00',
    }
    if (k.kind === 'transfer') {
      const to = r.acc2 ? accId.get(r.acc2) : undefined
      if (!to || to === from) { skipped++; return }
      const toAcc = allAccounts.find((a) => a.id === to)!
      const toAmount = toAcc.currency === r.currency ? r.amount_minor
        : Math.round((r.amount_minor * fx(r.currency, r.date)) / fx(toAcc.currency, r.date))
      txns.push({ ...base, kind: 'transfer', account_id: from, to_account_id: to, to_amount_minor: toAmount, category_id: null, note: r.note ?? (r.type === '转账' ? null : r.type) })
    } else {
      const key = categoryKey(r)!
      const major = majorOf.get(key)!
      const cat = k.refund ? major : subId(major, r.cat2)
      const note = k.refund ? [`原：${[r.cat1, r.cat2].filter(Boolean).join("/")}`, r.note].filter(Boolean).join(' · ') : r.note
      txns.push({ ...base, kind: k.kind, account_id: from, to_account_id: null, to_amount_minor: null, category_id: cat, note })
      const prev = lastAcc.get(major)
      if (!prev || r.at > prev.at) lastAcc.set(major, { at: r.at, acc: from })
    }
    counts[k.kind]++
  })

  // remember the last-used account on each 大类, like normal entry does
  const touched: Category[] = []
  for (const [major, { acc }] of lastAcc) {
    const created = newCats.find((c) => c.id === major)
    if (created) { created.last_account_id = acc; continue }
    const ex = existing.categories.find((c) => c.id === major)
    if (ex && !ex.last_account_id) touched.push({ ...ex, last_account_id: acc })
  }

  return { accounts: newAccounts, categories: newCats, touchedCategories: touched, transactions: txns, skipped, counts }
}

/**
 * The mapping holds ids picked from the data on screen. Before writing, re-point each
 * choice at the account / category of the same name in freshly loaded data, so a stale
 * screen (data changed in another tab, or cleaned up) cannot write broken links.
 */
export function rebaseMapping(m: ImportMapping, shown: { accounts: Account[]; categories: Category[] }, fresh: { accounts: Account[]; categories: Category[] }): ImportMapping {
  const accounts: Record<string, AccountTarget> = {}
  for (const [k, t] of Object.entries(m.accounts)) {
    if (!('to' in t) || fresh.accounts.some((a) => a.id === t.to)) { accounts[k] = t; continue }
    const was = shown.accounts.find((a) => a.id === t.to)
    const now = was && fresh.accounts.find((a) => a.name === was.name && a.currency === was.currency && !a.archived)
    accounts[k] = now ? { to: now.id } : { create: { name: was?.name ?? k, currency: was?.currency ?? 'MYR', group: was?.group ?? 'other' } }
  }
  const categories: Record<string, CategoryTarget> = {}
  for (const [k, t] of Object.entries(m.categories)) {
    if (!('to' in t) || fresh.categories.some((c) => c.id === t.to)) { categories[k] = t; continue }
    const was = shown.categories.find((c) => c.id === t.to)
    const now = was && fresh.categories.find((c) => !c.parent_id && c.kind === was.kind && c.name === was.name)
    categories[k] = now ? { to: now.id } : { create: was?.name ?? k.split('|')[1] }
  }
  return { accounts, categories }
}

/** Ids a plan points at that would not exist after writing it (should be none). */
export function danglingRefs(plan: ImportPlan, fresh: { accounts: Account[]; categories: Category[] }): string[] {
  const acc = new Set([...fresh.accounts, ...plan.accounts].map((a) => a.id))
  const cat = new Set([...fresh.categories, ...plan.categories].map((c) => c.id))
  const bad = new Set<string>()
  for (const c of [...plan.categories, ...plan.touchedCategories]) {
    if (c.last_account_id && !acc.has(c.last_account_id)) bad.add(c.last_account_id)
    if (c.parent_id && !cat.has(c.parent_id)) bad.add(c.parent_id)
  }
  for (const t of plan.transactions) {
    for (const id of [t.account_id, t.to_account_id]) if (id && !acc.has(id)) bad.add(id)
    if (t.category_id && !cat.has(t.category_id)) bad.add(t.category_id)
  }
  return [...bad]
}
