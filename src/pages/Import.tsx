import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { useToast } from '../components/UndoToast'
import { newId } from '../data/backend'
import {
  buildImport, danglingRefs, defaultMapping, parseIcostSheet, rebaseMapping, type AccountTarget, type CategoryTarget, type IcostRow, type ImportMapping,
} from '../lib/importIcost'
import { GROUP_LABEL } from '../lib/defaults'
import { shortDateZh } from '../lib/dates'

/** 导入旧账：选 iCost 导出的 .xlsx → 看看对应关系 → 导入。 */
export function Import() {
  const { data, fx, putMany, delMany, reload } = useData()
  const toast = useToast()
  const nav = useNavigate()
  const [fileName, setFileName] = useState('')
  const [rows, setRows] = useState<IcostRow[] | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [mapping, setMapping] = useState<ImportMapping | null>(null)
  const [busy, setBusy] = useState(false)

  async function pick(f: File | undefined) {
    if (!f) return
    setFileName(f.name)
    setBusy(true)
    try {
      const { default: readXlsxFile } = await import('read-excel-file/browser')
      const sheets = await readXlsxFile(f)
      const sheet = sheets.find((s) => s.sheet.includes('收支')) ?? sheets[0]
      const parsed = parseIcostSheet(sheet.data as unknown[][])
      setRows(parsed.rows)
      setErrors(parsed.errors)
      setMapping(parsed.rows.length ? defaultMapping(parsed.rows, data.accounts, data.categories) : null)
    } catch (e) {
      setRows(null)
      setErrors([`读不了这个文件：${(e as Error).message}`])
    } finally {
      setBusy(false)
    }
  }

  const plan = useMemo(
    () => (rows && mapping ? buildImport(rows, data, mapping, fx, newId) : null),
    [rows, mapping, data, fx],
  )

  async function run() {
    if (!plan || !rows || !mapping || busy) return
    setBusy(true)
    try {
      // build again from freshly loaded data, so nothing points at an account that is gone
      const fresh = await reload()
      if (!fresh) throw new Error('读不到最新的资料，检查一下网络')
      const m = rebaseMapping(mapping, data, fresh)
      const plan = buildImport(rows, fresh, m, fx, newId)
      const bad = danglingRefs(plan, fresh)
      if (bad.length) throw new Error('对应关系里有已经不存在的账户或分类，请刷新页面再导入')
      await putMany('accounts', plan.accounts)
      // 大类 before 小类
      await putMany('categories', [...plan.categories.filter((c) => !c.parent_id), ...plan.categories.filter((c) => c.parent_id)])
      await putMany('categories', plan.touchedCategories)
      await putMany('transactions', plan.transactions)
      const ids = plan.transactions.map((t) => t.id)
      toast(`导入了 ${ids.length} 笔`, () => delMany('transactions', ids))
      nav('/ledger/list')
    } catch (e) {
      setErrors([`导入没完成：${(e as Error).message}`])
      window.scrollTo({ top: 0 })
    } finally {
      setBusy(false)
    }
  }

  const dates = rows?.map((r) => r.date).sort() ?? []
  const setAcc = (k: string, t: AccountTarget) => mapping && setMapping({ ...mapping, accounts: { ...mapping.accounts, [k]: t } })
  const setCat = (k: string, t: CategoryTarget) => mapping && setMapping({ ...mapping, categories: { ...mapping.categories, [k]: t } })
  const countOf = (pred: (r: IcostRow) => boolean) => rows?.filter(pred).length ?? 0

  return (
    <div className="page">
      <PageHead title="导入旧账" back />
      <div className="card form">
        <span className="label" style={{ lineHeight: 1.6 }}>
          在 iCost 里导出账单（Excel），然后在这里选那个文件。导入前会先给你看对应关系，同一个文件导入两次不会重复。
        </span>
        <label className="pill accent" style={{ cursor: 'pointer' }}>
          {fileName ? '换一个文件' : '选择 iCost 导出的 .xlsx'}
          <input type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={(e) => void pick(e.target.files?.[0])} />
        </label>
        {fileName && <span className="label">{fileName}</span>}
      </div>

      {errors.length > 0 && (
        <div className="banner">
          {errors.length} 行没法导入（会跳过）：<br />
          {errors.slice(0, 8).join('；')}{errors.length > 8 ? '……' : ''}
        </div>
      )}

      {plan && rows && mapping && (
        <>
          <div className="card">
            <div className="section-title"><span>文件里有</span><span className="muted">{shortDateZh(dates[0])} – {shortDateZh(dates[dates.length - 1])}</span></div>
            <div className="stat-row">
              <div><b className="num">{plan.counts.expense}</b><span className="label">支出</span></div>
              <div><b className="num">{plan.counts.income}</b><span className="label">收入 / 退款</span></div>
              <div><b className="num">{plan.counts.transfer}</b><span className="label">转账 / 借还</span></div>
            </div>
            {plan.skipped > 0 && <div className="label" style={{ marginTop: 8 }}>{plan.skipped} 笔以前已经导入过，这次跳过。</div>}
          </div>

          <div className="card form">
            <div className="section-title"><span>账户对应</span></div>
            {Object.entries(mapping.accounts).map(([old, t]) => (
              <label key={old}>
                {old}（{countOf((r) => r.acc1 === old || r.acc2 === old)} 笔）
                <select
                  className="field"
                  value={'to' in t ? t.to : 'new'}
                  onChange={(e) => {
                    const v = e.target.value
                    if (v !== 'new') return setAcc(old, { to: v })
                    const cny = rows.some((r) => (r.acc1 === old || r.acc2 === old) && r.currency === 'CNY')
                    setAcc(old, { create: { name: old, currency: cny ? 'CNY' : 'MYR', group: cny ? 'cny' : 'other' } })
                  }}
                >
                  {data.accounts.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.name}（{a.currency}）</option>)}
                  <option value="new">新建「{old}」{'create' in t ? ` · ${GROUP_LABEL[t.create.group]}` : ''}</option>
                </select>
              </label>
            ))}
          </div>

          <div className="card form">
            <div className="section-title"><span>分类对应</span><span className="muted">二级分类会放进对应的小类</span></div>
            {Object.entries(mapping.categories).map(([key, t]) => {
              const [kind, name] = key.split('|')
              const n = countOf((r) => r.cat1 === name) || (name === '退款' ? countOf((r) => r.type === '退款入账') : 0)
              return (
                <label key={key}>
                  {kind === 'income' ? '收入 · ' : ''}{name === '退款' && kind === 'income' && !rows.some((r) => r.cat1 === '退款') ? '退款入账' : name}（{n} 笔）
                  <select className="field" value={'to' in t ? t.to : 'new'} onChange={(e) => setCat(key, e.target.value === 'new' ? { create: name } : { to: e.target.value })}>
                    {data.categories.filter((c) => c.kind === kind && !c.parent_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    <option value="new">新建「{name}」</option>
                  </select>
                </label>
              )
            })}
          </div>

          <div className="card label" style={{ lineHeight: 1.6 }}>
            会新建 {plan.accounts.length} 个账户、{plan.categories.filter((c) => !c.parent_id).length} 个大类、{plan.categories.filter((c) => c.parent_id).length} 个小类。
            iCost 的"退款入账"会记成收入（分类：退款），"借入 / 还款"记成你和对方账户之间的转账。
            导入后余额是从 0 开始算的，如果不对，到「账户」里填起始余额。
          </div>

          <button type="button" className="pill ink" style={{ height: 44 }} disabled={busy || plan.transactions.length === 0} onClick={() => void run()}>
            {busy ? '导入中…' : plan.transactions.length ? `导入 ${plan.transactions.length} 笔` : '没有新的记录'}
          </button>
        </>
      )}
    </div>
  )
}
