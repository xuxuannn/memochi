import { accountLook } from '../lib/accountLook'
import type { Account } from '../lib/types'

export function AccountBadge({ account, large }: { account: Pick<Account, 'name' | 'group' | 'currency'>; large?: boolean }) {
  const l = accountLook(account)
  return <span className={`acct-badge${large ? ' lg' : ''}`} style={{ background: l.bg, color: l.fg }} aria-hidden>{l.text}</span>
}
