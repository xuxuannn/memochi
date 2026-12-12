import { describe, expect, it } from 'vitest'
import { dropIndex, moveItem, resort } from '../src/lib/reorder'
import { accountLook, txnEffectOn } from '../src/lib/accountLook'

describe('moveItem', () => {
  it('moves down and up', () => {
    expect(moveItem(['a', 'b', 'c', 'd'], 0, 2)).toEqual(['b', 'c', 'a', 'd'])
    expect(moveItem(['a', 'b', 'c', 'd'], 3, 1)).toEqual(['a', 'd', 'b', 'c'])
  })
  it('clamps the target and ignores a bad source', () => {
    expect(moveItem(['a', 'b'], 0, 9)).toEqual(['b', 'a'])
    expect(moveItem(['a', 'b'], 5, 0)).toEqual(['a', 'b'])
  })
})

describe('dropIndex', () => {
  const mids = [25, 75, 125, 175] // 50px rows
  it('stays put for small moves', () => expect(dropIndex(mids, 1, 20)).toBe(1))
  it('passes a row once the centre crosses its middle', () => {
    expect(dropIndex(mids, 0, 51)).toBe(1)
    expect(dropIndex(mids, 0, 160)).toBe(3)
    expect(dropIndex(mids, 3, -101)).toBe(1)
  })
  it('never leaves the list', () => {
    expect(dropIndex(mids, 0, 999)).toBe(3)
    expect(dropIndex(mids, 2, -999)).toBe(0)
  })
})

describe('resort', () => {
  it('returns only rows whose sort changed', () => {
    const rows = [{ id: 'b', sort: 1 }, { id: 'a', sort: 0 }, { id: 'c', sort: 2 }]
    expect(resort(rows)).toEqual([{ id: 'b', sort: 0 }, { id: 'a', sort: 1 }])
  })
})

describe('accountLook', () => {
  it('knows common Malaysian and Chinese wallets', () => {
    expect(accountLook({ name: "Touch 'n Go", group: 'ewallet_bank', currency: 'MYR' }).text).toBe('TNG')
    expect(accountLook({ name: 'Maybank', group: 'ewallet_bank', currency: 'MYR' }).text).toBe('MB')
    expect(accountLook({ name: '支付宝', group: 'cny', currency: 'CNY' }).text).toBe('支')
    expect(accountLook({ name: '现金', group: 'cash', currency: 'MYR' }).text).toBe('RM')
  })
  it('falls back to the first letter and the group colour', () => {
    const l = accountLook({ name: 'abc', group: 'other', currency: 'MYR' })
    expect(l.text).toBe('A')
    expect(l.bg).toBe('#ECE8E3')
  })
})

describe('txnEffectOn', () => {
  it('handles expense, income and both sides of a transfer', () => {
    expect(txnEffectOn('a', { kind: 'expense', account_id: 'a', amount_minor: 500 })).toBe(-500)
    expect(txnEffectOn('a', { kind: 'income', account_id: 'a', amount_minor: 500 })).toBe(500)
    const tr = { kind: 'transfer', account_id: 'a', to_account_id: 'b', amount_minor: 1000, to_amount_minor: 210 }
    expect(txnEffectOn('a', tr)).toBe(-1000)
    expect(txnEffectOn('b', tr)).toBe(210)
    expect(txnEffectOn('c', tr)).toBe(0)
  })
})
