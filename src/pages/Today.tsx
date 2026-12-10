import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { TxnRow } from '../components/TxnRow'
import { addDays, monthOf, shortDateZh, weekdayZh } from '../lib/dates'
import { budgetProgress, dailyTotals } from '../lib/ledger'
import { formatMoney } from '../lib/money'
import { isLocalMode } from '../lib/supabase'
import { AiBar } from '../components/AiBar'
import { TodoRow } from './Todos'
import { daysLeft, itemsForDay, KIND_LABEL } from '../lib/calendarItems'
import { IconInbox, IconNext } from '../components/Icons'

export function Today() {
  const { data, today, ready, error, toggleTodo } = useData()
  const nav = useNavigate()
  if (!ready) return <div className="page" />
  const month = monthOf(today)
  const total = budgetProgress(null, month, data.transactions, data.budgets, data.categories)
  const days = Array.from({ length: 7 }, (_, i) => addDays(today, i - 6))
  const daily = { ...dailyTotals(data.transactions, monthOf(days[0])), ...dailyTotals(data.transactions, month) }
  const week = days.map((d) => daily[d]?.expenseMyr ?? 0)
  const maxW = Math.max(1, ...week)
  const todays = data.transactions.filter((t) => t.occurred_on === today)
  const autoToday = todays.filter((t) => t.source === 'recurring')
  const schedule = itemsForDay(today, { events: data.events, courses: data.courses, todos: [] })
  const dueSoon = data.todos
    .filter((t) => { const n = daysLeft(t, today); return !t.done_at && n !== null && n <= 3 })
    .sort((a, b) => (daysLeft(a, today)! - daysLeft(b, today)!))
  const pending = data.intakes.filter((i) => i.status !== 'applied').length

  return (
    <div className="page">
      <div className="head">
        <h1>{shortDateZh(today)} <span className="muted" style={{ fontSize: 18, fontWeight: 700 }}>{weekdayZh(today)}</span></h1>
      </div>
      {error && <div className="banner">{error}</div>}
      {isLocalMode && (
        <div className="banner">本机试用模式：数据只存在这个浏览器里。接上 Supabase 之后才会存到云端、手机电脑同步。</div>
      )}

      <div className="card" style={{ padding: '10px 14px' }}>
        <div className="section-title"><span>今天的课和日程</span><button type="button" className="muted" style={{ background: 'none', border: 0, fontWeight: 600, fontSize: 12, padding: 0 }} onClick={() => nav('/calendar')}>日历 →</button></div>
        {schedule.length === 0 && <div className="empty">今天没有课和日程</div>}
        {schedule.map((it) => (
          <button key={it.key} type="button" className="list-row" onClick={() => nav('/calendar')}>
            <span className={`cat-${it.color}`} style={{ width: 4, alignSelf: 'stretch', borderRadius: 2, background: 'var(--cat-fg)' }} />
            <span className="num" style={{ fontSize: 12, fontWeight: 800, width: 74 }}>{it.start}{it.end ? `–${it.end}` : ''}</span>
            <span className="grow"><span className="t">{it.title}</span><span className="s">{it.location ?? KIND_LABEL[it.kind]}</span></span>
          </button>
        ))}
        {dueSoon.length > 0 && (
          <>
            <div className="section-title" style={{ paddingTop: 8 }}><span>快到期的待办</span><button type="button" className="muted" style={{ background: 'none', border: 0, fontWeight: 600, fontSize: 12, padding: 0 }} onClick={() => nav('/todos')}>全部 →</button></div>
            {dueSoon.map((t) => <TodoRow key={t.id} t={t} today={today} onToggle={() => toggleTodo(t.id)} onOpen={() => nav('/todos')} />)}
          </>
        )}
      </div>

      {pending > 0 && (
        <button type="button" className="card inbox-link" onClick={() => nav('/inbox')}>
          <span className="cat-icon cat-pink"><IconInbox /></span>
          <span className="grow" style={{ fontSize: 13, fontWeight: 800 }}>待整理</span>
          <span className="badge">{pending}</span>
          <IconNext />
        </button>
      )}

      <button type="button" className="card" style={{ border: 0, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 10 }} onClick={() => nav('/ledger')}>
        <div className="between" style={{ alignItems: 'flex-end' }}>
          <div>
            <div className="label">{total.limitMyr ? '本月还可以花' : '本月已花'}</div>
            <div className={`big num ${total.level === 'over' ? 'danger-text' : ''}`}>
              {total.limitMyr ? formatMoney(total.remainingMyr, 'MYR', { decimals: false }) : formatMoney(total.spentMyr, 'MYR', { decimals: false })}
            </div>
            {total.limitMyr > 0 && <div className="label num">已花 {formatMoney(total.spentMyr, 'MYR', { decimals: false })} / {formatMoney(total.limitMyr, 'MYR', { decimals: false })}</div>}
          </div>
          <div aria-label="近 7 天支出" style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 48 }}>
            {week.map((v, i) => (
              <span key={days[i]} style={{ width: 8, borderRadius: 4, height: `${Math.max(8, (v / maxW) * 100)}%`, background: i === 6 ? 'var(--accent)' : 'var(--line)' }} />
            ))}
          </div>
        </div>
      </button>

      {autoToday.length > 0 && (
        <div className="card" style={{ padding: '10px 14px' }}>
          <div className="section-title"><span>今天自动记了固定扣款</span><span className="muted" style={{ fontWeight: 600 }}>点一下可以改或删</span></div>
          {autoToday.map((t) => <TxnRow key={t.id} t={t} cats={data.categories} accounts={data.accounts} today={today} onClick={() => nav(`/ledger/edit/${t.id}`)} />)}
        </div>
      )}

      <div className="card" style={{ padding: '10px 14px' }}>
        <div className="section-title"><span>今天记的</span><button type="button" className="muted" style={{ background: 'none', border: 0, fontWeight: 600, fontSize: 12, padding: 0 }} onClick={() => nav('/ledger')}>记一笔 →</button></div>
        {todays.length === 0 && <div className="empty">今天还没记账</div>}
        {todays.filter((t) => t.source !== 'recurring').map((t) => <TxnRow key={t.id} t={t} cats={data.categories} accounts={data.accounts} today={today} onClick={() => nav(`/ledger/edit/${t.id}`)} />)}
      </div>

      <AiBar />
    </div>
  )
}
