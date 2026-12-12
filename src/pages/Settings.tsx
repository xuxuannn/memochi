import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { enablePush, pushState, PUSH_LABEL, type PushState } from '../lib/push'
import { costUsd, MONTHLY_BUDGET_USD } from '../lib/ai'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { useTheme } from '../lib/useTheme'
import type { ThemePref } from '../lib/theme'
import { downloadText, transactionsToCsv } from '../lib/exportData'
import { isLocalMode, supabase } from '../lib/supabase'
import { clearLocalData } from '../data/localBackend'
import { useSession } from '../lib/session'

const THEMES: [ThemePref, string][] = [['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']]

export function Settings() {
  const { data, today, reload } = useData()
  const nav = useNavigate()
  const [pref, setPref] = useTheme()
  const [push, setPush] = useState<PushState | null>(null)
  const [aiCost, setAiCost] = useState<number | null>(null)
  const email = useSession()?.user?.email
  useEffect(() => {
    void pushState().then(setPush)
    if (supabase) {
      supabase.from('ai_usage').select('input_tokens, output_tokens').eq('month', today.slice(0, 7)).maybeSingle()
        .then(({ data: u }) => setAiCost(u ? costUsd(u) : 0))
    }
  }, [today])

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

      <div className="label" style={{ paddingLeft: 6 }}>日程和提醒</div>
      <div className="card" style={{ padding: '4px 14px' }}>
        <Row label="课表" sub={`${data.courses.length} 门课`} onClick={() => nav('/courses')} />
        <Row
          label="开启通知"
          sub={push ? PUSH_LABEL[push] : '…'}
          onClick={async () => {
            try { setPush(await enablePush()) } catch (e) { window.alert(`开启失败：${(e as Error).message}`) }
          }}
        />
        <div className="label" style={{ padding: '2px 0 8px', lineHeight: 1.5 }}>锁屏上只会显示"Memochi：你有一个日程快到了"这类话，不会出现金额或具体内容。</div>
      </div>

      {!isLocalMode && (
        <>
          <div className="label" style={{ paddingLeft: 6 }}>AI</div>
          <div className="card between">
            <span style={{ fontSize: 13, fontWeight: 700 }}>本月 AI 用量</span>
            <span className={`label num ${aiCost !== null && aiCost > MONTHLY_BUDGET_USD * 0.8 ? 'danger-text' : ''}`}>
              {aiCost === null ? '…' : `约 US${aiCost.toFixed(2)} / 上限 ${MONTHLY_BUDGET_USD}`}
            </span>
          </div>
        </>
      )}

      {!isLocalMode && (
        <>
          <div className="label" style={{ paddingLeft: 6 }}>账号</div>
          <div className="card" style={{ padding: '4px 14px' }}>
            <Row label="修改密码" sub={email} onClick={() => nav('/settings/password')} />
          </div>
        </>
      )}

      <div className="label" style={{ paddingLeft: 6 }}>数据</div>
      <div className="card" style={{ padding: '4px 14px' }}>
        <Row label="导入旧账（iCost）" sub="选 iCost 导出的 Excel" onClick={() => nav('/settings/import')} />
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
