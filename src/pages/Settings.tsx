import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { useTheme } from '../lib/useTheme'
import type { ThemePref } from '../lib/theme'
import { downloadText, transactionsToCsv } from '../lib/exportData'
import { isLocalMode, supabase } from '../lib/supabase'
import { clearLocalData } from '../data/localBackend'

const THEMES: [ThemePref, string][] = [['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']]

export function Settings() {
  const { data, today, reload } = useData()
  const nav = useNavigate()
  const [pref, setPref] = useTheme()

  const Row = ({ label, sub, onClick, danger }: { label: string; sub?: string; onClick: () => void; danger?: boolean }) => (
    <button type="button" className="list-row" onClick={onClick}>
      <span className={`grow t ${danger ? 'danger-text' : ''}`}>{label}</span>
      {sub && <span className="label">{sub}</span>}
    </button>
  )

  return (
    <div className="page">
      <PageHead title="设置" back={true} />
      <div className="label" style={{ paddingLeft: 6 }}>外观</div>
      <div className="card between">
        <span style={{ fontSize: 13, fontWeight: 700 }}>颜色模式</span>
        <div className="seg" role="group" aria-label="颜色模式" style={{ background: 'var(--card-soft)' }}>
          {THEMES.map(([k, label]) => (
            <button key={k} type="button" aria-pressed={pref === k} onClick={() => setPref(k)} style={{ padding: '0 12px' }}>{label}</button>
          ))}
        </div>
      </div>

      <div className="label" style={{ paddingLeft: 6 }}>记账</div>
      <div className="card" style={{ padding: '4px 14px' }}>
        <Row label="分类和小类" sub="新增 · 改名 · 颜色 · 排序" onClick={() => nav('/settings/categories')} />
        <Row label="预算" sub="每月总预算 · 各分类" onClick={() => nav('/settings/budgets')} />
        <Row label="固定扣款" sub="订阅 · 电话费" onClick={() => nav('/settings/recurring')} />
        <Row label="账户" sub="新增 · 起始余额 · 排序" onClick={() => nav('/accounts')} />
      </div>

      <div className="label" style={{ paddingLeft: 6 }}>数据</div>
      <div className="card" style={{ padding: '4px 14px' }}>
        <Row label="导出全部记账（CSV）" sub="Excel / Numbers 可以打开" onClick={() => downloadText(`memochi-${today}.csv`, transactionsToCsv(data.transactions, data.categories, data.accounts), 'text/csv;charset=utf-8')} />
        <Row label="导出全部数据（JSON）" sub="完整备份" onClick={() => downloadText(`memochi-${today}.json`, JSON.stringify(data, null, 2), 'application/json')} />
        {isLocalMode ? (
          <Row label="清空试用数据" danger onClick={async () => {
            if (!window.confirm('清空这个浏览器里的全部试用数据？账户和分类会恢复成默认。')) return
            clearLocalData()
            await reload()
          }} />
        ) : (
          <Row label="登出" danger onClick={() => supabase?.auth.signOut()} />
        )}
      </div>
      <div className="label" style={{ textAlign: 'center', padding: 8 }}>
        {isLocalMode ? '本机试用模式 · 数据只存在这个浏览器' : '已登录 · 数据存在你的 Supabase 项目'}
      </div>
    </div>
  )
}
