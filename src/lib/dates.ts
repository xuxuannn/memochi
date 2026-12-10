import { formatInTimeZone } from 'date-fns-tz'

export const TZ = 'Asia/Kuala_Lumpur'

/** Today's date in Kuala Lumpur, 'YYYY-MM-DD'. */
export function todayKL(now: Date = new Date()): string {
  return formatInTimeZone(now, TZ, 'yyyy-MM-dd')
}

export function monthOf(date: string): string {
  return date.slice(0, 7)
}

export function daysInMonth(year: number, month1: number): number {
  return new Date(Date.UTC(year, month1, 0)).getUTCDate()
}

export function parseDate(d: string): { y: number; m: number; d: number } {
  const [y, m, day] = d.split('-').map(Number)
  return { y, m, d: day }
}

export function fmtDate(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export function addDays(date: string, n: number): string {
  const { y, m, d } = parseDate(date)
  const t = new Date(Date.UTC(y, m - 1, d + n))
  return fmtDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate())
}

/** ISO weekday: 1 = Monday … 7 = Sunday */
export function isoWeekday(date: string): number {
  const { y, m, d } = parseDate(date)
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return wd === 0 ? 7 : wd
}

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + n, 1))
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

export function weekdayZh(date: string): string {
  return `周${WEEKDAYS[isoWeekday(date) - 1]}`
}

/** '2026-12-10' → '12月10日' */
export function shortDateZh(date: string): string {
  const { m, d } = parseDate(date)
  return `${m}月${d}日`
}
