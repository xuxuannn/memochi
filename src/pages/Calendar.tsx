import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useData } from '../data/store'
import { IconNext, IconPlus, IconPrev, IconUp, IconDown } from '../components/Icons'
import { Sheet } from '../components/Sheet'
import { CourseSheet, EventSheet, TodoSheet } from '../components/ItemForms'
import { AiBar } from '../components/AiBar'
import {
  itemsForDay, KIND_LABEL, toMinutes, weekStart, type CalendarItem, type CalendarSources,
} from '../lib/calendarItems'
import { addDays, addMonths, daysInMonth, klParts, parseDate, weekdayZh } from '../lib/dates'
import type { CalendarEvent, Course, Todo } from '../lib/types'
import { plusHour, slotStart, swipeResult } from '../lib/quickPlan'

type View = 'day' | '3day' | 'week' | 'month'
const VIEWS: { v: View; label: string }[] = [
  { v: 'day', label: '日' }, { v: '3day', label: '3天' }, { v: 'week', label: '周' }, { v: 'month', label: '月' },
]
const HOUR = 46
const WD = ['一', '二', '三', '四', '五', '六', '日']

const isWide = () => typeof window !== 'undefined' && !!window.matchMedia?.('(min-width: 900px)').matches

type Editing =
  | { kind: 'event'; row: CalendarEvent | null; initial?: { date: string; start: string; end: string } }
  | { kind: 'todo'; row: Todo | null }
  | { kind: 'course'; row: Course | null }
  | { kind: 'choose' }
  | null

export function Calendar() {
  const { data, today, ready, toggleTodo } = useData()
  const nav = useNavigate()
  const [view, setView] = useState<View>(() => (isWide() ? 'week' : '3day'))
  const [anchor, setAnchor] = useState(today)
  const [miniOpen, setMiniOpen] = useState(true)
  const [editing, setEditing] = useState<Editing>(null)
  const [wide, setWide] = useState(isWide)
  const [now, setNow] = useState(() => klParts(new Date()))
  // swipe left / right on the calendar to go to the next / previous period
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)

  useEffect(() => {
    const mq = window.matchMedia?.('(min-width: 900px)')
    const on = () => setWide(!!mq?.matches)
    mq?.addEventListener?.('change', on)
    const t = setInterval(() => setNow(klParts(new Date())), 60_000)
    return () => { mq?.removeEventListener?.('change', on); clearInterval(t) }
  }, [])

  const src: CalendarSources = useMemo(() => ({ events: data.events, courses: data.courses, todos: data.todos }), [data.events, data.courses, data.todos])

  const days = useMemo(() => {
    if (view === 'day') return [anchor]
    if (view === '3day') return [anchor, addDays(anchor, 1), addDays(anchor, 2)]
    const ws = weekStart(anchor)
    return Array.from({ length: 7 }, (_, i) => addDays(ws, i))
  }, [view, anchor])

  function step(dir: 1 | -1) {
    if (view === 'month') {
      const m = addMonths(anchor.slice(0, 7), dir)
      setAnchor(`${m}-01`)
    } else setAnchor(addDays(anchor, dir * (view === 'day' ? 1 : view === '3day' ? 3 : 7)))
  }

  function open(item: CalendarItem) {
    if (item.kind === 'event') setEditing({ kind: 'event', row: data.events.find((e) => e.id === item.id) ?? null })
    if (item.kind === 'todo') setEditing({ kind: 'todo', row: data.todos.find((e) => e.id === item.id) ?? null })
    if (item.kind === 'course') setEditing({ kind: 'course', row: data.courses.find((e) => e.id === item.id) ?? null })
  }

  if (!ready) return <div className="page" />
  const { y, m } = parseDate(anchor)
  const todayItems = itemsForDay(today, src)
  const openTodos = data.todos.filter((t) => !t.done_at)

  const side = (
    <div className="cal-side">
      <div className="card" style={{ padding: '10px 10px 8px' }}>
        {!wide && (
          <div className="between" style={{ padding: '0 4px 4px' }}>
            <span className="label">{y} 年 {m} 月</span>
            <button type="button" className="icon-btn" style={{ width: 26, height: 26 }} aria-label={miniOpen ? '收起月历' : '展开月历'} onClick={() => setMiniOpen(!miniOpen)}>
              {miniOpen ? <IconUp /> : <IconDown />}
            </button>
          </div>
        )}
        {(miniOpen || wide) && <MiniMonth anchor={anchor} today={today} range={view === 'month' ? [] : days} src={src} onPick={(d) => { setAnchor(d); if (view === 'month') setView(wide ? 'week' : 'day') }} />}
      </div>
      {wide && (
        <div className="card">
          <div className="section-title"><span>今天</span><span className="muted">{weekdayZh(today)}</span></div>
          <div className="stat-row">
            <div><b className="num">{todayItems.filter((i) => i.kind !== 'todo').length}</b><span className="label">课和日程</span></div>
            <div><b className="num">{data.todos.filter((t) => t.done_at && klParts(t.done_at).date === today).length}/{openTodos.length + data.todos.filter((t) => t.done_at && klParts(t.done_at).date === today).length}</b><span className="label">今天完成的待办</span></div>
          </div>
        </div>
      )}
    </div>
  )

  return (
    <div className="page wide-ok">
      <div className="cal-head">
        <h1>{m}月</h1>
        <span className="muted" style={{ fontWeight: 700, fontSize: 13, marginTop: 6 }}>{y}</span>
        <button type="button" className="icon-btn" aria-label="上一段" onClick={() => step(-1)}><IconPrev /></button>
        <button type="button" className="icon-btn" aria-label="下一段" onClick={() => step(1)}><IconNext /></button>
        <span className="sp" />
        {anchor !== today && <button type="button" className="pill" style={{ height: 32 }} onClick={() => setAnchor(today)}>今天</button>}
        <button type="button" className="pill" style={{ height: 32 }} onClick={() => nav('/todos')}>待办 {openTodos.length || ''}</button>
        <button type="button" className="pill ink" style={{ height: 32 }} onClick={() => setEditing({ kind: 'choose' })}><IconPlus />新增</button>
      </div>
      <div className="seg" role="group" aria-label="视图">
        {VIEWS.map((x) => (
          <button key={x.v} type="button" aria-pressed={view === x.v} onClick={() => setView(x.v)}>{x.label}</button>
        ))}
      </div>

      <div className="cal-layout">
        {/* on a phone the month view already is a month grid: no second small one above it */}
        {(wide || view !== 'month') && side}
        <div
          onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY }; swiped.current = false }}
          onPointerUp={(e) => {
            const s0 = swipe.current
            swipe.current = null
            if (!s0) return
            const r = swipeResult(e.clientX - s0.x, e.clientY - s0.y, 60)
            if (r) { swiped.current = true; step(r === 'left' ? 1 : -1) }
          }}
          onClickCapture={(e) => { if (swiped.current) { swiped.current = false; e.stopPropagation(); e.preventDefault() } }}
          style={{ touchAction: 'pan-y' }}
        >
          {view === 'month'
            ? (
              <>
                <MonthGrid anchor={anchor} today={today} src={src} onPick={(d) => { if (d === anchor) setView('day'); else setAnchor(d) }} />
                <DayAgenda day={anchor} today={today} items={itemsForDay(anchor, src)} onOpen={open} onToggle={toggleTodo}
                  onAdd={() => setEditing({ kind: 'event', row: null, initial: { date: anchor, start: '09:00', end: '10:00' } })}
                  onDay={() => setView('day')} />
              </>
            )
            : <TimeGrid days={days} today={today} now={now} src={src} onOpen={open} onToggle={toggleTodo}
                onSlot={(d, t) => setEditing({ kind: 'event', row: null, initial: { date: d, start: t, end: plusHour(t) } })} />}
          <div className="sort-hint">左右滑动换{view === 'day' ? '一天' : view === 'month' ? '一个月' : '一段'}{view !== 'month' ? ' · 点空白时间直接新增日程' : ' · 再点一次同一天看那天的时间表'}</div>
        </div>
      </div>

      <AiBar />

      {editing?.kind === 'choose' && (
        <Sheet title="新增" onClose={() => setEditing(null)}>
          <div className="card form">
            <button type="button" className="pill accent" onClick={() => setEditing({ kind: 'event', row: null })}>日程（一次性的事）</button>
            <button type="button" className="pill" style={{ background: 'var(--chip)' }} onClick={() => setEditing({ kind: 'todo', row: null })}>待办（有截止日期的事）</button>
            <button type="button" className="pill" style={{ background: 'var(--chip)' }} onClick={() => setEditing({ kind: 'course', row: null })}>课程（每周重复）</button>
          </div>
        </Sheet>
      )}
      {editing?.kind === 'event' && <EventSheet event={editing.row} initial={editing.initial ?? { date: anchor }} onClose={() => setEditing(null)} />}
      {editing?.kind === 'todo' && <TodoSheet todo={editing.row} initial={{ date: anchor }} onClose={() => setEditing(null)} />}
      {editing?.kind === 'course' && <CourseSheet course={editing.row} onClose={() => setEditing(null)} />}
    </div>
  )
}

function monthCells(anchor: string): string[] {
  const { y, m } = parseDate(anchor)
  const first = `${anchor.slice(0, 7)}-01`
  const start = weekStart(first)
  const last = `${anchor.slice(0, 7)}-${String(daysInMonth(y, m)).padStart(2, '0')}`
  const end = addDays(weekStart(last), 6)
  const out: string[] = []
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d)
  return out
}

function MiniMonth({ anchor, today, range, src, onPick }: { anchor: string; today: string; range: string[]; src: CalendarSources; onPick: (d: string) => void }) {
  const month = anchor.slice(0, 7)
  return (
    <div className="mini">
      {WD.map((w) => <span key={w} className="wd">{w}</span>)}
      {monthCells(anchor).map((d) => {
        const has = itemsForDay(d, src).length > 0
        const cls = [d.slice(0, 7) !== month && 'other', d === today && 'today', range.includes(d) && 'inrange'].filter(Boolean).join(' ')
        return (
          <button key={d} type="button" className={cls} onClick={() => onPick(d)} aria-label={d}>
            <span className="n">{Number(d.slice(8))}</span>
            <span className={`dot ${has ? '' : 'none'}`} />
          </button>
        )
      })}
    </div>
  )
}

function MonthGrid({ anchor, today, src, onPick }: { anchor: string; today: string; src: CalendarSources; onPick: (d: string) => void }) {
  const month = anchor.slice(0, 7)
  return (
    <div className="card" style={{ padding: 8 }}>
      <div className="mgrid">
        {WD.map((w) => <span key={w} className="cal-wd">{w}</span>)}
        {monthCells(anchor).map((d) => {
          const items = itemsForDay(d, src)
          return (
            <button key={d} type="button" className={`mcell ${d.slice(0, 7) !== month ? 'other' : ''} ${d === today ? 'today' : ''} ${d === anchor ? 'sel' : ''}`} onClick={() => onPick(d)} aria-label={d}>
              <span className="n">{Number(d.slice(8))}</span>
              {items.slice(0, 3).map((i) => <span key={i.key} className={`mi cat-${i.color}`}>{i.title}</span>)}
              {items.length > 3 && <span className="more">+{items.length - 3}</span>}
            </button>
          )
        })}
      </div>
    </div>
  )
}

interface Placed { item: CalendarItem; top: number; height: number; lane: number; lanes: number }

/** Lay out timed items in side-by-side lanes when they overlap. */
function place(items: CalendarItem[], startHour: number): Placed[] {
  const timed = items.filter((i) => i.start)
  const placed: Placed[] = []
  let cluster: Placed[] = []
  let clusterEnd = -1
  const laneEnds: number[] = []
  const flush = () => {
    const n = Math.max(1, ...cluster.map((p) => p.lane + 1))
    cluster.forEach((p) => (p.lanes = n))
    cluster = []
    laneEnds.length = 0
  }
  for (const item of timed) {
    const s = toMinutes(item.start!)
    const e = item.end ? Math.max(toMinutes(item.end), s + 20) : s + (item.kind === 'todo' ? 30 : 60)
    if (s >= clusterEnd && cluster.length) flush()
    let lane = laneEnds.findIndex((end) => end <= s)
    if (lane < 0) { lane = laneEnds.length; laneEnds.push(e) } else laneEnds[lane] = e
    const p = { item, top: ((s - startHour * 60) / 60) * HOUR, height: Math.max(22, ((e - s) / 60) * HOUR - 2), lane, lanes: 1 }
    placed.push(p)
    cluster.push(p)
    clusterEnd = Math.max(clusterEnd, e)
  }
  if (cluster.length) flush()
  return placed
}

function TimeGrid({ days, today, now, src, onOpen, onToggle, onSlot }: {
  days: string[]; today: string; now: { date: string; time: string }; src: CalendarSources
  onOpen: (i: CalendarItem) => void; onToggle: (id: string) => void; onSlot: (day: string, time: string) => void
}) {
  const perDay = days.map((d) => itemsForDay(d, src))
  const timed = perDay.flat().filter((i) => i.start)
  const startHour = Math.min(8, ...timed.map((i) => Math.floor(toMinutes(i.start!) / 60)))
  const endHour = Math.max(22, ...timed.map((i) => Math.ceil(toMinutes(i.end ?? i.start!) / 60) + (i.end ? 0 : 1)))
  const hours = Array.from({ length: Math.min(24, endHour) - startHour }, (_, i) => startHour + i)
  const height = hours.length * HOUR
  const allDay = perDay.map((items) => items.filter((i) => !i.start))
  const style = { ['--cols' as string]: days.length, ['--hour' as string]: `${HOUR}px` }

  return (
    <div className="tg" style={style}>
      <div className="tg-row">
        <span />
        {days.map((d) => (
          <div key={d} className="tg-dh">
            <span>{weekdayZh(d)}</span>
            <b className={d === today ? 'today' : ''}>{Number(d.slice(8))}</b>
          </div>
        ))}
      </div>
      {allDay.some((a) => a.length) && (
        <div className="tg-row tg-allday">
          <span className="g">全天</span>
          {allDay.map((items, i) => (
            <div key={days[i]} className="c">
              {items.map((it) => (
                <ItemBlock key={it.key} it={it} onOpen={onOpen} onToggle={onToggle} className="chipblk" />
              ))}
            </div>
          ))}
        </div>
      )}
      <div className="tg-row tg-body" style={{ height }}>
        <div className="tg-gutter">
          {hours.map((h) => h > startHour && <span key={h} style={{ top: (h - startHour) * HOUR }}>{h}:00</span>)}
        </div>
        {days.map((d, di) => (
          <div key={d} className="tg-col" onClick={(e) => {
            if (e.target !== e.currentTarget) return
            const y = e.clientY - e.currentTarget.getBoundingClientRect().top
            onSlot(d, slotStart(startHour * 60 + (y / HOUR) * 60))
          }}>
            {place(perDay[di], startHour).map((p) => {
              // late-night items (e.g. a 23:59 deadline) stay inside the grid
              const top = Math.min(p.top, height - 26)
              return (
              <ItemBlock
                key={p.item.key} it={p.item} onOpen={onOpen} onToggle={onToggle}
                style={{ top, height: Math.min(p.height, height - top - 2), left: `calc(${(p.lane / p.lanes) * 100}% + 2px)`, width: `calc(${100 / p.lanes}% - 4px)`, right: 'auto' }}
              />
              )
            })}
            {d === today && now.date === today && toMinutes(now.time) >= startHour * 60 && (
              <div className="now-line" style={{ top: ((toMinutes(now.time) - startHour * 60) / 60) * HOUR }} aria-label="现在" />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function ItemBlock({ it, onOpen, onToggle, style, className = '' }: {
  it: CalendarItem; onOpen: (i: CalendarItem) => void; onToggle: (id: string) => void; style?: React.CSSProperties; className?: string
}) {
  const sub = it.location ?? KIND_LABEL[it.kind]
  return (
    <button
      type="button" className={`blk cat-${it.color} ${it.done ? 'done' : ''} ${className}`} style={style}
      onClick={() => onOpen(it)}
      onDoubleClick={() => it.kind === 'todo' && onToggle(it.id)}
      aria-label={`${KIND_LABEL[it.kind]}：${it.title}`}
    >
      <span className="bt">{it.kind === 'todo' ? '⏰ ' : ''}{it.title}</span>
      {it.start && <span className="tm num">{it.start}{it.end ? `–${it.end}` : ''}</span>}
      <span className="st">{sub}</span>
    </button>
  )
}

/** Month view: the picked day's items listed under the grid (like most phone calendars). */
function DayAgenda({ day, today, items, onOpen, onToggle, onAdd, onDay }: {
  day: string; today: string; items: CalendarItem[]
  onOpen: (i: CalendarItem) => void; onToggle: (id: string) => void; onAdd: () => void; onDay: () => void
}) {
  return (
    <div className="card" style={{ padding: '10px 14px', marginTop: 10 }}>
      <div className="section-title">
        <span>{day === today ? '今天' : `${Number(day.slice(5, 7))}月${Number(day.slice(8))}日`} {weekdayZh(day)}</span>
        <span className="row" style={{ gap: 6 }}>
          <button type="button" className="chip" style={{ height: 26 }} onClick={onDay}>时间表</button>
          <button type="button" className="chip" style={{ height: 26 }} onClick={onAdd}>+ 日程</button>
        </span>
      </div>
      {items.length === 0 && <div className="empty">这天没有安排</div>}
      {items.map((it) => (
        <div key={it.key} className={`list-row cat-${it.color}`}>
          {it.kind === 'todo'
            ? <button type="button" className="check" role="checkbox" aria-checked={it.done} aria-label={`完成：${it.title}`} onClick={() => onToggle(it.id)}>{it.done ? '✓' : ''}</button>
            : <span className="cat-icon" style={{ width: 8, height: 28, borderRadius: 4 }} />}
          <button type="button" className="grow" style={{ background: 'none', border: 0, padding: 0, textAlign: 'left', minWidth: 0 }} onClick={() => onOpen(it)}>
            <span className="t" style={it.done ? { textDecoration: 'line-through', opacity: 0.5 } : undefined}>{it.title}</span>
            <span className="s">{it.start ? `${it.start}${it.end ? `–${it.end}` : ''}` : '全天'} · {it.location ?? KIND_LABEL[it.kind]}</span>
          </button>
        </div>
      ))}
    </div>
  )
}
