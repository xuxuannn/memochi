import { useState } from 'react'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { minorToInput, parseAmountInput } from '../lib/money'

function BudgetInput({ categoryId, label, cls }: { categoryId: string | null; label: string; cls?: string }) {
  const { data, setBudget } = useData()
  const current = data.budgets.find((b) => b.category_id === categoryId)?.month_limit_minor
  const [v, setV] = useState(current ? minorToInput(current) : '')
  const [saved, setSaved] = useState(false)
  async function commit() {
    const minor = v.trim() ? parseAmountInput(v) : null
    if (v.trim() && minor === null) return
    if ((minor ?? 0) === (current ?? 0)) return
    await setBudget(categoryId, minor)
    setSaved(true)
    setTimeout(() => setSaved(false), 1200)
  }
  return (
    <label className="list-row" style={{ gap: 10 }}>
      {cls !== undefined && <span className={`cat-icon ${cls}`}>{label[0]}</span>}
      <span className="grow t">{label}</span>
      {saved && <span className="label" style={{ color: 'var(--income)' }}>已保存</span>}
      <span className="label">RM</span>
      <input className="field num" style={{ width: 110, textAlign: 'right' }} inputMode="decimal" placeholder="不设" value={v}
        onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()} aria-label={`${label}每月预算`} />
    </label>
  )
}

export function BudgetSettings() {
  const { data } = useData()
  const majors = data.categories.filter((c) => c.kind === 'expense' && !c.parent_id).sort((a, b) => a.sort - b.sort)
  const sum = data.budgets.filter((b) => b.category_id !== null).reduce((s, b) => s + b.month_limit_minor, 0)
  return (
    <div className="page">
      <PageHead title="每月预算" back={true} />
      <div className="card" style={{ padding: '4px 14px' }}>
        <BudgetInput categoryId={null} label="整月总预算" />
      </div>
      <div className="label" style={{ paddingLeft: 6 }}>各分类（按大类算，小类的花费都算进大类）· 合计 RM {Math.round(sum / 100).toLocaleString('en-US')}</div>
      <div className="card" style={{ padding: '4px 14px' }}>
        {majors.map((c) => <BudgetInput key={c.id} categoryId={c.id} label={c.name} cls={`cat-${c.color}`} />)}
      </div>
      <div className="label" style={{ paddingLeft: 6, lineHeight: 1.6 }}>用到 80% 变黄，超过 100% 变红。人民币的花费按当天汇率折成马币算。</div>
    </div>
  )
}
