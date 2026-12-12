// How an account looks in lists: a short badge text and a colour.
// Cashew and ezBookkeeping give every wallet an icon + colour; Memochi
// guesses one from the name so there is nothing extra to set up.
import type { Account } from './types'

export interface AccountLook { text: string; bg: string; fg: string }

const KNOWN: { re: RegExp; look: AccountLook }[] = [
  { re: /touch\s*'?n\s*go|^tng\b|tng/i, look: { text: 'TNG', bg: '#DCE6FB', fg: '#1D4AB0' } },
  { re: /maybank|mae\b/i, look: { text: 'MB', bg: '#FFF0BF', fg: '#7A5A00' } },
  { re: /cimb/i, look: { text: 'CIMB', bg: '#FBDCDC', fg: '#A3191F' } },
  { re: /public\s*bank|pbb/i, look: { text: 'PB', bg: '#FBDCDC', fg: '#A3191F' } },
  { re: /hong\s*leong|hlb/i, look: { text: 'HL', bg: '#DCE6FB', fg: '#1D3F8A' } },
  { re: /rhb/i, look: { text: 'RHB', bg: '#DCE6FB', fg: '#17459C' } },
  { re: /grab/i, look: { text: 'Grab', bg: '#D7F2E0', fg: '#0B7A3B' } },
  { re: /shopee/i, look: { text: 'S', bg: '#FFE0D2', fg: '#B23F12' } },
  { re: /boost/i, look: { text: 'B', bg: '#FBDCDC', fg: '#A3191F' } },
  { re: /支付宝|alipay/i, look: { text: '支', bg: '#DCEBFF', fg: '#0E5BD3' } },
  { re: /微信|wechat/i, look: { text: '微', bg: '#D7F2E0', fg: '#0B7A3B' } },
  { re: /现金|cash/i, look: { text: '¥', bg: '#E4F1DA', fg: '#3E6B1F' } },
]

const BY_GROUP: Record<Account['group'], { bg: string; fg: string }> = {
  cash: { bg: '#E4F1DA', fg: '#3E6B1F' },
  ewallet_bank: { bg: '#E6E3F7', fg: '#4B3E99' },
  cny: { bg: '#FFE6D6', fg: '#9A3E16' },
  other: { bg: '#ECE8E3', fg: '#4A443E' },
}

export function accountLook(a: Pick<Account, 'name' | 'group' | 'currency'>): AccountLook {
  const hit = KNOWN.find((k) => k.re.test(a.name))
  if (hit) return a.name.match(/现金|cash/i) && a.currency === 'MYR' ? { ...hit.look, text: 'RM' } : hit.look
  const first = [...a.name.trim()][0] ?? '?'
  return { text: /[a-z]/i.test(first) ? first.toUpperCase() : first, ...BY_GROUP[a.group] }
}

/** Net change an account's balance gets from one transaction. */
export function txnEffectOn(accountId: string, t: { kind: string; account_id: string; to_account_id?: string | null; amount_minor: number; to_amount_minor?: number | null }): number {
  let d = 0
  if (t.kind === 'expense' && t.account_id === accountId) d -= t.amount_minor
  else if (t.kind === 'income' && t.account_id === accountId) d += t.amount_minor
  else if (t.kind === 'transfer') {
    if (t.account_id === accountId) d -= t.amount_minor
    if (t.to_account_id === accountId) d += t.to_amount_minor ?? t.amount_minor
  }
  return d
}
