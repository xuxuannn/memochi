export type Currency = 'MYR' | 'CNY'
export type AccountGroup = 'cash' | 'ewallet_bank' | 'cny' | 'other'
export type TxnKind = 'expense' | 'income' | 'transfer'
export type CategoryKind = 'expense' | 'income'

export interface Account {
  id: string
  name: string
  currency: Currency
  group: AccountGroup
  opening_minor: number
  sort: number
  archived: boolean
  /** false = not added to 全部折合 (total assets). Missing = true. */
  in_total?: boolean
  /** the group it's listed under on 账户与资产 (her own names, e.g. 钱包 / 储蓄). Missing = default name of `group`. */
  group_name?: string | null
}

export interface Category {
  id: string
  kind: CategoryKind
  /** null = 大类; otherwise the id of its 大类 */
  parent_id: string | null
  name: string
  icon: string
  color: string
  sort: number
  last_account_id: string | null
}

export interface Budget {
  id: string
  /** null = 整月总预算; otherwise a 大类 id */
  category_id: string | null
  month_limit_minor: number
}

export interface Transaction {
  id: string
  kind: TxnKind
  amount_minor: number
  currency: Currency
  account_id: string
  to_account_id?: string | null
  /** amount that arrived in the destination account (its own currency) */
  to_amount_minor?: number | null
  /** for expense/income: the 小类 id (or a 大类 id when it has no 小类) */
  category_id?: string | null
  occurred_on: string
  note?: string | null
  /** MYR per 1 unit of `currency` on that day */
  fx_to_myr: number
  source: 'manual' | 'ai' | 'recurring' | 'import'
  intake_id?: string | null
  recurring_id?: string | null
  import_ref?: string | null
  created_at?: string
}

export interface SavingsGoal {
  id: string
  name: string
  /** MYR minor units */
  target_minor: number
  account_id: string | null
  due_on: string | null
}

export interface GoalDeposit {
  id: string
  goal_id: string
  /** MYR minor units */
  amount_minor: number
  occurred_on: string
}

export type RecurringFreq = 'monthly' | 'weekly' | 'yearly'

export interface RecurringTemplate {
  kind: 'expense' | 'income'
  amount_minor: number
  currency: Currency
  account_id: string
  category_id: string
  note?: string
}

export interface RecurringRule {
  id: string
  name: string
  freq: RecurringFreq
  /** monthly: 1–31; weekly: 1 (Mon) – 7 (Sun); yearly: day of month */
  day: number
  /** yearly only: 1–12 */
  month?: number | null
  template: RecurringTemplate
  next_on: string
  active: boolean
}

export interface FxRate {
  on_date: string
  cny_to_myr: number
}

// ── 日程 / 待办 / 随手记 ─────────────────────────────────────────────

export interface CalendarEvent {
  id: string
  title: string
  /** ISO timestamp, e.g. 2026-12-11T08:00:00+08:00 */
  starts_at: string
  ends_at: string | null
  location: string | null
  /** minutes before start; null = no reminder */
  remind_minutes: number | null
  source: 'manual' | 'ai'
  intake_id?: string | null
}

export interface Course {
  id: string
  title: string
  /** 1 (Mon) – 7 (Sun) */
  weekday: number
  /** 'HH:MM' */
  start_time: string
  end_time: string
  location: string | null
  color: string
  term_start: string
  term_end: string
  remind_minutes: number | null
}

export interface Todo {
  id: string
  title: string
  /** deadline with a time */
  due_at: string | null
  /** deadline without a time */
  due_date: string | null
  remind_at: string | null
  done_at: string | null
  source: 'manual' | 'ai'
  intake_id?: string | null
  created_at?: string
}

export type IntakeStatus = 'pending' | 'applied' | 'failed'

export interface Intake {
  id: string
  raw_text: string | null
  /** storage path (cloud) or a small data: URL (本机试用) */
  photo_path: string | null
  status: IntakeStatus
  /** what is still waiting for the user to sort out */
  ai_actions: unknown[] | null
  error: string | null
  created_at: string
}
