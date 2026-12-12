// One account: its balance, this month's in/out, and every record with the
// balance after each day (Actual Budget shows a running balance like this).
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { TxnRow } from '../components/TxnRow'
import { AccountBadge } from '../components/AccountBadge'
import { AccountSheet } from './Accounts'
import { accountBalanceMinor } from '../lib/ledger'
import { txnEffectOn } from '../lib/accountLook'
import { formatMoney, toMyrMinor } from '../lib/money'
import { monthOf, shortDateZh, weekdayZh } from '../lib/dates'
import { GROUP_LABEL } from '../lib/defaults'

export function AccountDetail() {
  const { id } = useParams()
  const { data, today, todayFx, ready } = useData()
  const nav = useNavigate()
  const [editing, setEditing] = useState(false)
  const account = data.accounts.find((a) => a.id === id)

  const view = useMemo(() => {
    if (!account) return null
    const mine = data.transactions
      .filter((t) => t.account_id === account.id || t.to_account_id === account.id)
      .sort((a, b) => (b.occurred_on + (b.created_at ?? '')).localeCompare(a.occurred_on + (a.created_at ?? '')))
    const balance = accountBalanceMinor(account, data.transactions)
    const month = monthOf(today)
    let inM = 0
    let outM = 0
    for (const t of mine) {
      if (monthOf(t.occurred_on) !== month) continue
      const d = txnEffectOn(account.id, t)
      if (d > 0) inM += d
      else outM -= d
    }
    // newest day first; the balance at the end of each day walks backwards from today's
    const days: { day: string; list: typeof mine; endBal: number }[] = []
    let running = balance
    for (const t of mine) {
      let g = days[days.length - 1]
      if (!g || g.day !== t.occurred_on) { g = { day: t.occurred_on, list: [], endBal: running }; days.push(g) }
      g.list.push(t)
      running -= txnEffectOn(account.id, t)
    }
    return { balance, inM, outM, days: days.slice(0, 90), count: mine.length }
  }, [account, data.transactions, today])

  if (!ready) return <div className="page" />
  if (!account || !view) return <Navigate to="/accounts" replace />
  const cur = account.currency

  return (
    <div className="page">
      <PageHead title={account.name} back="/accounts" right={<button type="button" className="pill" onClick={() => setEditing(true)}>编辑</button>} />
      <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div className="row" style={{ gap: 12 }}>
          <AccountBadge account={account} large />
          <div className="grow">
            <div className="label">{GROUP_LABEL[account.group]}{account.archived ? ' · 已停用' : ''} · 现在余额</div>
            <div className={`big num ${view.balance < 0 ? 'danger-text' : ''}`}>{formatMoney(view.balance, cur)}</div>
            {cur === 'CNY' && <div className="label num">≈ {formatMoney(toMyrMinor(view.balance, 'CNY', todayFx), 'MYR')}</div>}
          </div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <div className="grow"><div className="label">本月流入</div><div className="amt num in">+{formatMoney(view.inM, cur)}</div></div>
          <div className="grow"><div className="label">本月流出</div><div className="amt num">-{formatMoney(view.outM, cur)}</div></div>
          <div className="grow"><div className="label">起始余额</div><div className="amt num muted">{formatMoney(account.opening_minor, cur)}</div></div>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <button type="button" className="pill grow soft" onClick={() => nav(`/ledger/new?kind=expense&acc=${account.id}`)}>记一笔</button>
          <button type="button" className="pill grow soft" onClick={() => nav(`/ledger/new?kind=transfer&acc=${account.id}`)}>转账</button>
          <button type="button" className="pill grow soft" onClick={() => setEditing(true)}>校正余额</button>
        </div>
      </div>

      {view.count === 0 && <div className="empty">这个账户还没有记录。</div>}
      {view.days.map(({ day, list, endBal }) => (
        <div key={day} className="card" style={{ padding: '10px 14px' }}>
          <div className="section-title">
            <span>{day === today ? '今天' : shortDateZh(day)} {weekdayZh(day)}</span>
            <span className="muted num">当天结余 {formatMoney(endBal, cur)}</span>
          </div>
          {list.map((t) => (
            <TxnRow key={t.id} t={t} cats={data.categories} accounts={data.accounts} today={today} onClick={() => nav(`/ledger/edit/${t.id}`)} />
          ))}
        </div>
      ))}
      {view.count > 0 && view.days.length === 90 && <div className="sort-hint">只显示最近 90 天有记录的日子</div>}

      {editing && <AccountSheet account={account} maxSort={Math.max(0, ...data.accounts.map((a) => a.sort))} onClose={() => setEditing(false)} />}
    </div>
  )
}
