// Daily 00:05 KL (pg_cron): store today's CNY→MYR rate in fx_rates.
// Called with header x-cron-secret: CRON_SECRET. Uses the service role (fx_rates is read-only to users).
import { createClient } from '@supabase/supabase-js'
import { todayKL } from '../_shared/dates.ts'
import { cors, isCron, json } from '../_shared/http.ts'

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (!isCron(req)) return json({ error: 'forbidden' }, 403)
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const res = await fetch('https://open.er-api.com/v6/latest/CNY')
  if (!res.ok) return json({ error: `rate API ${res.status}` }, 502)
  const j = await res.json() as { rates?: Record<string, number> }
  const rate = j.rates?.MYR
  if (typeof rate !== 'number' || rate <= 0) return json({ error: 'no MYR rate' }, 502)
  const row = { on_date: todayKL(), cny_to_myr: Math.round(rate * 1e6) / 1e6 }
  const { error } = await sb.from('fx_rates').upsert(row)
  if (error) return json({ error: error.message }, 500)
  return json(row)
})
