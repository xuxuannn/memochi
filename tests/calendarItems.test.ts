import { daysLeft, daysLeftLabel, groupTodos, itemsForDay, weekStart } from '../src/lib/calendarItems'
import type { CalendarEvent, Course, Todo } from '../src/lib/types'

const course = (o: Partial<Course> = {}): Course => ({
  id: 'c1', title: 'CSC3024', weekday: 4, start_time: '10:00', end_time: '12:00', location: 'B2-01', color: 'blue',
  term_start: '2026-09-01', term_end: '2026-12-18', remind_minutes: null, ...o,
})
const event = (o: Partial<CalendarEvent> = {}): CalendarEvent => ({
  id: 'e1', title: '会议', starts_at: '2026-12-10T20:00:00+08:00', ends_at: null, location: null, remind_minutes: null, source: 'manual', ...o,
})
const todo = (o: Partial<Todo> = {}): Todo => ({
  id: 't1', title: 'HCI 报告', due_at: null, due_date: '2026-12-12', remind_at: null, done_at: null, source: 'manual', ...o,
})

describe('itemsForDay', () => {
  it('shows a course only on its weekday inside the term', () => {
    expect(itemsForDay('2026-12-10', { events: [], courses: [course()], todos: [] })).toHaveLength(1) // Thu
    expect(itemsForDay('2026-12-11', { events: [], courses: [course()], todos: [] })).toHaveLength(0) // Fri
  })

  it('does not show a course after term_end', () => {
    expect(itemsForDay('2026-12-24', { events: [], courses: [course()], todos: [] })).toHaveLength(0)
    expect(itemsForDay('2026-08-27', { events: [], courses: [course()], todos: [] })).toHaveLength(0)
  })

  it('sorts the day by time, untimed deadlines first', () => {
    const items = itemsForDay('2026-12-10', {
      courses: [course()],
      events: [event(), event({ id: 'e2', title: '早餐会', starts_at: '2026-12-10T08:30:00+08:00' })],
      todos: [todo({ due_date: '2026-12-10' })],
    })
    expect(items.map((i) => i.title)).toEqual(['HCI 报告', '早餐会', 'CSC3024', '会议'])
    expect(items[1].start).toBe('08:30')
  })

  it('places events by Kuala Lumpur time, not UTC', () => {
    // 2026-12-10 17:30 UTC = 2026-12-11 01:30 in KL
    const e = event({ starts_at: '2026-12-10T17:30:00Z' })
    expect(itemsForDay('2026-12-10', { events: [e], courses: [], todos: [] })).toHaveLength(0)
    expect(itemsForDay('2026-12-11', { events: [e], courses: [], todos: [] })[0].start).toBe('01:30')
  })
})

describe('daysLeft', () => {
  it('counts days to the deadline and goes negative when overdue', () => {
    expect(daysLeft(todo(), '2026-12-10')).toBe(2)
    expect(daysLeft(todo(), '2026-12-12')).toBe(0)
    expect(daysLeft(todo(), '2026-12-15')).toBe(-3)
    expect(daysLeft(todo({ due_date: null }), '2026-12-10')).toBeNull()
  })

  it('uses the KL date of a timed deadline', () => {
    expect(daysLeft(todo({ due_date: null, due_at: '2026-12-11T16:30:00Z' }), '2026-12-10')).toBe(2) // 12-12 00:30 KL
  })

  it('labels', () => {
    expect(daysLeftLabel(2)).toBe('还剩 2 天')
    expect(daysLeftLabel(0)).toBe('今天到期')
    expect(daysLeftLabel(-1)).toBe('过期 1 天')
  })
})

describe('groupTodos', () => {
  it('groups by how soon they are due', () => {
    const g = groupTodos([
      todo({ id: 'a', due_date: '2026-12-08' }),
      todo({ id: 'b', due_date: '2026-12-11' }),
      todo({ id: 'c', due_date: '2026-12-15' }),
      todo({ id: 'd', due_date: null }),
      todo({ id: 'e', due_date: '2027-01-30' }),
      todo({ id: 'f', done_at: '2026-12-09T10:00:00Z' }),
    ], '2026-12-10')
    expect(g.overdue.map((t) => t.id)).toEqual(['a'])
    expect(g.soon.map((t) => t.id)).toEqual(['b'])
    expect(g.week.map((t) => t.id)).toEqual(['c'])
    expect(g.later.map((t) => t.id)).toEqual(['e', 'd'])
    expect(g.done.map((t) => t.id)).toEqual(['f'])
  })
})

it('weekStart is the Monday', () => {
  expect(weekStart('2026-12-10')).toBe('2026-12-07')
  expect(weekStart('2026-12-13')).toBe('2026-12-07')
  expect(weekStart('2026-12-14')).toBe('2026-12-14')
})
