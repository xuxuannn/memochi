import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar, BarChart, Cell, Pie, PieChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis } from 'recharts'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { TxnRow } from '../components/TxnRow'
import { IconNext, IconPrev } from '../components/Icons'
import { addMonths, daysInMonth, fmtDate, isoWeekday, monthOf, shortDateZh, weekdayZh } from '../lib/dates'
import { budgetProgress, categoryBreakdown, dailyTotals, monthTotalMyr } from '../lib/ledger'
import { formatMoney } from '../lib/money'

const rm = (minor: number) => Math.round(minor / 100).toLocaleString('en-US')

function cssVar(name: string): string {
  if (typeof window === 'undefined') return '#999'
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#999'
}

export function Stats() {
  const { data, today } = useData()
  const [view, setView] = useState<'cat' | 'daily'>('cat')
  const [month, setMonth] = useState(monthOf(today))
  const [y, m] = month.split('-').map(Number)
  return (
    <div className="page">
      <PageHead title="统计" back={true} />
      <div className="between">
        <div className="seg" role="group" aria-label="统计视图">
          <button type="button" aria-pressed={view === 'cat'} onClick={() => setView('cat')}>分类</button>
          <button type="button" aria-pressed={view === 'daily'} onClick={() => setView('daily')}>每日日历</button>
        </div>
        <div className="row" style={{ gap: 4 }}>
          <button type="button" className="pill" style={{ width: 32, padding: 0 }} aria-label="上个月" onClick={() => setMonth(addMonths(month, -1))}><IconPrev /></button>
          <span className="label" style={{ fontWeight: 700 }}>{y}年{m}月</span>
          <button type="button" className="pill" style={{ width: 32, padding: 0 }} aria-label="下个月" disabled={month >= monthOf(today)} onClick={() => setMonth(addMonths(month, 1))}><IconNext /></button>
        </div>
      </div>
      {view === 'cat' ? <CategoryView month={month} /> : <DailyView month={month} key={month} />}
      {data.transactions.length === 0 && <div className="empty">记几笔账之后，这里会出现图表。</div>}
    </div>
  )
}

function CategoryView({ month }: { month: string }) {
  const { data } = useData()
  const [kind, setKind] = useState<'expense' | 'income'>('expense')
  const cats = data.categories
  const breakdown = categoryBreakdown(kind, month, data.transactions, cats)
  const total = breakdown.reduce((s, b) => s + b.totalMyr, 0)
  const slices = breakdown.map((b) => {
    const c = cats.find((x) => x.id === b.categoryId)
    return { ...b, name: c?.name ?? '未分类', color: cssVar(`--cat-${c?.color ?? 'stone'}-fg`), pct: total ? Math.round((b.totalMyr / total) * 100) : 0 }
  })
  const months = Array.from({ length: 6 }, (_, i) => addMonths(month, i - 5))
  const bars = months.map((mo) => ({ label: `${Number(mo.slice(5))}月`, value: Math.round(monthTotalMyr(kind, mo, data.transactions, cats).totalMyr / 100), current: mo === month }))
  const monthBudget = data.budgets.find((b) => b.category_id === null)?.month_limit_minor ?? 0

  const summary = useMemo(() => {
    if (kind !== 'expense') return null
    const thisM = monthTotalMyr('expense', month, data.transactions, cats).totalMyr
    const lastM = monthTotalMyr('expense', addMonths(month, -1), data.transactions, cats).totalMyr
    const parts: string[] = []
    if (lastM > 0) parts.push(thisM <= lastM ? `这个月比上个月少花 RM ${rm(lastM - thisM)}。` : `这个月比上个月多花 RM ${rm(thisM - lastM)}。`)
    const majors = cats.filter((c) => c.kind === 'expense' && !c.parent_id)
    for (const c of majors) {
      const p = budgetProgress(c.id, month, data.transactions, data.budgets, cats)
      if (p.level === 'over') parts.push(`${c.name}超出预算 RM ${rm(-p.remainingMyr)}。`)
      else if (p.level === 'warn') parts.push(`${c.name}只剩 RM ${rm(p.remainingMyr)}。`)
    }
    return parts.join('')
  }, [kind, month, data, cats])

  const accent = cssVar('--accent')
  const muted = cssVar('--line')
  const text2 = cssVar('--text-2')

  return (
    <>
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="between">
          <div className="seg" role="group" aria-label="支出或收入" style={{ background: 'var(--card-soft)' }}>
            <button type="button" aria-pressed={kind === 'expense'} onClick={() => setKind('expense')}>支出</button>
            <button type="button" aria-pressed={kind === 'income'} onClick={() => setKind('income')}>收入</button>
          </div>
          <span className="num" style={{ fontWeight: 800, fontSize: 18 }}>{formatMoney(total, 'MYR', { decimals: false })}</span>
        </div>
        {slices.length === 0 ? (
          <div className="empty">这个月没有{kind === 'expense' ? '支出' : '收入'}</div>
        ) : (
          <div className="row" style={{ alignItems: 'center', gap: 12 }}>
            <div style={{ width: 130, height: 130, flex: '0 0 auto' }}>
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={slices} dataKey="totalMyr" nameKey="name" innerRadius={38} outerRadius={62} paddingAngle={2} stroke="none" isAnimationActive={false}>
                    {slices.map((s) => <Cell key={s.categoryId} fill={s.color} />)}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="grow" style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {slices.map((s) => (
                <div key={s.categoryId} className="row" style={{ fontSize: 12, gap: 6 }}>
                  <span style={{ width: 8, height: 8, borderRadius: 3, background: s.color, flex: '0 0 auto' }} />
                  <span className="grow" style={{ fontWeight: 700 }}>{s.name}</span>
                  <span className="num">{rm(s.totalMyr)}</span>
                  <span className="num muted" style={{ width: 32, textAlign: 'right' }}>{s.pct}%</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="card">
        <div className="between" style={{ marginBottom: 6 }}>
          <span style={{ fontSize: 12, fontWeight: 700 }}>近 6 个月</span>
          {kind === 'expense' && monthBudget > 0 && <span className="label">虚线 = 每月预算 {rm(monthBudget)}</span>}
        </div>
        <div style={{ height: 150 }}>
          <ResponsiveContainer>
            <BarChart data={bars} margin={{ top: 16, right: 4, left: 4, bottom: 0 }}>
              <YAxis hide domain={[0, (max: number) => Math.max(max, kind === 'expense' ? monthBudget / 100 : 0)]} />
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: text2 }} />
              <Bar dataKey="value" radius={[8, 8, 8, 8]} isAnimationActive={false} label={{ position: 'top', fontSize: 10, fill: text2 }}>
                {bars.map((b) => <Cell key={b.label} fill={b.current ? accent : muted} />)}
              </Bar>
              {kind === 'expense' && monthBudget > 0 && <ReferenceLine y={monthBudget / 100} stroke={text2} strokeDasharray="4 4" />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
      {summary && (
        <div className="card">
          <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 4 }}>小结</div>
          <div style={{ fontSize: 13, lineHeight: 1.6 }}>{summary}</div>
        </div>
      )}
    </>
  )
}

function DailyView({ month }: { month: string }) {
  const { data, today } = useData()
  const nav = useNavigate()
  const totals = dailyTotals(data.transactions, month)
  const [y, m] = month.split('-').map(Number)
  const n = daysInMonth(y, m)
  const first = fmtDate(y, m, 1)
  const lead = isoWeekday(first) - 1
  const [sel, setSel] = useState(monthOf(today) === month ? today : fmtDate(y, m, 1))
  const maxOut = Math.max(0, ...Object.values(totals).map((t) => t.expenseMyr))
  const out = Object.values(totals).reduce((s, t) => s + t.expenseMyr, 0)
  const inc = Object.values(totals).reduce((s, t) => s + t.incomeMyr, 0)
  const dayTxns = data.transactions.filter((t) => t.occurred_on === sel)
  const st = totals[sel]

  return (
    <>
      <div className="row">
        {[['支出', formatMoney(out, 'MYR', { decimals: false }), ''], ['收入', formatMoney(inc, 'MYR', { decimals: false }), 'var(--income)'], ['结余', `${inc - out >= 0 ? '+ ' : '- '}${rm(Math.abs(inc - out))}`, '']].map(([l, v, c]) => (
          <div key={l} className="card grow" style={{ padding: '10px 12px' }}>
            <div className="label">{l}</div>
            <div className="num" style={{ fontWeight: 800, fontSize: 15, color: c || undefined }}>{v}</div>
          </div>
        ))}
      </div>
      <div className="card" style={{ padding: 10 }}>
        <div className="cal-grid">
          {['一', '二', '三', '四', '五', '六', '日'].map((w) => <span key={w} className="cal-wd">{w}</span>)}
          {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} className="cal-cell blank" />)}
          {Array.from({ length: n }, (_, i) => {
            const d = fmtDate(y, m, i + 1)
            const t = totals[d]
            const level = t && t.expenseMyr > 0 && maxOut > 0 ? Math.max(1, Math.ceil((t.expenseMyr / maxOut) * 4)) : 0
            const future = d > today
            return (
              <button key={d} type="button" className={`cal-cell ${future ? 'future' : ''}`} aria-pressed={d === sel} aria-label={shortDateZh(d)} disabled={future}
                style={{ background: `var(--heat-${level})` }} onClick={() => setSel(d)}>
                <span className={`d ${d === today ? 'today' : ''}`}>{i + 1}</span>
                {t?.expenseMyr ? <span className="o num">-{rm(t.expenseMyr)}</span> : null}
                {t?.incomeMyr ? <span className="i num">+{rm(t.incomeMyr)}</span> : null}
              </button>
            )
          })}
        </div>
        <div className="row label" style={{ justifyContent: 'center', gap: 12, marginTop: 8 }}>
          <span>-38 = 花了</span><span style={{ color: 'var(--income)' }}>+500 = 进账</span><span>颜色越深花得越多</span>
        </div>
      </div>
      <div className="card" style={{ padding: '10px 14px' }}>
        <div className="section-title">
          <span>{shortDateZh(sel)} {weekdayZh(sel)}</span>
          <span className="muted num">{st ? `花了 ${formatMoney(st.expenseMyr, 'MYR')}${st.incomeMyr ? ` · 进账 ${formatMoney(st.incomeMyr, 'MYR')}` : ''}` : ''}</span>
        </div>
        {dayTxns.length === 0 && <div className="empty">这天没有记账</div>}
        {dayTxns.map((t) => <TxnRow key={t.id} t={t} cats={data.categories} accounts={data.accounts} today={today} onClick={() => nav(`/ledger/edit/${t.id}`)} />)}
      </div>
    </>
  )
}
