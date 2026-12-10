import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { goalProgress } from '../lib/ledger'

export function More() {
  const { data, todayFx } = useData()
  const nav = useNavigate()
  const goals = data.savings_goals.map((g) => ({ g, ...goalProgress(g, data.goal_deposits, data.accounts, data.transactions, todayFx) }))
  const target = goals.reduce((s, x) => s + x.g.target_minor, 0)
  const saved = goals.reduce((s, x) => s + Math.min(x.savedMyr, x.g.target_minor), 0)
  const pending = data.intakes.filter((i) => i.status !== 'applied').length
  const items = [
    { to: '/todos', icon: '办', name: '待办', sub: `${data.todos.filter((t) => !t.done_at).length} 件没做完`, color: 'peach' },
    { to: '/courses', icon: '课', name: '课表', sub: `${data.courses.length} 门课`, color: 'blue' },
    { to: '/inbox', icon: '整', name: '待整理', sub: pending ? `${pending} 条` : '都整理好了', color: 'pink' },
    { to: '/accounts', icon: '账', name: '账户与资产', sub: `${data.accounts.filter((a) => !a.archived).length} 个账户`, color: 'mint' },
    { to: '/goals', icon: '储', name: '储蓄目标', sub: target ? `${Math.round((saved / target) * 100)}%` : '还没有', color: 'butter' },
    { to: '/stats', icon: '统', name: '统计', sub: '分类 · 每日', color: 'pink' },
    { to: '/ledger/list', icon: '录', name: '全部记录', sub: `${data.transactions.length} 笔`, color: 'lilac' },
    { to: '/settings/recurring', icon: '固', name: '固定扣款', sub: `${data.recurring_rules.filter((r) => r.active).length} 个`, color: 'teal' },
    { to: '/settings', icon: '设', name: '设置', sub: '外观 · 分类 · 预算', color: 'stone' },
  ]
  return (
    <div className="page">
      <PageHead title="更多" />
      <div className="cat-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
        {items.map((it) => (
          <button key={it.to} type="button" className="card" style={{ border: 0, display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', padding: 14 }} onClick={() => nav(it.to)}>
            <span className={`cat-icon cat-${it.color}`}>{it.icon}</span>
            <span>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 800 }}>{it.name}</span>
              <span className="label">{it.sub}</span>
            </span>
          </button>
        ))}
      </div>
      <div className="card label" style={{ lineHeight: 1.6 }}>经期、纪念日、用品档案、资料本在第二版加。</div>
    </div>
  )
}
