import {
  buildSystemPrompt, describeAction, routeActions, runIntake, toolInputToAction, type CallClaude, type ClaudeReply,
} from '../src/lib/ai'

const refs = { accountIds: ['acc-tng'], categoryIds: ['cat-meal'] }
const expense = { type: 'expense', amount_minor: 1250, currency: 'MYR', account_id: 'acc-tng', category_id: 'cat-meal', occurred_on: '2026-12-10', note: '午餐' }

describe('routeActions', () => {
  it('applies a complete expense', () => {
    const r = routeActions([expense], refs)
    expect(r.apply).toHaveLength(1)
    expect(r.inbox).toHaveLength(0)
  })

  it('sends an expense without an amount to 待整理, keeping what it had', () => {
    const r = routeActions([{ ...expense, amount_minor: null }], refs)
    expect(r.apply).toHaveLength(0)
    expect(r.inbox[0]).toMatchObject({ type: 'unsure', guess_type: 'expense', fields: { account_id: 'acc-tng' } })
  })

  it('sends a malformed action to 待整理', () => {
    const r = routeActions([{ type: 'event', title: '会议', starts_at: 'tomorrow 8pm' }, 'garbage'], refs)
    expect(r.apply).toHaveLength(0)
    expect(r.inbox).toHaveLength(2)
  })

  it('sends unsure to 待整理', () => {
    const r = routeActions([{ type: 'unsure', guess_type: 'todo', fields: { title: '报告' }, reason: '没有日期' }], refs)
    expect(r.inbox[0].reason).toBe('没有日期')
  })

  it('does not trust account / category ids it does not know', () => {
    const r = routeActions([{ ...expense, account_id: 'made-up' }], refs)
    expect(r.apply).toHaveLength(0)
    expect(r.inbox[0].reason).toContain('账户')
  })
})

describe('toolInputToAction', () => {
  it('turns an event without a time into something that goes to 待整理', () => {
    const a = toolInputToAction('add_event', { title: '体检', date: '2026-12-11', start_time: null, end_time: null, location: null })
    expect(routeActions([a]).inbox).toHaveLength(1)
  })

  it('converts amounts to 分 without float noise', () => {
    const a = toolInputToAction('record_money', { kind: 'expense', amount: 0.3, currency: 'MYR', account_id: 'acc-tng', category_id: 'cat-meal', date: '2026-12-10', note: null })
    expect((a as { amount_minor: number }).amount_minor).toBe(30)
  })

  it('an end time before the start rolls to the next day', () => {
    const a = toolInputToAction('add_event', { title: '通宵', date: '2026-12-10', start_time: '22:00', end_time: '02:00', location: null })
    expect(a).toMatchObject({ starts_at: '2026-12-10T22:00:00+08:00', ends_at: '2026-12-11T02:00:00+08:00' })
  })
})

const ctx = {
  serverNow: new Date('2026-12-10T15:50:00Z'),
  accounts: [{ id: 'acc-tng', name: "Touch 'n Go", currency: 'MYR' as const, archived: false }],
  categories: [
    { id: 'maj-food', name: '餐饮', kind: 'expense' as const, parent_id: null, last_account_id: 'acc-tng' },
    { id: 'cat-meal', name: '正餐', kind: 'expense' as const, parent_id: 'maj-food', last_account_id: null },
  ],
}

function fakeClaude(reply: Partial<ClaudeReply>, seen: { system?: string } = {}): CallClaude {
  return async (req) => {
    seen.system = req.system
    return { content: [], stop_reason: 'end_turn', usage: { input_tokens: 900, output_tokens: 60 }, ...reply }
  }
}

describe('runIntake', () => {
  it('resolves relative dates in KL timezone near midnight', async () => {
    const seen: { system?: string } = {}
    // 23:50 in KL on 12-10 is 15:50 UTC; "明天 8 点" must be 12-11 08:00 KL
    const call = fakeClaude({
      content: [{ type: 'tool_use', name: 'add_event', input: { title: '会议', date: '2026-12-11', start_time: '08:00', end_time: null, location: null } }],
    }, seen)
    const r = await runIntake({ text: '明天 8 点开会', clientNow: '2026-12-10T23:50:00+08:00' }, ctx, call)
    expect(seen.system).toContain('现在：2026-12-10 23:50')
    expect(seen.system).toContain('明天 = 2026-12-11')
    expect(r.apply[0]).toMatchObject({ type: 'event', starts_at: '2026-12-11T08:00:00+08:00' })
  })

  it('uses the KL date after midnight even while UTC is still on the previous day', async () => {
    const seen: { system?: string } = {}
    await runIntake({ text: '明天交报告', clientNow: '2026-12-11T00:20:00+08:00' }, { ...ctx, serverNow: new Date('2026-12-10T16:20:00Z') }, fakeClaude({}, seen))
    expect(seen.system).toContain('现在：2026-12-11 00:20')
    expect(seen.system).toContain('明天 = 2026-12-12')
  })

  it('ignores an unbelievable client clock', async () => {
    const seen: { system?: string } = {}
    await runIntake({ text: 'x', clientNow: '2020-01-01T00:00:00+08:00' }, ctx, fakeClaude({}, seen))
    expect(seen.system).toContain('现在：2026-12-10 23:50')
  })

  it('splits one sentence into several records', async () => {
    const r = await runIntake({ text: '午餐 12.5 TNG，HCI 报告下周五交' }, ctx, fakeClaude({
      content: [
        { type: 'tool_use', name: 'record_money', input: { kind: 'expense', amount: 12.5, currency: 'MYR', account_id: 'acc-tng', category_id: 'cat-meal', date: '2026-12-10', note: '午餐' } },
        { type: 'tool_use', name: 'add_todo', input: { title: 'HCI 报告', due_date: '2026-12-18', due_time: null } },
      ],
    }))
    expect(r.apply.map((a) => a.type)).toEqual(['expense', 'todo'])
    expect(r.usage).toEqual({ input_tokens: 900, output_tokens: 60 })
  })

  it('a refusal goes to 待整理', async () => {
    const r = await runIntake({ text: '...' }, ctx, fakeClaude({ stop_reason: 'refusal' }))
    expect(r.apply).toHaveLength(0)
    expect(r.inbox).toHaveLength(1)
  })

  it('no tool call goes to 待整理 with what Claude said', async () => {
    const r = await runIntake({ text: '嗯' }, ctx, fakeClaude({ content: [{ type: 'text', text: '看不出是什么' }] }))
    expect(r.inbox[0].reason).toBe('看不出是什么')
  })
})

it('system prompt lists accounts and categories with ids', () => {
  const p = buildSystemPrompt({ ...ctx, now: ctx.serverNow })
  expect(p).toContain("Touch 'n Go（MYR）id=acc-tng")
  expect(p).toContain('餐饮（常用账户：Touch \'n Go）：正餐 id=cat-meal')
})

it('describeAction', () => {
  expect(describeAction({ type: 'event', title: '会议', starts_at: '2026-12-11T20:00:00+08:00' }, '2026-12-10')).toBe('已加到日历：明天 20:00 会议')
  expect(describeAction({ ...expense, type: 'expense' } as never, '2026-12-10', () => '正餐')).toBe('已记账：正餐 RM 12.50')
})
