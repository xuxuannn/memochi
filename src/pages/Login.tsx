import { useState } from 'react'
import { supabase } from '../lib/supabase'

export function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase) return
    setBusy(true)
    setMsg(null)
    const { error } =
      mode === 'in'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password })
    setBusy(false)
    if (error) setMsg(error.message === 'Invalid login credentials' ? '邮箱或密码不对' : error.message)
    else if (mode === 'up') setMsg('注册好了。如果收到确认邮件，点开确认后再回来登录。')
  }

  return (
    <div className="app">
      <div className="page no-nav" style={{ justifyContent: 'center' }}>
        <div className="head"><h1>Memochi</h1></div>
        <form className="card lg form" onSubmit={submit}>
          <label>邮箱<input className="field" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <label>密码<input className="field" type="password" autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          {msg && <div className="banner">{msg}</div>}
          <button type="submit" className="pill accent" disabled={busy}>{mode === 'in' ? '登录' : '注册'}</button>
          <button type="button" className="pill" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
            {mode === 'in' ? '第一次用？注册' : '已经有账号？登录'}
          </button>
        </form>
      </div>
    </div>
  )
}
