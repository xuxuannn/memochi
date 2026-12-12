import { daysInMonth, fmtDate, isoWeekday, shortDateZh } from '../lib/dates'
import { heatLevel, type DayTotal } from '../lib/ledger'

const rm = (minor: number) => Math.round(minor / 100).toLocaleString('en-US')

/** 一个月的日历：每格写当天花了/进账多少，花得越多格子越红。 */
export function SpendHeatmap({ month, totals, today, selected, onSelect }: {
  month: string
  totals: Record<string, DayTotal>
  today: string
  selected: string | null
  onSelect: (day: string) => void
}) {
  const [y, m] = month.split('-').map(Number)
  const n = daysInMonth(y, m)
  const lead = isoWeekday(fmtDate(y, m, 1)) - 1
  const maxOut = Math.max(0, ...Object.values(totals).map((t) => t.expenseMyr))
  return (
    <>
      <div className="cal-grid">
        {['一', '二', '三', '四', '五', '六', '日'].map((w) => <span key={w} className="cal-wd">{w}</span>)}
        {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} className="cal-cell blank" />)}
        {Array.from({ length: n }, (_, i) => {
          const d = fmtDate(y, m, i + 1)
          const t = totals[d]
          const level = heatLevel(t?.expenseMyr ?? 0, maxOut)
          const future = d > today
          return (
            <button key={d} type="button" className={`cal-cell heat-${level} ${future ? 'future' : ''}`} aria-pressed={d === selected} aria-label={shortDateZh(d)} disabled={future}
              onClick={() => onSelect(d)}>
              <span className={`d ${d === today ? 'today' : ''}`}>{i + 1}</span>
              {t?.expenseMyr ? <span className="o num">-{rm(t.expenseMyr)}</span> : null}
              {t?.incomeMyr ? <span className="i num">+{rm(t.incomeMyr)}</span> : null}
            </button>
          )
        })}
      </div>
      <div className="row label heat-legend">
        <span className="expense-text">-38 = 花了</span>
        <span className="income-text">+500 = 进账</span>
        <span className="heat-scale">少<i className="heat-1" /><i className="heat-2" /><i className="heat-3" /><i className="heat-4" />多</span>
      </div>
    </>
  )
}
