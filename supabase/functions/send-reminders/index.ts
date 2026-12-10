// Every minute (pg_cron): send due reminders as Web Push, with neutral text only.
// Secrets: CRON_SECRET, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (e.g. mailto:you@example.com).
import { createClient } from '@supabase/supabase-js'
import webpush from 'web-push'
import { dueReminders } from '../_shared/reminders.ts'
import { notifyText } from '../_shared/notifyText.ts'
import { cors, isCron, json } from '../_shared/http.ts'

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:memochi@example.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (!isCron(req)) return json({ error: 'forbidden' }, 403)
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
  const now = new Date()
  const soon = new Date(now.getTime() + 2 * 86400e3).toISOString()
  const past = new Date(now.getTime() - 86400e3).toISOString()

  const [ev, co, td] = await Promise.all([
    sb.from('events').select('*').not('remind_minutes', 'is', null).gte('starts_at', past).lte('starts_at', soon),
    sb.from('courses').select('*').not('remind_minutes', 'is', null),
    sb.from('todos').select('*').is('done_at', null).not('remind_at', 'is', null).gte('remind_at', past).lte('remind_at', now.toISOString()),
  ])
  const due = dueReminders(now, { events: ev.data ?? [], courses: co.data ?? [], todos: td.data ?? [] })

  let sent = 0
  for (const r of due) {
    // claim it first: the unique key makes a second run skip it
    const { error: claim } = await sb.from('reminders_sent').insert({ user_id: r.user_id, ref_table: r.ref_table, ref_id: r.ref_id, fire_at: r.fire_at })
    if (claim) continue
    const { data: subs } = await sb.from('push_subscriptions').select('id, endpoint, keys').eq('user_id', r.user_id)
    const payload = JSON.stringify({ ...notifyText(r.kind), url: r.ref_table === 'todos' ? '/todos' : '/calendar' })
    for (const s of subs ?? []) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 3600 })
        sent++
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        if (code === 404 || code === 410) await sb.from('push_subscriptions').delete().eq('id', s.id) // expired
        else console.error('push failed', code, e)
      }
    }
  }
  return json({ due: due.length, sent })
})
