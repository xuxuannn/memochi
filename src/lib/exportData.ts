import type { Account, Category, Transaction } from './types'
import { minorToInput, toMyrMinor } from './money'

const KIND = { expense: '支出', income: '收入', transfer: '转账' } as const
const SOURCE = { manual: '手动', ai: 'AI', recurring: '固定扣款', import: '导入' } as const

function cell(v: string | number | null | undefined): string {
  const s = v === null || v === undefined ? '' : String(v)
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** All transactions as a CSV (UTF-8 with BOM so Excel shows Chinese correctly). */
export function transactionsToCsv(txns: Transaction[], categories: Category[], accounts: Account[]): string {
  const name = (id?: string | null) => accounts.find((a) => a.id === id)?.name ?? ''
  const header = ['日期', '类型', '金额', '货币', '账户', '转入账户', '到账金额', '大类', '小类', '备注', '汇率(1单位=RM)', '折合RM', '来源']
  const rows = [...txns]
    .sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
    .map((t) => {
      const c = categories.find((x) => x.id === t.category_id)
      const major = c?.parent_id ? categories.find((x) => x.id === c.parent_id) : c
      const sub = c?.parent_id ? c : undefined
      return [
        t.occurred_on, KIND[t.kind], minorToInput(t.amount_minor), t.currency, name(t.account_id),
        t.kind === 'transfer' ? name(t.to_account_id) : '', t.to_amount_minor ? minorToInput(t.to_amount_minor) : '',
        major?.name ?? '', sub?.name ?? '', t.note ?? '', t.fx_to_myr, minorToInput(toMyrMinor(t.amount_minor, t.currency, t.fx_to_myr)),
        SOURCE[t.source],
      ].map(cell).join(',')
    })
  return '﻿' + [header.join(','), ...rows].join('\r\n')
}

export function downloadText(filename: string, text: string, mime: string) {
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
