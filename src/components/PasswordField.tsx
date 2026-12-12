import { useId, useState } from 'react'
import { IconEye, IconEyeOff } from './Icons'

/** Password input with an eye button that shows / hides what you typed. */
export function PasswordField({
  label, value, onChange, autoComplete, autoFocus, hint,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  autoComplete: 'current-password' | 'new-password'
  autoFocus?: boolean
  hint?: React.ReactNode
}) {
  const [show, setShow] = useState(false)
  const id = useId()
  return (
    <div className="pw-field">
      <label htmlFor={id}>{label}</label>
      <span className="pw-wrap">
        <input
          id={id}
          className="field auth-field"
          type={show ? 'text' : 'password'}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          autoFocus={autoFocus}
          required
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        <button
          type="button"
          className="pw-eye"
          aria-label={show ? '隐藏密码' : '显示密码'}
          aria-pressed={show}
          onClick={() => setShow(!show)}
        >
          {show ? <IconEyeOff /> : <IconEye />}
        </button>
      </span>
      {hint}
    </div>
  )
}
