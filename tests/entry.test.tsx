import { describe, it, expect, beforeEach } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DataProvider } from '../src/data/store'
import { ToastProvider } from '../src/components/UndoToast'
import { createLocalBackend, LOCAL_KEY, seededSnapshot } from '../src/data/localBackend'
import type { Snapshot } from '../src/data/backend'
import { Ledger } from '../src/pages/Ledger'
import { Entry } from '../src/pages/Entry'
import { todayKL } from '../src/lib/dates'

const today = todayKL()

function seed(): Snapshot {
  const s = seededSnapshot()
  const tng = s.accounts.find((a) => a.name === "Touch 'n Go")!
  s.categories = s.categories.map((c) => (c.name === '餐饮' && !c.parent_id ? { ...c, last_account_id: tng.id } : c))
  s.fx_rates = [{ on_date: '2020-01-01', cny_to_myr: 0.6 }, { on_date: today, cny_to_myr: 0.65 }]
  localStorage.setItem(LOCAL_KEY, JSON.stringify(s))
  return s
}

const stored = (): Snapshot => JSON.parse(localStorage.getItem(LOCAL_KEY)!)

function renderApp() {
  return render(
    <MemoryRouter initialEntries={['/ledger']}>
      <DataProvider backend={createLocalBackend()} today={today}>
        <ToastProvider>
          <Routes>
            <Route path="/ledger" element={<Ledger />} />
            <Route path="/ledger/new" element={<Entry />} />
          </Routes>
        </ToastProvider>
      </DataProvider>
    </MemoryRouter>,
  )
}

async function openFood() {
  const user = userEvent.setup()
  renderApp()
  await user.click(await screen.findByRole('button', { name: '餐饮' }))
  await screen.findByRole('button', { name: '完成' })
  return user
}

const accountGroup = () => screen.getByRole('group', { name: '账户' })

describe('记一笔', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('tapping 餐饮 opens the keypad with 正餐 and the remembered account', async () => {
    seed()
    await openFood()
    expect(within(screen.getByRole('group', { name: '小类' })).getByRole('button', { name: '正餐' })).toHaveAttribute('aria-pressed', 'true')
    expect(within(accountGroup()).getByRole('button', { name: "Touch 'n Go" })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByTestId('currency')).toHaveTextContent('RM')
  })

  it('switches the amount prefix to ¥ when 支付宝 is picked', async () => {
    seed()
    const user = await openFood()
    await user.click(within(accountGroup()).getByRole('button', { name: '支付宝 ¥' }))
    expect(screen.getByTestId('currency')).toHaveTextContent('¥')
  })

  it('完成 saves today (KL) with fx from fxFor and remembers the account', async () => {
    seed()
    const user = await openFood()
    await user.click(within(accountGroup()).getByRole('button', { name: '支付宝 ¥' }))
    for (const k of ['1', '2', '.', '5']) await user.click(screen.getByRole('button', { name: k }))
    expect(screen.getByTestId('amount')).toHaveTextContent('12.50')
    await user.click(screen.getByRole('button', { name: '完成' }))

    await waitFor(() => expect(stored().transactions).toHaveLength(1))
    const s = stored()
    const t = s.transactions[0]
    const alipay = s.accounts.find((a) => a.name === '支付宝')!
    const meal = s.categories.find((c) => c.name === '正餐')!
    const food = s.categories.find((c) => c.name === '餐饮' && !c.parent_id)!
    expect(t).toMatchObject({ kind: 'expense', amount_minor: 1250, currency: 'CNY', account_id: alipay.id, category_id: meal.id, occurred_on: today, fx_to_myr: 0.65, source: 'manual' })
    await waitFor(() => expect(stored().categories.find((c) => c.id === food.id)!.last_account_id).toBe(alipay.id))
    expect(await screen.findByRole('status')).toHaveTextContent('已记一笔：正餐 ¥12.50')
  })

  it('supports simple sums on the keypad', async () => {
    seed()
    const user = await openFood()
    for (const k of ['1', '0', '+', '2', '.', '5']) await user.click(screen.getByRole('button', { name: k }))
    expect(screen.getByTestId('amount')).toHaveTextContent('12.50')
  })

  it('完成 stays disabled until there is an amount', async () => {
    seed()
    await openFood()
    expect(screen.getByRole('button', { name: '完成' })).toBeDisabled()
  })

  it('撤销 on the toast removes the record just written', async () => {
    seed()
    const user = await openFood()
    await user.click(screen.getByRole('button', { name: '8' }))
    await user.click(screen.getByRole('button', { name: '完成' }))
    await waitFor(() => expect(stored().transactions).toHaveLength(1))
    await user.click(await screen.findByRole('button', { name: '撤销' }))
    await waitFor(() => expect(stored().transactions).toHaveLength(0))
  })
})
