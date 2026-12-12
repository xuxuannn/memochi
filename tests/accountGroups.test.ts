import { describe, it, expect } from 'vitest'
import { groupAccounts, groupNameOf } from '../src/lib/defaults'

describe('account groups', () => {
  it('own name wins, otherwise the default name', () => {
    expect(groupNameOf({ group: 'cash', group_name: '钱包' })).toBe('钱包')
    expect(groupNameOf({ group: 'cny', group_name: null })).toBe('人民币')
    expect(groupNameOf({ group: 'cny', group_name: '  ' })).toBe('人民币')
  })
  it('groups keep the order of their first account', () => {
    const g = groupAccounts([
      { group: 'ewallet_bank', group_name: '储蓄', sort: 3 },
      { group: 'cash', group_name: '钱包', sort: 0 },
      { group: 'ewallet_bank', group_name: '钱包', sort: 1 },
      { group: 'cny', sort: 4 },
    ])
    expect(g.map((x) => [x.name, x.list.length])).toEqual([['钱包', 2], ['储蓄', 1], ['人民币', 1]])
  })
})
