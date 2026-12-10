import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { TxnRow, txnTitle } from '../components/TxnRow'
import { shortDateZh, weekdayZh } from '../lib/dates'
import { toMyrMinor, formatMoney } from '../lib/money'

export function TxnList() {
  const { data, today } = useData()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const groups = useMemo(() => {
    const query = q.trim().toLowerCase()
    const list = [...data.transactions]
      .filter((t) => !query || txnTitle(t, data.categories, data.accounts).toLowerCase().includes(query))
      .sort((a, b) => (b.occurred_on + (b.created_at ?? '')).localeCompare(a.occurred_on + (a.created_at ?? '')))
    const map = new Map<string, typeof list>()
    for (const t of list) map.set(t.occurred_on, [...(map.get(t.occurred_on) ?? []), t])
    return [...map.entries()].slice(0, 120)
  }, [data, q])

  return (
    <div className="page">
      <PageHead title="全部记录" back="/ledger" />
      <input className="field" placeholder="搜索分类或备注" value={q} onChange={(e) => setQ(e.target.value)} />
      {groups.length === 0 && <div className="empty">没有记录</div>}
      {groups.map(([day, list]) => {
        const out = list.filter((t) => t.kind === 'expense').reduce((s, t) => s + toMyrMinor(t.amount_minor, t.currency, t.fx_to_myr), 0)
        return (
          <div key={day} className="card" style={{ padding: '10px 14px' }}>
            <div className="section-title">
              <span>{day === today ? '今天' : shortDateZh(day)} {weekdayZh(day)}</span>
              <span className="muted num">{out ? `花了 ${formatMoney(out, 'MYR')}` : ''}</span>
            </div>
            {list.map((t) => (
              <TxnRow key={t.id} t={t} cats={data.categories} accounts={data.accounts} today={today} onClick={() => nav(`/ledger/edit/${t.id}`)} />
            ))}
          </div>
        )
      })}
    </div>
  )
}
