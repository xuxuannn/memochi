// AI 随手记: what Claude may return, how its answers are checked, and which
// ones are written straight away vs. sent to 待整理.
// Pure code — shared by the ai-intake Edge Function (Deno) and the app (Vite).
import { z } from 'zod'
import type { Account, Category, Currency } from './types.ts'
import { addDays, daysBetween, isoWeekday, klIso, klParts, shortDateZh, weekdayZh } from './dates.ts'
import { formatMoney } from './money.ts'

export const AI_MODEL = 'claude-haiku-5-5'
/** Stop calling the API once this month's estimated cost passes this (US$). */
export const MONTHLY_BUDGET_USD = 4.5
/** Haiku 5.5 price per million tokens (prompts ≤ 100K tokens). */
export const PRICE_PER_MTOK = { input: 0.1, output: 0.5 }

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const isoWithOffset = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:\d{2})$/)
const text = z.string().trim().min(1)

export const MoneyAction = z.object({
  type: z.enum(['expense', 'income']),
  amount_minor: z.number().int().positive(),
  currency: z.enum(['MYR', 'CNY']),
  account_id: text,
  category_id: text,
  occurred_on: dateStr,
  note: z.string().nullable().optional(),
})
export const EventAction = z.object({
  type: z.literal('event'),
  title: text,
  starts_at: isoWithOffset,
  ends_at: isoWithOffset.nullable().optional(),
  location: z.string().nullable().optional(),
})
export const TodoAction = z.object({
  type: z.literal('todo'),
  title: text,
  due_at: isoWithOffset.nullable().optional(),
  due_date: dateStr.nullable().optional(),
})
export const GUESS_TYPES = ['expense', 'income', 'event', 'todo', 'other'] as const
export const UnsureAction = z.object({
  type: z.literal('unsure'),
  guess_type: z.enum(GUESS_TYPES).nullable().optional(),
  fields: z.record(z.string(), z.unknown()).default({}),
  reason: z.string().default(''),
})
export const AiAction = z.discriminatedUnion('type', [MoneyAction, EventAction, TodoAction, UnsureAction])

export type MoneyAction = z.infer<typeof MoneyAction>
export type EventAction = z.infer<typeof EventAction>
export type TodoAction = z.infer<typeof TodoAction>
export type UnsureAction = z.infer<typeof UnsureAction>
export type AiAction = z.infer<typeof AiAction>
export type DirectAction = MoneyAction | EventAction | TodoAction
export type GuessType = (typeof GUESS_TYPES)[number]

export interface KnownRefs {
  accountIds: string[]
  categoryIds: string[]
}

function asUnsure(raw: unknown, reason: string): UnsureAction {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const t = r.type
  const guess = (GUESS_TYPES as readonly unknown[]).includes(t) ? (t as GuessType) : null
  const { type: _t, ...fields } = r
  return { type: 'unsure', guess_type: guess, fields, reason }
}

/**
 * Clear, complete actions are written straight away; anything incomplete,
 * malformed, unsure, or pointing at an account/category we do not have goes to 待整理.
 */
export function routeActions(actions: unknown[], refs?: KnownRefs): { apply: DirectAction[]; inbox: UnsureAction[] } {
  const apply: DirectAction[] = []
  const inbox: UnsureAction[] = []
  for (const raw of actions) {
    const p = AiAction.safeParse(raw)
    if (!p.success) {
      inbox.push(asUnsure(raw, '信息不完整'))
      continue
    }
    const a = p.data
    if (a.type === 'unsure') {
      inbox.push(a)
      continue
    }
    if ((a.type === 'expense' || a.type === 'income') && refs &&
      (!refs.accountIds.includes(a.account_id) || !refs.categoryIds.includes(a.category_id))) {
      inbox.push(asUnsure(a, '找不到对应的账户或分类'))
      continue
    }
    apply.push(a)
  }
  return { apply, inbox }
}

// ── Claude tools ─────────────────────────────────────────────────────

const nullable = (type: string, description: string) => ({ type: [type, 'null'], description })

/** One tool per kind of record. Strict schemas: every field present, unknowns are null. */
export const TOOLS = [
  {
    name: 'record_money',
    description: '记一笔支出或收入。只有金额、账户、分类都能确定时才用；不确定就用 unsure。',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false,
      required: ['kind', 'amount', 'currency', 'account_id', 'category_id', 'date', 'note'],
      properties: {
        kind: { type: 'string', enum: ['expense', 'income'] },
        amount: { type: 'number', description: '金额，元为单位，例如 12.5' },
        currency: { type: 'string', enum: ['MYR', 'CNY'], description: 'RM/马币 = MYR，¥/人民币/块(在中国) = CNY；没说就用账户的币种' },
        account_id: nullable('string', '账户 id（从列表里选）；不知道用哪个就 null'),
        category_id: nullable('string', '小类 id（从列表里选）'),
        date: { type: 'string', description: 'YYYY-MM-DD，吉隆坡日期；没说就是今天' },
        note: nullable('string', '简短备注，例如店名或买了什么'),
      },
    },
  },
  {
    name: 'add_event',
    description: '加一个日程（某天某时要发生的事，例如开会、约会、考试）。',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false,
      required: ['title', 'date', 'start_time', 'end_time', 'location'],
      properties: {
        title: { type: 'string' },
        date: { type: 'string', description: 'YYYY-MM-DD，吉隆坡日期' },
        start_time: nullable('string', 'HH:MM 24 小时制，吉隆坡时间；没说时间就 null'),
        end_time: nullable('string', 'HH:MM'),
        location: nullable('string', '地点'),
      },
    },
  },
  {
    name: 'add_todo',
    description: '加一个待办（要做完的事，可能有截止日期，例如交报告）。',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false,
      required: ['title', 'due_date', 'due_time'],
      properties: {
        title: { type: 'string' },
        due_date: nullable('string', '截止日期 YYYY-MM-DD'),
        due_time: nullable('string', '截止时间 HH:MM；没说就 null'),
      },
    },
  },
  {
    name: 'unsure',
    description: '不确定是什么、缺了必要信息（金额、时间、账户），或看不清照片时用。把能看出来的先填上。',
    strict: true,
    input_schema: {
      type: 'object', additionalProperties: false,
      required: ['guess_type', 'reason', 'title', 'amount', 'currency', 'date', 'time'],
      properties: {
        guess_type: { anyOf: [{ type: 'string', enum: ['expense', 'income', 'event', 'todo', 'other'] }, { type: 'null' }] },
        reason: { type: 'string', description: '为什么不确定，一句中文' },
        title: nullable('string', '标题或备注'),
        amount: nullable('number', '金额（元）'),
        currency: { anyOf: [{ type: 'string', enum: ['MYR', 'CNY'] }, { type: 'null' }] },
        date: nullable('string', 'YYYY-MM-DD'),
        time: nullable('string', 'HH:MM'),
      },
    },
  },
] as const

const toMinor = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.round(n * 100) : null)
const hhmm = (s: unknown) => (typeof s === 'string' && /^\d{1,2}:\d{2}$/.test(s) ? s.padStart(5, '0') : null)

/** Turns one tool call into an action candidate (still to be checked by routeActions). */
export function toolInputToAction(name: string, input: Record<string, unknown>): unknown {
  switch (name) {
    case 'record_money':
      return {
        type: input.kind, amount_minor: toMinor(input.amount), currency: input.currency, account_id: input.account_id,
        category_id: input.category_id, occurred_on: input.date, note: input.note ?? null,
      }
    case 'add_event': {
      const date = input.date as string
      const start = hhmm(input.start_time)
      const end = hhmm(input.end_time)
      return {
        type: 'event', title: input.title,
        starts_at: start && typeof date === 'string' ? klIso(date, start) : null,
        ends_at: start && end ? klIso(end < start ? addDays(date, 1) : date, end) : null,
        location: input.location ?? null,
      }
    }
    case 'add_todo': {
      const date = typeof input.due_date === 'string' && input.due_date ? input.due_date : null
      const time = hhmm(input.due_time)
      return { type: 'todo', title: input.title, due_at: date && time ? klIso(date, time) : null, due_date: date && !time ? date : null }
    }
    case 'unsure':
      return {
        type: 'unsure', guess_type: input.guess_type ?? null, reason: input.reason ?? '',
        fields: { title: input.title ?? null, amount_minor: toMinor(input.amount), currency: input.currency ?? null, date: input.date ?? null, time: hhmm(input.time) },
      }
    default:
      return { type: 'unsure', guess_type: null, fields: { tool: name, ...input }, reason: '未知的工具' }
  }
}

/** The client's clock if it is believable (within 36 h of the server), else the server's. */
export function resolveNow(clientNow: string | null | undefined, serverNow: Date): Date {
  const c = clientNow ? new Date(clientNow) : null
  if (c && !Number.isNaN(c.getTime()) && Math.abs(c.getTime() - serverNow.getTime()) < 36 * 3600e3) return c
  return serverNow
}

export interface PromptContext {
  now: Date
  accounts: Pick<Account, 'id' | 'name' | 'currency' | 'archived'>[]
  categories: Pick<Category, 'id' | 'name' | 'kind' | 'parent_id' | 'last_account_id'>[]
}

/** System prompt with the Kuala Lumpur date/time spelled out, so "明天" is never computed in UTC. */
export function buildSystemPrompt(ctx: PromptContext): string {
  const { date, time } = klParts(ctx.now)
  const wd = isoWeekday(date)
  const ws = addDays(date, 1 - wd)
  const week = (offset: number) =>
    Array.from({ length: 7 }, (_, i) => addDays(ws, offset + i)).map((d) => `${weekdayZh(d)} ${d}`).join('，')
  const accs = ctx.accounts.filter((a) => !a.archived).map((a) => `- ${a.name}（${a.currency}）id=${a.id}`).join('\n')
  const majors = ctx.categories.filter((c) => !c.parent_id)
  const accName = (id: string | null) => ctx.accounts.find((a) => a.id === id)?.name
  const cats = majors.map((m) => {
    const subs = ctx.categories.filter((c) => c.parent_id === m.id)
    const usual = accName(m.last_account_id)
    const list = subs.length ? subs.map((s) => `${s.name} id=${s.id}`).join('；') : `（没有小类，用大类）id=${m.id}`
    return `- [${m.kind === 'expense' ? '支出' : '收入'}] ${m.name}${usual ? `（常用账户：${usual}）` : ''}：${list}`
  }).join('\n')

  return [
    '你是 Memochi 的记录助手。用户用中文（有时夹英文/马来文）随手写一句话或拍一张照片，你把它变成记录。',
    '每条记录调用一个工具；一句话可能有多条（例如"午餐 12 块，明天 3 点开会" = 一笔支出 + 一个日程）。',
    '意思清楚、必填信息都有 → 用 record_money / add_event / add_todo。缺金额、缺时间、分不清类型、看不清收据 → 用 unsure，并把看得出的部分先填上。不要猜金额。',
    '照片是收据时：记总金额，note 写店名。',
    '',
    '## 现在（吉隆坡时间，UTC+8。所有日期时间都按这个算，不要用 UTC）',
    `现在：${date} ${time}（${weekdayZh(date)}）`,
    `今天 = ${date}，明天 = ${addDays(date, 1)}，后天 = ${addDays(date, 2)}，昨天 = ${addDays(date, -1)}`,
    `这周：${week(0)}`,
    `下周：${week(7)}`,
    '"下周五" = 下周那一行的周五。"晚上 8 点" = 20:00。只说"早上"没说几点 → start_time 填 null。',
    '',
    '## 账户（用户说 TNG / tng / touch n go = Touch \'n Go；"支付宝" "微信" 是人民币账户）',
    accs,
    '没说账户时，用该分类的常用账户；没有常用账户就 account_id 填 null。',
    '',
    '## 分类（category_id 填小类 id）',
    cats,
  ].join('\n')
}

// ── The intake run (Claude call injected so it can be tested offline) ──

export interface ClaudeReply {
  content: Array<{ type: string; name?: string; input?: unknown; text?: string }>
  stop_reason: string | null
  usage: { input_tokens: number; output_tokens: number }
}
export type CallClaude = (req: {
  model: string
  max_tokens: number
  system: string
  tools: typeof TOOLS
  output_config: { effort: 'low' }
  messages: Array<{ role: 'user'; content: unknown[] }>
}) => Promise<ClaudeReply>

export interface IntakeInput {
  text?: string | null
  image?: { data: string; media_type: string } | null
  clientNow?: string | null
}

export interface IntakeResult {
  apply: DirectAction[]
  inbox: UnsureAction[]
  usage: { input_tokens: number; output_tokens: number }
}

export async function runIntake(
  input: IntakeInput,
  ctx: Omit<PromptContext, 'now'> & { serverNow: Date },
  callClaude: CallClaude,
): Promise<IntakeResult> {
  const now = resolveNow(input.clientNow, ctx.serverNow)
  const content: unknown[] = []
  if (input.image) content.push({ type: 'image', source: { type: 'base64', media_type: input.image.media_type, data: input.image.data } })
  content.push({ type: 'text', text: input.text?.trim() || '（只有照片）' })
  const reply = await callClaude({
    model: AI_MODEL,
    max_tokens: 2048,
    system: buildSystemPrompt({ ...ctx, now }),
    tools: TOOLS,
    output_config: { effort: 'low' },
    messages: [{ role: 'user', content }],
  })
  const usage = { input_tokens: reply.usage?.input_tokens ?? 0, output_tokens: reply.usage?.output_tokens ?? 0 }
  if (reply.stop_reason === 'refusal') {
    return { apply: [], inbox: [{ type: 'unsure', guess_type: null, fields: {}, reason: 'AI 没有处理这一条，请手动整理' }], usage }
  }
  const calls = reply.content.filter((b) => b.type === 'tool_use')
  if (!calls.length) {
    const said = reply.content.filter((b) => b.type === 'text').map((b) => b.text).join(' ').trim()
    return { apply: [], inbox: [{ type: 'unsure', guess_type: null, fields: {}, reason: said.slice(0, 120) || 'AI 没看懂' }], usage }
  }
  const candidates = calls.map((b) => toolInputToAction(b.name ?? '', (b.input ?? {}) as Record<string, unknown>))
  const { apply, inbox } = routeActions(candidates, {
    accountIds: ctx.accounts.map((a) => a.id),
    categoryIds: ctx.categories.map((c) => c.id),
  })
  // a reply cut off by max_tokens may have lost records: keep what we have, flag the rest
  if (reply.stop_reason === 'max_tokens') inbox.push({ type: 'unsure', guess_type: null, fields: {}, reason: '这条内容太长，可能没处理完' })
  return { apply, inbox, usage }
}

export function costUsd(u: { input_tokens: number; output_tokens: number }): number {
  return (u.input_tokens * PRICE_PER_MTOK.input + u.output_tokens * PRICE_PER_MTOK.output) / 1e6
}

// ── Words shown after a record is written ──

export function relDayZh(date: string, today: string): string {
  const n = daysBetween(today, date)
  if (n === 0) return '今天'
  if (n === 1) return '明天'
  if (n === 2) return '后天'
  if (n === -1) return '昨天'
  return shortDateZh(date)
}

/** "已加到日历：明天 20:00 会议" etc. */
export function describeAction(a: DirectAction, today: string, categoryName?: (id: string) => string | undefined): string {
  switch (a.type) {
    case 'event': {
      const s = klParts(a.starts_at)
      return `已加到日历：${relDayZh(s.date, today)} ${s.time} ${a.title}`
    }
    case 'todo': {
      const d = a.due_at ? klParts(a.due_at).date : a.due_date
      return `已加到待办：${a.title}${d ? ` · ${relDayZh(d, today)}截止` : ''}`
    }
    case 'expense':
    case 'income': {
      const name = categoryName?.(a.category_id) ?? (a.type === 'expense' ? '支出' : '收入')
      return `${a.type === 'expense' ? '已记账' : '已记收入'}：${name} ${formatMoney(a.amount_minor, a.currency as Currency)}`
    }
  }
}

export const GUESS_LABEL: Record<GuessType, string> = { expense: '支出', income: '收入', event: '日程', todo: '待办', other: '其他' }
