import { useState } from 'react'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { Sheet } from '../components/Sheet'
import { AccountPicker } from '../components/AccountPicker'
import { formatMoney, minorToInput, parseAmountInput } from '../lib/money'
import { describeRule, firstOccurrenceFrom } from '../lib/recurring'
import { shortDateZh } from '../lib/dates'
import { newId } from '../data/backend'
import type { RecurringFreq, RecurringRule } from '../lib/types'

export function RecurringSettings() {
  const { data } = useData()
  const [editing, setEditing] = useState<RecurringRule | 'new' | null>(null)
  const rules = [...data.recurring_rules].sort((a, b) => Number(b.active) - Number(a.active) || a.next_on.localeCompare(b.next_on))
  return (
    <div className="page">
      <PageHead title="固定扣款" back={true} right={<button type="button" className="pill" onClick={() => setEditing('new')}>+ 新增</button>} />
      <div className="label" style={{ paddingLeft: 6, lineHeight: 1.6 }}>到了那天会自动记一笔，在"今天"里提示。记错了可以点开那一笔改或删。</div>
      <div className="card" style={{ padding: '4px 14px' }}>
        {rules.length === 0 && <div className="empty">还没有固定扣款</div>}
        {rules.map((r) => (
          <button key={r.id} type="button" className="list-row" onClick={() => setEditing(r)}>
            <span className="grow">
              <span className={`t ${r.active ? '' : 'muted'}`}>{r.name}{r.active ? '' : '（已暂停）'}</span>
              <span className="s">{describeRule(r)} · {data.accounts.find((a) => a.id === r.template.account_id)?.name}{r.active ? ` · 下次 ${shortDateZh(r.next_on)}` : ''}</span>
            </span>
            <span className="amt num">{formatMoney(r.template.amount_minor, r.template.currency)}</span>
          </button>
        ))}
      </div>
      {editing && <RuleSheet rule={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function RuleSheet({ rule, onClose }: { rule: RecurringRule | null; onClose: () => void }) {
  const { data, saveRule, del, today } = useData()
  const accounts = data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort)
  const [name, setName] = useState(rule?.name ?? '')
  const [kind, setKind] = useState<'expense' | 'income'>(rule?.template.kind ?? 'expense')
  const [amount, setAmount] = useState(rule ? minorToInput(rule.template.amount_minor) : '')
  const [accountId, setAccountId] = useState<string | null>(rule?.template.account_id ?? accounts[0]?.id ?? null)
  const [categoryId, setCategoryId] = useState<string | null>(rule?.template.category_id ?? null)
  const [freq, setFreq] = useState<RecurringFreq>(rule?.freq ?? 'monthly')
  const [day, setDay] = useState(rule?.day ?? Number(today.slice(8)))
  const [month, setMonth] = useState(rule?.month ?? Number(today.slice(5, 7)))
  const [active, setActive] = useState(rule?.active ?? true)
  const account = accounts.find((a) => a.id === accountId)
  const majors = data.categories.filter((c) => c.kind === kind && !c.parent_id).sort((a, b) => a.sort - b.sort)
  const minor = parseAmountInput(amount)
  const ok = name.trim() && minor && account && categoryId

  async function save() {
    if (!ok || !account || !minor || !categoryId) return
    const timing = { freq, day, month: freq === 'yearly' ? month : null }
    const timingChanged = !rule || rule.freq !== freq || rule.day !== day || (rule.month ?? null) !== timing.month || (!rule.active && active)
    await saveRule({
      id: rule?.id ?? newId(),
      name: name.trim(),
      ...timing,
      template: { kind, amount_minor: minor, currency: account.currency, account_id: account.id, category_id: categoryId, note: name.trim() },
      next_on: timingChanged ? firstOccurrenceFrom(timing, today) : rule!.next_on,
      active,
    })
    onClose()
  }

  const dayOptions = freq === 'weekly' ? [1, 2, 3, 4, 5, 6, 7] : Array.from({ length: 31 }, (_, i) => i + 1)

  return (
    <Sheet title={rule ? '编辑固定扣款' : '新固定扣款'} onClose={onClose}>
      <div className="card form">
        <label>名称<input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="Spotify / 电话费" /></label>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={kind === 'expense'} onClick={() => { setKind('expense'); setCategoryId(null) }}>支出</button>
          <button type="button" className="chip" aria-pressed={kind === 'income'} onClick={() => { setKind('income'); setCategoryId(null) }}>收入</button>
        </div>
        <label>金额（{account?.currency === 'CNY' ? '¥' : 'RM'}）<input className="field num" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
        <span className="label">账户</span>
        <AccountPicker accounts={accounts} value={accountId} onChange={setAccountId} />
        <span className="label">分类</span>
        <div className="form" style={{ gap: 6 }}>
          {majors.map((m) => {
            const subs = data.categories.filter((c) => c.parent_id === m.id).sort((a, b) => a.sort - b.sort)
            return (
              <div key={m.id} className="chips">
                <button type="button" className={`sub-chip cat-${m.color}`} aria-pressed={categoryId === m.id} onClick={() => setCategoryId(m.id)} style={{ fontWeight: 800 }}>{m.name}</button>
                {subs.map((s) => <button key={s.id} type="button" className={`sub-chip cat-${m.color}`} aria-pressed={categoryId === s.id} onClick={() => setCategoryId(s.id)}>{s.name}</button>)}
              </div>
            )
          })}
        </div>
        <span className="label">多久一次</span>
        <div className="chips">
          {([['monthly', '每月'], ['weekly', '每周'], ['yearly', '每年']] as const).map(([f, l]) => (
            <button key={f} type="button" className="chip" aria-pressed={freq === f} onClick={() => { setFreq(f); setDay(f === 'weekly' ? 1 : day > 31 ? 1 : day) }}>{l}</button>
          ))}
        </div>
        <div className="row">
          {freq === 'yearly' && (
            <select className="field" value={month} onChange={(e) => setMonth(Number(e.target.value))} aria-label="月份">
              {Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1} 月</option>)}
            </select>
          )}
          <select className="field" value={Math.min(day, freq === 'weekly' ? 7 : 31)} onChange={(e) => setDay(Number(e.target.value))} aria-label="哪一天">
            {dayOptions.map((d) => (
              <option key={d} value={d}>{freq === 'weekly' ? `周${'一二三四五六日'[d - 1]}` : d === 31 && freq === 'monthly' ? '31 号（短的月份记在最后一天）' : `${d} 号`}</option>
            ))}
          </select>
        </div>
        {rule && (
          <button type="button" className="chip" aria-pressed={!active} onClick={() => setActive(!active)} style={{ alignSelf: 'flex-start' }}>{active ? '暂停' : '已暂停 · 点一下恢复'}</button>
        )}
        <button type="button" className="pill accent" disabled={!ok} onClick={save}>保存</button>
        {rule && (
          <button type="button" className="pill danger-text" onClick={async () => { if (window.confirm(`删除「${rule.name}」？已经记的那些笔会保留。`)) { await del('recurring_rules', rule.id); onClose() } }}>删除</button>
        )}
      </div>
    </Sheet>
  )
}
