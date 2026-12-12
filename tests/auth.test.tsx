import { describe, expect, it } from 'vitest'
import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { PasswordField } from '../src/components/PasswordField'
import { authErrorText, cameFromResetLink, linkErrorFromHash } from '../src/lib/auth'

function Harness() {
  const [v, setV] = useState('')
  return <PasswordField label="密码" value={v} onChange={setV} autoComplete="current-password" />
}

describe('PasswordField', () => {
  it('eye button shows and hides the password', async () => {
    render(<Harness />)
    const input = screen.getByLabelText('密码', { selector: 'input' }) as HTMLInputElement
    await userEvent.type(input, 'abc123')
    expect(input.type).toBe('password')
    await userEvent.click(screen.getByRole('button', { name: '显示密码' }))
    expect(input.type).toBe('text')
    expect(input.value).toBe('abc123')
    await userEvent.click(screen.getByRole('button', { name: '隐藏密码' }))
    expect(input.type).toBe('password')
  })
})

describe('auth helpers', () => {
  it('detects a reset-password link', () => {
    expect(cameFromResetLink({ pathname: '/reset-password', hash: '' })).toBe(true)
    expect(cameFromResetLink({ pathname: '/', hash: '#access_token=x&type=recovery' })).toBe(true)
    expect(cameFromResetLink({ pathname: '/today', hash: '' })).toBe(false)
  })
  it('reads an expired-link error', () => {
    expect(linkErrorFromHash('#error=access_denied&error_code=otp_expired')).toMatch('过期')
    expect(linkErrorFromHash('#access_token=x')).toBeNull()
  })
  it('translates common errors', () => {
    expect(authErrorText('Invalid login credentials')).toMatch('邮箱或密码不对')
    expect(authErrorText('Email not confirmed')).toMatch('还没确认')
    expect(authErrorText('New password should be different from the old password.')).toMatch('不能和旧密码一样')
  })
})

import { MemoryRouter } from 'react-router-dom'
import { Login } from '../src/pages/Login'

describe('Login screen', () => {
  it('sign-up asks for the password twice and checks they match', async () => {
    render(<MemoryRouter><Login /></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: '注册' }))
    expect(screen.getByRole('heading', { name: '创建你的账号' })).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('设置密码', { selector: 'input' }), 'secret1')
    await userEvent.type(screen.getByLabelText('再输入一次', { selector: 'input' }), 'secret2')
    expect(screen.getByText('两次不一样')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '创建账号' })).toBeInTheDocument()
  })
  it('forgot password shows the send-email form', async () => {
    render(<MemoryRouter><Login /></MemoryRouter>)
    await userEvent.click(screen.getByRole('button', { name: '忘记密码？' }))
    expect(screen.getByRole('button', { name: '发送重设邮件' })).toBeInTheDocument()
    expect(screen.queryByLabelText('密码', { selector: 'input' })).toBeNull()
  })
})
