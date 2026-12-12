import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { PasswordField } from '../components/PasswordField'
import { PageHead } from '../components/PageHead'
import { authErrorText, MIN_PASSWORD } from '../lib/auth'
import { AuthShell } from './Login'

/**
 * Set a new password.
 * - kind "reset": opened from the reset-password email (already signed in by the link).
 * - kind "change": from 设置, asks for the current password first.
 */
export function SetPassword({ kind, email, onDone }: { kind: 'reset' | 'change'; email?: string; onDone?: () => void }) {
  const nav = useNavigate()
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [password2, setPassword2] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  const tooShort = password.length > 0 && password.length < MIN_PASSWORD
  const mismatch = password2.length > 0 && password2 !== password

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase || busy) return
    setMsg(null)
    if (password.length < MIN_PASSWORD) return setMsg(`新密码至少 ${MIN_PASSWORD} 位。`)
    if (password !== password2) return setMsg('两次输入的新密码不一样，点眼睛看看。')
    setBusy(true)
    try {
      if (kind === 'change' && email) {
        const { error } = await supabase.auth.signInWithPassword({ email, password: current })
        if (error) return setMsg(error.message.toLowerCase().includes('invalid login') ? '现在的密码不对。忘了的话，可以登出后用「忘记密码」。' : authErrorText(error.message))
      }
      const { error } = await supabase.auth.updateUser({ password })
      if (error) return setMsg(authErrorText(error.message))
      setDone(true)
    } finally {
      setBusy(false)
    }
  }

  function finish() {
    if (onDone) onDone()
    else nav(-1)
  }

  const body = done ? (
    <div className="card lg form auth-card" style={{ textAlign: 'center' }}>
      <h2 className="auth-title">密码改好了 ✓</h2>
      <p className="auth-text muted">下次登录用新密码。{kind === 'reset' ? '现在已经帮你登录好了。' : ''}</p>
      <button type="button" className="pill accent auth-submit" onClick={finish}>{kind === 'reset' ? '开始使用' : '好的'}</button>
    </div>
  ) : (
    <form className="card lg form auth-card" onSubmit={submit}>
      {kind === 'reset' && (
        <div>
          <h2 className="auth-title">设一个新密码</h2>
          <p className="auth-text muted">设好之后就用新密码登录。</p>
        </div>
      )}
      {kind === 'change' && (
        <PasswordField label="现在的密码" value={current} onChange={setCurrent} autoComplete="current-password" />
      )}
      <PasswordField
        label="新密码"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        autoFocus={kind === 'reset'}
        hint={<span className={`auth-hint ${tooShort ? 'danger-text' : password.length >= MIN_PASSWORD ? 'ok' : ''}`}>至少 {MIN_PASSWORD} 位{password.length >= MIN_PASSWORD ? ' ✓' : ''}</span>}
      />
      <PasswordField
        label="再输入一次新密码"
        value={password2}
        onChange={setPassword2}
        autoComplete="new-password"
        hint={password2.length > 0 && (
          <span className={`auth-hint ${mismatch ? 'danger-text' : 'ok'}`}>{mismatch ? '两次不一样' : '两次一样 ✓'}</span>
        )}
      />
      {msg && <div className="banner">{msg}</div>}
      <button type="submit" className="pill accent auth-submit" disabled={busy}>{busy ? '请稍等…' : '保存新密码'}</button>
      {kind === 'reset' && <button type="button" className="auth-link" onClick={finish}>先不改了</button>}
    </form>
  )

  if (kind === 'reset') return <AuthShell>{body}</AuthShell>
  return (
    <div className="page">
      <PageHead title="修改密码" back={true} />
      {email && <div className="label" style={{ paddingLeft: 6 }}>账号：{email}</div>}
      {body}
    </div>
  )
}
