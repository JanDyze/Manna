// Row shapes of the `manna` schema (supabase/migrations). Money is a plain number of pesos.
import type { KatyLook } from './katyLook'

export type AccountKind = 'cash' | 'bank' | 'ewallet' | 'card' | 'savings'
export type CategoryKind = 'expense' | 'income' | 'giving'
export type TxKind = CategoryKind | 'transfer' | 'debt_out' | 'debt_in'
export type Frequency = 'weekly' | 'monthly' | 'yearly'
/** A bill's kind: a category kind, or 'transfer' for a card payment (bank or e-wallet → card / pay-later account) */
export type BillKind = CategoryKind | 'transfer'
export type Direction = 'owed_to_me' | 'i_owe'

export type Settings = {
  user_id: string
  currency: string
  tithe_percent: number
  /** a set tithe each month in pesos; null (or missing on an older database) = tithe_percent of the month's income */
  tithe_amount?: number | null
  onboarded_at: string | null
  /** KATY's look: a cape and accessories won with challenges; missing (an older database) or {} = her own look */
  katy_look?: KatyLook
  /** badges earned, { key: 'YYYY-MM-DD' }; missing (an older database) = nothing can be kept yet */
  badges?: Record<string, string>
}

export type Account = {
  id: string
  name: string
  kind: AccountKind
  opening_balance: number
  sort: number
  archived: boolean
  /** cards: the spending limit, to show what's left to spend; null = not set */
  credit_limit?: number | null
}

export type Category = { id: string; name: string; kind: CategoryKind; icon: string; sort: number; archived: boolean }

export type GalleryImage = { id: string; path: string; label: string | null; created_at?: string }

export type Budget = { id: string; category_id: string; amount: number }

export type Person = { id: string; name: string; note: string | null; /** a photo in the private bucket */ photo_path?: string | null; picture?: string | null }

/** A store or establishment the money went to (or came from). */
export type Place = { id: string; name: string; note: string | null; photo_path?: string | null; picture?: string | null }

/** One line of a broken-down total. amount null = no price (it only says what was bought); priced items add up to at most the entry's amount. */
export type TxItem = { name: string; amount: number | null; qty?: number | null; category_id: string | null; picture?: string | null }

export type Debt = {
  id: string
  person_id: string
  direction: Direction
  title: string
  principal: number
  started_on: string
  due_on: string | null
  note: string | null
  closed_at: string | null
  /** 'split' = a short-lived IOU from a shared expense; missing means 'loan' */
  kind?: 'loan' | 'split'
  /** the expense a split IOU came from (null when my share was 0) */
  entry_id?: string | null
}

export type Goal ={ id: string; name: string; target: number; target_on: string | null; icon: string; closed_at: string | null }

export type GoalEntry = { id: string; goal_id: string; amount: number; occurred_on: string; note: string | null }

export type Recurring = {
  id: string
  title: string
  kind: BillKind
  amount: number
  account_id: string | null
  /** card payments: the card or pay-later account the money goes to */
  to_account_id?: string | null
  category_id: string | null
  frequency: Frequency
  every: number
  next_due: string
  active: boolean
  note: string | null
  /** payments still to make; counts down when paid and the bill finishes at 0. null = it doesn't end */
  payments_left?: number | null
}

export type Tx = {
  id: string
  kind: TxKind
  amount: number
  occurred_on: string
  account_id: string
  to_account_id: string | null
  category_id: string | null
  debt_id: string | null
  recurring_id: string | null
  note: string | null
  /** a receipt photo in the private bucket */
  receipt_path?: string | null
  /** who the money went to or came from (or who it was spent on) */
  person_id?: string | null
  /** people besides person_id it was spent with or for ("dinner with Mike and MJ") */
  with_people?: string[] | null
  /** where it was spent or came from */
  place_id?: string | null
  /** the total broken down into items */
  items?: TxItem[] | null
  /** the entry's own picture (see picture.ts) */
  picture?: string | null
  /** false = history only: a past entry the balances already reflect. Counted in totals, budgets and the tithe, not in balances. */
  affects_balance?: boolean
  /** a few lines of context kept with it; the short note stays its title */
  details?: string | null
  /** a balance fix from a month-end check: moves the balance, counted in no totals */
  is_adjustment?: boolean
  /** where it sits within its day once arranged in Activity (1 = top); null = never arranged, shown first, newest first */
  day_order?: number | null
  created_at?: string
}

/** Something the person asked KATY to remember (a request, a promise, a thing to think about). */
export type Note = {
  id: string
  body: string
  person: string | null
  amount: number | null
  remind_on: string | null
  done_at: string | null
  /** a photo kept with the note */
  image_path?: string | null
  created_at?: string
}

/** One account on one month-end check: what Manna had on record, and what was really there. */
export type BalanceCheck = {
  id: string
  checked_on: string
  month: string
  account_id: string
  recorded: number
  actual: number
  adjustment_id: string | null
  note: string | null
  created_at?: string
}

/** An entry as a past chat with KATY shows it: words only, so it reads the same after the entry changes. */
export type ChatEntry = {
  kind: string
  title: string
  line?: string
  amount: string
  state: 'saved' | 'undone' | 'draft' | 'skipped'
  /** the entry it saved, when it's an entry (open it from the chat) */
  tx_id?: string | null
}

/** One line of a past chat with KATY. Photos aren't kept, only how many were sent. */
export type ChatLine = { role: 'user' | 'katy'; text: string; at: string; photos?: number; notice?: string; entries?: ChatEntry[] }

/** A conversation with KATY, kept so it can be read again or carried on. */
export type KatyChat = { id: string; title: string; lines: ChatLine[]; created_at?: string; updated_at?: string }

export type ChallengeKind = 'trim_category' | 'skip_place' | 'no_spend_days' | 'goal_push' | 'settle_up' | 'log_daily' | 'tithe_early'

/** A weekly challenge the person took (one per week, week_start is a Monday). */
export type Challenge = {
  id: string
  week_start: string
  kind: ChallengeKind
  params: { category_id?: string; place_id?: string; goal_id?: string; debt_id?: string; days?: number }
  title: string
  target: number | null
  usual: number | null
  status: 'active' | 'won' | 'missed'
  saved: number | null
  reward: number | null
  finished_at: string | null
  created_at?: string
}

/** Every table the app reads and writes, with its row type. */
export type Tables = {
  accounts: Account
  categories: Category
  budgets: Budget
  people: Person
  places: Place
  debts: Debt
  goals: Goal
  goal_entries: GoalEntry
  recurring: Recurring
  transactions: Tx
  notes: Note
  balance_checks: BalanceCheck
  gallery: GalleryImage
  katy_chats: KatyChat
  challenges: Challenge
}

export type TableName = keyof Tables
export type Input<T extends TableName> = Omit<Tables[T], 'id' | 'created_at'>
