import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const sessionState: { value: unknown } = { value: null }
vi.mock('../src/lib/session', () => ({
  useSession: () => sessionState.value,
  LOCAL_SESSION: { user: { id: 'local' } },
}))

import { App } from '../src/App'
import { createLocalBackend } from '../src/data/localBackend'

describe('App shell', () => {
  beforeEach(() => {
    sessionState.value = null
  })

  it('redirects to /login when no session', async () => {
    render(
      <MemoryRouter initialEntries={['/ledger']}>
        <App backend={createLocalBackend()} />
      </MemoryRouter>,
    )
    expect(await screen.findByRole('heading', { name: '欢迎回来' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '忘记密码？' })).toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
  })

  it('renders BottomNav with 今天/记账/日历/更多 when signed in', async () => {
    sessionState.value = { user: { id: 'u1' } }
    render(
      <MemoryRouter initialEntries={['/today']}>
        <App backend={createLocalBackend()} />
      </MemoryRouter>,
    )
    const nav = await screen.findByRole('navigation', { name: '主导航' })
    for (const label of ['今天', '记账', '日历', '更多']) expect(nav).toHaveTextContent(label)
  })
})
