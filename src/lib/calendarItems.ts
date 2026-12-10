import type { CalendarEvent, Course, Todo } from './types'
import { addDays, daysBetween, isoWeekday, klParts } from './dates'

export type ItemKind = 'course' | 'event' | 'todo'

export interface CalendarItem {
  key: string
  kind: ItemKind
  id: string
  title: string
  date: string
  /** 'HH:MM', null = all day / no time */
  start: string | null
  end: string | null
  location: string | null
  /** palette key (see defaults.PALETTE) */
  color: string
  done: boolean
}

/** One colour per kind; a course can pick its own. */
export const KIND_COLOR: Record<ItemKind, string> = { course: 'blue', event: 'lilac', todo: 'peach' }
export const KIND_LABEL: Record<ItemKind, string> = { course: '课', event: '日程', todo: '待办' }

export interface CalendarSources {
  events: CalendarEvent[]
  courses: Course[]
  todos: Todo[]
}

/** The KL date a todo is due on, or null. */
export function todoDueDate(t: Pick<Todo, 'due_at' | 'due_date'>): string | null {
  if (t.due_at) return klParts(t.due_at).date
  return t.due_date ?? null
}

/** Days until the todo is due (0 = today, negative = overdue); null when it has no deadline. */
export function daysLeft(t: Pick<Todo, 'due_at' | 'due_date'>, today: string): number | null {
  const d = todoDueDate(t)
  return d ? daysBetween(today, d) : null
}

export function daysLeftLabel(n: number | null): string {
  if (n === null) return ''
  if (n < 0) return `过期 ${-n} 天`
  if (n === 0) return '今天到期'
  if (n === 1) return '明天到期'
  return `还剩 ${n} 天`
}

function byTime(a: CalendarItem, b: CalendarItem): number {
  if (a.start === null && b.start !== null) return -1
  if (b.start === null && a.start !== null) return 1
  return (a.start ?? '').localeCompare(b.start ?? '') || a.title.localeCompare(b.title)
}

/** Everything on one KL day: courses (only inside their term, on their weekday), events, todo deadlines. */
export function itemsForDay(date: string, src: CalendarSources): CalendarItem[] {
  const out: CalendarItem[] = []
  const wd = isoWeekday(date)
  for (const c of src.courses) {
    if (c.weekday !== wd || date < c.term_start || date > c.term_end) continue
    out.push({
      key: `course-${c.id}-${date}`, kind: 'course', id: c.id, title: c.title, date,
      start: c.start_time.slice(0, 5), end: c.end_time.slice(0, 5), location: c.location, color: c.color || KIND_COLOR.course, done: false,
    })
  }
  for (const e of src.events) {
    const s = klParts(e.starts_at)
    if (s.date !== date) continue
    const end = e.ends_at ? klParts(e.ends_at) : null
    out.push({
      key: `event-${e.id}`, kind: 'event', id: e.id, title: e.title, date, start: s.time,
      end: end ? (end.date === date ? end.time : '24:00') : null, location: e.location, color: KIND_COLOR.event, done: false,
    })
  }
  for (const t of src.todos) {
    if (todoDueDate(t) !== date) continue
    out.push({
      key: `todo-${t.id}`, kind: 'todo', id: t.id, title: t.title, date, start: t.due_at ? klParts(t.due_at).time : null,
      end: null, location: null, color: KIND_COLOR.todo, done: !!t.done_at,
    })
  }
  return out.sort(byTime)
}

export interface TodoGroups {
  overdue: Todo[]
  soon: Todo[]
  week: Todo[]
  later: Todo[]
  done: Todo[]
}

/** 已过期 / 今天·明天 / 这周 (≤7 天) / 以后 (含没有 deadline) / 已完成 — each sorted by deadline. */
export function groupTodos(todos: Todo[], today: string): TodoGroups {
  const g: TodoGroups = { overdue: [], soon: [], week: [], later: [], done: [] }
  const key = (t: Todo) => (t.due_at ? klParts(t.due_at).date + klParts(t.due_at).time : (t.due_date ?? '9999') + '99:99')
  for (const t of [...todos].sort((a, b) => key(a).localeCompare(key(b)))) {
    if (t.done_at) { g.done.push(t); continue }
    const n = daysLeft(t, today)
    if (n === null) g.later.push(t)
    else if (n < 0) g.overdue.push(t)
    else if (n <= 1) g.soon.push(t)
    else if (n <= 7) g.week.push(t)
    else g.later.push(t)
  }
  g.done.sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))
  return g
}

/** Monday of the week containing `date`. */
export function weekStart(date: string): string {
  return addDays(date, 1 - isoWeekday(date))
}

/** 'HH:MM' → minutes since midnight. */
export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return h * 60 + (m || 0)
}
