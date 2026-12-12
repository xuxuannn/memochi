import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { addMonths, monthOf } from '../lib/dates'
import { assetSummary, budgetProgress, goalProgress, monthTotalMyr } from '../lib/ledger'
import { formatMoney } from '../lib/money'
import { MASK, useHideAmounts } from '../lib/useHideAmounts'
import { IconEye, IconEyeOff } from '../components/Icons'
import { CategoryCard } from '../components/CategoryCard'
import { CategoryEditor } from '../components/CategoryEditor'
import type { Category } from '../lib/types'
import { DayGroup, groupByDay } from '../components/DayGroup'
import { IconNext, IconPlus, IconPrev } from '../components/Icons'

export function Ledger() {
  const { data, today, todayFx, ready } = useData()
  const nav = useNavigate()
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const [editCat, setEditCat] = useState<Category | null>(null)
  // 长按的那张卡片：它的金额位置变成「编辑」；点别的地方就取消
  const [editId, setEditId] = useState<string | null>(null)
  useEffect(() => {
    if (!editId) return
    const off = (e: PointerEvent) => { if (!(e.target as Element).closest?.('.cc.editing')) setEditId(null) }
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [editId])
  const toggle = (k: string) => setClosed((prev) => { const n = new Set(prev); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const [month, setMonth] = useState(monthOf(today))
  // 记账页的账户总额可以遮起来（别人会看到这一页）；记住选择
  const [hideAssets, setHideAssets] = useHideAmounts('memochi.hideLedgerAssets')
  const { categories: cats, transactions: txns, budgets, accounts } = data

  const majorsOf = (k: 'expense' | 'income') => cats.filter((c) => c.kind === k && c.parent_id === null).sort((a, b) => a.sort - b.sort)
  const total = budgetProgress(null, month, txns, budgets, cats)
  const income = monthTotalMyr('income', month, txns, cats).totalMyr
  const assets = assetSummary(accounts.filter((a) => !a.archived), txns, todayFx)
  const goals = data.savings_goals.map((g) => ({ g, ...goalProgress(g, data.goal_deposits, accounts, txns, todayFx) }))
  const goalTarget = goals.reduce((s, x) => s + x.g.target_minor, 0)
  const goalSaved = goals.reduce((s, x) => s + Math.min(x.savedMyr, x.g.target_minor), 0)
  const monthDays = useMemo(() => groupByDay(txns.filter((t) => monthOf(t.occurred_on) === month)), [txns, month])
  const [y, m] = month.split('-').map(Number)
  const isCurrent = month === monthOf(today)
  const pct = total.limitMyr ? Math.min(100, Math.round((total.spentMyr / total.limitMyr) * 100)) : 0

  if (!ready) return <div className="page" />

  return (
    <div className="page">
      <div className="head">
        <h1>记账</h1>
        <div className="row" style={{ gap: 4 }}>
          <button type="button" className="pill" style={{ width: 34, padding: 0 }} aria-label="上个月" onClick={() => setMonth(addMonths(month, -1))}><IconPrev /></button>
          <span className="pill">{y === Number(today.slice(0, 4)) ? `${m}月` : `${y}年${m}月`}</span>
          <button type="button" className="pill" style={{ width: 34, padding: 0 }} aria-label="下个月" disabled={isCurrent} onClick={() => setMonth(addMonths(month, 1))}><IconNext /></button>
        </div>
      </div>

      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div className="between" style={{ alignItems: 'flex-end' }}>
          <div>
            <div className="label">本月支出</div>
            <div className="big num expense-text">
              {formatMoney(total.spentMyr, 'MYR', { decimals: false })}
              {total.limitMyr > 0 && <span className="muted" style={{ fontSize: 13 }}> / {Math.round(total.limitMyr / 100).toLocaleString('en-US')}</span>}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="label">收入</div>
            <div className="num" style={{ fontSize: 15, fontWeight: 800, color: 'var(--income)' }}>+ {formatMoney(income, 'MYR', { decimals: false })}</div>
          </div>
        </div>
        {total.limitMyr > 0 ? (
          <div className={`bar ${total.level === 'ok' ? '' : total.level}`}><span style={{ width: `${pct}%` }} /></div>
        ) : (
          <button type="button" className="label" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left' }} onClick={() => nav('/settings/budgets')}>
            还没有设每月总预算 · 去设置 →
          </button>
        )}
      </div>

      <div className="row">
        <div className="pill grow pill-split">
          <button type="button" className="pill-main num" onClick={() => nav('/accounts')}>
            账户 {hideAssets ? MASK : formatMoney(assets.allInMyr, 'MYR', { decimals: false })}
          </button>
          <button type="button" className="eye-btn" aria-label={hideAssets ? '显示金额' : '隐藏金额'} aria-pressed={hideAssets} onClick={() => setHideAssets(!hideAssets)}>
            {hideAssets ? <IconEyeOff /> : <IconEye />}
          </button>
        </div>
        <button type="button" className="pill grow" onClick={() => nav('/goals')}>储蓄目标{goalTarget ? ` ${Math.round((goalSaved / goalTarget) * 100)}%` : ''}</button>
        <button type="button" className="pill" style={{ width: 64 }} onClick={() => nav('/stats')}>统计</button>
      </div>

      {(['expense', 'income'] as const).map((k) => {
        const list = majorsOf(k)
        const sectionTotal = k === 'expense' ? total.spentMyr : income
        const open = !closed.has(k)
        return (
          <section key={k} className="cc-section">
            <div className="cc-head">
              <button type="button" className="cc-head-btn" aria-expanded={open} onClick={() => toggle(k)}>
                {k === 'expense' ? '支出' : '收入'} <b className={`num ${k === 'expense' ? 'expense-text' : 'income-text'}`}>{formatMoney(sectionTotal, 'MYR')}</b>
                <svg className="chev" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </button>
              {k === 'expense' && <button type="button" className="pill" style={{ height: 30 }} onClick={() => nav('/ledger/new?kind=transfer')}>转账</button>}
            </div>
            {open && (
              <div className="cat-grid">
                {list.map((c) => (
                  <CategoryCard key={c.id} cat={c} kind={k}
                    amountMyr={monthTotalMyr(k, month, txns, cats, c.id).totalMyr}
                    p={k === 'expense' ? budgetProgress(c.id, month, txns, budgets, cats) : undefined}
                    onClick={() => nav(`/ledger/new?kind=${k}&cat=${c.id}`)}
                    editing={editId === c.id}
                    onLongPress={() => setEditId(c.id)}
                    onEdit={() => { setEditId(null); setEditCat(c) }} />
                ))}
                <button type="button" className="cat-add" onClick={() => nav(`/settings/categories?kind=${k}`)}>
                  <IconPlus />
                  <span>新分类</span>
                </button>
              </div>
            )}
          </section>
        )
      })}

      <div className="recent-list">
        <div className="section-title" style={{ padding: '0 4px' }}>
          <span>{m}月记录</span>
          <button type="button" className="muted" style={{ background: 'none', border: 0, fontWeight: 600, fontSize: 12, padding: 0 }} onClick={() => nav('/ledger/list')}>搜索</button>
        </div>
        {monthDays.length === 0 && <div className="day-card"><div className="empty">{isCurrent ? '这个月还没有记账。点上面的分类卡片记第一笔。' : '这个月没有记录'}</div></div>}
        {monthDays.map(([d, list]) => (
          <DayGroup key={d} day={d} list={list} today={today} cats={cats} accounts={accounts} onOpen={(t) => nav(`/ledger/edit/${t.id}`)} />
        ))}
      </div>
      {editCat && <CategoryEditor cat={editCat} kind={editCat.kind} onClose={() => setEditCat(null)} />}
    </div>
  )
}
