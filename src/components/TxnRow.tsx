import { CatGlyph } from './CatGlyph'
import type { Account, Category, Transaction } from '../lib/types'
import { formatMoney } from '../lib/money'
import { shortDateZh } from '../lib/dates'

export function txnTitle(t: Transaction, cats: Category[], accounts: Account[]): string {
  if (t.kind === 'transfer') {
    const from = accounts.find((a) => a.id === t.account_id)?.name ?? '?'
    const to = accounts.find((a) => a.id === t.to_account_id)?.name ?? '?'
    return `转账 ${from} → ${to}`
  }
  const c = cats.find((x) => x.id === t.category_id)
  const name = c?.name ?? '未分类'
  return t.note ? `${name} · ${t.note}` : name
}

export function TxnRow({ t, cats, accounts, today, onClick, hideDate }: { t: Transaction; cats: Category[]; accounts: Account[]; today: string; onClick?: () => void; hideDate?: boolean }) {
  const c = cats.find((x) => x.id === t.category_id)
  const major = c?.parent_id ? cats.find((x) => x.id === c.parent_id) : c
  const acc = accounts.find((a) => a.id === t.account_id)
  const when = t.occurred_on === today ? '今天' : shortDateZh(t.occurred_on)
  const sign = t.kind === 'expense' ? '- ' : t.kind === 'income' ? '+ ' : ''
  const tag = t.source === 'recurring' ? ' · 固定扣款' : t.source === 'ai' ? ' · AI' : ''
  return (
    <button type="button" className="list-row" onClick={onClick}>
      <span className={`cat-icon ${major ? `cat-${major.color}` : ''}`}>{t.kind === 'transfer' ? '转' : <CatGlyph icon={major?.icon} name={major?.name ?? '?'} size={16} />}</span>
      <span className="grow">
        <span className="t">{txnTitle(t, cats, accounts)}</span>
        <span className="s">{acc?.name ?? '?'}{hideDate ? '' : ` · ${when}`}{tag}</span>
      </span>
      <span className={`amt num ${t.kind === 'income' ? 'in' : t.kind === 'expense' ? 'out' : ''}`}>{sign}{formatMoney(t.amount_minor, t.currency)}</span>
    </button>
  )
}
