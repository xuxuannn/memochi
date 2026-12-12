import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { Sheet } from '../components/Sheet'
import { AccountBadge } from '../components/AccountBadge'
import { SortableList, useLongPress } from '../components/Sortable'
import { resort } from '../lib/reorder'
import { accountBalanceMinor, assetSummary, countsInTotal } from '../lib/ledger'
import { MASK } from '../lib/useHideAmounts'
import { IconEye, IconEyeOff } from '../components/Icons'
import { formatMoney, minorToInput, parseAmountInput, toMyrMinor } from '../lib/money'
import { GROUP_LABEL, groupAccounts, groupNameOf } from '../lib/defaults'
import { describeRule } from '../lib/recurring'
import { newId } from '../data/backend'
import type { Account, AccountGroup, Transaction } from '../lib/types'

export function Accounts() {
  const { data, todayFx, saveAccount } = useData()
  const nav = useNavigate()
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const active = data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort)
  const archived = data.accounts.filter((a) => a.archived)
  const sum = assetSummary(active, data.transactions, todayFx)
  const left = active.filter((a) => !countsInTotal(a))
  // 每次打开都先显示金额，点小眼睛才遮住
  const [hidden, setHidden] = useState(false)
  const money = (minor: number, cur: Account['currency'], opts?: { decimals?: boolean }) => (hidden ? MASK : formatMoney(minor, cur, opts))
  const rules = data.recurring_rules.filter((r) => r.active)
  const monthlyTotal = rules.filter((r) => r.freq === 'monthly' && r.template.kind === 'expense').reduce((s, r) => s + toMyrMinor(r.template.amount_minor, r.template.currency, todayFx), 0)

  const groups = groupAccounts(active)
  const [closed, setClosed] = useState<Set<string>>(new Set())
  const toggleGroup = (name: string) => setClosed((prev) => {
    const next = new Set(prev)
    if (next.has(name)) next.delete(name)
    else next.add(name)
    return next
  })

  const [sorting, setSorting] = useState(false)
  const press = useLongPress(() => setSorting(true))

  async function reorder(group: Account[], ordered: Account[]) {
    const base = Math.min(...group.map((x) => x.sort))
    for (const acc of resort(ordered, base)) await saveAccount(acc)
  }

  return (
    <div className="page">
      <PageHead title="账户与资产" back="/ledger" right={
        <div className="row" style={{ gap: 6 }}>
          {active.length > 1 && <button type="button" className={`pill${sorting ? ' ink' : ''}`} onClick={() => setSorting(!sorting)}>{sorting ? '完成' : '排序'}</button>}
          {!sorting && <button type="button" className="pill" onClick={() => setEditing('new')}>+ 账户</button>}
        </div>
      } />
      {sorting && <div className="sort-hint">按住右边的 ≡ 上下拖动，调整顺序</div>}
      <div className="net-card">
        <div className="net-label">
          净资产
          <button type="button" className="eye-btn" aria-label={hidden ? '显示金额' : '隐藏金额'} aria-pressed={hidden} onClick={() => setHidden(!hidden)}>
            {hidden ? <IconEyeOff /> : <IconEye />}
          </button>
        </div>
        <div className="net-total num">{money(sum.allInMyr, 'MYR')}</div>
        <div className="net-split num">
          <span>总资产 {money(sum.assetsMyr, 'MYR')}</span>
          <span>总负债 {money(sum.liabilitiesMyr, 'MYR')}</span>
        </div>
        {left.length > 0 && <div className="net-note">没算进：{left.map((a) => a.name).join('、')}</div>}
      </div>

      {groups.map(({ name, list }) => {
        const allCny = list.every((a) => a.currency === 'CNY')
        const subMyr = list.reduce((s, a) => s + toMyrMinor(accountBalanceMinor(a, data.transactions), a.currency, todayFx), 0)
        const subCny = allCny ? list.reduce((s, a) => s + accountBalanceMinor(a, data.transactions), 0) : 0
        const isOpen = sorting || !closed.has(name)
        return (
          <section key={name} className="acct-group">
            <button type="button" className="acct-group-head" aria-expanded={isOpen} onClick={() => toggleGroup(name)}>
              <span className="n">{name} <span className="c">({list.length})</span></span>
              <span className="b num">
                余额: {allCny ? money(subCny, 'CNY') : money(subMyr, 'MYR')}
                <svg className="chev" width="12" height="12" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
              </span>
            </button>
            {isOpen && (
              <div className="acct-card">
                {sorting ? (
                  <SortableList
                    items={list}
                    keyOf={(a) => a.id}
                    label={(a) => a.name}
                    onReorder={(ordered) => reorder(list, ordered)}
                    render={(a) => (
                      <div className="acct-row">
                        <AccountBadge account={a} large />
                        <span className="mid"><span className="t">{a.name}</span></span>
                        <span className="right"><span className="a num muted">{money(accountBalanceMinor(a, data.transactions), a.currency)}</span></span>
                      </div>
                    )}
                  />
                ) : list.map((a) => {
                  const bal = accountBalanceMinor(a, data.transactions)
                  const sub = [a.currency === 'CNY' ? '人民币' : '', !countsInTotal(a) ? '不算进净资产' : ''].filter(Boolean).join(' · ')
                  return (
                    <button key={a.id} type="button" className="acct-row no-select" {...press} onClick={() => { if (!press.wasLongPress()) nav(`/accounts/${a.id}`) }}>
                      <AccountBadge account={a} large />
                      <span className="mid">
                        <span className="t">{a.name}</span>
                        {sub && <span className="s">{sub}</span>}
                      </span>
                      <span className="right">
                        <span className={`a num ${bal < 0 && !hidden ? 'expense-text' : ''}`}>{money(bal, a.currency)}</span>
                        {a.currency === 'CNY' && !hidden && <span className="s num">{formatMoney(toMyrMinor(bal, 'CNY', todayFx), 'MYR')}</span>}
                      </span>
                    </button>
                  )
                })}
              </div>
            )}
          </section>
        )
      })}
      {active.some((a) => a.currency === 'CNY') && <div className="sort-hint num">今天汇率 ¥1 = RM {todayFx.toFixed(4)}</div>}

      <button type="button" className="pill ink" style={{ height: 44 }} onClick={() => nav('/ledger/new?kind=transfer')}>转账 / 马币换人民币</button>

      <div className="card" style={{ padding: '10px 14px' }}>
        <div className="section-title">
          <span>固定扣款</span>
          <button type="button" className="muted" style={{ background: 'none', border: 0, fontSize: 12, fontWeight: 600, padding: 0 }} onClick={() => nav('/settings/recurring')}>
            {monthlyTotal ? `每月 ${formatMoney(monthlyTotal, 'MYR')} · ` : ''}管理
          </button>
        </div>
        {rules.length === 0 && <div className="empty">还没有。订阅、电话费可以设成每月自动记一笔。</div>}
        {rules.map((r) => (
          <div key={r.id} className="list-row">
            <span className="grow">
              <span className="t">{r.name}</span>
              <span className="s">{describeRule(r)} · {data.accounts.find((a) => a.id === r.template.account_id)?.name}</span>
            </span>
            <span className="amt num">{formatMoney(r.template.amount_minor, r.template.currency)}</span>
          </div>
        ))}
      </div>

      {!sorting && <div className="sort-hint">点账户看它的记录和余额变化 · 长按可以排序</div>}

      {archived.length > 0 && (
        <div className="card" style={{ padding: '10px 14px' }}>
          <div className="section-title"><span className="muted">已停用</span></div>
          {archived.map((a) => (
            <button key={a.id} type="button" className="list-row" onClick={() => nav(`/accounts/${a.id}`)}>
              <span style={{ opacity: 0.5 }}><AccountBadge account={a} /></span>
              <span className="grow t muted">{a.name}</span>
              <span className="amt num muted">{money(accountBalanceMinor(a, data.transactions), a.currency)}</span>
            </button>
          ))}
        </div>
      )}

      {editing && <AccountSheet account={editing === 'new' ? null : editing} maxSort={Math.max(0, ...data.accounts.map((a) => a.sort))} onClose={() => setEditing(null)} />}
    </div>
  )
}

export function AccountSheet({ account, maxSort, onClose }: { account: Account | null; maxSort: number; onClose: () => void }) {
  const { saveAccount, data, putMany, del } = useData()
  const nav = useNavigate()
  const [name, setName] = useState(account?.name ?? '')
  const [currency, setCurrency] = useState<Account['currency']>(account?.currency ?? 'MYR')
  const groupNames = groupAccounts(data.accounts.filter((a) => !a.archived)).map((g) => g.name)
  const [groupName, setGroupName] = useState(account ? groupNameOf(account) : groupNames[0] ?? '钱包')
  const [newGroup, setNewGroup] = useState(false)
  // the fixed type the database still keeps (and the badge colour uses)
  const group: AccountGroup = currency === 'CNY' ? 'cny' : account && account.group !== 'cny' ? account.group : 'ewallet_bank'
  const groupFinal = groupName.trim() || GROUP_LABEL[group]
  const [opening, setOpening] = useState(account ? minorToInput(Math.abs(account.opening_minor)) : '')
  const [negative, setNegative] = useState((account?.opening_minor ?? 0) < 0)
  const [inTotal, setInTotal] = useState(account ? countsInTotal(account) : true)
  const used = account ? data.transactions.some((t) => t.account_id === account.id || t.to_account_id === account.id) : false
  const currencyLocked = !!account && used && account.currency !== currency
  // money that moved through the account in Memochi's records (balance without the opening amount)
  const flow = account ? accountBalanceMinor(account, data.transactions) - account.opening_minor : 0
  // with records already in, asking for today's balance is easier than the balance on day one
  const [byNow, setByNow] = useState(used)
  const [nowBal, setNowBal] = useState('')
  const [nowNeg, setNowNeg] = useState(false)
  const nowMinor = (nowNeg ? -1 : 1) * (nowBal.trim() ? (parseAmountInput(nowBal) ?? 0) : 0)
  const cur = currency === 'CNY' ? '¥' : 'RM'

  async function save() {
    if (!name.trim() || currencyLocked) return
    const openingMinor = opening.trim() ? (parseAmountInput(opening) ?? 0) : 0
    // left empty in "today's balance" mode: keep the opening amount as it was
    const openingSigned = byNow
      ? (nowBal.trim() ? nowMinor - flow : account?.opening_minor ?? 0)
      : negative ? -openingMinor : openingMinor
    await saveAccount({
      id: account?.id ?? newId(),
      name: name.trim(),
      group,
      currency,
      opening_minor: openingSigned,
      sort: account?.sort ?? maxSort + 1,
      archived: account?.archived ?? false,
      // only send group_name when it differs from the default (works before migration 0006)
      ...(groupFinal !== GROUP_LABEL[group] || account?.group_name ? { group_name: groupFinal } : {}),
      // only send in_total once it has been switched off or was saved before,
      // so saving still works on a database without the 0005 column
      ...(inTotal === false || account?.in_total !== undefined ? { in_total: inTotal } : {}),
    })
    onClose()
  }

  return (
    <Sheet title={account ? '编辑账户' : '新增账户'} onClose={onClose}>
      <div className="card form">
        <label>名称<input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如 Maybank" /></label>
        <span className="label">货币</span>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={currency === 'MYR'} onClick={() => setCurrency('MYR')}>马币 RM</button>
          <button type="button" className="chip" aria-pressed={currency === 'CNY'} onClick={() => setCurrency('CNY')}>人民币 ¥</button>
        </div>
        <span className="label">放在哪个分组</span>
        <div className="chips">
          {groupNames.map((g) => (
            <button key={g} type="button" className="chip" aria-pressed={!newGroup && groupName === g} onClick={() => { setNewGroup(false); setGroupName(g) }}>{g}</button>
          ))}
          <button type="button" className="chip" aria-pressed={newGroup} onClick={() => { setNewGroup(true); setGroupName('') }}>+ 新分组</button>
        </div>
        {newGroup && <input className="field" value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="例如 钱包、储蓄、人民币" autoFocus />}
        {currencyLocked && <div className="banner">这个账户已经有记录了，不能改货币。</div>}
        {used && (
          <div className="chips">
            <button type="button" className="chip" aria-pressed={byNow} onClick={() => setByNow(true)}>填现在的余额</button>
            <button type="button" className="chip" aria-pressed={!byNow} onClick={() => setByNow(false)}>填起始余额</button>
          </div>
        )}
        {byNow ? (
          <>
            <label>
              现在账户里有多少（{cur}）· 打开银行或钱包 App 看一眼
              <input className="field num" inputMode="decimal" value={nowBal} onChange={(e) => setNowBal(e.target.value)} placeholder={account ? `Memochi 现在算的是 ${formatMoney(flow + account.opening_minor, currency)}` : '0'} />
            </label>
            <button type="button" className="chip" aria-pressed={nowNeg} onClick={() => setNowNeg(!nowNeg)} style={{ alignSelf: 'flex-start' }}>
              {nowNeg ? '是欠款（负数）✓' : '是欠款（负数）'}
            </button>
            {nowBal.trim() && <span className="label">起始余额会自动算成 {formatMoney(nowMinor - flow, currency)}，这样余额就刚好是你填的数。</span>}
          </>
        ) : (
          <>
            <label>
              起始余额（{cur}）· 开始记账那天（第一笔记录之前）账户里有多少
              <input className="field num" inputMode="decimal" value={opening} onChange={(e) => setOpening(e.target.value)} placeholder="0" />
            </label>
            <button type="button" className="chip" aria-pressed={negative} onClick={() => setNegative(!negative)} style={{ alignSelf: 'flex-start' }}>
              {negative ? '是欠款（负数）✓' : '是欠款（负数）'}
            </button>
          </>
        )}
        <span className="label">算不算进「净资产」</span>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={inTotal} onClick={() => setInTotal(true)}>算进去</button>
          <button type="button" className="chip" aria-pressed={!inTotal} onClick={() => setInTotal(false)}>不算（只记账）</button>
        </div>
        <button type="button" className="pill accent" onClick={save} disabled={!name.trim() || currencyLocked}>保存</button>
        {account && (
          <button type="button" className="pill" onClick={async () => { await saveAccount({ ...account, archived: !account.archived }); onClose() }}>
            {account.archived ? '重新启用' : '停用这个账户（记录会保留）'}
          </button>
        )}
        {account && <DeleteAccount account={account} onDone={() => { onClose(); nav('/accounts') }} putMany={putMany} del={del} />}
      </div>
    </Sheet>
  )
}

/**
 * Deleting an account. With no records it just goes; with records you either
 * move them to another account of the same currency first (like Cashew's and
 * ezBookkeeping's "move transactions"), or keep it as 停用.
 */
function DeleteAccount({ account, onDone, putMany, del }: {
  account: Account
  onDone: () => void
  putMany: ReturnType<typeof useData>['putMany']
  del: ReturnType<typeof useData>['del']
}) {
  const { data } = useData()
  const [open, setOpen] = useState(false)
  const [target, setTarget] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const txns = data.transactions.filter((t) => t.account_id === account.id || t.to_account_id === account.id)
  const targets = data.accounts.filter((a) => a.id !== account.id && a.currency === account.currency && !a.archived).sort((a, b) => a.sort - b.sort)
  const rules = data.recurring_rules.filter((r) => r.template.account_id === account.id)
  const between = target ? txns.filter((t) => t.kind === 'transfer' && [t.account_id, t.to_account_id].includes(target)) : []

  async function go() {
    if (busy || rules.length) return
    if (txns.length && !target) return
    setBusy(true)
    try {
      if (txns.length && target) {
        const gone = new Set(between.map((t) => t.id))
        const moved: Transaction[] = txns.filter((t) => !gone.has(t.id)).map((t) => ({
          ...t,
          account_id: t.account_id === account.id ? target : t.account_id,
          to_account_id: t.to_account_id === account.id ? target : t.to_account_id,
        }))
        if (moved.length) await putMany('transactions', moved)
        for (const id of gone) await del('transactions', id)
      }
      const cats = data.categories.filter((c) => c.last_account_id === account.id).map((c) => ({ ...c, last_account_id: null }))
      if (cats.length) await putMany('categories', cats)
      const goals = data.savings_goals.filter((g) => g.account_id === account.id).map((g) => ({ ...g, account_id: null }))
      if (goals.length) await putMany('savings_goals', goals)
      await del('accounts', account.id)
      onDone()
    } finally {
      setBusy(false)
    }
  }

  if (!open) return <button type="button" className="pill danger-btn" onClick={() => setOpen(true)}>删除账户</button>
  return (
    <div className="card form" style={{ background: 'var(--card-soft)' }}>
      {rules.length > 0 ? (
        <div className="banner">固定扣款「{rules.map((r) => r.name).join('、')}」在用这个账户。先把它改成别的账户，才能删除。</div>
      ) : txns.length === 0 ? (
        <span className="label">这个账户没有任何记录，删除后不能恢复。</span>
      ) : (
        <>
          <span className="label">这个账户有 {txns.length} 笔记录。先把它们移到另一个{account.currency === 'CNY' ? '人民币' : '马币'}账户，再删除：</span>
          {targets.length === 0 && <div className="banner">没有其他{account.currency === 'CNY' ? '人民币' : '马币'}账户可以接收记录。可以改用"停用"，记录会保留。</div>}
          <div className="chips">
            {targets.map((a) => (
              <button key={a.id} type="button" className="chip" aria-pressed={target === a.id} onClick={() => setTarget(a.id)}>{a.name}</button>
            ))}
          </div>
          {between.length > 0 && <span className="label">它和 {data.accounts.find((a) => a.id === target)?.name} 之间的 {between.length} 笔转账会一起删掉（移过去以后等于自己转给自己）。</span>}
        </>
      )}
      <div className="row" style={{ gap: 8 }}>
        <button type="button" className="pill grow" onClick={() => setOpen(false)}>取消</button>
        <button type="button" className="pill grow danger-btn" disabled={busy || rules.length > 0 || (txns.length > 0 && !target)} onClick={go}>
          {txns.length ? '移过去并删除' : '确定删除'}
        </button>
      </div>
    </div>
  )
}
