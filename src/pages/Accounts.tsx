import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { Sheet } from '../components/Sheet'
import { IconDown, IconUp } from '../components/Icons'
import { accountBalanceMinor, assetSummary } from '../lib/ledger'
import { formatMoney, minorToInput, parseAmountInput, toMyrMinor } from '../lib/money'
import { GROUP_LABEL } from '../lib/defaults'
import { describeRule } from '../lib/recurring'
import { newId } from '../data/backend'
import type { Account, AccountGroup } from '../lib/types'

const GROUPS: AccountGroup[] = ['cash', 'ewallet_bank', 'cny', 'other']

export function Accounts() {
  const { data, todayFx, saveAccount } = useData()
  const nav = useNavigate()
  const [editing, setEditing] = useState<Account | 'new' | null>(null)
  const active = data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort)
  const archived = data.accounts.filter((a) => a.archived)
  const sum = assetSummary(active, data.transactions, todayFx)
  const rules = data.recurring_rules.filter((r) => r.active)
  const monthlyTotal = rules.filter((r) => r.freq === 'monthly' && r.template.kind === 'expense').reduce((s, r) => s + toMyrMinor(r.template.amount_minor, r.template.currency, todayFx), 0)

  async function move(a: Account, dir: -1 | 1) {
    const list = active.filter((x) => x.group === a.group)
    const i = list.findIndex((x) => x.id === a.id)
    if (!list[i + dir]) return
    const reordered = [...list]
    ;[reordered[i], reordered[i + dir]] = [reordered[i + dir], reordered[i]]
    const base = Math.min(...list.map((x) => x.sort))
    for (const [k, acc] of reordered.entries()) if (acc.sort !== base + k) await saveAccount({ ...acc, sort: base + k })
  }

  return (
    <div className="page">
      <PageHead title="账户与资产" back="/ledger" right={<button type="button" className="pill" onClick={() => setEditing('new')}>+ 账户</button>} />
      <div className="card between" style={{ alignItems: 'flex-end' }}>
        <div>
          <div className="label">全部折合</div>
          <div className="big num">≈ {formatMoney(sum.allInMyr, 'MYR')}</div>
          <div className="label num" style={{ marginTop: 4 }}>马币合计 {formatMoney(sum.myrTotal, 'MYR')} · 人民币合计 {formatMoney(sum.cnyTotal, 'CNY')}</div>
        </div>
        <div className="label" style={{ textAlign: 'right' }}>今天汇率<br /><span className="num" style={{ color: 'var(--text)', fontWeight: 800 }}>¥1 = RM {todayFx.toFixed(4)}</span></div>
      </div>

      {GROUPS.map((g) => {
        const list = active.filter((a) => a.group === g)
        if (!list.length) return null
        const sub = list.reduce((s, a) => s + accountBalanceMinor(a, data.transactions), 0)
        return (
          <div key={g} className="card" style={{ padding: '10px 14px' }}>
            <div className="section-title">
              <span>{GROUP_LABEL[g]}</span>
              <span className="num">
                {g === 'cny' ? formatMoney(sub, 'CNY') : formatMoney(sub, 'MYR')}
                {g === 'cny' && <span className="muted">　≈ {formatMoney(toMyrMinor(sub, 'CNY', todayFx), 'MYR', { decimals: false })}</span>}
              </span>
            </div>
            {list.map((a) => {
              const bal = accountBalanceMinor(a, data.transactions)
              return (
                <button key={a.id} type="button" className="list-row" onClick={() => setEditing(a)}>
                  <span className="cat-icon">{a.name[0]}</span>
                  <span className="grow t">{a.name}</span>
                  <span style={{ textAlign: 'right' }}>
                    <span className={`amt num ${bal < 0 ? 'danger-text' : ''}`} style={{ display: 'block' }}>{formatMoney(bal, a.currency)}</span>
                    {a.currency === 'CNY' && <span className="s num">≈ {formatMoney(toMyrMinor(bal, 'CNY', todayFx), 'MYR', { decimals: false })}</span>}
                  </span>
                  <span className="row" style={{ gap: 0 }} onClick={(e) => e.stopPropagation()}>
                    <span role="button" aria-label={`${a.name} 上移`} className="muted" style={{ padding: 4 }} onClick={() => move(a, -1)}><IconUp /></span>
                    <span role="button" aria-label={`${a.name} 下移`} className="muted" style={{ padding: 4 }} onClick={() => move(a, 1)}><IconDown /></span>
                  </span>
                </button>
              )
            })}
          </div>
        )
      })}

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

      {archived.length > 0 && (
        <div className="card" style={{ padding: '10px 14px' }}>
          <div className="section-title"><span className="muted">已停用</span></div>
          {archived.map((a) => (
            <button key={a.id} type="button" className="list-row" onClick={() => setEditing(a)}>
              <span className="grow t muted">{a.name}</span>
              <span className="amt num muted">{formatMoney(accountBalanceMinor(a, data.transactions), a.currency)}</span>
            </button>
          ))}
        </div>
      )}

      {editing && <AccountSheet account={editing === 'new' ? null : editing} maxSort={Math.max(0, ...data.accounts.map((a) => a.sort))} onClose={() => setEditing(null)} />}
    </div>
  )
}

function AccountSheet({ account, maxSort, onClose }: { account: Account | null; maxSort: number; onClose: () => void }) {
  const { saveAccount, data } = useData()
  const [name, setName] = useState(account?.name ?? '')
  const [group, setGroup] = useState<AccountGroup>(account?.group ?? 'ewallet_bank')
  const [opening, setOpening] = useState(account ? minorToInput(Math.abs(account.opening_minor)) : '')
  const [negative, setNegative] = useState((account?.opening_minor ?? 0) < 0)
  const used = account ? data.transactions.some((t) => t.account_id === account.id || t.to_account_id === account.id) : false
  const currency = group === 'cny' ? 'CNY' : 'MYR'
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
    })
    onClose()
  }

  return (
    <Sheet title={account ? '编辑账户' : '新增账户'} onClose={onClose}>
      <div className="card form">
        <label>名称<input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如 Maybank" /></label>
        <span className="label">放在哪一栏</span>
        <div className="chips">
          {GROUPS.map((g) => (
            <button key={g} type="button" className="chip" aria-pressed={group === g} onClick={() => setGroup(g)}>{GROUP_LABEL[g]}{g === 'cny' ? '（¥）' : '（RM）'}</button>
          ))}
        </div>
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
        <button type="button" className="pill accent" onClick={save} disabled={!name.trim() || currencyLocked}>保存</button>
        {account && (
          <button type="button" className="pill" onClick={async () => { await saveAccount({ ...account, archived: !account.archived }); onClose() }}>
            {account.archived ? '重新启用' : '停用这个账户（记录会保留）'}
          </button>
        )}
      </div>
    </Sheet>
  )
}
