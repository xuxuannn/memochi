import { useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useData } from '../data/store'
import { Keypad, pressKey } from '../components/Keypad'
import { AccountPicker } from '../components/AccountPicker'
import { useToast } from '../components/UndoToast'
import { formatMoney, minorToInput, parseAmountInput, currencySymbol, toMyrMinor } from '../lib/money'
import { budgetProgress, monthTotalMyr } from '../lib/ledger'
import { monthOf, shortDateZh } from '../lib/dates'
import type { Category, Transaction, TxnKind } from '../lib/types'

const rm = (minor: number) => Math.round(minor / 100).toLocaleString('en-US')

export function Entry() {
  const { data, today, addTxn, put, del, fx, ready, resolveIntake } = useData()
  const nav = useNavigate()
  const toast = useToast()
  const { id: editId } = useParams()
  const [params] = useSearchParams()
  const editing = editId ? data.transactions.find((t) => t.id === editId) : undefined
  const cats = data.categories
  const accounts = useMemo(
    () => data.accounts.filter((a) => !a.archived || a.id === editing?.account_id || a.id === editing?.to_account_id).sort((a, b) => a.sort - b.sort),
    [data.accounts, editing],
  )

  // prefill from 待整理: ?amount=1250&acc=…&date=…&note=…&cat=<小类 or 大类 id>&intake=…&idx=0
  const intakeId = params.get('intake')
  const intakeIdx = Number(params.get('idx') ?? 0)
  const prefillAmount = Number(params.get('amount')) || 0
  const prefillCat = cats.find((c) => c.id === params.get('cat'))
  const editMajor = editing?.category_id ? cats.find((c) => c.id === editing.category_id) : prefillCat
  const [kind, setKind] = useState<TxnKind>(editing?.kind ?? ((params.get('kind') as TxnKind) || 'expense'))
  const [majorId, setMajorId] = useState<string | null>(editMajor ? (editMajor.parent_id ?? editMajor.id) : params.get('cat'))
  const [subId, setSubId] = useState<string | null>(editMajor?.parent_id ? editMajor.id : null)
  const [raw, setRaw] = useState(editing ? minorToInput(editing.amount_minor) : prefillAmount > 0 ? minorToInput(prefillAmount) : '')
  const [accountId, setAccountId] = useState<string | null>(editing?.account_id ?? params.get('acc'))
  const [toAccountId, setToAccountId] = useState<string | null>(editing?.to_account_id ?? null)
  const [toRaw, setToRaw] = useState(editing?.to_amount_minor ? minorToInput(editing.to_amount_minor) : '')
  const [date, setDate] = useState(editing?.occurred_on ?? (/^\d{4}-\d{2}-\d{2}$/.test(params.get('date') ?? '') ? params.get('date')! : today))
  const [note, setNote] = useState(editing?.note ?? params.get('note') ?? '')
  const [busy, setBusy] = useState(false)

  const majors = cats.filter((c) => c.kind === kind && c.parent_id === null).sort((a, b) => a.sort - b.sort)
  const major: Category | undefined = majors.find((c) => c.id === majorId) ?? (kind === 'transfer' ? undefined : majors[0])
  const subs = major ? cats.filter((c) => c.parent_id === major.id).sort((a, b) => a.sort - b.sort) : []

  // default 小类: the one used most recently in this 大类, else the first
  const recentSub = useMemo(() => {
    if (!major) return undefined
    const ids = new Set(subs.map((s) => s.id))
    const last = [...data.transactions].filter((t) => t.category_id && ids.has(t.category_id)).sort((a, b) => (b.created_at ?? b.occurred_on).localeCompare(a.created_at ?? a.occurred_on))[0]
    return last?.category_id ?? subs[0]?.id
  }, [major, subs, data.transactions])
  const sub = subs.find((s) => s.id === subId) ?? subs.find((s) => s.id === recentSub)

  const defaultAccount = major?.last_account_id && accounts.some((a) => a.id === major.last_account_id) ? major.last_account_id : accounts[0]?.id
  const account = accounts.find((a) => a.id === (accountId ?? defaultAccount))
  const toAccount = accounts.find((a) => a.id === toAccountId)
  const amount = parseAmountInput(raw)
  const crossCurrency = kind === 'transfer' && account && toAccount && account.currency !== toAccount.currency
  const suggestedTo = crossCurrency && amount
    ? Math.round((toMyrMinor(amount, account!.currency, fx(account!.currency, date)) / (toAccount!.currency === 'MYR' ? 1 : fx('CNY', date))))
    : null
  const toAmount = crossCurrency ? (parseAmountInput(toRaw) ?? suggestedTo) : amount

  const canSubmit = !!amount && !!account && !busy && (kind !== 'transfer' ? !!major : !!toAccount && toAccount.id !== account.id && !!toAmount)

  const budgetLine = (() => {
    if (!major) return ''
    if (kind === 'income') return `本月 +${rm(monthTotalMyr('income', monthOf(date), data.transactions, cats, major.id).totalMyr)}`
    const p = budgetProgress(major.id, monthOf(date), data.transactions, data.budgets, cats)
    return p.limitMyr ? `本月 ${rm(p.spentMyr)} / ${rm(p.limitMyr)}${p.level === 'over' ? ' 超支' : ''}` : `本月已花 ${rm(p.spentMyr)}`
  })()

  function switchKind(k: TxnKind) {
    setKind(k)
    setMajorId(null)
    setSubId(null)
  }

  async function submit() {
    if (!canSubmit || !amount || !account) return
    setBusy(true)
    const base = {
      kind,
      amount_minor: amount,
      currency: account.currency,
      account_id: account.id,
      occurred_on: date,
      note: note.trim() || null,
      category_id: kind === 'transfer' ? null : (sub?.id ?? major!.id),
      to_account_id: kind === 'transfer' ? toAccount!.id : null,
      to_amount_minor: kind === 'transfer' ? toAmount : null,
    }
    try {
      if (editing) {
        const changedFx = editing.currency !== base.currency || editing.occurred_on !== base.occurred_on
        const updated: Transaction = { ...editing, ...base, fx_to_myr: changedFx ? fx(base.currency, date) : editing.fx_to_myr }
        await put('transactions', updated)
        toast('已保存修改')
      } else {
        const t = await addTxn(intakeId ? { ...base, source: 'ai', intake_id: intakeId } : base)
        if (intakeId) await resolveIntake(intakeId, intakeIdx)
        const what = kind === 'transfer' ? '转账' : (sub?.name ?? major!.name)
        toast(`已记一笔：${what} ${formatMoney(amount, account.currency)}`, () => del('transactions', t.id))
      }
      nav(-1)
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    if (!editing) return
    if (!window.confirm('删除这一笔？')) return
    const copy = editing
    await del('transactions', editing.id)
    toast('已删除', () => put('transactions', copy))
    nav(-1)
  }

  if (!ready) return <div className="page no-nav" />
  if (editId && !editing) {
    return (
      <div className="page no-nav">
        <div className="empty">找不到这一笔（可能已经删除了）。</div>
        <button type="button" className="pill" onClick={() => nav('/ledger')}>回记账</button>
      </div>
    )
  }

  return (
    <div className="page no-nav">
      <div className="between" style={{ minHeight: 44 }}>
        <button type="button" className="pill" onClick={() => nav(-1)}>取消</button>
        <div className="seg" role="group" aria-label="类型">
          {(['expense', 'income', 'transfer'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => switchKind(k)} style={{ padding: '0 14px' }}>
              {k === 'expense' ? '支出' : k === 'income' ? '收入' : '转账'}
            </button>
          ))}
        </div>
      </div>

      <div className="card lg" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {kind === 'transfer' ? (
          <>
            <div className="form">
              <span className="label">从哪个账户</span>
              <AccountPicker label="转出账户" accounts={accounts} value={account?.id ?? null} onChange={setAccountId} />
              <span className="label">转到哪个账户 · 不算支出也不算收入</span>
              <AccountPicker label="转入账户" accounts={accounts.filter((a) => a.id !== account?.id)} value={toAccountId} onChange={setToAccountId} />
            </div>
          </>
        ) : (
          <>
            <div className="hscroll" role="group" aria-label="大类">
              {majors.map((c) => (
                <button key={c.id} type="button" className={`cat-chip cat-${c.color}`} aria-pressed={c.id === major?.id} onClick={() => { setMajorId(c.id); setSubId(null); setAccountId(null) }}>
                  {c.name}
                </button>
              ))}
            </div>
            {major && (
              <div className="form" style={{ gap: 6 }}>
                <span className="label">{major.name}{subs.length ? ' · 小类' : ''}　<span style={{ fontWeight: 600 }}>{budgetLine}</span></span>
                {subs.length > 0 && (
                  <div className="chips" role="group" aria-label="小类">
                    {subs.map((s) => (
                      <button key={s.id} type="button" className={`sub-chip cat-${major.color}`} aria-pressed={s.id === sub?.id} onClick={() => setSubId(s.id)}>
                        {s.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}

        <div className="amount-display" aria-live="polite">
          {/[+\-×]/.test(raw) && <span className="expr num">{raw}</span>}
          <span className="cur" data-testid="currency">{account ? currencySymbol(account.currency) : ''}</span>
          <span className="val num" data-testid="amount">{amount ? formatMoney(amount, 'MYR').replace('RM ', '') : raw && !/[+\-×]$/.test(raw) ? '—' : '0.00'}</span>
        </div>

        {crossCurrency && (
          <label className="form" style={{ gap: 5 }}>
            <span className="label">到账金额（{toAccount!.name}，{currencySymbol(toAccount!.currency)}）· 以实际到账为准</span>
            <input className="field num" inputMode="decimal" placeholder={suggestedTo ? minorToInput(suggestedTo) : ''} value={toRaw} onChange={(e) => setToRaw(e.target.value)} />
          </label>
        )}

        {kind !== 'transfer' && <AccountPicker accounts={accounts} value={account?.id ?? null} onChange={setAccountId} />}

        <div className="row">
          <label className="chip" style={{ display: 'flex', alignItems: 'center', position: 'relative', background: 'var(--chip)', fontWeight: 600, flex: '0 0 auto' }}>
            {date === today ? `今天 ${shortDateZh(date).replace('月', '/').replace('日', '')}` : shortDateZh(date)}
            <input type="date" aria-label="日期" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} style={{ position: 'absolute', inset: 0, opacity: 0 }} />
          </label>
          <input className="field" aria-label="备注" placeholder="备注（可不写）" value={note} onChange={(e) => setNote(e.target.value)} style={{ height: 32 }} />
        </div>
        {editing && (
          <div className="between">
            <span className="label">{editing.source === 'recurring' ? '固定扣款自动记的' : editing.source === 'ai' ? 'AI 记的' : ''}</span>
            <button type="button" className="pill danger-text" style={{ height: 30, background: 'var(--card-soft)' }} onClick={remove}>删除这一笔</button>
          </div>
        )}
      </div>

      <Keypad onKey={(k) => setRaw((r) => pressKey(r, k))} onDone={submit} canSubmit={canSubmit} />
    </div>
  )
}
