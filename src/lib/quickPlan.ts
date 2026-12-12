// Small rules for quick adding / rescheduling (pure, tested).
// Ideas from Super Productivity (MIT): one-line add bar with date buttons,
// swipe right = done, swipe left = more actions.
import { addDays, isoWeekday } from './dates'

export type QuickDue = 'today' | 'tomorrow' | 'weekend' | 'nextweek' | 'none'

export const QUICK_DUE: { key: QuickDue; label: string }[] = [
  { key: 'today', label: '今天' },
  { key: 'tomorrow', label: '明天' },
  { key: 'weekend', label: '周末' },
  { key: 'nextweek', label: '下周一' },
  { key: 'none', label: '不定日期' },
]

/** The date a quick button stands for (null = no due date). Weekend = the coming Saturday (today if it is Saturday). */
export function quickDueDate(key: QuickDue, today: string): string | null {
  const wd = isoWeekday(today) // 1 Mon … 7 Sun
  switch (key) {
    case 'today': return today
    case 'tomorrow': return addDays(today, 1)
    case 'weekend': return wd === 7 ? today : addDays(today, 6 - wd)
    case 'nextweek': return addDays(today, 8 - wd)
    case 'none': return null
  }
}

export type SwipeResult = 'right' | 'left' | null

/** A horizontal drag counts once it passes `threshold` px and is clearly more sideways than up/down. */
export function swipeResult(dx: number, dy: number, threshold = 72): SwipeResult {
  if (Math.abs(dx) < threshold || Math.abs(dx) < Math.abs(dy) * 1.5) return null
  return dx > 0 ? 'right' : 'left'
}

/** Round a tapped minute-of-day down to the half hour, kept within the day. */
export function slotStart(minutes: number): string {
  const m = Math.max(0, Math.min(23 * 60 + 30, Math.floor(minutes / 30) * 30))
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}

export function plusHour(time: string): string {
  const [h, m] = time.split(':').map(Number)
  const t = Math.min(23 * 60 + 59, h * 60 + m + 60)
  return `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`
}
