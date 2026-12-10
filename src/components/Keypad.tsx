const KEYS: { k: string; op?: boolean }[] = [
  { k: '1' }, { k: '2' }, { k: '3' }, { k: '⌫', op: true },
  { k: '4' }, { k: '5' }, { k: '6' }, { k: '+', op: true },
  { k: '7' }, { k: '8' }, { k: '9' }, { k: '−', op: true },
  { k: '.' }, { k: '0' }, { k: '×', op: true },
]

/** Applies one key press to the raw expression string. Keeps at most 2 decimals per number. */
export function pressKey(raw: string, key: string): string {
  if (key === '⌫') return raw.slice(0, -1)
  const op = key === '−' ? '-' : key
  const last = raw.slice(-1)
  if (op === '+' || op === '-' || op === '×') {
    if (!raw) return raw
    if (/[+\-×]/.test(last)) return raw.slice(0, -1) + op
    if (last === '.') return raw.slice(0, -1) + op
    return raw + op
  }
  const current = raw.split(/[+\-×]/).pop() ?? ''
  if (op === '.') {
    if (current.includes('.')) return raw
    return raw + (current === '' ? '0.' : '.')
  }
  if (current.includes('.') && current.split('.')[1].length >= 2) return raw
  if (current === '0') return raw.slice(0, -1) + op
  if (raw.replace(/[^0-9]/g, '').length >= 12) return raw
  return raw + op
}

export function Keypad({ onKey, onDone, canSubmit }: { onKey: (k: string) => void; onDone: () => void; canSubmit: boolean }) {
  return (
    <div className="keypad">
      {KEYS.map(({ k, op }) => (
        <button key={k} type="button" className={op ? 'op' : ''} onClick={() => onKey(k)} aria-label={k === '⌫' ? '删除' : k}>
          {k}
        </button>
      ))}
      <button type="button" className="done" onClick={onDone} disabled={!canSubmit}>
        完成
      </button>
    </div>
  )
}
