// POST /ai-intake { intake_id, text?, photo_path?, client_now }
// Runs one AI 随手记 entry with the signed-in user's own permissions (RLS),
// writes the clear records, and leaves the rest in 待整理.
// Secrets: ANTHROPIC_API_KEY (set with `supabase secrets set`). SUPABASE_URL / SUPABASE_ANON_KEY are provided by Supabase.
import Anthropic from '@anthropic-ai/sdk'
import { createClient } from '@supabase/supabase-js'
import { costUsd, MONTHLY_BUDGET_USD, runIntake, type CallClaude, type DirectAction } from '../_shared/ai.ts'
import { fxToMyr } from '../_shared/fx.ts'
import { klParts } from '../_shared/dates.ts'
import { cors, json } from '../_shared/http.ts'
import type { Account, Category, FxRate } from '../_shared/types.ts'

const anthropic = new Anthropic() // reads ANTHROPIC_API_KEY

const callClaude: CallClaude = async (req) => {
  // deno-lint-ignore no-explicit-any
  const res = await anthropic.messages.create(req as any)
  return res as unknown as Awaited<ReturnType<CallClaude>>
}

function toBase64(bytes: Uint8Array): string {
  let s = ''
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(s)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)

  const auth = req.headers.get('Authorization') ?? ''
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: auth } },
  })
  const { data: userData } = await sb.auth.getUser(auth.replace(/^Bearer /, ''))
  if (!userData.user) return json({ error: '没有登录' }, 401)

  const body = await req.json().catch(() => ({})) as { intake_id?: string; text?: string; photo_path?: string; client_now?: string }
  const intakeId = body.intake_id ?? crypto.randomUUID()
  const text = body.text?.slice(0, 2000) ?? null
  const photoPath = body.photo_path ?? null
  if (!text && !photoPath) return json({ error: '没有内容' }, 400)

  // Save the raw input first, so nothing is lost whatever happens next.
  const { error: insErr } = await sb.from('intakes').upsert({ id: intakeId, raw_text: text, photo_path: photoPath, status: 'pending' })
  if (insErr) return json({ error: insErr.message }, 500)

  const fail = async (message: string) => {
    await sb.from('intakes').update({ status: 'failed', error: message }).eq('id', intakeId)
    return json({ intake_id: intakeId, applied: [], inbox_count: 0, failed: true, error: message })
  }

  try {
    const month = klParts(new Date()).date.slice(0, 7)
    const t0 = Date.now()
    // all reads at once: budget, accounts, categories, rates
    const [{ data: usage }, acc, cat, fx] = await Promise.all([
      sb.from('ai_usage').select('input_tokens, output_tokens').eq('month', month).maybeSingle(),
      sb.from('accounts').select('id, name, currency, archived'),
      sb.from('categories').select('id, name, kind, parent_id, last_account_id'),
      sb.from('fx_rates').select('on_date, cny_to_myr').order('on_date', { ascending: false }).limit(60),
    ])
    if (usage && costUsd(usage) >= MONTHLY_BUDGET_USD) return await fail('本月 AI 用量到上限了，这条先放待整理')
    if (acc.error || cat.error) throw acc.error ?? cat.error
    const accounts = acc.data as Account[]
    const categories = cat.data as Category[]
    const rates = ((fx.data ?? []) as FxRate[]).map((r) => ({ ...r, cny_to_myr: Number(r.cny_to_myr) }))

    let image: { data: string; media_type: string } | null = null
    if (photoPath) {
      const { data: blob, error } = await sb.storage.from('intake-photos').download(photoPath)
      if (error) throw error
      image = { data: toBase64(new Uint8Array(await blob.arrayBuffer())), media_type: blob.type || 'image/jpeg' }
    }

    const t1 = Date.now()
    const result = await runIntake({ text, image, clientNow: body.client_now }, { accounts, categories, serverNow: new Date() }, callClaude)
    const t2 = Date.now()
    const usageWrite = sb.rpc('add_ai_usage', { p_month: month, p_input: result.usage.input_tokens, p_output: result.usage.output_tokens })

    const applied: { table: string; id: string; action: DirectAction }[] = []
    for (const a of result.apply) {
      const id = crypto.randomUUID()
      const common = { id, source: 'ai', intake_id: intakeId }
      if (a.type === 'expense' || a.type === 'income') {
        const { error } = await sb.from('transactions').insert({
          ...common, kind: a.type, amount_minor: a.amount_minor, currency: a.currency, account_id: a.account_id,
          category_id: a.category_id, occurred_on: a.occurred_on, note: a.note ?? null, fx_to_myr: fxToMyr(a.currency, a.occurred_on, rates),
        })
        if (error) { result.inbox.push({ type: 'unsure', guess_type: a.type, fields: { ...a }, reason: '保存失败' }); continue }
        applied.push({ table: 'transactions', id, action: a })
      } else if (a.type === 'event') {
        const { error } = await sb.from('events').insert({ ...common, title: a.title, starts_at: a.starts_at, ends_at: a.ends_at ?? null, location: a.location ?? null, remind_minutes: 30 })
        if (error) { result.inbox.push({ type: 'unsure', guess_type: 'event', fields: { ...a }, reason: '保存失败' }); continue }
        applied.push({ table: 'events', id, action: a })
      } else {
        const { error } = await sb.from('todos').insert({ ...common, title: a.title, due_at: a.due_at ?? null, due_date: a.due_date ?? null })
        if (error) { result.inbox.push({ type: 'unsure', guess_type: 'todo', fields: { ...a }, reason: '保存失败' }); continue }
        applied.push({ table: 'todos', id, action: a })
      }
    }

    await Promise.all([
      usageWrite,
      sb.from('intakes').update({
        status: result.inbox.length ? 'pending' : 'applied',
        ai_actions: result.inbox.length ? result.inbox : [],
      }).eq('id', intakeId),
    ])
    console.log(JSON.stringify({ ms_reads: t1 - t0, ms_ai: t2 - t1, ms_writes: Date.now() - t2, in_tokens: result.usage.input_tokens, out_tokens: result.usage.output_tokens }))

    return json({ intake_id: intakeId, applied, inbox_count: result.inbox.length })
  } catch (e) {
    console.error('ai-intake failed', e)
    return await fail(`AI 出错：${(e as Error)?.message ?? String(e)}`.slice(0, 300))
  }
})
