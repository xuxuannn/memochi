import { useRef, useState, type ReactNode } from 'react'
import { useData } from '../data/store'
import { newId } from '../data/backend'
import { PageHead } from '../components/PageHead'
import { TodoSheet, remindAt } from '../components/ItemForms'
import { useToast } from '../components/UndoToast'
import { QUICK_DUE, quickDueDate, swipeResult, type QuickDue } from '../lib/quickPlan'
import { addDays } from '../lib/dates'
import { IconCheck, IconPlus } from '../components/Icons'
import { daysLeft, daysLeftLabel, groupTodos } from '../lib/calendarItems'
import { klParts, shortDateZh, weekdayZh } from '../lib/dates'
import type { Todo } from '../lib/types'

const GROUPS: { key: 'overdue' | 'soon' | 'week' | 'later'; label: string }[] = [
  { key: 'overdue', label: '已过期' }, { key: 'soon', label: '今天 · 明天' }, { key: 'week', label: '这周' }, { key: 'later', label: '以后 / 没有截止' },
]

export function Todos() {
  const { data, today, ready, toggleTodo, put, del } = useData()
  const toast = useToast()
  const [editing, setEditing] = useState<Todo | 'new' | null>(null)
  const [showDone, setShowDone] = useState(false)
  const [title, setTitle] = useState('')
  const [due, setDue] = useState<QuickDue>('today')
  if (!ready) return <div className="page" />

  async function quickAdd() {
    const t = title.trim()
    if (!t) return
    const date = quickDueDate(due, today)
    await put('todos', {
      id: newId(), title: t, due_at: null, due_date: date,
      remind_at: date && date > today ? remindAt('1d', date, '') : null,
      done_at: null, source: 'manual', intake_id: null, created_at: new Date().toISOString(),
    })
    setTitle('')
  }
  async function complete(t: Todo) {
    await toggleTodo(t.id)
    if (!t.done_at) toast(`完成了：${t.title}`, () => toggleTodo(t.id))
  }
  async function tomorrow(t: Todo) {
    const date = addDays(today, 1)
    await put('todos', { ...t, due_date: date, due_at: null, remind_at: null })
    toast(`改到明天：${t.title}`, () => put('todos', t))
  }
  async function remove(t: Todo) {
    await del('todos', t.id)
    toast(`删掉了：${t.title}`, () => put('todos', t))
  }
  const row = (t: Todo) => (
    <SwipeRow key={t.id} doneLabel={t.done_at ? '取消完成' : '完成'} onRight={() => complete(t)} actions={
      <>
        {!t.done_at && <button type="button" className="swipe-act" onClick={() => tomorrow(t)}>明天</button>}
        <button type="button" className="swipe-act danger" onClick={() => remove(t)}>删除</button>
      </>
    }>
      <TodoRow t={t} today={today} onToggle={() => complete(t)} onOpen={() => setEditing(t)} />
    </SwipeRow>
  )
  const g = groupTodos(data.todos, today)
  const open = g.overdue.length + g.soon.length + g.week.length + g.later.length

  return (
    <div className="page">
      <PageHead title="待办" back right={<button type="button" className="pill ink" onClick={() => setEditing('new')}><IconPlus />新增</button>} />
      <form className="card quick-add" onSubmit={(e) => { e.preventDefault(); quickAdd() }}>
        <div className="row" style={{ gap: 8 }}>
          <input className="field grow" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="加一件要做的事，按回车" enterKeyHint="done" aria-label="新待办" />
          <button type="submit" className="pill ink" disabled={!title.trim()} style={{ height: 40 }}>加</button>
        </div>
        <div className="chips">
          {QUICK_DUE.map((q) => (
            <button key={q.key} type="button" className="chip" aria-pressed={due === q.key} onClick={() => setDue(q.key)}>{q.label}</button>
          ))}
        </div>
      </form>
      {open === 0 && <div className="card empty">没有要做的事 🎉</div>}
      {GROUPS.map(({ key, label }) => g[key].length > 0 && (
        <div key={key} className="card" style={{ padding: '10px 14px' }}>
          <div className={`section-title ${key === 'overdue' ? 'danger-text' : ''}`}><span>{label}</span><span className="muted">{g[key].length}</span></div>
          {g[key].map(row)}
        </div>
      ))}
      {g.done.length > 0 && (
        <div className="card" style={{ padding: '10px 14px' }}>
          <button type="button" className="section-title" style={{ width: '100%', background: 'none', border: 0, padding: 0 }} onClick={() => setShowDone(!showDone)}>
            <span>已完成 {g.done.length}</span><span className="muted">{showDone ? '收起' : '显示'}</span>
          </button>
          {showDone && g.done.map(row)}
        </div>
      )}
      {open > 0 && <div className="sort-hint">向右滑 = 完成 · 向左滑 = 改到明天 / 删除 · 点一下可以修改</div>}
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

/**
 * Swipe right past the line to complete; swipe left to show the action buttons.
 * Vertical scrolling is left alone (touch-action: pan-y).
 */
function SwipeRow({ children, actions, onRight, doneLabel }: { children: ReactNode; actions: ReactNode; onRight: () => void; doneLabel: string }) {
  const start = useRef<{ x: number; y: number } | null>(null)
  const [dx, setDx] = useState(0)
  const [openLeft, setOpenLeft] = useState(false)
  const [dragging, setDragging] = useState(false)
  const moved = useRef(false)
  const ACT = 132
  const offset = dragging ? dx : openLeft ? -ACT : 0
  return (
    <div className="swipe">
      <div className="swipe-under">
        <span className={`swipe-done ${dx > 72 ? 'on' : ''}`}>✓ {doneLabel}</span>
        <span className="row" style={{ gap: 6 }} onClick={() => setOpenLeft(false)}>{actions}</span>
      </div>
      <div
        className="swipe-top"
        style={{ transform: offset ? `translateX(${offset}px)` : undefined, transition: dragging ? 'none' : 'transform 180ms ease' }}
        onPointerDown={(e) => { if (e.pointerType !== 'mouse' || e.button === 0) { start.current = { x: e.clientX, y: e.clientY }; moved.current = false; setDx(openLeft ? -ACT : 0) } }}
        onPointerMove={(e) => {
          if (!start.current) return
          const mx = e.clientX - start.current.x
          const my = e.clientY - start.current.y
          if (Math.abs(my) > Math.abs(mx) && Math.abs(my) > 10) { start.current = null; setDragging(false); return }
          if (Math.abs(mx) > 6) { setDragging(true); moved.current = true }
          if (Math.abs(mx) > 6) setDx(Math.max(-ACT - 20, Math.min(140, openLeft ? Math.max(0, mx) - ACT : mx)))
        }}
        onPointerUp={(e) => {
          const s = start.current
          start.current = null
          if (!s) return
          const r = swipeResult(e.clientX - s.x, e.clientY - s.y)
          setDragging(false)
          setDx(0)
          if (openLeft) { if (r === 'right' || Math.abs(e.clientX - s.x) > 20) setOpenLeft(false); return }
          if (r === 'right') onRight()
          else if (r === 'left') setOpenLeft(true)
        }}
        onPointerCancel={() => { start.current = null; setDragging(false); setDx(0) }}
        onClickCapture={(e) => { if (moved.current) { moved.current = false; e.stopPropagation(); e.preventDefault(); return } if (openLeft) { e.stopPropagation(); e.preventDefault(); setOpenLeft(false) } }}
      >
        {children}
      </div>
    </div>
  )
}
