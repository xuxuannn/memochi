// Daily 00:10 KL (pg_cron): post every fixed deduction that came due, for every user.
// Safe to run twice: the unique (recurring_id, occurred_on) index skips repeats.
import { createClient } from '@supabase/supabase-js'
import { todayKL } from '../_shared/dates.ts'
import { fxToMyr } from '../_shared/fx.ts'
import { postDueRecurring } from '../_shared/recurring.ts'
import { cors, isCron, json } from '../_shared/http.ts'
import type { FxRate, RecurringRule, Transaction } from '../_shared/types.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (!isCron(req)) return json({ error: 'forbidden' }, 403)
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const today = todayKL()

  const { data: rules, error } = await sb.from('recurring_rules').select('*').eq('active', true).lte('next_on', today)
  if (error) return json({ error: error.message }, 500)
  const { data: fx } = await sb.from('fx_rates').select('on_date, cny_to_myr').order('on_date', { ascending: false }).limit(400)
  const rates = ((fx ?? []) as FxRate[]).map((r) => ({ ...r, cny_to_myr: Number(r.cny_to_myr) }))

  let posted = 0
  for (const rule of (rules ?? []) as (RecurringRule & { user_id: string })[]) {
    const { data: existing } = await sb.from('transactions').select('recurring_id, occurred_on').eq('recurring_id', rule.id).gte('occurred_on', rule.next_on)
    const { newTxns, updatedRules } = postDueRecurring(
      [rule], (existing ?? []) as Pick<Transaction, 'recurring_id' | 'occurred_on'>[], today,
      (c, d) => fxToMyr(c, d, rates), () => crypto.randomUUID(),
    )
    if (newTxns.length) {
      const { error: e1 } = await sb.from('transactions').upsert(
        newTxns.map((t) => ({ ...t, user_id: rule.user_id })), { onConflict: 'recurring_id,occurred_on', ignoreDuplicates: true },
      )
      if (e1) { console.error('post-recurring', rule.id, e1); continue }
      posted += newTxns.length
    }
    for (const r of updatedRules) await sb.from('recurring_rules').update({ next_on: r.next_on }).eq('id', r.id)
  }
  return json({ today, rules: rules?.length ?? 0, posted })
})
