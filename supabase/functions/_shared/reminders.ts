// Which reminders should fire now. Used by the send-reminders Edge Function every minute.
import type { CalendarEvent, Course, Todo } from './types.ts'
import { addDays, isoWeekday, klIso, klParts } from './dates.ts'
import type { NotifyKind } from './notifyText.ts'

export interface DueReminder {
  user_id: string
  ref_table: 'events' | 'courses' | 'todos'
  ref_id: string
  /** ISO time the reminder was meant for (also the de-duplication key) */
  fire_at: string
  kind: NotifyKind
}

type WithUser<T> = T & { user_id: string }

/**
 * Reminders whose time falls in (now − lookbackMin, now]. The lookback lets a
 * late or skipped cron run catch up; reminders_sent stops repeats.
 */
export function dueReminders(
  now: Date,
  src: { events: WithUser<CalendarEvent>[]; courses: WithUser<Course>[]; todos: WithUser<Todo>[] },
  lookbackMin = 10,
): DueReminder[] {
  const hi = now.getTime()
  const lo = hi - lookbackMin * 60_000
  const inWindow = (t: number) => t > lo && t <= hi
  const out: DueReminder[] = []

  for (const e of src.events) {
    if (e.remind_minutes === null || e.remind_minutes === undefined) continue
    const t = new Date(e.starts_at).getTime() - e.remind_minutes * 60_000
    if (inWindow(t)) out.push({ user_id: e.user_id, ref_table: 'events', ref_id: e.id, fire_at: new Date(t).toISOString(), kind: 'event' })
  }

  // a course reminder can fall on the day before (e.g. 1 天前), so look at today and tomorrow
  const today = klParts(now).date
  for (const c of src.courses) {
    if (c.remind_minutes === null || c.remind_minutes === undefined) continue
    for (const d of [today, addDays(today, 1)]) {
      if (isoWeekday(d) !== c.weekday || d < c.term_start || d > c.term_end) continue
      const t = new Date(klIso(d, c.start_time.slice(0, 5))).getTime() - c.remind_minutes * 60_000
      if (inWindow(t)) out.push({ user_id: c.user_id, ref_table: 'courses', ref_id: c.id, fire_at: new Date(t).toISOString(), kind: 'course' })
    }
  }

  for (const t of src.todos) {
    if (!t.remind_at || t.done_at) continue
    const at = new Date(t.remind_at).getTime()
    if (inWindow(at)) out.push({ user_id: t.user_id, ref_table: 'todos', ref_id: t.id, fire_at: new Date(at).toISOString(), kind: 'todo' })
  }
  return out
}
