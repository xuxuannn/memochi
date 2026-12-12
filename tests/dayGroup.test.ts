import { describe, it, expect } from 'vitest'
import { catTitle, dayLabel, groupByDay, timeOf } from '../src/components/DayGroup'
import type { Category, Transaction } from '../src/lib/types'

const t = (id: string, occurred_on: string, created_at: string, kind: 'expense' | 'income' = 'expense'): Transaction => ({
  id, kind, amount_minor: 100, currency: 'MYR', account_id: 'a', occurred_on, fx_to_myr: 1, source: 'manual', created_at,
})

describe('groupByDay', () => {
  it('按日期分组，新日期在前，收入支出放同一天', () => {
    const g = groupByDay([t('a', '2026-09-27', '1'), t('b', '2026-12-12', '1'), t('c', '2026-12-11', '1', 'income'), t('d', '2026-12-12', '2')])
    expect(g.map(([d]) => d)).toEqual(['2026-12-12', '2026-12-11', '2026-09-27'])
    expect(g[0][1].map((x) => x.id)).toEqual(['d', 'b'])
    expect(g[1][1][0].kind).toBe('income')
  })
})

describe('一天的标题和每一行', () => {
  it('日期写成 12/11 星期五，今天写今天', () => {
    expect(dayLabel('2026-12-11', '2026-12-12')).toBe('12/11 星期五')
    expect(dayLabel('2026-12-12', '2026-12-12')).toBe('今天 星期六')
  })
  it('分类写成 大类-小类', () => {
    const cats = [
      { id: 'm', kind: 'expense', parent_id: null, name: '餐饮', icon: '餐', color: 'peach', sort: 0, last_account_id: null },
      { id: 's', kind: 'expense', parent_id: 'm', name: '午餐', icon: '午', color: 'peach', sort: 0, last_account_id: null },
    ] as Category[]
    expect(catTitle({ ...t('a', '2026-12-12', '1'), category_id: 's' }, cats)).toBe('餐饮-午餐')
    expect(catTitle({ ...t('a', '2026-12-12', '1'), category_id: 'm' }, cats)).toBe('餐饮')
  })
  it('没有时间就不显示', () => {
    expect(timeOf({ created_at: undefined })).toBe('')
    expect(timeOf({ created_at: 'x' })).toBe('')
    expect(timeOf({ created_at: '2026-12-12T13:50:00' })).toBe('13:50')
  })
})
