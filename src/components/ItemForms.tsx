import { useState } from 'react'
import { Sheet } from './Sheet'
import { useData } from '../data/store'
import { newId } from '../data/backend'
import type { CalendarEvent, Course, Todo } from '../lib/types'
import { addDays, klIso, klParts } from '../lib/dates'
import { PALETTE, PALETTE_LABEL } from '../lib/defaults'

const REMIND_OPTIONS: { v: number | null; label: string }[] = [
  { v: null, label: '不提醒' }, { v: 0, label: '准时' }, { v: 10, label: '10 分钟前' }, { v: 30, label: '30 分钟前' },
  { v: 60, label: '1 小时前' }, { v: 1440, label: '1 天前' },
]

function RemindPicker({ value, onChange }: { value: number | null; onChange: (v: number | null) => void }) {
  return (
    <>
      <span className="label">提醒</span>
      <div className="chips">
        {REMIND_OPTIONS.map((o) => (
          <button key={String(o.v)} type="button" className="chip" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>{o.label}</button>
        ))}
      </div>
    </>
  )
}

/** Called after a form saves, with the row that was written. */
export interface SavedHook<T> {
  onSaved?: (row: T) => void | Promise<void>
  /** a new row made while sorting out 待整理 points back at its intake */
  fromIntake?: string
}

export function EventSheet({ event, initial, onClose, onSaved, fromIntake }: {
  event: CalendarEvent | null
  initial?: Partial<{ title: string; date: string; start: string; end: string; location: string }>
  onClose: () => void
} & SavedHook<CalendarEvent>) {
  const { put, del, today } = useData()
  const s = event ? klParts(event.starts_at) : null
  const e = event?.ends_at ? klParts(event.ends_at) : null
  const [title, setTitle] = useState(event?.title ?? initial?.title ?? '')
  const [date, setDate] = useState(s?.date ?? initial?.date ?? today)
  const [start, setStart] = useState(s?.time ?? initial?.start ?? '09:00')
  const [end, setEnd] = useState(e?.time ?? initial?.end ?? '')
  const [location, setLocation] = useState(event?.location ?? initial?.location ?? '')
  const [remind, setRemind] = useState<number | null>(event ? event.remind_minutes : 30)
  const ok = title.trim() && date && /^\d\d:\d\d$/.test(start)

  async function save() {
    if (!ok) return
    const row: CalendarEvent = {
      id: event?.id ?? newId(), title: title.trim(), starts_at: klIso(date, start),
      ends_at: end ? klIso(end < start ? addDays(date, 1) : date, end) : null,
      location: location.trim() || null, remind_minutes: remind,
      source: event?.source ?? (fromIntake ? 'ai' : 'manual'), intake_id: event?.intake_id ?? fromIntake ?? null,
    }
    await put('events', row)
    await onSaved?.(row)
    onClose()
  }

  return (
    <Sheet title={event ? '编辑日程' : '新日程'} onClose={onClose}>
      <div className="card form">
        <label>标题<input className="field" value={title} onChange={(ev) => setTitle(ev.target.value)} placeholder="小组讨论" autoFocus={!event} /></label>
        <label>日期<input className="field" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} /></label>
        <div className="row">
          <label className="grow">开始<input className="field" type="time" value={start} onChange={(ev) => setStart(ev.target.value)} /></label>
          <label className="grow">结束（可不填）<input className="field" type="time" value={end} onChange={(ev) => setEnd(ev.target.value)} /></label>
        </div>
        <label>地点（可不填）<input className="field" value={location} onChange={(ev) => setLocation(ev.target.value)} /></label>
        <RemindPicker value={remind} onChange={setRemind} />
        <button type="button" className="pill accent" onClick={save} disabled={!ok}>保存</button>
        {event && (
          <button type="button" className="pill danger-text" onClick={async () => { if (window.confirm(`删除日程「${event.title}」？`)) { await del('events', event.id); onClose() } }}>删除日程</button>
        )}
      </div>
    </Sheet>
  )
}

const TODO_REMIND: { v: string; label: string }[] = [
  { v: 'none', label: '不提醒' }, { v: 'due', label: '到期时' }, { v: '1h', label: '提前 1 小时' }, { v: '1d', label: '提前 1 天' },
]

export function remindAt(kind: string, date: string, time: string): string | null {
  if (kind === 'none' || !date) return null
  const due = new Date(klIso(date, time || '09:00')).getTime()
  const before = kind === '1h' ? 3600e3 : kind === '1d' ? 86400e3 : 0
  return new Date(due - before).toISOString()
}

export function TodoSheet({ todo, initial, onClose, onSaved, fromIntake }: {
  todo: Todo | null
  initial?: Partial<{ title: string; date: string; time: string }>
  onClose: () => void
} & SavedHook<Todo>) {
  const { put, del } = useData()
  const due = todo?.due_at ? klParts(todo.due_at) : null
  const [title, setTitle] = useState(todo?.title ?? initial?.title ?? '')
  const [date, setDate] = useState(due?.date ?? todo?.due_date ?? initial?.date ?? '')
  const [time, setTime] = useState(due?.time ?? initial?.time ?? '')
  const [remind, setRemind] = useState(todo ? (todo.remind_at ? 'keep' : 'none') : '1d')

  async function save() {
    if (!title.trim()) return
    const row: Todo = {
      id: todo?.id ?? newId(), title: title.trim(),
      due_at: date && time ? klIso(date, time) : null,
      due_date: date && !time ? date : null,
      remind_at: remind === 'keep' ? (todo?.remind_at ?? null) : remindAt(remind, date, time),
      done_at: todo?.done_at ?? null, source: todo?.source ?? (fromIntake ? 'ai' : 'manual'), intake_id: todo?.intake_id ?? fromIntake ?? null,
      created_at: todo?.created_at ?? new Date().toISOString(),
    }
    await put('todos', row)
    await onSaved?.(row)
    onClose()
  }

  return (
    <Sheet title={todo ? '编辑待办' : '新待办'} onClose={onClose}>
      <div className="card form">
        <label>要做什么<input className="field" value={title} onChange={(ev) => setTitle(ev.target.value)} placeholder="交 HCI 报告" autoFocus={!todo} /></label>
        <div className="row">
          <label className="grow">截止日期（可不填）<input className="field" type="date" value={date} onChange={(ev) => setDate(ev.target.value)} /></label>
          <label className="grow">时间（可不填）<input className="field" type="time" value={time} onChange={(ev) => setTime(ev.target.value)} disabled={!date} /></label>
        </div>
        {date && (
          <>
            <span className="label">提醒</span>
            <div className="chips">
              {todo?.remind_at && <button type="button" className="chip" aria-pressed={remind === 'keep'} onClick={() => setRemind('keep')}>保持原来的</button>}
              {TODO_REMIND.map((o) => (
                <button key={o.v} type="button" className="chip" aria-pressed={remind === o.v} onClick={() => setRemind(o.v)}>{o.label}</button>
              ))}
            </div>
          </>
        )}
        <button type="button" className="pill accent" onClick={save} disabled={!title.trim()}>保存</button>
        {todo && (
          <button type="button" className="pill danger-text" onClick={async () => { if (window.confirm(`删除待办「${todo.title}」？`)) { await del('todos', todo.id); onClose() } }}>删除待办</button>
        )}
      </div>
    </Sheet>
  )
}

const WD = ['一', '二', '三', '四', '五', '六', '日']

export function CourseSheet({ course, onClose }: { course: Course | null; onClose: () => void }) {
  const { put, del, data, today } = useData()
  // a new course reuses the term of the last one entered
  const last = data.courses[data.courses.length - 1]
  const [title, setTitle] = useState(course?.title ?? '')
  const [weekday, setWeekday] = useState(course?.weekday ?? 1)
  const [start, setStart] = useState(course?.start_time ?? '10:00')
  const [end, setEnd] = useState(course?.end_time ?? '12:00')
  const [location, setLocation] = useState(course?.location ?? '')
  const [color, setColor] = useState(course?.color ?? 'blue')
  const [termStart, setTermStart] = useState(course?.term_start ?? last?.term_start ?? today)
  const [termEnd, setTermEnd] = useState(course?.term_end ?? last?.term_end ?? addDays(today, 7 * 14))
  const [remind, setRemind] = useState<number | null>(course ? course.remind_minutes : 10)
  const ok = title.trim() && start < end && termStart <= termEnd

  async function save() {
    if (!ok) return
    await put('courses', {
      id: course?.id ?? newId(), title: title.trim(), weekday, start_time: start, end_time: end, location: location.trim() || null,
      color, term_start: termStart, term_end: termEnd, remind_minutes: remind,
    })
    onClose()
  }

  return (
    <Sheet title={course ? '编辑课程' : '新课程'} onClose={onClose}>
      <div className="card form">
        <label>课名<input className="field" value={title} onChange={(ev) => setTitle(ev.target.value)} placeholder="CSC3024" autoFocus={!course} /></label>
        <span className="label">每周几</span>
        <div className="chips">
          {WD.map((w, i) => (
            <button key={w} type="button" className="chip" aria-pressed={weekday === i + 1} onClick={() => setWeekday(i + 1)}>周{w}</button>
          ))}
        </div>
        <div className="row">
          <label className="grow">开始<input className="field" type="time" value={start} onChange={(ev) => setStart(ev.target.value)} /></label>
          <label className="grow">结束<input className="field" type="time" value={end} onChange={(ev) => setEnd(ev.target.value)} /></label>
        </div>
        <label>地点（可不填）<input className="field" value={location} onChange={(ev) => setLocation(ev.target.value)} placeholder="B2-01" /></label>
        <span className="label">颜色</span>
        <div className="chips">
          {PALETTE.map((p) => (
            <button key={p} type="button" className={`sub-chip cat-${p}`} aria-pressed={color === p} onClick={() => setColor(p)}>{PALETTE_LABEL[p]}</button>
          ))}
        </div>
        <div className="row">
          <label className="grow">学期开始<input className="field" type="date" value={termStart} onChange={(ev) => setTermStart(ev.target.value)} /></label>
          <label className="grow">学期结束<input className="field" type="date" value={termEnd} onChange={(ev) => setTermEnd(ev.target.value)} /></label>
        </div>
        <RemindPicker value={remind} onChange={setRemind} />
        <button type="button" className="pill accent" onClick={save} disabled={!ok}>保存</button>
        {course && (
          <button type="button" className="pill danger-text" onClick={async () => { if (window.confirm(`删除课程「${course.title}」？以后每周都不会再出现。`)) { await del('courses', course.id); onClose() } }}>删除课程</button>
        )}
      </div>
    </Sheet>
  )
}
