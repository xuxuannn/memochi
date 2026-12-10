import { useState } from 'react'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { Sheet } from '../components/Sheet'
import { goalProgress } from '../lib/ledger'
import { formatMoney, minorToInput, parseAmountInput } from '../lib/money'
import { monthOf } from '../lib/dates'
import { newId } from '../data/backend'
import type { SavingsGoal } from '../lib/types'

export function Goals() {
  const { data, todayFx, today } = useData()
  const [editing, setEditing] = useState<SavingsGoal | 'new' | null>(null)
  const [depositFor, setDepositFor] = useState<SavingsGoal | null>(null)
  const goals = data.savings_goals.map((g) => ({ g, ...goalProgress(g, data.goal_deposits, data.accounts, data.transactions, todayFx) }))
  const totalSaved = goals.reduce((s, x) => s + x.savedMyr, 0)
  const thisMonth = data.goal_deposits.filter((d) => monthOf(d.occurred_on) === monthOf(today)).reduce((s, d) => s + d.amount_minor, 0)

  return (
    <div className="page">
      <PageHead title="储蓄目标" back={true} right={<button type="button" className="pill" onClick={() => setEditing('new')}>+ 新目标</button>} />
      <div className="card" style={{ background: 'var(--goal)', color: 'var(--goal-ink)' }}>
        <div className="label" style={{ color: 'inherit', opacity: 0.8 }}>一共存了</div>
        <div className="big num">{formatMoney(totalSaved, 'MYR', { decimals: false })}</div>
        {thisMonth > 0 && <div className="label" style={{ color: 'inherit', opacity: 0.8 }}>这个月存入 {formatMoney(thisMonth, 'MYR')}</div>}
      </div>
      {goals.length === 0 && <div className="card empty">还没有目标。点右上角"+ 新目标"，例如旅行基金 RM 3,000。</div>}
      {goals.map(({ g, savedMyr, leftMyr }) => {
        const pct = Math.min(100, Math.round((savedMyr / g.target_minor) * 100))
        const linked = g.account_id ? data.accounts.find((a) => a.id === g.account_id) : null
        return (
          <div key={g.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="between">
              <button type="button" style={{ background: 'none', border: 0, padding: 0, fontSize: 15, fontWeight: 800 }} onClick={() => setEditing(g)}>{g.name}</button>
              <span className="num" style={{ fontWeight: 800 }}>{pct}%</span>
            </div>
            <div className="bar" style={{ height: 8 }}><span style={{ width: `${pct}%`, background: 'var(--goal)' }} /></div>
            <div className="between label num">
              <span>{formatMoney(savedMyr, 'MYR', { decimals: false })} / {formatMoney(g.target_minor, 'MYR', { decimals: false })}</span>
              <span>{leftMyr === 0 ? '完成啦' : `还差 ${formatMoney(leftMyr, 'MYR', { decimals: false })}`}{g.due_on ? ` · 目标 ${g.due_on.slice(0, 4)}年${Number(g.due_on.slice(5, 7))}月` : ''}</span>
            </div>
            {linked ? (
              <span className="label">跟着「{linked.name}」的余额走</span>
            ) : (
              <button type="button" className="pill ink" style={{ height: 32, alignSelf: 'flex-start' }} onClick={() => setDepositFor(g)}>存一笔</button>
            )}
          </div>
        )
      })}
      {editing && <GoalSheet goal={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {depositFor && <DepositSheet goal={depositFor} onClose={() => setDepositFor(null)} />}
    </div>
  )
}

function GoalSheet({ goal, onClose }: { goal: SavingsGoal | null; onClose: () => void }) {
  const { data, saveGoal, del } = useData()
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? minorToInput(goal.target_minor) : '')
  const [accountId, setAccountId] = useState<string | null>(goal?.account_id ?? null)
  const [due, setDue] = useState(goal?.due_on ?? '')
  const targetMinor = parseAmountInput(target)

  async function save() {
    if (!name.trim() || !targetMinor) return
    await saveGoal({ id: goal?.id ?? newId(), name: name.trim(), target_minor: targetMinor, account_id: accountId, due_on: due || null })
    onClose()
  }

  return (
    <Sheet title={goal ? '编辑目标' : '新目标'} onClose={onClose}>
      <div className="card form">
        <label>名称<input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="旅行基金" /></label>
        <label>目标金额（RM）<input className="field num" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} placeholder="3000" /></label>
        <label>截止日期（可不填）<input className="field" type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
        <span className="label">怎么算存了多少</span>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={accountId === null} onClick={() => setAccountId(null)}>手动"存一笔"</button>
          {data.accounts.filter((a) => !a.archived).map((a) => (
            <button key={a.id} type="button" className="chip" aria-pressed={accountId === a.id} onClick={() => setAccountId(a.id)}>跟着 {a.name} 余额</button>
          ))}
        </div>
        <button type="button" className="pill accent" onClick={save} disabled={!name.trim() || !targetMinor}>保存</button>
        {goal && (
          <button type="button" className="pill danger-text" onClick={async () => { if (window.confirm(`删除目标「${goal.name}」？`)) { await del('savings_goals', goal.id); onClose() } }}>删除目标</button>
        )}
      </div>
    </Sheet>
  )
}

function DepositSheet({ goal, onClose }: { goal: SavingsGoal; onClose: () => void }) {
  const { addDeposit, today, data, del } = useData()
  const [amt, setAmt] = useState('')
  const [withdraw, setWithdraw] = useState(false)
  const minor = parseAmountInput(amt)
  const history = data.goal_deposits.filter((d) => d.goal_id === goal.id).sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))
  return (
    <Sheet title={`存进「${goal.name}」`} onClose={onClose}>
      <div className="card form">
        <div className="chips">
          <button type="button" className="chip" aria-pressed={!withdraw} onClick={() => setWithdraw(false)}>存入</button>
          <button type="button" className="chip" aria-pressed={withdraw} onClick={() => setWithdraw(true)}>取出</button>
        </div>
        <label>金额（RM）<input className="field num" inputMode="decimal" autoFocus value={amt} onChange={(e) => setAmt(e.target.value)} /></label>
        <button type="button" className="pill accent" disabled={!minor} onClick={async () => { if (!minor) return; await addDeposit({ goal_id: goal.id, amount_minor: withdraw ? -minor : minor, occurred_on: today }); onClose() }}>
          {withdraw ? '取出' : '存入'}
        </button>
      </div>
      {history.length > 0 && (
        <div className="card" style={{ padding: '10px 14px' }}>
          <div className="section-title"><span>记录</span></div>
          {history.map((d) => (
            <div key={d.id} className="list-row">
              <span className="grow s">{d.occurred_on}</span>
              <span className={`amt num ${d.amount_minor > 0 ? 'in' : ''}`}>{d.amount_minor > 0 ? '+' : ''}{formatMoney(d.amount_minor, 'MYR')}</span>
              <button type="button" className="chip" style={{ height: 26 }} onClick={() => del('goal_deposits', d.id)}>删</button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  )
}
