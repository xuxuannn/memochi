import type { Category } from '../lib/types'
import type { BudgetProgress } from '../lib/ledger'
import { formatMoney } from '../lib/money'
import { iconKind } from '../lib/catIcon'
import { CatGlyph } from './CatGlyph'
import { useLongPress } from './Sortable'

/** 0–100：这个分类这个月花了预算的多少（没设预算 = null）。 */
export function budgetPct(p: Pick<BudgetProgress, 'spentMyr' | 'limitMyr'>): number | null {
  if (p.limitMyr <= 0) return null
  return Math.min(100, Math.round((p.spentMyr / p.limitMyr) * 100))
}

function Icon({ cat, pct }: { cat: Category; pct: number | null }) {
  const r = 25
  const len = 2 * Math.PI * r
  return (
    <span className="cc-icon-wrap">
      <svg className="cc-ring" viewBox="0 0 56 56" aria-hidden="true">
        <circle cx="28" cy="28" r={r} className="track" />
        {pct !== null && <circle cx="28" cy="28" r={r} className="prog" strokeDasharray={`${(pct / 100) * len} ${len}`} />}
      </svg>
      <span className={`cc-icon k-${iconKind(cat.icon)}`}><CatGlyph icon={cat.icon} name={cat.name} size={20} /></span>
    </span>
  )
}

/**
 * 记账页的分类卡片：名字、圆形图标、金额。
 * 有预算时图标外面一圈是进度：快到预算变黄，超支变红。
 */
export function CategoryCard({ cat, amountMyr, p, kind, onClick, onLongPress, editing, onEdit }: {
  cat: Category
  amountMyr: number
  p?: BudgetProgress
  kind: 'expense' | 'income'
  onClick: () => void
  /** 长按：编辑这个分类（名字、颜色、图标） */
  onLongPress?: () => void
  /** 长按后：金额的位置变成「编辑」 */
  editing?: boolean
  onEdit?: () => void
}) {
  const press = useLongPress(() => onLongPress?.())
  const pct = p ? budgetPct(p) : null
  const level = p?.level ?? 'ok'
  const note = !p || pct === null ? '' : level === 'over' ? `超支 ${formatMoney(-p.remainingMyr, 'MYR', { decimals: false })}` : `剩 ${formatMoney(p.remainingMyr, 'MYR', { decimals: false })}`
  return (
    <button type="button" className={`cc cat-${cat.color} lv-${level} no-select${editing ? ' editing' : ''}`} {...press} onClick={() => { if (press.wasLongPress()) return; if (editing) onEdit?.(); else onClick() }} aria-label={editing ? `编辑${cat.name}` : cat.name}>
      <span className="cc-name">{cat.name}</span>
      <Icon cat={cat} pct={pct} />
      {editing ? <span className="cc-edit">编辑</span> : (
        <>
          <span className="cc-amt num">{kind === 'income' && amountMyr > 0 ? '+' : ''}{formatMoney(amountMyr, 'MYR')}</span>
          {note && <span className={`cc-note ${level === 'over' ? 'over' : ''}`}>{note}</span>}
        </>
      )}
    </button>
  )
}
