import { useState } from 'react'
import { CatGlyph } from './CatGlyph'
import type { Account, Category, Transaction } from '../lib/types'
import { weekdayZh } from '../lib/dates'
import { formatMoney, toMyrMinor } from '../lib/money'

/** 按日期把记录分组：新的日期在前，同一天里新记的在前。 */
export function groupByDay(txns: Transaction[]): [string, Transaction[]][] {
  const sorted = [...txns].sort((a, b) => (b.occurred_on + (b.created_at ?? '')).localeCompare(a.occurred_on + (a.created_at ?? '')))
  const map = new Map<string, Transaction[]>()
  for (const t of sorted) {
    const list = map.get(t.occurred_on)
    if (list) list.push(t)
    else map.set(t.occurred_on, [t])
  }
  return [...map.entries()]
}

/** 「12/11 星期五」，今天写成「今天 星期六」。 */
export function dayLabel(day: string, today: string): string {
  const wd = weekdayZh(day).replace('周', '星期')
  return `${day === today ? '今天' : `${day.slice(5, 7)}/${day.slice(8, 10)}`} ${wd}`
}

/** 记下这笔的时间（本机时区），没有就空。 */
export function timeOf(t: Pick<Transaction, 'created_at'>): string {
  if (!t.created_at) return ''
  const d = new Date(t.created_at)
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** 「大类-小类」，没有小类就只写大类。 */
export function catTitle(t: Transaction, cats: Category[]): string {
  if (t.kind === 'transfer') return '转账'
  const c = cats.find((x) => x.id === t.category_id)
  if (!c) return '未分类'
  const major = c.parent_id ? cats.find((x) => x.id === c.parent_id) : undefined
  return major ? `${major.name}-${c.name}` : c.name
}

function DayRow({ t, cats, accounts, onClick }: { t: Transaction; cats: Category[]; accounts: Account[]; onClick: () => void }) {
  const c = cats.find((x) => x.id === t.category_id)
  const major = c?.parent_id ? cats.find((x) => x.id === c.parent_id) : c
  const acc = accounts.find((a) => a.id === t.account_id)
  const to = t.kind === 'transfer' ? accounts.find((a) => a.id === t.to_account_id) : undefined
  const sub = [timeOf(t), t.kind === 'transfer' ? `${acc?.name ?? '?'} → ${to?.name ?? '?'}` : '', t.note ?? '', t.source === 'recurring' ? '固定扣款' : '']
    .filter(Boolean).join(' · ')
  const sign = t.kind === 'expense' ? '-' : t.kind === 'income' ? '+' : ''
  return (
    <button type="button" className="day-row" onClick={onClick}>
      <span className={`cat-icon ${major ? `cat-${major.color}` : ''}`}>{t.kind === 'transfer' ? '转' : <CatGlyph icon={major?.icon} name={major?.name ?? '?'} size={16} />}</span>
      <span className="mid">
        <span className="t">{catTitle(t, cats)}</span>
        {sub && <span className="s">{sub}</span>}
      </span>
      <span className="right">
        <span className={`a num ${t.kind === 'income' ? 'income-text' : t.kind === 'expense' ? 'expense-text' : ''}`}>{sign}{formatMoney(t.amount_minor, t.currency)}</span>
        <span className="s">{acc?.name ?? ''}</span>
      </span>
    </button>
  )
}

/** 一天：灰色日期标题（右边是当天支出/收入，可以收起）+ 一张圆角卡片装那天的记录。 */
export function DayGroup({ day, list, today, cats, accounts, onOpen }: {
  day: string
  list: Transaction[]
  today: string
  cats: Category[]
  accounts: Account[]
  onOpen: (t: Transaction) => void
}) {
  const [open, setOpen] = useState(true)
  const sum = (kind: 'expense' | 'income') =>
    list.filter((t) => t.kind === kind).reduce((s, t) => s + toMyrMinor(t.amount_minor, t.currency, t.fx_to_myr), 0)
  const out = sum('expense')
  const inc = sum('income')
  return (
    <section className="day-group">
      <button type="button" className="day-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span>{dayLabel(day, today)}</span>
        <span className="tot num">
          {out > 0 && <span>支出: {formatMoney(out, 'MYR')}</span>}
          {inc > 0 && <span>收入: {formatMoney(inc, 'MYR')}</span>}
          <svg className="chev" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </span>
      </button>
      {open && (
        <div className="day-card">
          {list.map((t) => (
            <DayRow key={t.id} t={t} cats={cats} accounts={accounts} onClick={() => onOpen(t)} />
          ))}
        </div>
      )}
    </section>
  )
}
