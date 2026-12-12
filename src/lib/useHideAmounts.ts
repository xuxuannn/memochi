import { useEffect, useState } from 'react'

const EVENT = 'memochi:hide-amounts'

/** 金额要不要遮住（小眼睛），按 key 记在这台手机/电脑上。 */
export function useHideAmounts(KEY: string): [boolean, (v: boolean) => void] {
  const read = () => {
    try { return localStorage.getItem(KEY) === '1' } catch { return false }
  }
  const [hidden, setHidden] = useState(read)
  useEffect(() => {
    const sync = () => setHidden(read())
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync) }
  }, [])
  const set = (v: boolean) => {
    try { localStorage.setItem(KEY, v ? '1' : '0') } catch { /* private mode */ }
    setHidden(v)
    window.dispatchEvent(new Event(EVENT))
  }
  return [hidden, set]
}

export const MASK = '****'
