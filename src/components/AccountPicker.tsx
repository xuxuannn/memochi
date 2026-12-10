import type { Account } from '../lib/types'

export function AccountPicker({ accounts, value, onChange, label }: { accounts: Account[]; value: string | null; onChange: (id: string) => void; label?: string }) {
  return (
    <div className="chips" role="group" aria-label={label ?? '账户'}>
      {accounts.map((a) => (
        <button key={a.id} type="button" className="chip" aria-pressed={a.id === value} onClick={() => onChange(a.id)}>
          {a.name}
          {a.currency === 'CNY' ? ' ¥' : ''}
        </button>
      ))}
    </div>
  )
}
