import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Account, Budget, Category, Currency, GoalDeposit, RecurringRule, SavingsGoal, Transaction } from '../lib/types'
import { fxFor, fxToMyr } from '../lib/fx'
import { todayKL } from '../lib/dates'
import { postDueRecurring } from '../lib/recurring'
import { emptySnapshot, newId, type Backend, type Row, type Snapshot, type TableName } from './backend'

export type NewTxn = Omit<Transaction, 'id' | 'fx_to_myr' | 'source'> & {
  fx_to_myr?: number
  source?: Transaction['source']
}

interface DataApi {
  data: Snapshot
  ready: boolean
  error: string | null
  backendKind: Backend['kind']
  today: string
  todayFx: number
  fx: (cur: Currency, date: string) => number
  put: <T extends TableName>(table: T, row: Row<T>) => Promise<void>
  del: (table: TableName, id: string) => Promise<void>
  putMany: <T extends TableName>(table: T, rows: Row<T>[]) => Promise<void>
  delMany: (table: TableName, ids: string[]) => Promise<void>
  addTxn: (t: NewTxn) => Promise<Transaction>
  saveAccount: (a: Account) => Promise<void>
  saveCategory: (c: Category) => Promise<void>
  deleteCategory: (id: string) => Promise<void>
  setBudget: (categoryId: string | null, limitMinor: number | null) => Promise<void>
  saveGoal: (g: SavingsGoal) => Promise<void>
  addDeposit: (d: Omit<GoalDeposit, 'id'>) => Promise<void>
  saveRule: (r: RecurringRule) => Promise<void>
  toggleTodo: (id: string) => Promise<void>
  /** Mark one AI guess of an intake as handled; the intake is done once nothing is left. */
  resolveIntake: (intakeId: string, index: number | 'all') => Promise<void>
  /** Reads everything again from the backend; resolves with what was read (null if it failed). */
  reload: () => Promise<Snapshot | null>
}

const Ctx = createContext<DataApi | null>(null)

export function useData(): DataApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('useData outside DataProvider')
  return v
}

const keyOf = (table: TableName) => (table === 'fx_rates' ? 'on_date' : 'id')

function mergeRows<T extends TableName>(s: Snapshot, table: T, rows: Row<T>[]): Snapshot {
  const k = keyOf(table) as keyof Row<T>
  const list = [...(s[table] as Row<T>[])]
  for (const r of rows) {
    const i = list.findIndex((x) => x[k] === r[k])
    if (i >= 0) list[i] = r
    else list.push(r)
  }
  return { ...s, [table]: list }
}

async function fetchTodayRate(): Promise<number | null> {
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/CNY')
    if (!res.ok) return null
    const j = (await res.json()) as { rates?: Record<string, number> }
    const r = j.rates?.MYR
    return typeof r === 'number' && r > 0 ? Math.round(r * 1e6) / 1e6 : null
  } catch {
    return null
  }
}

export function DataProvider({ backend, children, today: todayProp }: { backend: Backend; children: ReactNode; today?: string }) {
  const [data, setData] = useState<Snapshot>(emptySnapshot)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dataRef = useRef(data)
  dataRef.current = data
  const today = todayProp ?? todayKL()

  const fx = useCallback((cur: Currency, date: string) => fxToMyr(cur, date, dataRef.current.fx_rates), [])

  const write = useCallback(
    async <T extends TableName>(table: T, rows: Row<T>[]) => {
      if (!rows.length) return
      setData((s) => mergeRows(s, table, rows))
      try {
        await backend.upsert(table, rows)
      } catch (e) {
        setError(`保存失败：${(e as Error).message}`)
        throw e
      }
    },
    [backend],
  )

  const load = useCallback(async (): Promise<Snapshot | null> => {
    try {
      let s = await backend.load()
      if (backend.kind === 'local') {
        // fixed deductions that came due while the app was closed
        const { newTxns, updatedRules } = postDueRecurring(
          s.recurring_rules, s.transactions, today, (c, d) => fxToMyr(c, d, s.fx_rates), newId,
        )
        if (newTxns.length || updatedRules.length) {
          await backend.upsert('transactions', newTxns)
          await backend.upsert('recurring_rules', updatedRules)
          s = mergeRows(mergeRows(s, 'transactions', newTxns), 'recurring_rules', updatedRules)
        }
      }
      setData(s)
      setReady(true)
      const loaded = s
      if (backend.kind === 'local' && import.meta.env.MODE !== 'test' && !s.fx_rates.some((r) => r.on_date === today)) {
        const rate = await fetchTodayRate()
        if (rate) {
          const row = { on_date: today, cny_to_myr: rate }
          await backend.upsert('fx_rates', [row])
          setData((cur) => mergeRows(cur, 'fx_rates', [row]))
        }
      }
      return loaded
    } catch (e) {
      setError(`读取数据失败：${(e as Error).message}`)
      setReady(true)
      return null
    }
  }, [backend, today])

  useEffect(() => {
    void load()
  }, [load])

  const api = useMemo<DataApi>(() => {
    const put: DataApi['put'] = (table, row) => write(table, [row])
    const del: DataApi['del'] = async (table, id) => {
      const k = keyOf(table)
      setData((s) => ({ ...s, [table]: (s[table] as unknown as Record<string, unknown>[]).filter((x) => x[k] !== id) }))
      try {
        await backend.remove(table, [id])
      } catch (e) {
        setError(`删除失败：${(e as Error).message}`)
        throw e
      }
    }
    const delMany: DataApi['delMany'] = async (table, ids) => {
      if (!ids.length) return
      const k = keyOf(table)
      const set = new Set(ids)
      setData((s) => ({ ...s, [table]: (s[table] as unknown as Record<string, unknown>[]).filter((x) => !set.has(x[k] as string)) }))
      try {
        for (let i = 0; i < ids.length; i += 200) await backend.remove(table, ids.slice(i, i + 200))
      } catch (e) {
        setError(`删除失败：${(e as Error).message}`)
        throw e
      }
    }
    return {
      data,
      ready,
      putMany: (table, rows) => write(table, rows),
      delMany,
      error,
      backendKind: backend.kind,
      today,
      todayFx: fxFor(today, data.fx_rates),
      fx,
      put,
      del,
      async addTxn(t) {
        const txn: Transaction = {
          ...t,
          id: newId(),
          fx_to_myr: t.fx_to_myr ?? fxToMyr(t.currency, t.occurred_on, dataRef.current.fx_rates),
          source: t.source ?? 'manual',
          created_at: new Date().toISOString(),
        }
        await write('transactions', [txn])
        if (txn.kind !== 'transfer' && txn.category_id) {
          // remember the account on both the 小类 and its 大类
          const cats = dataRef.current.categories
          const sub = cats.find((c) => c.id === txn.category_id)
          const ids = [sub?.id, sub?.parent_id].filter(Boolean) as string[]
          const updated = cats
            .filter((c) => ids.includes(c.id) && c.last_account_id !== txn.account_id)
            .map((c) => ({ ...c, last_account_id: txn.account_id }))
          await write('categories', updated)
        }
        return txn
      },
      saveAccount: (a) => put('accounts', a),
      saveCategory: (c) => put('categories', c),
      async deleteCategory(id) {
        const children = dataRef.current.categories.filter((c) => c.parent_id === id)
        for (const c of children) await del('categories', c.id)
        await del('categories', id)
      },
      async setBudget(categoryId, limitMinor) {
        const existing = dataRef.current.budgets.find((b) => b.category_id === categoryId)
        if (limitMinor === null || limitMinor <= 0) {
          if (existing) await del('budgets', existing.id)
          return
        }
        const b: Budget = { id: existing?.id ?? newId(), category_id: categoryId, month_limit_minor: limitMinor }
        await put('budgets', b)
      },
      saveGoal: (g) => put('savings_goals', g),
      addDeposit: (d) => put('goal_deposits', { ...d, id: newId() }),
      async saveRule(r) {
        await put('recurring_rules', r)
        // post today's occurrence straight away if it is due
        if (backend.kind === 'local') {
          const { newTxns, updatedRules } = postDueRecurring(
            [r], dataRef.current.transactions, today, (c, d) => fxToMyr(c, d, dataRef.current.fx_rates), newId,
          )
          await write('transactions', newTxns)
          await write('recurring_rules', updatedRules)
        }
      },
      async toggleTodo(id) {
        const t = dataRef.current.todos.find((x) => x.id === id)
        if (!t) return
        await put('todos', { ...t, done_at: t.done_at ? null : new Date().toISOString() })
      },
      async resolveIntake(intakeId, index) {
        const it = dataRef.current.intakes.find((x) => x.id === intakeId)
        if (!it) return
        const actions = index === 'all' ? [] : (it.ai_actions ?? []).map((a, i) => (i === index ? null : a))
        const left = actions.filter((a) => a !== null).length
        await put('intakes', { ...it, ai_actions: actions, status: left ? it.status : 'applied' })
      },
      reload: load,
    }
  }, [data, ready, error, backend, today, fx, write, load])

  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
