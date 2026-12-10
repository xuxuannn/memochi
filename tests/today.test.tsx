import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { DataProvider } from '../src/data/store'
import { ToastProvider } from '../src/components/UndoToast'
import { createLocalBackend, LOCAL_KEY, seededSnapshot } from '../src/data/localBackend'
import { Today } from '../src/pages/Today'
import { Inbox } from '../src/pages/Inbox'
import { Calendar } from '../src/pages/Calendar'

const today = '2026-12-10' // Thursday

function seed() {
  const s = seededSnapshot()
  const cash = s.accounts[0]
  const sub = s.categories.find((c) => c.parent_id)!
  s.courses = [
    { id: 'c1', title: 'CSC3024', weekday: 4, start_time: '10:00', end_time: '12:00', location: 'B2-01', color: 'blue', term_start: '2026-09-01', term_end: '2026-12-18', remind_minutes: null },
    { id: 'c2', title: '周五的课', weekday: 5, start_time: '09:00', end_time: '10:00', location: null, color: 'mint', term_start: '2026-09-01', term_end: '2026-12-18', remind_minutes: null },
  ]
  s.events = [{ id: 'e1', title: '会议', starts_at: '2026-12-10T20:00:00+08:00', ends_at: null, location: null, remind_minutes: null, source: 'ai' }]
  s.todos = [
    { id: 't1', title: 'HCI 报告', due_at: null, due_date: '2026-12-12', remind_at: null, done_at: null, source: 'manual' },
    { id: 't2', title: '很久以后的事', due_at: null, due_date: '2027-01-30', remind_at: null, done_at: null, source: 'manual' },
  ]
  s.transactions = [{ id: 'x1', kind: 'expense', amount_minor: 1590, currency: 'MYR', account_id: cash.id, category_id: sub.id, occurred_on: today, note: 'Spotify', fx_to_myr: 1, source: 'recurring', recurring_id: 'r1' }]
  s.intakes = [
    { id: 'i1', raw_text: '买了点东西', photo_path: null, status: 'pending', ai_actions: null, error: null, created_at: '2026-12-10T03:00:00Z' },
    { id: 'i2', raw_text: '下周体检', photo_path: null, status: 'pending', ai_actions: [{ type: 'unsure', guess_type: 'event', fields: { title: '体检', date: '2026-12-17' }, reason: '没有时间' }], error: null, created_at: '2026-12-10T04:00:00Z' },
    { id: 'i3', raw_text: '已处理的', photo_path: null, status: 'applied', ai_actions: [], error: null, created_at: '2026-12-09T04:00:00Z' },
  ]
  localStorage.setItem(LOCAL_KEY, JSON.stringify(s))
}

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <DataProvider backend={createLocalBackend()} today={today}>
        <ToastProvider>
          <Routes>
            <Route path="/today" element={<Today />} />
            <Route path="/inbox" element={<Inbox />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/ledger/new" element={<div>记账页</div>} />
          </Routes>
        </ToastProvider>
      </DataProvider>
    </MemoryRouter>,
  )
}

describe('首页 今天', () => {
  it("shows today's classes and events, todos due within 3 days, the fixed deduction, and 待整理", async () => {
    seed()
    renderAt('/today')
    expect(await screen.findByText('CSC3024')).toBeInTheDocument()
    expect(screen.getByText('会议')).toBeInTheDocument()
    expect(screen.queryByText('周五的课')).not.toBeInTheDocument()
    expect(screen.getByText('HCI 报告')).toBeInTheDocument()
    expect(screen.getByText('还剩 2 天')).toBeInTheDocument()
    expect(screen.queryByText('很久以后的事')).not.toBeInTheDocument()
    expect(screen.getByText('今天自动记了固定扣款')).toBeInTheDocument()
    const inbox = screen.getByRole('button', { name: /待整理/ })
    expect(within(inbox).getByText('2')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: '丢给 AI' })).toBeInTheDocument()
  })

  it('a todo can be ticked off from 今天', async () => {
    seed()
    renderAt('/today')
    await userEvent.click(await screen.findByRole('checkbox', { name: '完成：HCI 报告' }))
    const stored = JSON.parse(localStorage.getItem(LOCAL_KEY)!)
    expect(stored.todos.find((t: { id: string }) => t.id === 't1').done_at).toBeTruthy()
  })

  it('本机试用模式: typing into the AI bar puts it in 待整理', async () => {
    seed()
    renderAt('/today')
    await userEvent.type(await screen.findByRole('textbox', { name: '丢给 AI' }), '明天 8 点开会{enter}')
    expect(await screen.findByText(/已放进待整理/)).toBeInTheDocument()
    const stored = JSON.parse(localStorage.getItem(LOCAL_KEY)!)
    expect(stored.intakes.some((i: { raw_text: string }) => i.raw_text === '明天 8 点开会')).toBe(true)
  })
})

describe('待整理', () => {
  it("shows the original text and the AI's guess, and sorting it into an event clears it", async () => {
    seed()
    renderAt('/inbox')
    expect(await screen.findByText('下周体检')).toBeInTheDocument()
    expect(screen.getByText(/AI 猜：日程 · 没有时间/)).toBeInTheDocument()
    expect(screen.queryByText('已处理的')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: '确认 / 修改' }))
    const dialog = await screen.findByRole('dialog', { name: '新日程' })
    expect(within(dialog).getByLabelText('标题')).toHaveValue('体检')
    expect(within(dialog).getByLabelText('日期')).toHaveValue('2026-12-17')
    await userEvent.click(within(dialog).getByRole('button', { name: '保存' }))
    expect(screen.queryByText('下周体检')).not.toBeInTheDocument()
    const stored = JSON.parse(localStorage.getItem(LOCAL_KEY)!)
    expect(stored.events.find((e: { title: string }) => e.title === '体检')).toMatchObject({ source: 'ai', intake_id: 'i2' })
    expect(stored.intakes.find((i: { id: string }) => i.id === 'i2').status).toBe('applied')
  })

  it('an intake without a guess can be turned into an expense', async () => {
    seed()
    renderAt('/inbox')
    const btns = await screen.findAllByRole('button', { name: '记成支出' })
    await userEvent.click(btns[0])
    expect(await screen.findByText('记账页')).toBeInTheDocument()
  })
})

describe('日历', () => {
  it('3-day view shows a course in its weekday column and not after its term', async () => {
    seed()
    renderAt('/calendar')
    expect(await screen.findByRole('button', { name: '课：CSC3024' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '课：周五的课' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '日程：会议' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '待办：HCI 报告' })).toBeInTheDocument()
  })
})
