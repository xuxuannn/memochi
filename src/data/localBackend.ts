import { buildDefaultAccounts, buildDefaultCategories } from '../lib/defaults'
import { emptySnapshot, newId, type Backend, type Row, type Snapshot, type TableName } from './backend'

export const LOCAL_KEY = 'memochi.local.v1'

function read(): Snapshot | null {
  try {
    const raw = localStorage.getItem(LOCAL_KEY)
    return raw ? { ...emptySnapshot(), ...(JSON.parse(raw) as Partial<Snapshot>) } : null
  } catch {
    return null
  }
}

function write(s: Snapshot) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(s))
}

export function seededSnapshot(): Snapshot {
  const s = emptySnapshot()
  s.accounts = buildDefaultAccounts(newId)
  s.categories = buildDefaultCategories(newId)
  return s
}

const keyOf = (table: TableName) => (table === 'fx_rates' ? 'on_date' : 'id')

/** 本机试用模式: everything is kept in this browser's localStorage. */
export function createLocalBackend(): Backend {
  return {
    kind: 'local',
    async load() {
      const s = read()
      if (s && s.accounts.length) return s
      const seeded = seededSnapshot()
      write(seeded)
      return seeded
    },
    async upsert<T extends TableName>(table: T, rows: Row<T>[]) {
      const s = read() ?? emptySnapshot()
      const k = keyOf(table) as keyof Row<T>
      const list = [...(s[table] as Row<T>[])]
      for (const row of rows) {
        const i = list.findIndex((x) => x[k] === row[k])
        if (i >= 0) list[i] = row
        else list.push(row)
      }
      ;(s[table] as Row<T>[]) = list
      write(s)
    },
    async remove(table, ids) {
      const s = read() ?? emptySnapshot()
      const k = keyOf(table)
      ;(s[table] as unknown[]) = (s[table] as unknown as Record<string, unknown>[]).filter((x) => !ids.includes(x[k] as string))
      write(s)
    },
  }
}

export function clearLocalData() {
  localStorage.removeItem(LOCAL_KEY)
}
