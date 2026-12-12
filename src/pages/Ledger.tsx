import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { addMonths, monthOf, shortDateZh, weekdayZh } from '../lib/dates'
import { assetSummary, budgetProgress, dailyTotals, goalProgress, monthTotalMyr } from '../lib/ledger'
import { formatMoney } from '../lib/money'
import { ExpenseCategoryCard, IncomeCategoryCard } from '../components/CategoryCard'
import { TxnRow } from '../components/TxnRow'
import { SpendHeatmap } from '../components/SpendHeatmap'
import { IconNext, IconPlus, IconPrev } from '../components/Icons'

export function Ledger() {
  const { data, today, todayFx, ready } = useData()
  const nav = useNavigate()
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const [month, setMonthRaw] = useState(monthOf(today))
  const [day, setDay] = useState<string | null>(null)
  const setMonth = (m: string) => { setMonthRaw(m); setDay(null) }
  const { categories: cats, transactions: txns, budgets, accounts } = data

  const majors = useMemo(
    () => cats.filter((c) => c.kind === kind && c.parent_id === null).sort((a, b) => a.sort - b.sort),
    [cats, kind],
  )
  const total = budgetProgress(null, month, txns, budgets, cats)
  const income = monthTotalMyr('income', month, txns, cats).totalMyr
  const assets = assetSummary(accounts.filter((a) => !a.archived), txns, todayFx)
  const goals = data.savings_goals.map((g) => ({ g, ...goalProgress(g, data.goal_deposits, accounts, txns, todayFx) }))
  const goalTarget = goals.reduce((s, x) => s + x.g.target_minor, 0)
  const goalSaved = goals.reduce((s, x) => s + Math.min(x.savedMyr, x.g.target_minor), 0)
  const totals = useMemo(() => dailyTotals(txns, month), [txns, month])
  const dayTxns = day ? txns.filter((t) => t.occurred_on === day) : []
  const dayTotal = day ? totals[day] : undefined
  const recent = [...txns].sort((a, b) => (b.occurred_on + (b.created_at ?? '')).localeCompare(a.occurred_on + (a.created_at ?? ''))).slice(0, 5)
  const incomeCards = majors.map((c) => ({ c, ...monthTotalMyr('income', month, txns, cats, c.id) }))
  const maxIncome = Math.max(0, ...incomeCards.map((x) => x.totalMyr))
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
        <button type="button" className="pill grow" onClick={() => nav('/accounts')}>账户 ≈ {formatMoney(assets.allInMyr, 'MYR', { decimals: false })}</button>
        <button type="button" className="pill grow" onClick={() => nav('/goals')}>储蓄目标{goalTarget ? ` ${Math.round((goalSaved / goalTarget) * 100)}%` : ''}</button>
        <button type="button" className="pill" style={{ width: 64 }} onClick={() => nav('/stats')}>统计</button>
      </div>

      <div className="between">
        <div className="seg" role="group" aria-label="支出或收入">
          <button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>支出</button>
          <button type="button" aria-pressed={kind === 'income'} onClick={() => setKind('income')}>收入</button>
        </div>
        <button type="button" className="pill" onClick={() => nav('/ledger/new?kind=transfer')}>转账</button>
      </div>

      <div className="cat-grid">
        {kind === 'expense'
          ? majors.map((c) => (
              <ExpenseCategoryCard key={c.id} cat={c} p={budgetProgress(c.id, month, txns, budgets, cats)} onClick={() => nav(`/ledger/new?kind=expense&cat=${c.id}`)} />
            ))
          : incomeCards.map(({ c, totalMyr, count }) => (
              <IncomeCategoryCard key={c.id} cat={c} totalMyr={totalMyr} count={count} maxMyr={maxIncome} onClick={() => nav(`/ledger/new?kind=income&cat=${c.id}`)} />
            ))}
        <button type="button" className="cat-add" onClick={() => nav(`/settings/categories?kind=${kind}`)}>
          <IconPlus />
          <span>新分类</span>
        </button>
      </div>

      <div className="card" style={{ padding: 10 }}>
        <SpendHeatmap month={month} totals={totals} today={today} selected={day} onSelect={(d) => setDay(d === day ? null : d)} />
      </div>

      <div className="card" style={{ padding: '10px 14px' }}>
        {day ? (
          <>
            <div className="section-title">
              <span>{shortDateZh(day)} {weekdayZh(day)}</span>
              <button type="button" className="muted" style={{ background: 'none', border: 0, fontWeight: 600, fontSize: 12, padding: 0 }} onClick={() => setDay(null)}>看最近 ×</button>
            </div>
            {dayTotal && (
              <div className="label num" style={{ paddingBottom: 4 }}>
                {dayTotal.expenseMyr > 0 && <span className="expense-text">花了 {formatMoney(dayTotal.expenseMyr, 'MYR')}</span>}
                {dayTotal.expenseMyr > 0 && dayTotal.incomeMyr > 0 && ' · '}
                {dayTotal.incomeMyr > 0 && <span className="income-text">进账 {formatMoney(dayTotal.incomeMyr, 'MYR')}</span>}
              </div>
            )}
            {dayTxns.length === 0 && <div className="empty">这天没有记账</div>}
            {dayTxns.map((t) => (
              <TxnRow key={t.id} t={t} cats={cats} accounts={accounts} today={today} onClick={() => nav(`/ledger/edit/${t.id}`)} />
            ))}
          </>
        ) : (
          <>
            <div className="section-title">
              <span>最近</span>
              <button type="button" className="muted" style={{ background: 'none', border: 0, fontWeight: 600, fontSize: 12, padding: 0 }} onClick={() => nav('/ledger/list')}>全部</button>
            </div>
            {recent.length === 0 && <div className="empty">还没有记账。点上面的分类卡片记第一笔。</div>}
            {recent.map((t) => (
              <TxnRow key={t.id} t={t} cats={cats} accounts={accounts} today={today} onClick={() => nav(`/ledger/edit/${t.id}`)} />
            ))}
          </>
        )}
      </div>
    </div>
  )
}
