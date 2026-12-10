import { dueReminders } from '../src/lib/reminders'

const now = new Date('2026-12-10T01:50:00Z') // 09:50 KL, Thursday
const base = { user_id: 'u1', source: 'manual' as const, location: null }

it('fires an event reminder inside the window, once', () => {
  const ev = { ...base, id: 'e1', title: '会议', starts_at: '2026-12-10T10:00:00+08:00', ends_at: null, remind_minutes: 10 }
  const r = dueReminders(now, { events: [ev], courses: [], todos: [] })
  expect(r).toEqual([{ user_id: 'u1', ref_table: 'events', ref_id: 'e1', fire_at: '2026-12-10T01:50:00.000Z', kind: 'event' }])
  // half an hour later it is outside the look-back window
  expect(dueReminders(new Date('2026-12-10T02:20:00Z'), { events: [ev], courses: [], todos: [] })).toHaveLength(0)
})

it('fires a course reminder only on its weekday inside the term', () => {
  const c = { ...base, id: 'c1', title: 'CSC3024', weekday: 4, start_time: '10:00', end_time: '12:00', color: 'blue', term_start: '2026-09-01', term_end: '2026-12-18', remind_minutes: 10 }
  expect(dueReminders(now, { events: [], courses: [c], todos: [] })).toHaveLength(1)
  expect(dueReminders(now, { events: [], courses: [{ ...c, weekday: 5 }], todos: [] })).toHaveLength(0)
  expect(dueReminders(now, { events: [], courses: [{ ...c, term_end: '2026-12-01' }], todos: [] })).toHaveLength(0)
})

it('skips todos that are done or have no reminder', () => {
  const t = { ...base, id: 't1', title: '报告', due_at: null, due_date: '2026-12-11', remind_at: '2026-12-10T01:48:00Z', done_at: null }
  expect(dueReminders(now, { events: [], courses: [], todos: [t] })).toHaveLength(1)
  expect(dueReminders(now, { events: [], courses: [], todos: [{ ...t, done_at: '2026-12-10T00:00:00Z' }] })).toHaveLength(0)
  expect(dueReminders(now, { events: [], courses: [], todos: [{ ...t, remind_at: null }] })).toHaveLength(0)
})
