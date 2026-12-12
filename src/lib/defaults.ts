import type { Account, Category, CategoryKind } from './types'

/** Category colour keys. Real colours live in tokens.css (light + dark). */
export const PALETTE = ['peach', 'blue', 'mint', 'pink', 'lilac', 'butter', 'teal', 'stone', 'coral', 'orange', 'grape', 'sage'] as const
export type PaletteKey = (typeof PALETTE)[number]

export const PALETTE_LABEL: Record<PaletteKey, string> = {
  peach: '蜜桃', blue: '天蓝', mint: '薄荷', pink: '樱粉', lilac: '淡紫', butter: '奶黄', teal: '湖绿', stone: '暖灰',
  coral: '珊瑚', orange: '橘子', grape: '葡萄', sage: '抹茶',
}

export interface DefaultCategory {
  name: string
  color: PaletteKey
  subs: string[]
}

export const DEFAULT_EXPENSE: DefaultCategory[] = [
  { name: '餐饮', color: 'peach', subs: ['正餐', '饮料', '小食', '夜宵', '买菜'] },
  { name: '交通', color: 'blue', subs: ['打车', '公交地铁', '油费', '收费站', '停车'] },
  { name: '医疗', color: 'mint', subs: ['看病', '药品', '保健品'] },
  { name: '购物', color: 'pink', subs: ['衣服', '鞋包', '护肤', '数码'] },
  { name: '娱乐', color: 'lilac', subs: ['电影', '游戏', '出游'] },
  { name: '学习', color: 'butter', subs: ['课本', '文具', '课程'] },
  { name: '日用', color: 'teal', subs: ['日用品', '洗护', '话费'] },
  { name: '订阅', color: 'stone', subs: ['音乐', '视频', '云存储'] },
]

export const DEFAULT_INCOME: DefaultCategory[] = [
  { name: '零用钱', color: 'mint', subs: ['家里给', '其他'] },
  { name: '兼职', color: 'blue', subs: ['工资', '小费'] },
  { name: '奖学金', color: 'butter', subs: ['奖学金', '比赛奖金'] },
  { name: '红包', color: 'pink', subs: ['生日', '节日'] },
  { name: '退款', color: 'stone', subs: ['网购退款', '其他'] },
  { name: '其他收入', color: 'lilac', subs: ['卖二手', '其他'] },
]

export const DEFAULT_ACCOUNTS: Omit<Account, 'id'>[] = [
  { name: '现金', currency: 'MYR', group: 'cash', opening_minor: 0, sort: 0, archived: false },
  { name: "Touch 'n Go", currency: 'MYR', group: 'ewallet_bank', opening_minor: 0, sort: 1, archived: false },
  { name: '银行卡', currency: 'MYR', group: 'ewallet_bank', opening_minor: 0, sort: 2, archived: false },
  { name: '支付宝', currency: 'CNY', group: 'cny', opening_minor: 0, sort: 3, archived: false },
  { name: '微信支付', currency: 'CNY', group: 'cny', opening_minor: 0, sort: 4, archived: false },
]

export const GROUP_LABEL = { cash: '现金', ewallet_bank: '电子钱包 · 银行卡', cny: '人民币', other: '借款 · 其他' } as const

/** 账户在账户页的分组名：自己取的名字优先，没有就用默认的。 */
export function groupNameOf(a: Pick<Account, 'group' | 'group_name'>): string {
  return a.group_name?.trim() || GROUP_LABEL[a.group]
}

/** Accounts split into their groups, groups in the order of their first account. */
export function groupAccounts<T extends Pick<Account, 'group' | 'group_name' | 'sort'>>(accounts: T[]): { name: string; list: T[] }[] {
  const out = new Map<string, T[]>()
  for (const a of [...accounts].sort((x, y) => x.sort - y.sort)) {
    const n = groupNameOf(a)
    const list = out.get(n)
    if (list) list.push(a)
    else out.set(n, [a])
  }
  return [...out.entries()].map(([name, list]) => ({ name, list }))
}

export function buildDefaultCategories(newId: () => string): Category[] {
  const out: Category[] = []
  const add = (kind: CategoryKind, list: DefaultCategory[]) =>
    list.forEach((c, i) => {
      const id = newId()
      out.push({ id, kind, parent_id: null, name: c.name, icon: c.name[0], color: c.color, sort: i, last_account_id: null })
      c.subs.forEach((s, j) =>
        out.push({ id: newId(), kind, parent_id: id, name: s, icon: s[0], color: c.color, sort: j, last_account_id: null }),
      )
    })
  add('expense', DEFAULT_EXPENSE)
  add('income', DEFAULT_INCOME)
  return out
}

export function buildDefaultAccounts(newId: () => string): Account[] {
  return DEFAULT_ACCOUNTS.map((a) => ({ ...a, id: newId() }))
}
