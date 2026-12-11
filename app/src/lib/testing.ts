// Test helpers: a small set of data and a store that keeps everything in memory.
import type { Data, useStore } from './store'
import type { TableName, Tables } from './types'

type Store = ReturnType<typeof useStore>

export const ACC = { wallet: 'acc-wallet', gcash: 'acc-gcash', bdo: 'acc-bdo' }
export const CAT = { food: 'cat-food', groceries: 'cat-groc', other: 'cat-other', salary: 'cat-salary', incomeOther: 'cat-in-other', tithe: 'cat-tithe' }
export const BILL_ID = 'bill-meralco'

export function baseData(): Data {
  return {
    settings: { user_id: 'user-1', currency: 'PHP', tithe_percent: 10, onboarded_at: '2026-11-01T00:00:00Z' },
    accounts: [
      { id: ACC.wallet, name: 'Wallet', kind: 'cash', opening_balance: 1000, sort: 0, archived: false },
      { id: ACC.gcash, name: 'GCash', kind: 'ewallet', opening_balance: 1000, sort: 1, archived: false },
      { id: ACC.bdo, name: 'BDO', kind: 'bank', opening_balance: 10000, sort: 2, archived: false },
    ],
    categories: [
      { id: CAT.food, name: 'Food', kind: 'expense', icon: 'food', sort: 0, archived: false },
      { id: CAT.groceries, name: 'Groceries', kind: 'expense', icon: 'basket', sort: 1, archived: false },
      { id: CAT.other, name: 'Other', kind: 'expense', icon: 'dot', sort: 2, archived: false },
      { id: CAT.salary, name: 'Salary', kind: 'income', icon: 'briefcase', sort: 0, archived: false },
      { id: CAT.incomeOther, name: 'Other', kind: 'income', icon: 'dot', sort: 1, archived: false },
      { id: CAT.tithe, name: 'Tithe', kind: 'giving', icon: 'wheat', sort: 0, archived: false },
    ],
    budgets: [],
    people: [],
    places: [],
    debts: [],
    goals: [],
    goal_entries: [],
    recurring: [
      { id: BILL_ID, title: 'Meralco', kind: 'expense', amount: 1850, account_id: ACC.gcash, category_id: CAT.other, frequency: 'monthly', every: 1, next_due: '2026-12-06', active: true, note: null, payments_left: null },
    ],
    transactions: [],
    notes: [],
    balance_checks: [],
    gallery: [],
    katy_chats: [],
    challenges: [],
  }
}

/** A store like the real one: `data` stays the snapshot it was created with, `current()` is the latest. */
export function fakeStore(data: Data): Store {
  let latest = data
  const s = {
    data,
    current: () => latest,
    loading: false,
    error: null,
    missing: [],
    async insert<T extends TableName>(table: T, row: Partial<Tables[T]>) {
      const saved = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() } as unknown as Tables[T]
      latest = { ...latest, [table]: [...(latest[table] as Tables[T][]), saved] }
      return saved
    },
    async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) {
      const rows = latest[table] as Tables[T][]
      const saved = { ...rows.find((r) => (r as { id: string }).id === id), ...patch } as Tables[T]
      latest = { ...latest, [table]: rows.map((r) => ((r as { id: string }).id === id ? saved : r)) }
      return saved
    },
    async remove(table: TableName, id: string) {
      latest = { ...latest, [table]: (latest[table] as { id: string }[]).filter((r) => r.id !== id) }
    },
    local<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) {
      latest = { ...latest, [table]: (latest[table] as Tables[T][]).map((r) => ((r as { id: string }).id === id ? { ...r, ...patch } : r)) }
    },
    async saveSettings() {},
    async addBadges(p: Record<string, string>) {
      const badges = { ...(latest.settings.badges ?? {}), ...p }
      latest = { ...latest, settings: { ...latest.settings, badges } }
      return badges
    },
  }
  return s as unknown as Store
}
