import type { SupabaseClient } from '@supabase/supabase-js'
import { emptySnapshot, TABLES, type Backend, type Snapshot } from './backend'

/** Cloud mode: same tables as the local snapshot, protected by RLS. */
export function createSupabaseBackend(sb: SupabaseClient): Backend {
  async function fetchAll(): Promise<Snapshot> {
    const s = emptySnapshot()
    const results = await Promise.all(TABLES.map((t) => sb.from(t).select('*')))
    results.forEach((r, i) => {
      if (r.error) throw r.error
      const rows = (r.data ?? []).map(normalize)
      ;(s[TABLES[i]] as unknown[]) = rows
    })
    return s
  }

  return {
    kind: 'supabase',
    async load() {
      let s = await fetchAll()
      if (s.accounts.length === 0) {
        const { error } = await sb.rpc('seed_defaults')
        if (error) throw error
        s = await fetchAll()
      }
      return s
    },
    async upsert(table, rows) {
      const clean = rows.map((r) => {
        const { user_id: _u, created_at: _c, ...rest } = r as unknown as Record<string, unknown>
        return rest
      })
      const { error } = await sb.from(table).upsert(clean)
      if (error) throw error
    },
    async remove(table, ids) {
      const key = table === 'fx_rates' ? 'on_date' : 'id'
      const { error } = await sb.from(table).delete().in(key, ids)
      if (error) throw error
    },
  }
}

/** numeric columns can arrive as strings; money columns are bigint → number. */
function normalize(row: Record<string, unknown>) {
  const out: Record<string, unknown> = { ...row }
  for (const k of ['fx_to_myr', 'cny_to_myr']) if (typeof out[k] === 'string') out[k] = Number(out[k])
  // Postgres time columns come back as 'HH:MM:SS'
  for (const k of ['start_time', 'end_time']) if (typeof out[k] === 'string') out[k] = (out[k] as string).slice(0, 5)
  return out
}
