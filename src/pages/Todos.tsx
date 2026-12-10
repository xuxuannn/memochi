import { useState } from 'react'
import { useData } from '../data/store'
import { PageHead } from '../components/PageHead'
import { TodoSheet } from '../components/ItemForms'
import { IconCheck, IconPlus } from '../components/Icons'
import { daysLeft, daysLeftLabel, groupTodos } from '../lib/calendarItems'
import { klParts, shortDateZh, weekdayZh } from '../lib/dates'
import type { Todo } from '../lib/types'

const GROUPS: { key: 'overdue' | 'soon' | 'week' | 'later'; label: string }[] = [
  { key: 'overdue', label: '已过期' }, { key: 'soon', label: '今天 · 明天' }, { key: 'week', label: '这周' }, { key: 'later', label: '以后 / 没有截止' },
]

export function Todos() {
  const { data, today, ready, toggleTodo } = useData()
  const [editing, setEditing] = useState<Todo | 'new' | null>(null)
  const [showDone, setShowDone] = useState(false)
  if (!ready) return <div className="page" />
  const g = groupTodos(data.todos, today)
  const open = g.overdue.length + g.soon.length + g.week.length + g.later.length

  return (
    <div className="page">
      <PageHead title="待办" back right={<button type="button" className="pill ink" onClick={() => setEditing('new')}><IconPlus />新增</button>} />
      {open === 0 && <div className="card empty">没有要做的事 🎉</div>}
      {GROUPS.map(({ key, label }) => g[key].length > 0 && (
        <div key={key} className="card" style={{ padding: '10px 14px' }}>
          <div className={`section-title ${key === 'overdue' ? 'danger-text' : ''}`}><span>{label}</span><span className="muted">{g[key].length}</span></div>
          {g[key].map((t) => <TodoRow key={t.id} t={t} today={today} onToggle={() => toggleTodo(t.id)} onOpen={() => setEditing(t)} />)}
        </div>
      ))}
      {g.done.length > 0 && (
        <div className="card" style={{ padding: '10px 14px' }}>
          <button type="button" className="section-title" style={{ width: '100%', background: 'none', border: 0, padding: 0 }} onClick={() => setShowDone(!showDone)}>
            <span>已完成 {g.done.length}</span><span className="muted">{showDone ? '收起' : '显示'}</span>
          </button>
          {showDone && g.done.map((t) => <TodoRow key={t.id} t={t} today={today} onToggle={() => toggleTodo(t.id)} onOpen={() => setEditing(t)} />)}
        </div>
      )}
      {editing && <TodoSheet todo={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

export function dueText(t: Todo): string {
  if (t.due_at) {
    const p = klParts(t.due_at)
    return `${shortDateZh(p.date)} ${weekdayZh(p.date)} ${p.time}`
  }
  return t.due_date ? `${shortDateZh(t.due_date)} ${weekdayZh(t.due_date)}` : '没有截止日期'
}

export function TodoRow({ t, today, onToggle, onOpen }: { t: Todo; today: string; onToggle: () => void; onOpen: () => void }) {
  const n = t.done_at ? null : daysLeft(t, today)
  return (
    <div className={`todo-row ${t.done_at ? 'done' : ''}`}>
      <button type="button" className="check" role="checkbox" aria-checked={!!t.done_at} aria-label={`完成：${t.title}`} onClick={onToggle}>
        {t.done_at && <IconCheck />}
      </button>
      <button type="button" className="grow" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', minWidth: 0 }} onClick={onOpen}>
        <span className="t">{t.title}</span>
        <span className="s">{dueText(t)}{t.source === 'ai' ? ' · AI 记的' : ''}</span>
      </button>
      {n !== null && <span className={`due ${n < 0 ? 'late' : n <= 1 ? 'soon' : ''}`}>{daysLeftLabel(n)}</span>}
    </div>
  )
}
