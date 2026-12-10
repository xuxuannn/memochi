import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { loadThemePref, resolveTheme, saveThemePref, type ThemePref } from './theme'

const mq = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null)

function apply(pref: ThemePref) {
  const theme = resolveTheme(pref, mq()?.matches ?? false)
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#1B1719' : '#F5EFEF')
}

const Ctx = createContext<[ThemePref, (p: ThemePref) => void]>(['system', () => {}])

/** Keeps <html data-theme> in step with the saved choice, and with iOS when set to 跟随系统. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPref] = useState<ThemePref>(loadThemePref)
  useEffect(() => {
    apply(pref)
    const m = mq()
    if (pref !== 'system' || !m) return
    const onChange = () => apply('system')
    m.addEventListener('change', onChange)
    return () => m.removeEventListener('change', onChange)
  }, [pref])
  const set = useCallback((p: ThemePref) => {
    saveThemePref(p)
    setPref(p)
  }, [])
  return <Ctx.Provider value={[pref, set]}>{children}</Ctx.Provider>
}

export const useTheme = () => useContext(Ctx)
