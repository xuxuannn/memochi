import type { Category } from '../lib/types'
import type { BudgetProgress } from '../lib/ledger'

const rm = (minor: number) => Math.round(minor / 100).toLocaleString('en-US')

export function ExpenseCategoryCard({ cat, p, onClick }: { cat: Category; p: BudgetProgress; onClick: () => void }) {
  const hasBudget = p.limitMyr > 0
  const pct = hasBudget ? Math.min(100, Math.round((p.spentMyr / p.limitMyr) * 100)) : 0
  const note = !hasBudget ? '' : p.level === 'over' ? `超支 ${rm(-p.remainingMyr)}` : `剩 ${rm(p.remainingMyr)}`
  return (
    <button type="button" className={`cat-card cat-${cat.color}`} onClick={onClick} aria-label={cat.name}>
      <span className="between">
        <span className="name">{cat.name}</span>
        <span className={`note ${p.level === 'over' ? 'over' : ''}`}>{note}</span>
      </span>
      <span className="main num">
        {rm(p.spentMyr)}
        {hasBudget && <span className="sub"> / {rm(p.limitMyr)}</span>}
      </span>
      <span className={`cbar ${p.level === 'ok' ? '' : p.level}`}>
        <span style={{ width: `${pct}%` }} />
      </span>
    </button>
  )
}

export function IncomeCategoryCard({ cat, totalMyr, count, maxMyr, onClick }: { cat: Category; totalMyr: number; count: number; maxMyr: number; onClick: () => void }) {
  const pct = maxMyr > 0 ? Math.round((totalMyr / maxMyr) * 100) : 0
  return (
    <button type="button" className={`cat-card cat-${cat.color}`} onClick={onClick} aria-label={cat.name}>
      <span className="between">
        <span className="name">{cat.name}</span>
        <span className="note">{count ? `${count} 笔` : ''}</span>
      </span>
      <span className="main num">{totalMyr ? `+${rm(totalMyr)}` : '0'}</span>
      <span className="cbar">
        <span style={{ width: `${pct}%` }} />
      </span>
    </button>
  )
}
