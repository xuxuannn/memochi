import type {
  Account, Budget, CalendarEvent, Category, Course, FxRate, GoalDeposit, Intake, RecurringRule, SavingsGoal, Todo, Transaction,
} from '../lib/types'

export interface Snapshot {
  accounts: Account[]
  categories: Category[]
  budgets: Budget[]
  transactions: Transaction[]
  savings_goals: SavingsGoal[]
  goal_deposits: GoalDeposit[]
  recurring_rules: RecurringRule[]
  fx_rates: FxRate[]
  events: CalendarEvent[]
  courses: Course[]
  todos: Todo[]
  intakes: Intake[]
}

export type TableName = keyof Snapshot
export type Row<T extends TableName> = Snapshot[T][number]

export const TABLES: TableName[] = [
  'accounts', 'categories', 'budgets', 'transactions', 'savings_goals', 'goal_deposits', 'recurring_rules', 'fx_rates',
  'events', 'courses', 'todos', 'intakes',
]

export function emptySnapshot(): Snapshot {
  return {
    accounts: [], categories: [], budgets: [], transactions: [], savings_goals: [], goal_deposits: [],
    recurring_rules: [], fx_rates: [], events: [], courses: [], todos: [], intakes: [],
  }
}

export interface Backend {
  kind: 'local' | 'supabase'
  load(): Promise<Snapshot>
  upsert<T extends TableName>(table: T, rows: Row<T>[]): Promise<void>
  remove(table: TableName, ids: string[]): Promise<void>
}

export function newId(): string {
  return crypto.randomUUID()
}
