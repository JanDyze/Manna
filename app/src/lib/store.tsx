import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import type { Settings, TableName, Tables } from './types'
import { mock, mockData } from './mock'
import { mergeSaved } from './badges'

export type Data = { settings: Settings } & { [T in TableName]: Tables[T][] }

const EMPTY: Data = {
  settings: { user_id: '', currency: 'PHP', tithe_percent: 10, tithe_amount: null, onboarded_at: null, katy_look: {}, badges: {} },
  accounts: [],
  categories: [],
  budgets: [],
  people: [],
  places: [],
  debts: [],
  goals: [],
  goal_entries: [],
  recurring: [],
  transactions: [],
  notes: [],
  balance_checks: [],
  gallery: [],
  katy_chats: [],
  challenges: [],
}

/** Tables that come with newer migrations: on a database without them yet the app still opens, with them empty. */
const OPTIONAL: TableName[] = ['gallery', 'katy_chats', 'challenges']

// Postgres numeric arrives as a string from some clients; keep money as numbers everywhere.
const MONEY = ['opening_balance', 'amount', 'principal', 'target', 'usual', 'saved', 'tithe_percent', 'tithe_amount', 'recorded', 'actual', 'credit_limit'] as const
function clean<T>(row: T): T {
  const r = { ...(row as Record<string, unknown>) }
  for (const k of MONEY) if (k in r && r[k] != null) r[k] = Number(r[k])
  if (Array.isArray(r.items)) r.items = (r.items as { amount: unknown }[]).map((i) => ({ ...i, amount: i.amount == null ? null : Number(i.amount) }))
  return r as T
}

const ORDER: Partial<Record<TableName, [string, boolean]>> = {
  accounts: ['sort', true],
  categories: ['sort', true],
  places: ['name', true],
  transactions: ['occurred_on', false],
  recurring: ['next_due', true],
  goal_entries: ['occurred_on', false],
  notes: ['created_at', false],
  gallery: ['created_at', false],
  katy_chats: ['updated_at', false],
  challenges: ['week_start', false],
  balance_checks: ['checked_on', false],
}

/** Postgres "relation does not exist" (42P01) or PostgREST's "table not in the schema cache" (PGRST205). */
export function missingTable(e: { code?: string; message?: string } | null | undefined): boolean {
  if (!e) return false
  return e.code === '42P01' || e.code === 'PGRST205' || /relation .* does not exist|could not find the table/i.test(e.message ?? '')
}

/**
 * A write that failed because the database is older than the app: a missing table, or a missing column
 * (Postgres 42703, PostgREST's PGRST204 "Could not find the 'x' column"). Say "not ready yet", not the raw error.
 */
export function notMigrated(e: { code?: string; message?: string } | null | undefined): boolean {
  if (!e) return false
  return missingTable(e) || e.code === '42703' || e.code === 'PGRST204' || /could not find the '[^']*' column|column .* does not exist/i.test(e.message ?? '')
}

/** A database function the database doesn't have yet: PostgREST's PGRST202, or Postgres 42883. */
export function missingFunction(e: { code?: string; message?: string } | null | undefined): boolean {
  if (!e) return false
  return e.code === 'PGRST202' || e.code === '42883' || /could not find the function|function .* does not exist/i.test(e.message ?? '')
}

/** A badge save the database can't take yet (no badges column, or no manna.add_badges): nothing to say, nothing to retry. */
export const badgesNotReady = (e: { code?: string; message?: string } | null | undefined): boolean => notMigrated(e) || missingFunction(e)

// Badge saves go one at a time, each after the last has finished, whichever page started it.
let badgeWrites: Promise<unknown> = Promise.resolve()

/** What a write that failed because the challenges migration is missing says. */
export const NOT_READY = 'Challenges aren’t ready yet. Try again later.'

/** A failed write as an Error that keeps the database's code, so callers can tell what went wrong. */
const failure = (e: { code?: string; message: string }) => Object.assign(new Error(e.message), { code: e.code })

type Store = {
  data: Data
  /** the latest data, even right after a write (`data` is the snapshot of one render) */
  current: () => Data
  loading: boolean
  /** optional tables this database doesn't have yet (an older migration): shown as empty */
  missing: TableName[]
  error: string | null
  insert: <T extends TableName>(table: T, row: Partial<Tables[T]>) => Promise<Tables[T]>
  update: <T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) => Promise<Tables[T]>
  remove: (table: TableName, id: string) => Promise<void>
  /** change the in-memory copy only, for what the database has already done itself (a trigger) */
  local: <T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) => void
  saveSettings: (patch: Partial<Settings>) => Promise<void>
  /**
   * Adds badges to the saved ones in the database itself (manna.add_badges), so two saves at once never drop each
   * other's; resolves with the whole saved map, which settings then hold. In mock mode only the copy in memory changes.
   */
  addBadges: (badges: Record<string, string>) => Promise<Record<string, string>>
}

const StoreContext = createContext<Store | null>(null)

/**
 * Personal-scale data: load everything once and keep it in memory (like Might).
 * In mock mode (?mock) the data is made up and every change stays in memory.
 */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<Data>(() => (mock ? mockData() : EMPTY))
  const [loading, setLoading] = useState(!mock)
  const [error, setError] = useState<string | null>(null)
  const [missing, setMissing] = useState<TableName[]>([])
  const dataRef = useRef(data)
  dataRef.current = data

  useEffect(() => {
    if (mock) return
    let alive = true
    ;(async () => {
      // first sign-in: a settings row, a Wallet, GCash and Bank, and starter categories
      const seed = await supabase.rpc('ensure_defaults')
      if (seed.error) throw new Error(seed.error.message)
      const tables = Object.keys(EMPTY).filter((k) => k !== 'settings') as TableName[]
      const results = await Promise.all([
        // every column, so a newer one (tithe_amount) is simply missing on an older database instead of failing the load
        supabase.from('settings').select('*').single(),
        ...tables.map((t) => {
          const q = supabase.from(t).select('*').limit(10000)
          const o = ORDER[t]
          return o ? q.order(o[0], { ascending: o[1] }) : q
        }),
      ])
      // tables from newer migrations (the gallery, KATY's chats): if the database doesn't have them yet, the app still opens
      const absent: TableName[] = []
      for (const t of OPTIONAL) {
        const i = tables.indexOf(t) + 1
        if (i && missingTable(results[i].error)) {
          results[i] = { ...results[i], data: [], error: null } as (typeof results)[number]
          absent.push(t)
        }
      }
      const failed = results.find((r) => r.error)
      if (failed?.error) throw new Error(failed.error.message)
      if (!alive) return
      const next = { ...EMPTY, settings: clean(results[0].data as Settings) } as Data
      tables.forEach((t, i) => {
        ;(next[t] as unknown[]) = ((results[i + 1].data ?? []) as unknown[]).map(clean)
      })
      setMissing(absent)
      setData(next)
    })()
      .catch((e: Error) => alive && setError(e.message))
      .finally(() => alive && setLoading(false))
    return () => {
      alive = false
    }
  }, [])

  const put = useCallback(<T extends TableName>(table: T, row: Tables[T]) => {
    const d = dataRef.current
    const next = { ...d, [table]: [...(d[table] as Tables[T][]).filter((r) => r.id !== row.id), row] }
    dataRef.current = next
    setData(next)
  }, [])

  const insert = useCallback(
    async <T extends TableName>(table: T, row: Partial<Tables[T]>) => {
      if (mock) {
        const saved = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() } as unknown as Tables[T]
        put(table, saved)
        return saved
      }
      const { data: saved, error } = await supabase.from(table).insert(row as never).select('*').single()
      if (error) throw failure(error)
      const r = clean(saved) as Tables[T]
      put(table, r)
      return r
    },
    [put],
  )

  const update = useCallback(
    async <T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) => {
      if (mock) {
        const old = (dataRef.current[table] as Tables[T][]).find((r) => r.id === id)
        const saved = { ...old, ...patch, id } as Tables[T]
        put(table, saved)
        return saved
      }
      const { data: saved, error } = await supabase.from(table).update(patch as never).eq('id', id).select('*').single()
      if (error) throw failure(error)
      const r = clean(saved) as Tables[T]
      put(table, r)
      return r
    },
    [put],
  )

  const remove = useCallback(async (table: TableName, id: string) => {
    if (!mock) {
      const { error } = await supabase.from(table).delete().eq('id', id)
      if (error) throw failure(error)
    }
    const d = dataRef.current
    const next = { ...d, [table]: (d[table] as { id: string }[]).filter((r) => r.id !== id) }
    dataRef.current = next
    setData(next)
  }, [])

  const saveSettings = useCallback(async (patch: Partial<Settings>) => {
    if (!mock) {
      const { error } = await supabase.from('settings').update(patch).eq('user_id', dataRef.current.settings.user_id)
      if (error) throw failure(error)
    }
    const d = dataRef.current
    const next = { ...d, settings: { ...d.settings, ...patch } }
    dataRef.current = next
    setData(next)
  }, [])

  const addBadges = useCallback((p: Record<string, string>) => {
    const run = async () => {
      let saved: Record<string, string>
      if (mock) saved = { ...(dataRef.current.settings.badges ?? {}), ...p }
      else {
        const { data: back, error } = await supabase.rpc('add_badges', { p })
        if (error) throw failure(error)
        if (!back || typeof back !== 'object') throw new Error('manna: no settings row to keep badges in')
        saved = back as Record<string, string>
      }
      const d = dataRef.current
      const badges = mergeSaved(d.settings.badges, saved)
      const next = { ...d, settings: { ...d.settings, badges } }
      dataRef.current = next
      setData(next)
      return badges
    }
    const done = badgeWrites.then(run, run)
    badgeWrites = done.catch(() => undefined)
    return done
  }, [])

  const local = useCallback(<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) => {
    const d = dataRef.current
    const next = { ...d, [table]: (d[table] as Tables[T][]).map((r) => (r.id === id ? { ...r, ...patch } : r)) }
    dataRef.current = next
    setData(next)
  }, [])

  const current = useCallback(() => dataRef.current, [])
  const value = useMemo(
    () => ({ data, current, loading, error, missing, insert, update, remove, local, saveSettings, addBadges }),
    [data, current, loading, error, missing, insert, update, remove, local, saveSettings, addBadges],
  )
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore() {
  const s = useContext(StoreContext)
  if (!s) throw new Error('useStore must be used inside StoreProvider')
  return s
}

/** The store if one is mounted (null outside StoreProvider, e.g. on the sign-in page). */
export function useMaybeStore(): Store | null {
  return useContext(StoreContext)
}

/** Lookup helpers that most screens need. */
export function useLookups() {
  const { data } = useStore()
  return useMemo(
    () => ({
      account: new Map(data.accounts.map((a) => [a.id, a])),
      category: new Map(data.categories.map((c) => [c.id, c])),
      person: new Map(data.people.map((p) => [p.id, p])),
      place: new Map(data.places.map((p) => [p.id, p])),
      debt: new Map(data.debts.map((d) => [d.id, d])),
    }),
    [data.accounts, data.categories, data.people, data.places, data.debts],
  )
}
