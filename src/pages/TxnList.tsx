import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { txnTitle } from '../components/TxnRow'
import { DayGroup, groupByDay } from '../components/DayGroup'

export function TxnList() {
  const { data, today } = useData()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const groups = useMemo(() => {
    const query = q.trim().toLowerCase()
    const list = [...data.transactions]
      .filter((t) => !query || txnTitle(t, data.categories, data.accounts).toLowerCase().includes(query))
    return groupByDay(list).slice(0, 120)
  }, [data, q])

  return (
    <div className="page">
      <PageHead title="全部记录" back="/ledger" />
      <input className="field" placeholder="搜索分类或备注" value={q} onChange={(e) => setQ(e.target.value)} />
      {groups.length === 0 && <div className="empty">没有记录</div>}
      <div className="recent-list">
        {groups.map(([day, list]) => (
          <DayGroup key={day} day={day} list={list} today={today} cats={data.categories} accounts={data.accounts} onOpen={(t) => nav(`/ledger/edit/${t.id}`)} />
        ))}
      </div>
    </div>
  )
}
