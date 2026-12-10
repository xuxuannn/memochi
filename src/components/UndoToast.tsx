import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'

interface ToastMsg {
  id: number
  text: string
  undo?: () => void | Promise<void>
}

const Ctx = createContext<(text: string, undo?: ToastMsg['undo']) => void>(() => {})

export const useToast = () => useContext(Ctx)

/** Bottom toast, gone after 5 s, with an optional 撤销 button. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<ToastMsg | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>()
  const show = useCallback((text: string, undo?: ToastMsg['undo']) => {
    setMsg({ id: Date.now(), text, undo })
  }, [])
  useEffect(() => {
    if (!msg) return
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setMsg(null), 5000)
    return () => clearTimeout(timer.current)
  }, [msg])
  return (
    <Ctx.Provider value={show}>
      {children}
      {msg && (
        <div className="toast" role="status">
          <span>{msg.text}</span>
          {msg.undo && (
            <button
              type="button"
              onClick={async () => {
                const u = msg.undo
                setMsg(null)
                await u?.()
              }}
            >
              撤销
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  )
}
