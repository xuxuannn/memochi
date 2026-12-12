import { useState } from 'react'
import { supabase } from '../lib/supabase'
import { PasswordField } from '../components/PasswordField'
import { IconMail } from '../components/Icons'
import { authErrorText, MIN_PASSWORD, RESET_PATH } from '../lib/auth'

type Mode = 'in' | 'up' | 'forgot'
/** After an email goes out we show a "check your inbox" screen. */
type Sent = { kind: 'signup' | 'reset'; email: string } | null

export function Login({ notice }: { notice?: string | null } = {}) {
  const [mode, setMode] = useState<Mode>('in')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [msg, setMsg] = useState<string | null>(notice ?? null)
  const [needsConfirm, setNeedsConfirm] = useState(false)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState<Sent>(null)

  const home = window.location.origin
  const tooShort = password.length > 0 && password.length < MIN_PASSWORD
  const mismatch = password2.length > 0 && password2 !== password

  function go(m: Mode) {
    setMode(m)
    setMsg(null)
    setNeedsConfirm(false)
    setPassword('')
    setPassword2('')
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase || busy) return
    setMsg(null)
    setNeedsConfirm(false)
    const addr = email.trim()

    if (mode === 'up') {
      if (password.length < MIN_PASSWORD) return setMsg(`密码至少 ${MIN_PASSWORD} 位。`)
      if (password !== password2) return setMsg('两次输入的密码不一样，点眼睛看看。')
    }

    setBusy(true)
    try {
      if (mode === 'in') {
        const { error } = await supabase.auth.signInWithPassword({ email: addr, password })
        if (error) {
          setMsg(authErrorText(error.message))
          setNeedsConfirm(error.message.toLowerCase().includes('not confirmed'))
        }
        // success: the app switches to the home screen by itself
      } else if (mode === 'up') {
        const { data, error } = await supabase.auth.signUp({ email: addr, password, options: { emailRedirectTo: home } })
        if (error) setMsg(authErrorText(error.message))
        // Supabase hides "already registered" by returning a user with no identities
        else if (data.user && data.user.identities?.length === 0) setMsg(authErrorText('already registered'))
        else if (!data.session) setSent({ kind: 'signup', email: addr })
        // with a session (email confirmation off) the app opens straight away
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(addr, { redirectTo: home + RESET_PATH })
        if (error) setMsg(authErrorText(error.message))
        else setSent({ kind: 'reset', email: addr })
      }
    } finally {
      setBusy(false)
    }
  }

  async function resend(kind: 'signup' | 'reset', addr: string) {
    if (!supabase || busy) return
    setBusy(true)
    const { error } =
      kind === 'signup'
        ? await supabase.auth.resend({ type: 'signup', email: addr, options: { emailRedirectTo: home } })
        : await supabase.auth.resetPasswordForEmail(addr, { redirectTo: home + RESET_PATH })
    setBusy(false)
    setMsg(error ? authErrorText(error.message) : '又发了一封，看看邮箱（也看看垃圾邮件）。')
  }

  if (sent) {
    return (
      <AuthShell>
        <div className="card lg form auth-card" style={{ alignItems: 'center', textAlign: 'center' }}>
          <div className="auth-mail"><IconMail /></div>
          <h2 className="auth-title">去邮箱看看</h2>
          <p className="auth-text">
            {sent.kind === 'signup' ? '确认邮件' : '重设密码的邮件'}已经发到<br />
            <b>{sent.email}</b>
          </p>
          <p className="auth-text muted">
            {sent.kind === 'signup'
              ? '点邮件里的链接确认，就会自动回到 Memochi 并登录。'
              : '点邮件里的链接，会回到 Memochi 让你设一个新密码。'}
            <br />没收到的话，看看垃圾邮件。
          </p>
          {msg && <div className="banner" style={{ alignSelf: 'stretch' }}>{msg}</div>}
          <button type="button" className="pill soft" style={{ alignSelf: 'stretch' }} disabled={busy} onClick={() => resend(sent.kind, sent.email)}>
            重新发送
          </button>
          <button type="button" className="auth-link" onClick={() => { setSent(null); go('in') }}>回到登录</button>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell>
      {mode !== 'forgot' && (
        <div className="seg auth-seg" role="group" aria-label="登录或注册">
          <button type="button" aria-pressed={mode === 'in'} onClick={() => go('in')}>登录</button>
          <button type="button" aria-pressed={mode === 'up'} onClick={() => go('up')}>注册</button>
        </div>
      )}

      <form className="card lg form auth-card" onSubmit={submit} noValidate={false}>
        <div>
          <h2 className="auth-title">
            {mode === 'in' ? '欢迎回来' : mode === 'up' ? '创建你的账号' : '忘记密码'}
          </h2>
          <p className="auth-text muted">
            {mode === 'in' && '用注册时的邮箱和密码登录。'}
            {mode === 'up' && '第一次用？用邮箱注册一个账号，手机和电脑都能看到同一份数据。'}
            {mode === 'forgot' && '输入注册的邮箱，我们会发一封邮件，点里面的链接就能设新密码。'}
          </p>
        </div>

        <label>
          邮箱
          <input
            className="field auth-field"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>

        {mode === 'in' && (
          <PasswordField label="密码" value={password} onChange={setPassword} autoComplete="current-password" />
        )}

        {mode === 'up' && (
          <>
            <PasswordField
              label="设置密码"
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              hint={<span className={`auth-hint ${tooShort ? 'danger-text' : password.length >= MIN_PASSWORD ? 'ok' : ''}`}>至少 {MIN_PASSWORD} 位{password.length >= MIN_PASSWORD ? ' ✓' : ''}</span>}
            />
            <PasswordField
              label="再输入一次"
              value={password2}
              onChange={setPassword2}
              autoComplete="new-password"
              hint={password2.length > 0 && (
                <span className={`auth-hint ${mismatch ? 'danger-text' : 'ok'}`}>{mismatch ? '两次不一样' : '两次一样 ✓'}</span>
              )}
            />
          </>
        )}

        {msg && <div className="banner">{msg}</div>}
        {needsConfirm && (
          <button type="button" className="pill soft" disabled={busy} onClick={() => resend('signup', email.trim())}>重新发确认邮件</button>
        )}

        <button type="submit" className="pill accent auth-submit" disabled={busy}>
          {busy ? '请稍等…' : mode === 'in' ? '登录' : mode === 'up' ? '创建账号' : '发送重设邮件'}
        </button>

        {mode === 'in' && <button type="button" className="auth-link" onClick={() => go('forgot')}>忘记密码？</button>}
        {mode === 'forgot' && <button type="button" className="auth-link" onClick={() => go('in')}>想起来了，回到登录</button>}
        {mode === 'up' && <span className="auth-text muted" style={{ textAlign: 'center' }}>注册后会收到一封确认邮件，点一下就能开始用。</span>}
      </form>
    </AuthShell>
  )
}

/** Shared layout for the sign-in screens: logo + name on top, content below. */
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="app">
      <div className="page no-nav auth-page">
        <div className="auth-brand">
          <img src="/icon-192.png" alt="" width={64} height={64} />
          <h1>Memochi</h1>
          <p className="muted">记账 · 日程 · 待办，放在一起</p>
        </div>
        {children}
      </div>
    </div>
  )
}
