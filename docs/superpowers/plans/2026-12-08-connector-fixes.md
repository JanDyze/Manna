# Connector fixes (piece A) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make big reviews through the Manna connector take a few calls, and cover bill cases it can't express:
batch entry changes, a compact entry list, linking entries to bills, finished bills and skipping a bill (connector and
KATY).

**Architecture:** The connector is the `manna-mcp` Edge Function in `MigraineTracker/supabase/functions/manna-mcp/`
(plain TypeScript; tools in `tools.ts` and `manage.ts`, money maths in `money.ts`). Tools take a small `Db` interface,
so tests run them against in-memory rows. The tests run with the Manna app's vitest through a second config. KATY's
"skip" goes through the app (`app/src/lib/{katy,assistant,record}.ts`) and the `manna-mascot` Edge Function.

**Tech Stack:** TypeScript, vitest 4 (run from `Manna/app`), Supabase Edge Functions (Deno), React app.

Spec: `docs/superpowers/specs/2026-12-08-split-settle-and-connector-design.md`, section A.

## Global Constraints

- Two repos: `Manna` (app, docs) and `MigraineTracker` (database and Edge Functions). Paths below are from
  `C:\Users\Jan Dyze\OneDrive\Desktop\Quoder\`.
- `MigraineTracker` has someone's unrelated work **already staged** (`app/src/components/Boat.tsx`,
  `app/src/index.css`, `app/src/pages/DiaryPage.tsx`). Always commit there with explicit paths
  (`git commit -m "…" -- <paths>`), never a bare `git commit`, and never `git add -A`.
- Commit messages: `Manna MCP: …` in MigraineTracker, a plain sentence in Manna, each ending with
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Connector tests: `cd Manna/app && npx vitest run -c vitest.mcp.config.ts`. App tests: `cd Manna/app && npm test`.
- Tool texts are written for Claude: plain words, say what changes and what doesn't.
- Don't deploy anything without the user's go-ahead (Task 8).

---

### Task 1: Test harness for the connector

**Files:**
- Create: `Manna/app/vitest.mcp.config.ts` (already written during planning; check its contents match below)
- Modify: `Manna/app/package.json` (scripts)
- Create: `MigraineTracker/supabase/functions/manna-mcp/testing.ts`
- Test: `MigraineTracker/supabase/functions/manna-mcp/bills.test.ts`

**Interfaces:**
- Produces: `testing.ts` exports `TODAY = '2026-12-08'`, `ACC = { wallet, gcash }`, `CAT = { food, transport, bills, salary }`,
  `BILL = 'bill-meralco'`, `baseData(): Data`, `tx(p: Partial<Tx> & { id: string }): Tx`,
  `fakeDb(data?: Data): { db: Db; data: Data; call(name: string, args?: Args): Promise<any> }`. `data` is live: inserts
  and updates land in it.

- [ ] **Step 1: Check the vitest config**

`Manna/app/vitest.mcp.config.ts` must read:

```ts
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

// The Manna connector (an Edge Function in MigraineTracker) is plain TypeScript, so its tests run here with vitest.
export default defineConfig({
  test: {
    environment: 'node',
    root: fileURLToPath(new URL('../../MigraineTracker/supabase/functions/manna-mcp', import.meta.url)),
    include: ['*.test.ts'],
  },
})
```

In `Manna/app/package.json` scripts, after `"test": "vitest run",` add:

```json
    "test:mcp": "vitest run -c vitest.mcp.config.ts",
```

- [ ] **Step 2: Write the helpers**

Create `MigraineTracker/supabase/functions/manna-mcp/testing.ts`:

```ts
// Test helpers for the connector: a little of someone's Manna in memory, and a Db over it, so tools run as they do
// against Supabase. Run the tests from Manna/app: npm run test:mcp
import type { Data, Tx } from './money.ts'
import { MANAGE_TOOLS } from './manage.ts'
import { type Args, type Ctx, type Db, TOOLS } from './tools.ts'

export const TODAY = '2026-12-08'
export const ACC = { wallet: 'acc-wallet', gcash: 'acc-gcash' }
export const CAT = { food: 'cat-food', transport: 'cat-transport', bills: 'cat-bills', salary: 'cat-salary' }
export const BILL = 'bill-meralco'

export function baseData(): Data {
  return {
    settings: { user_id: 'user-1', currency: 'PHP', tithe_percent: 10, onboarded_at: '2026-11-01T00:00:00Z' },
    accounts: [
      { id: ACC.wallet, name: 'Wallet', kind: 'cash', opening_balance: 1000, sort: 0, archived: false },
      { id: ACC.gcash, name: 'GCash', kind: 'ewallet', opening_balance: 5000, sort: 1, archived: false },
    ],
    categories: [
      { id: CAT.food, name: 'Food', kind: 'expense', icon: 'food', sort: 0, archived: false },
      { id: CAT.transport, name: 'Transport', kind: 'expense', icon: 'transport', sort: 1, archived: false },
      { id: CAT.bills, name: 'Bills', kind: 'expense', icon: 'bolt', sort: 2, archived: false },
      { id: CAT.salary, name: 'Salary', kind: 'income', icon: 'briefcase', sort: 0, archived: false },
    ],
    budgets: [],
    people: [],
    places: [],
    debts: [],
    goals: [],
    goal_entries: [],
    recurring: [
      { id: BILL, title: 'Meralco', kind: 'expense', amount: 1850, account_id: ACC.gcash, category_id: CAT.bills, frequency: 'monthly', every: 1, next_due: '2026-12-06', active: true, note: null, payments_left: null },
    ],
    transactions: [],
    notes: [],
    balance_checks: [],
    gallery: [],
  }
}

let seq = 0
/** An entry with the usual fields filled in: ₱100 of Food from the Wallet on Dec 1. */
export const tx = (p: Partial<Tx> & { id: string }): Tx => ({
  kind: 'expense', amount: 100, occurred_on: '2026-12-01', account_id: ACC.wallet, to_account_id: null, category_id: CAT.food,
  debt_id: null, recurring_id: null, note: null, created_at: `2026-12-01T00:00:00.${String(seq++).padStart(3, '0')}Z`, ...p,
})

export function fakeDb(data: Data = baseData()) {
  let n = 0
  const rows = (table: string) => (data as unknown as Record<string, { id: string }[]>)[table]
  const db: Db = {
    load: async () => structuredClone(data),
    insert: async (table, row) => {
      const saved = { id: `${table}-new-${++n}`, ...row } as { id: string }
      rows(table).push(saved)
      return structuredClone(saved) as never
    },
    update: async (table, id, patch) => {
      const list = rows(table)
      const i = list.findIndex((r) => r.id === id)
      if (i < 0) throw new Error(`no ${table} row ${id}`)
      list[i] = { ...list[i], ...patch }
      return structuredClone(list[i]) as never
    },
    remove: async (table, id) => {
      const list = rows(table)
      const i = list.findIndex((r) => r.id === id)
      if (i >= 0) list.splice(i, 1)
    },
    saveSettings: async (patch) => (data.settings = { ...data.settings, ...patch }),
    photoUrl: async () => null,
    removePhoto: async () => {},
    links: async () => [],
    updateLink: async () => {},
  }
  const ctx: Ctx = { db, today: TODAY }
  /** Run a tool by name, as a client would. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = (name: string, args: Args = {}): Promise<any> => {
    const tool = [...TOOLS, ...MANAGE_TOOLS].find((t) => t.name === name)
    if (!tool) throw new Error(`no tool called ${name}`)
    return tool.run(args, ctx)
  }
  return { db, data, call }
}
```

- [ ] **Step 3: Write a first test**

Create `MigraineTracker/supabase/functions/manna-mcp/bills.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { TODAY, fakeDb } from './testing.ts'

describe('list_bills', () => {
  it('reports today and the bills due', async () => {
    const { call } = fakeDb()
    const r = await call('list_bills')
    expect(r.today).toBe(TODAY)
    expect(r.bills.map((b: { title: string }) => b.title)).toEqual(['Meralco'])
  })
})
```

- [ ] **Step 4: Run it**

Run: `cd Manna/app && npm run test:mcp`
Expected: `Test Files  1 passed`, `Tests  1 passed`.

- [ ] **Step 5: Commit both repos**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker"
git add supabase/functions/manna-mcp/testing.ts supabase/functions/manna-mcp/bills.test.ts
git commit -m "Manna MCP: tests run the tools against rows in memory

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- supabase/functions/manna-mcp/testing.ts supabase/functions/manna-mcp/bills.test.ts
cd ../Manna
git add app/vitest.mcp.config.ts app/package.json
git commit -m "Connector tests run from the app with npm run test:mcp

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: `list_entries` compact mode

**Files:**
- Modify: `MigraineTracker/supabase/functions/manna-mcp/tools.ts` (`entryView` area ~line 158; `listEntries` ~line 443)
- Test: `MigraineTracker/supabase/functions/manna-mcp/entries.test.ts`

**Interfaces:**
- Consumes: `fakeDb`, `baseData`, `tx`, `CAT` from Task 1.
- Produces: `export function compactView(t: Tx, n: Names)` in `tools.ts` returning
  `{ id, date, kind, amount, note, category?, place?, person? }`.

- [ ] **Step 1: Write the failing tests**

Create `MigraineTracker/supabase/functions/manna-mcp/entries.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { baseData, fakeDb, tx } from './testing.ts'

describe('list_entries compact', () => {
  it('gives each entry only the short fields', async () => {
    const d = baseData()
    d.places.push({ id: 'pl-sm', name: 'SM', note: null })
    d.transactions.push(tx({ id: 't1', place_id: 'pl-sm', note: 'Lunch', details: 'a long story', items: [{ name: 'Rice', amount: 50, category_id: null }] }))
    const { call } = fakeDb(d)
    const r = await call('list_entries', { compact: true })
    expect(r.entries).toEqual([{ id: 't1', date: '2026-12-01', kind: 'expense', amount: 100, note: 'Lunch', category: 'Food', place: 'SM' }])
  })
  it('allows up to 500 entries compact, 200 otherwise', async () => {
    const d = baseData()
    for (let i = 0; i < 300; i++) d.transactions.push(tx({ id: `t${i}` }))
    const { call } = fakeDb(d)
    const compact = await call('list_entries', { compact: true, limit: 500 })
    expect(compact.entries).toHaveLength(300)
    expect(compact.truncated).toBe(false)
    const full = await call('list_entries', { limit: 500 })
    expect(full.entries).toHaveLength(200)
    expect(full.truncated).toBe(true)
  })
})
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd Manna/app && npm run test:mcp -- entries`
Expected: FAIL. The first test gets full entry views (extra keys such as `kind_label`), and the second gets 200 compact
entries instead of 300.

- [ ] **Step 3: Implement**

In `tools.ts`, right after the `entryView` function, add:

```ts
/** An entry in a few fields, for long reviews (list_entries compact). A loan entry's person is the loan's. */
export function compactView(t: Tx, n: Names) {
  const loan = t.debt_id ? n.debt.get(t.debt_id) : undefined
  const person = t.person_id ?? loan?.person_id
  return {
    id: t.id,
    date: t.occurred_on,
    kind: t.kind,
    amount: t.amount,
    note: t.note,
    ...(t.category_id && { category: n.category.get(t.category_id) ?? null }),
    ...(t.place_id && { place: n.place.get(t.place_id) ?? null }),
    ...(person && { person: n.person.get(person) ?? null }),
  }
}
```

In `listEntries`:
- in `inputSchema`, after `limit: …`, add:
  ```ts
    compact: { type: 'boolean', description: 'true for a short line per entry (id, date, kind, amount, note, category, place, person) and up to 500 at a time: for long reviews.' },
  ```
- change `limit: N('How many to return (default 50, at most 200).'),` to
  `limit: N('How many to return (default 50, at most 200; 500 with compact).'),`
- in `run`, replace `const max = limit(a, 50, 200)` with:
  ```ts
    const compact = flag(a, 'compact') === true
    const max = limit(a, 50, compact ? 500 : 200)
  ```
- replace `entries: matched.slice(0, max).map((t) => entryView(t, n)),` with
  `entries: matched.slice(0, max).map((t) => (compact ? compactView(t, n) : entryView(t, n))),`
- add to the end of the description: ` With compact: true each entry is one short line, for reviews of many.`

- [ ] **Step 4: Run the tests**

Run: `cd Manna/app && npm run test:mcp`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker"
git add supabase/functions/manna-mcp/tools.ts supabase/functions/manna-mcp/entries.test.ts
git commit -m "Manna MCP: list_entries compact, a short line per entry and up to 500

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- supabase/functions/manna-mcp/tools.ts supabase/functions/manna-mcp/entries.test.ts
```

---

### Task 3: `update_entries`, many entries in one call

**Files:**
- Modify: `MigraineTracker/supabase/functions/manna-mcp/tools.ts` (`updateEntry` ~lines 736-809 and the `TOOLS` list at the end)
- Test: `MigraineTracker/supabase/functions/manna-mcp/entries.test.ts`

**Interfaces:**
- Consumes: `fakeDb`, `baseData`, `tx` from Task 1.
- Produces (module-private in `tools.ts`, used by Task 4):
  - `const ENTRY_FIELDS`: the schema properties of one entry change, without `id`;
  - `type PartyRefs = { place?: string | null; person?: string | null }`;
  - `function entryPatch(a: Args, d: Data): { t: Tx; patch: Partial<Tx>; parties: PartyRefs }`: checks only, no writes;
  - `async function resolveParties(d: Data, db: Db, parties: PartyRefs, patch: Partial<Tx>, made: Map<string, string>): Promise<string[]>`:
    looks up or adds places and people, sets `place_id` / `person_id` in `patch`, and returns `['place "SM"', …]` for the
    ones it added.

- [ ] **Step 1: Write the failing tests**

Append to `entries.test.ts`:

```ts
describe('update_entries', () => {
  const two = () => {
    const d = baseData()
    d.transactions.push(tx({ id: 't1', amount: 300 }), tx({ id: 't2', amount: 90 }))
    return d
  }
  it('gives several entries their own items in one call', async () => {
    const { call, data } = fakeDb(two())
    const r = await call('update_entries', {
      changes: [
        { id: 't1', items: [{ name: 'Rice', amount: 200 }, { name: 'Eggs', amount: 100 }] },
        { id: 't2', items: [{ name: 'Coke', amount: 90 }], place: 'Mini Stop' },
      ],
    })
    expect(r).toMatchObject({ entries: 2, changed: 2, already_so: 0, added: ['place "Mini Stop"'] })
    expect(data.transactions.find((t) => t.id === 't1')!.items).toHaveLength(2)
    expect(data.transactions.find((t) => t.id === 't2')!.place_id).toBe(data.places[0].id)
  })
  it('saves nothing when one change is wrong', async () => {
    const { call, data } = fakeDb(two())
    await expect(call('update_entries', { changes: [{ id: 't1', person: 'Mike', note: 'Dinner' }, { id: 't2', category: 'Nope' }] }))
      .rejects.toThrow(/Change 2 \(t2\): No expense category called "Nope".*Nothing was saved\./)
    expect(data.transactions.find((t) => t.id === 't1')!.note).toBeNull()
    expect(data.people).toHaveLength(0)
  })
  it('refuses the same entry twice', async () => {
    const { call } = fakeDb(two())
    await expect(call('update_entries', { changes: [{ id: 't1', note: 'a' }, { id: 't1', note: 'b' }] })).rejects.toThrow(/Change 2 \(t1\).*already in the list/)
  })
  it('counts entries that were already so', async () => {
    const { call } = fakeDb(two())
    const r = await call('update_entries', { changes: [{ id: 't1', note: '' }] })
    expect(r).toMatchObject({ entries: 1, changed: 0, already_so: 1 })
  })
  it('update_entry still adds a new place and reports balances', async () => {
    const { call } = fakeDb(two())
    const r = await call('update_entry', { id: 't1', place: 'SM', amount: 150 })
    expect(r.after).toMatchObject({ place: 'SM', amount: 150 })
    expect(r.added).toEqual(['place "SM"'])
    expect(r.balances_now).toEqual({ Wallet: 760 })
  })
})
```

(Wallet: opening 1000 − 150 − 90 = 760.)

- [ ] **Step 2: Run them to see them fail**

Run: `cd Manna/app && npm run test:mcp -- entries`
Expected: FAIL with `no tool called update_entries` (the `update_entry` test passes).

- [ ] **Step 3: Split `update_entry` into check and save, and add `update_entries`**

In `tools.ts`, replace the whole `const updateEntry: Tool = { … }` block (from `const updateEntry: Tool = {` down to
its closing `}` just before `/** The balances an update moved, if it moved any. */`) with:

```ts
/** The fields of one entry change: update_entry's arguments, and each item of update_entries. */
const ENTRY_FIELDS = {
  amount: N('New amount in pesos.'),
  date: DATE('New date.'),
  account: S('New account (name or id).'),
  to_account: S('Transfers only: new destination account.'),
  category: S('New category of the same kind (name or id).'),
  note: S('New note (the entry\'s title); an empty string clears it.', { maxLength: 200 }),
  details: S('New details (longer context kept with it); an empty string clears them.', { maxLength: 2000 }),
  picture: PICTURE_ARG,
  place: { ...PLACE_ARG, description: `${PLACE_ARG.description} An empty string clears it.` },
  person: { ...PERSON_ARG, description: `${PERSON_ARG.description} An empty string clears it.` },
  items: { ...ITEMS_ARG, type: ['array', 'null'], description: `${ITEMS_ARG.description} Replaces the whole breakdown; [] or null clears it.` },
  history_only: HISTORY_ONLY,
}

type PartyRefs = { place?: string | null; person?: string | null }

/**
 * Everything update_entry checks, without writing anything: the entry, its patch, and the place and person names
 * still to look up. resolveParties adds new names afterwards, so update_entries can check every change first.
 */
function entryPatch(a: Args, d: Data): { t: Tx; patch: Partial<Tx>; parties: PartyRefs } {
  const id = text(a, 'id', { required: true })
  const t = d.transactions.find((x) => x.id === id)
  if (!t) throw new ToolError('No entry with that id. Find it with list_entries.')
  const patch: Partial<Tx> = {}
  const amount = money(a, 'amount')
  if (amount != null) {
    if (t.debt_id) throw new ToolError('This entry belongs to a loan; delete it with delete_entry and record the payment again with record_loan_payment (or change the loan with update_loan), so the loan\'s balance stays right.')
    patch.amount = amount
  }
  const date = day(a, 'date')
  if (date) patch.occurred_on = date
  // moved to another day: it joins that day's top until it's arranged there, as in the app
  if (date && date !== t.occurred_on && t.day_order != null) patch.day_order = null
  if (text(a, 'account')) patch.account_id = pickAccount(d, text(a, 'account')!).id
  if (text(a, 'to_account')) {
    if (t.kind !== 'transfer') throw new ToolError('Only transfers have a "to_account".')
    patch.to_account_id = pickAccount(d, text(a, 'to_account')!, 'to_account').id
  }
  if (t.kind === 'transfer' && (patch.account_id ?? t.account_id) === (patch.to_account_id ?? t.to_account_id)) throw new ToolError('A transfer needs two different accounts.')
  if (text(a, 'category')) {
    if (t.kind !== 'expense' && t.kind !== 'income' && t.kind !== 'giving') throw new ToolError(`A ${KIND_LABEL[t.kind]} has no category.`)
    patch.category_id = pickCategory(d, text(a, 'category')!, t.kind).id
  }
  if (typeof a.note === 'string') patch.note = text(a, 'note', { max: 200 })
  if (typeof a.details === 'string') patch.details = text(a, 'details', { max: 2000 })
  const picture = pictureArg(a, d)
  if (picture !== undefined) patch.picture = picture
  const history = flag(a, 'history_only')
  if (history != null) patch.affects_balance = !history
  // where, who and the breakdown
  const wantsParties = a.place !== undefined || a.person !== undefined || a.items !== undefined
  if (wantsParties && !HAS_PARTIES.includes(t.kind)) throw new ToolError(`A ${KIND_LABEL[t.kind]} has no place, person or items; only spending, income and giving do.`)
  const parties: PartyRefs = {}
  for (const kind of ['place', 'person'] as const) {
    if (a[kind] !== undefined) parties[kind] = text(a, kind, { max: kind === 'place' ? 80 : 60 })
  }
  const items = itemsArg(a, d, t.kind)
  if (items) patch.items = items.length ? items : null
  const finalItems = patch.items !== undefined ? patch.items : t.items
  if (finalItems?.length && ('amount' in patch || 'items' in patch)) itemsFit(finalItems, patch.amount ?? t.amount)
  if (!Object.keys(patch).length && !Object.keys(parties).length) throw new ToolError('Nothing to change: give at least one of amount, date, account, to_account, category, note, details, picture, place, person, items or history_only.')
  return { t, patch, parties }
}

/** Looks up (or adds) the named place and person and puts them in the patch. Returns what it added. */
async function resolveParties(d: Data, db: Db, parties: PartyRefs, patch: Partial<Tx>, made: Map<string, string>): Promise<string[]> {
  const added: string[] = []
  for (const kind of ['place', 'person'] as const) {
    if (!(kind in parties)) continue
    const p = await partyFor(d, db, kind, parties[kind] ?? null, made)
    patch[kind === 'place' ? 'place_id' : 'person_id'] = p?.id ?? null
    if (p?.added) added.push(`${kind} "${p.name}"`)
  }
  return added
}

const updateEntry: Tool = {
  name: 'update_entry',
  title: 'Correct an entry',
  description:
    'Fix or fill in an entry found with list_entries: its amount, date, account, category, note (its title), details (longer context), place, person, items, or whether it is history only (history_only: true stops it moving a balance; false makes it count again). An empty place or person clears it; items replace the whole breakdown (an empty list clears it). To make different changes to many entries, use update_entries; to tag many with the same place or person, tag_entries. The kind can\'t change; to change it, delete_entry and record it again.',
  inputSchema: obj({ id: S('The entry\'s id.'), ...ENTRY_FIELDS }, ['id']),
  readOnly: false,
  async run(a, { db }) {
    const d = await db.load()
    const { t, patch, parties } = entryPatch(a, d)
    const added = await resolveParties(d, db, parties, patch, new Map())
    const saved = await db.update('transactions', t.id, patch)
    const n = names(d)
    return { before: entryView(t, n), after: entryView(saved, n), ...(added.length && { added }), ...balancesAfter(d, t, saved, patch, n) }
  },
}

const updateEntries: Tool = {
  name: 'update_entries',
  title: 'Correct many entries',
  description:
    'Make different changes to many entries in one call, such as giving dozens of entries their items during a review. Each change is an object with the entry\'s id and the same fields as update_entry. Every change is checked before anything is saved: if one is wrong, nothing is saved and the error says which. Up to 100 at a time.',
  inputSchema: obj({
    changes: { type: 'array', minItems: 1, maxItems: 100, description: 'One object per entry: {"id": "…", then the fields to change}.', items: obj({ id: S('The entry\'s id.'), ...ENTRY_FIELDS }, ['id']) },
  }, ['changes']),
  readOnly: false,
  async run(a, { db }) {
    if (!Array.isArray(a.changes) || !a.changes.length) throw new ToolError('"changes" should be a list like [{"id": "…", "items": [{"name": "Rice", "amount": 50}]}].')
    if (a.changes.length > 100) throw new ToolError('At most 100 changes at a time.')
    const d = await db.load()
    const seen = new Set<string>()
    const planned = (a.changes as unknown[]).map((raw, i) => {
      const label = `Change ${i + 1} (${raw && typeof raw === 'object' && typeof (raw as Args).id === 'string' ? (raw as Args).id : 'no id'})`
      try {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new ToolError('it should be an object with an "id".')
        const p = entryPatch(raw as Args, d)
        if (seen.has(p.t.id)) throw new ToolError('this entry is already in the list; put all its changes in one object.')
        seen.add(p.t.id)
        return p
      } catch (e) {
        if (e instanceof ToolError) throw new ToolError(`${label}: ${e.message} Nothing was saved.`)
        throw e
      }
    })
    const made = new Map<string, string>()
    const added: string[] = []
    for (const p of planned) added.push(...(await resolveParties(d, db, p.parties, p.patch, made)))
    const results: { id: string; changed: string[] }[] = []
    for (const { t, patch } of planned) {
      const diff = Object.fromEntries(Object.entries(patch).filter(([k, v]) => JSON.stringify(t[k as keyof Tx] ?? null) !== JSON.stringify(v ?? null))) as Partial<Tx>
      if (Object.keys(diff).length) await db.update('transactions', t.id, diff)
      results.push({ id: t.id, changed: Object.keys(diff) })
    }
    const changed = results.filter((r) => r.changed.length).length
    return { entries: planned.length, changed, already_so: planned.length - changed, results, ...(added.length && { added: [...new Set(added)] }) }
  },
}
```

Then in the `TOOLS` list at the end of `tools.ts`, change `addEntry, updateEntry, tagEntries,` to
`addEntry, updateEntry, updateEntries, tagEntries,`.

- [ ] **Step 4: Run the tests**

Run: `cd Manna/app && npm run test:mcp`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker"
git add supabase/functions/manna-mcp/tools.ts supabase/functions/manna-mcp/entries.test.ts
git commit -m "Manna MCP: update_entries, different changes to many entries in one call

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- supabase/functions/manna-mcp/tools.ts supabase/functions/manna-mcp/entries.test.ts
```

---

### Task 4: Link an entry to a bill

**Files:**
- Modify: `MigraineTracker/supabase/functions/manna-mcp/tools.ts` (`ENTRY_FIELDS`, `entryPatch`, `payBill`)
- Test: `MigraineTracker/supabase/functions/manna-mcp/bills.test.ts`

**Interfaces:**
- Consumes: `ENTRY_FIELDS`, `entryPatch` (Task 3); `fakeDb`, `baseData`, `tx`, `BILL`, `CAT`, `ACC` (Task 1).
- Produces: `function billFits(bill: Tables['recurring'], t: Tx): void` in `tools.ts`; it throws a `ToolError` when the
  entry can't be that bill's payment.

- [ ] **Step 1: Write the failing tests**

Append to `bills.test.ts` (and extend its import to `import { ACC, BILL, CAT, TODAY, baseData, fakeDb, tx } from './testing.ts'`):

```ts
describe('linking entries to bills', () => {
  const withEntry = (p: Parameters<typeof tx>[0] = { id: 't1' }) => {
    const d = baseData()
    d.recurring[0].payments_left = 3
    d.transactions.push(tx({ amount: 1850, category_id: CAT.bills, account_id: ACC.gcash, ...p }))
    return d
  }
  it('pay_bill adopts an entry and moves the bill on', async () => {
    const { call, data } = fakeDb(withEntry())
    const r = await call('pay_bill', { bill: BILL, entry: 't1' })
    expect(data.transactions).toHaveLength(1)
    expect(data.transactions[0]).toMatchObject({ recurring_id: BILL, note: 'Meralco' })
    expect(data.recurring[0]).toMatchObject({ next_due: '2027-01-06', payments_left: 2 })
    expect(r).toMatchObject({ was_due: '2026-12-06', next_due: '2027-01-06', payments_left: 2 })
  })
  it('pay_bill keeps the entry\'s own note', async () => {
    const { call, data } = fakeDb(withEntry({ id: 't1', note: 'Kuryente Nov' }))
    await call('pay_bill', { bill: BILL, entry: 't1' })
    expect(data.transactions[0].note).toBe('Kuryente Nov')
  })
  it('pay_bill refuses an entry of another kind, or one already linked', async () => {
    const income = fakeDb(withEntry({ id: 't1', kind: 'income', category_id: CAT.salary }))
    await expect(income.call('pay_bill', { bill: BILL, entry: 't1' })).rejects.toThrow(/"Meralco" is a bill \(expense\); this entry is income/)
    const linked = fakeDb(withEntry({ id: 't1', recurring_id: BILL }))
    await expect(linked.call('pay_bill', { bill: BILL, entry: 't1' })).rejects.toThrow(/already a payment of "Meralco"/)
  })
  it('pay_bill with an entry takes no amount, account or date', async () => {
    const { call } = fakeDb(withEntry())
    await expect(call('pay_bill', { bill: BILL, entry: 't1', amount: 100 })).rejects.toThrow(/leave out account, amount, date and history_only/)
  })
  it('update_entry links and unlinks without moving the bill', async () => {
    const { call, data } = fakeDb(withEntry())
    await call('update_entry', { id: 't1', bill: 'Meralco' })
    expect(data.transactions[0].recurring_id).toBe(BILL)
    expect(data.recurring[0]).toMatchObject({ next_due: '2026-12-06', payments_left: 3 })
    await call('update_entry', { id: 't1', bill: '' })
    expect(data.transactions[0].recurring_id).toBeNull()
  })
})
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd Manna/app && npm run test:mcp -- bills`
Expected: FAIL. `pay_bill` inserts a second entry (`toHaveLength(1)` fails), and `update_entry` throws "Nothing to change"
for `bill`.

- [ ] **Step 3: Implement `billFits` and the `bill` field**

In `tools.ts`, just above `const ENTRY_FIELDS`, add:

```ts
/** An entry can be a bill's payment only when it moves money the way the bill does. */
function billFits(bill: Tables['recurring'], t: Tx) {
  if (bill.kind === 'transfer') {
    if (t.kind !== 'transfer' || t.to_account_id !== bill.to_account_id) throw new ToolError(`"${bill.title}" is a card payment: only a transfer to that card can be its payment.`)
    return
  }
  if (t.kind !== bill.kind) throw new ToolError(`"${bill.title}" is ${bill.kind === 'expense' ? 'a bill (expense)' : `regular ${bill.kind}`}; this entry is ${KIND_LABEL[t.kind]}.`)
}
```

In `ENTRY_FIELDS`, after `history_only: HISTORY_ONLY,` add:

```ts
  bill: S('The bill this entry paid (its id from list_bills, or its exact title). This only links it, for past payments: the bill\'s schedule doesn\'t move (pay_bill with "entry" moves it). An empty string unlinks it.'),
```

In `entryPatch`, just before the `// where, who and the breakdown` comment, add:

```ts
  if (a.bill !== undefined) {
    const ref = text(a, 'bill')
    if (!ref) patch.recurring_id = null
    else {
      const bill = pickById(d.recurring, ref, 'bill', (r) => r.title, 'list_bills')
      billFits(bill, t)
      patch.recurring_id = bill.id
    }
  }
```

and in its "Nothing to change" message change `items or history_only.` to `items, history_only or bill.`.

- [ ] **Step 4: Implement `pay_bill` with `entry`**

In `payBill`:
- in `inputSchema`, after `history_only: HISTORY_ONLY,` add:
  ```ts
    entry: S('An entry already recorded that was this payment (its id from list_entries). It is linked to the bill instead of a new entry being saved, and the bill moves on the same way. Leave out account, amount, date and history_only with it.'),
  ```
- add to the end of the description: ` With "entry", an entry already recorded becomes the payment instead of a new one.`
- replace the whole `run` with:

```ts
  async run(a, { db, today }) {
    const d = await db.load()
    const bill = pickById(d.recurring, text(a, 'bill'), 'bill', (r) => r.title, 'list_bills')
    if (!bill.active) {
      throw new ToolError(bill.payments_left === 0
        ? `"${bill.title}" is fully paid. If more payments came up, give it payments_left with update_bill first.`
        : `"${bill.title}" is paused; resume it with update_bill (paused: false) first.`)
    }
    let saved: Tx
    const entryId = text(a, 'entry')
    if (entryId) {
      if (['account', 'amount', 'date', 'history_only'].some((k) => a[k] != null)) throw new ToolError('With "entry", leave out account, amount, date and history_only: the entry already has them (change them with update_entry).')
      const t = d.transactions.find((x) => x.id === entryId)
      if (!t) throw new ToolError('No entry with that id. Find it with list_entries.')
      if (t.recurring_id) throw new ToolError(`That entry is already a payment of "${names(d).bill.get(t.recurring_id) ?? 'another bill'}".`)
      billFits(bill, t)
      saved = await db.update('transactions', t.id, { recurring_id: bill.id, ...(!t.note && { note: bill.title }) })
    } else {
      const card = bill.kind === 'transfer'
      const ref = text(a, 'account')
      const account = ref ? pickAccount(d, ref) : d.accounts.find((x) => x.id === bill.account_id) ?? d.accounts.find((x) => !x.archived && x.id !== bill.to_account_id)
      if (!account) throw new ToolError('Add an account first (add_account), so Manna knows where the money came from.')
      if (card && (!bill.to_account_id || bill.to_account_id === account.id)) throw new ToolError('A card payment needs a card (to_card on update_bill) and a different account to pay from.')
      saved = await db.insert('transactions', {
        kind: bill.kind,
        amount: money(a, 'amount') ?? bill.amount,
        occurred_on: day(a, 'date', today)!,
        account_id: account.id,
        to_account_id: card ? bill.to_account_id! : null,
        category_id: card ? null : bill.category_id,
        debt_id: null,
        recurring_id: bill.id,
        note: bill.title,
        ...historyRow(a),
      })
    }
    const next = nextDue(bill)
    const left = bill.payments_left == null ? null : Math.max(0, bill.payments_left - 1)
    await db.update('recurring', bill.id, { next_due: next, ...(left != null && { payments_left: left }), ...(left === 0 && { active: false }) })
    return {
      recorded: entryView(saved, names(d)),
      bill: bill.title,
      was_due: bill.next_due,
      ...(left === 0 ? { finished: 'that was the last payment; the bill is fully paid and stops reminding' } : { next_due: next }),
      ...(left != null && left > 0 && { payments_left: left }),
    }
  },
```

- [ ] **Step 5: Run the tests**

Run: `cd Manna/app && npm run test:mcp`
Expected: all pass.

- [ ] **Step 6: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker"
git add supabase/functions/manna-mcp/tools.ts supabase/functions/manna-mcp/bills.test.ts
git commit -m "Manna MCP: an entry already recorded can be a bill's payment (pay_bill entry, update_entry bill)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- supabase/functions/manna-mcp/tools.ts supabase/functions/manna-mcp/bills.test.ts
```

---

### Task 5: Finished bills and `skip_bill`

**Files:**
- Modify: `MigraineTracker/supabase/functions/manna-mcp/manage.ts` (`addBill` ~line 476, new `skipBill` after `deleteBill`, `MANAGE_TOOLS` ~line 1088, imports at the top)
- Test: `MigraineTracker/supabase/functions/manna-mcp/bills.test.ts`

**Interfaces:**
- Consumes: `fakeDb`, `baseData` (Task 1); `nextDue(r: Recurring): string` and `billView` (existing).
- Produces: tool `skip_bill` `{ bill }` → `{ skipped: <old next_due>, bill: billView }`.

- [ ] **Step 1: Write the failing tests**

Append to `bills.test.ts`:

```ts
describe('finished bills and skipping', () => {
  it('add_bill with payments_left 0 saves a finished bill', async () => {
    const { call, data } = fakeDb()
    const r = await call('add_bill', { title: 'Burgman', amount: 9000, next_due: '2026-12-15', payments_left: 0, category: 'Transport' })
    expect(data.recurring.at(-1)).toMatchObject({ title: 'Burgman', active: false, payments_left: 0 })
    expect(r.added.status).toBe('fully paid')
    expect(r.finished).toMatch(/never reminds/)
  })
  it('skip_bill moves to the next date without an entry or a count-down', async () => {
    const d = baseData()
    d.recurring[0].payments_left = 3
    const { call, data } = fakeDb(d)
    const r = await call('skip_bill', { bill: 'Meralco' })
    expect(r.skipped).toBe('2026-12-06')
    expect(r.bill.next_due).toBe('2027-01-06')
    expect(data.recurring[0]).toMatchObject({ next_due: '2027-01-06', payments_left: 3 })
    expect(data.transactions).toHaveLength(0)
  })
  it('skip_bill refuses a paused or finished bill', async () => {
    const paused = baseData()
    paused.recurring[0].active = false
    await expect(fakeDb(paused).call('skip_bill', { bill: 'Meralco' })).rejects.toThrow(/paused/)
    const done = baseData()
    Object.assign(done.recurring[0], { active: false, payments_left: 0 })
    await expect(fakeDb(done).call('skip_bill', { bill: 'Meralco' })).rejects.toThrow(/fully paid/)
  })
})
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd Manna/app && npm run test:mcp -- bills`
Expected: FAIL with `"payments_left" is 0: nothing left to pay` and `no tool called skip_bill`.

- [ ] **Step 3: Implement**

In `manage.ts`, check the import from `./money.ts` at the top. If `nextDue` isn't imported, add it to that import list.

In `addBill`:
- replace
  `if (row.payments_left === 0) throw new ToolError('"payments_left" is 0: nothing left to pay. Leave it out if the bill doesn\'t end.')`
  with
  ```ts
      // already fully paid: kept as history, never reminds
      if (row.payments_left === 0) row.active = false
  ```
- replace `return { added: billView(saved, names(d), today) }` with:
  ```ts
      return {
        added: billView(saved, names(d), today),
        ...(saved.payments_left === 0 && { finished: 'saved as fully paid: it shows with their bills as finished and never reminds. Link its past payments with update_entries (bill).' }),
      }
  ```
- in the description, change `Give payments_left for something that ends.` to
  `Give payments_left for something that ends; payments_left 0 adds one that is already fully paid, kept as history.`

After the `deleteBill` tool, add:

```ts
const skipBill: Tool = {
  name: 'skip_bill',
  title: 'Skip a bill this time',
  description: 'Skip one due date of a bill, as the app\'s "Skip this one" does: no entry is saved and the bill moves to its next due date. payments_left doesn\'t count down, because nothing was paid. For a bill they won\'t pay any more, pause it instead (update_bill paused: true).',
  inputSchema: obj({ bill: S('The bill\'s id (from list_bills) or its exact title.') }, ['bill']),
  readOnly: false,
  async run(a, { db, today }) {
    const d = await db.load()
    const bill = pickById(d.recurring, text(a, 'bill'), 'bill', (r) => r.title, 'list_bills')
    if (!bill.active) throw new ToolError(bill.payments_left === 0 ? `"${bill.title}" is fully paid; there is nothing to skip.` : `"${bill.title}" is paused; there is nothing to skip.`)
    const saved = await db.update('recurring', bill.id, { next_due: nextDue(bill) })
    return { skipped: bill.next_due, bill: billView(saved, names(d), today) }
  },
}
```

In `MANAGE_TOOLS`, change `addBill, updateBill, deleteBill,` to `addBill, updateBill, deleteBill, skipBill,`.

- [ ] **Step 4: Run the tests**

Run: `cd Manna/app && npm run test:mcp`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker"
git add supabase/functions/manna-mcp/manage.ts supabase/functions/manna-mcp/bills.test.ts
git commit -m "Manna MCP: a bill already fully paid can be added, and skip_bill skips one due date

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- supabase/functions/manna-mcp/manage.ts supabase/functions/manna-mcp/bills.test.ts
```

---

### Task 6: Connector version and instructions

**Files:**
- Modify: `MigraineTracker/supabase/functions/manna-mcp/mcp.ts` (lines 9 and the `INSTRUCTIONS` text)
- Test: `MigraineTracker/supabase/functions/manna-mcp/mcp.test.ts`

**Interfaces:**
- Consumes: tool names from Tasks 2–5.

- [ ] **Step 1: Write the failing test**

Create `MigraineTracker/supabase/functions/manna-mcp/mcp.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { INSTRUCTIONS, SERVER } from './mcp.ts'
import { MANAGE_TOOLS } from './manage.ts'
import { TOOLS } from './tools.ts'

describe('the connector', () => {
  it('reports 0.4.0', () => expect(SERVER.version).toBe('0.4.0'))
  it('tells Claude about the new tools, and they exist', () => {
    const all = new Set([...TOOLS, ...MANAGE_TOOLS].map((t) => t.name))
    for (const name of ['update_entries', 'skip_bill']) {
      expect(INSTRUCTIONS).toContain(name)
      expect(all.has(name)).toBe(true)
    }
    expect(INSTRUCTIONS).toContain('compact: true')
  })
})
```

- [ ] **Step 2: Run it to see it fail**

Run: `cd Manna/app && npm run test:mcp -- mcp`
Expected: FAIL. The version is `0.3.0`.

- [ ] **Step 3: Implement**

In `mcp.ts`:
- `version: '0.3.0'` → `version: '0.4.0'`.
- In `INSTRUCTIONS`, replace
  `list_entries shows them; add_entry and update_entry set them; tag_entries sets a place or person on many entries at once.`
  with
  `list_entries shows them (with compact: true, a short line each and up to 500, for long reviews); add_entry and update_entry set them; update_entries makes different changes to many entries in one call (up to 100); tag_entries sets the same place or person on many entries at once.`
- replace
  `- Bills are recurring: rent, utilities, subscriptions, and regular income such as salary. Paying one moves it to its next due date. A bill with payments_left counts down and finishes after the last payment.`
  with
  `- Bills are recurring: rent, utilities, subscriptions, and regular income such as salary. Paying one moves it to its next due date; skip_bill skips one due date without paying. A bill with payments_left counts down and finishes after the last payment; add_bill with payments_left 0 keeps one that is already fully paid as history. pay_bill with "entry" makes an entry already recorded the payment, and update_entry's "bill" links past payments without moving the schedule.`

- [ ] **Step 4: Run all connector tests**

Run: `cd Manna/app && npm run test:mcp`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker"
git add supabase/functions/manna-mcp/mcp.ts supabase/functions/manna-mcp/mcp.test.ts
git commit -m "Manna MCP: report version 0.4.0 (update_entries, skip_bill, compact lists, bill links)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- supabase/functions/manna-mcp/mcp.ts supabase/functions/manna-mcp/mcp.test.ts
```

---

### Task 7: KATY skips a bill

**Files:**
- Modify: `Manna/app/src/lib/katy.ts` (line 20 `KatyKind`, line 66 `KINDS`, `fromLocal` ~line 152)
- Modify: `Manna/app/src/lib/assistant.ts` (line 11 `EntryKind`; the bills block ~line 251)
- Modify: `Manna/app/src/lib/record.ts` (imports; `checkReady` before the amount check ~line 81; `save` after the `bill_paid` block ~line 292)
- Modify: `Manna/app/src/components/capture/SavedCard.tsx` (`KIND_WORD` line 7; `useEntryWords`)
- Modify: `MigraineTracker/supabase/functions/manna-mascot/prompt.ts` (line 24 `KINDS`; kind description ~line 75; `bill_id` description ~line 93; rules ~line 144)
- Modify: `MigraineTracker/supabase/functions/manna-mascot/clean.ts` (lines 63, 93, 98, 100)
- Test: `Manna/app/src/lib/record.test.ts`, `Manna/app/src/lib/katyReach.test.ts`

**Interfaces:**
- Consumes: `skipBill(s: Store, bill: Recurring)` from `app/src/lib/actions.ts` (existing).
- Produces: a new KATY kind `'bill_skip'` with `bill_id`. It's ready without an amount; `checkReady` fills `amount` and
  `note` from the bill. Undo uses the existing `rec.billId` / `rec.billBefore`.

- [ ] **Step 1: Write the failing tests**

In `Manna/app/src/lib/record.test.ts`, after the test `'pays a bill, and undo puts the bill back'`, add:

```ts
  it('skips a bill without a payment, and undo puts the date back', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ kind: 'bill_skip', bill_id: BILL_ID, amount: 1850, category_id: undefined }))
    expect(s.current().recurring[0].next_due).toBe('2027-01-06')
    expect(s.current().transactions).toHaveLength(0)
    await undoRecord(s, rec)
    expect(s.current().recurring[0].next_due).toBe('2026-12-06')
  })
```

and inside `describe('checkReady', …)` add:

```ts
  it('a skip needs no amount and takes the bill’s name', () => {
    const r = checkReady(ready({ kind: 'bill_skip', bill_id: BILL_ID, amount: null, category_id: undefined, account_id: undefined }), baseData(), ON)
    expect(r).toMatchObject({ status: 'ready', amount: 1850, note: 'Meralco' })
  })
```

In `Manna/app/src/lib/katyReach.test.ts`, inside `describe('KATY records goals, bills, loan payments and limits (on the phone)', …)` add:

```ts
  it('skipping a bill this time', async () => {
    const { entries } = await read('skip meralco this month')
    expect(entries[0]).toMatchObject({ kind: 'bill_skip', bill_id: BILL_ID, note: 'Meralco', status: 'ready' })
  })
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd Manna/app && npx vitest run src/lib/record.test.ts src/lib/katyReach.test.ts`
Expected: FAIL. The skip test sees a transaction saved (bill_skip falls through to the spending path), and the
phone reading isn't `bill_skip`.

- [ ] **Step 3: Add the kind**

`app/src/lib/katy.ts`:
- line 20: add `| 'bill_skip'` after `'bill_paid'` in `KatyKind`.
- line 66: add `'bill_skip',` after `'bill_paid',` in `KINDS`.
- in `fromLocal`: `const noAmount = e.kind !== 'note' && !(e.amount > 0)` → `const noAmount = e.kind !== 'note' && e.kind !== 'bill_skip' && !(e.amount > 0)`.

`app/src/lib/assistant.ts`:
- line 11: add `| 'bill_skip'` after `'bill_paid'` in `EntryKind`.
- directly above the comment `// paying one of their bills: "paid meralco", "paid rent 8000 from BDO"`, add:

```ts
  // skipping one this time: "skip netflix", "laktaw muna meralco"
  const skipping = data.recurring.find((r) => r.active && says(message, r.title))
  if (skipping && /\b(skip|skipped|laktaw|laktawan)\b/i.test(message)) {
    return {
      reply: `Skip ${skipping.title} this time? Tap Save.`,
      entries: [{ ...base, kind: 'bill_skip', amount: skipping.amount, bill_id: skipping.id, note: skipping.title }],
    }
  }
```

- [ ] **Step 4: Ready check and saving**

`app/src/lib/record.ts`:
- change the import `import { addDebt, moveForGoal, payBill, recordPayment, savingsAccounts } from './actions'` to
  `import { addDebt, moveForGoal, payBill, recordPayment, savingsAccounts, skipBill } from './actions'`.
- in `checkReady`, directly above `if (!e.amount || e.amount <= 0) return …`, add:

```ts
  // skipping a bill this time moves no money: the bill gives the name and amount shown
  if (e.kind === 'bill_skip') {
    const bill = data.recurring.find((r) => r.id === e.bill_id)
    if (!bill) return need(e, 'what', 'Skip which bill?')
    if (!bill.active) return need(e, 'what', `${bill.title} isn’t waiting for a payment.`)
    return { ...e, amount: bill.amount, note: bill.title, occurred_on: e.occurred_on ?? on, status: 'ready', missing: undefined, question: undefined, choices: undefined }
  }
```

- in `save`, directly after the `if (e.kind === 'bill_paid') { … }` block, add:

```ts
  if (e.kind === 'bill_skip') {
    const bill = data.recurring.find((r) => r.id === e.bill_id) as Recurring | undefined
    if (!bill) throw new Error('That bill isn’t on your list anymore.')
    rec.billId = bill.id
    rec.billBefore = { next_due: bill.next_due, payments_left: bill.payments_left ?? null, active: bill.active }
    await skipBill(store, bill)
    return rec
  }
```

`app/src/components/capture/SavedCard.tsx`:
- in `KIND_WORD`, after `bill_paid: 'Bill paid',` add `bill_skip: 'Skipped',`.
- in `useEntryWords`, directly after the `if (e.kind === 'budget') …` line, add:

```ts
    if (e.kind === 'bill_skip') return { title: e.note || 'A bill', line: 'Skipped this time, nothing paid', amount: '' }
```

- [ ] **Step 5: Run the tests and the type check**

Run: `cd Manna/app && npx vitest run src/lib/record.test.ts src/lib/katyReach.test.ts && npx tsc -b`
Expected: tests pass. `tsc` reports no errors; if it names another `Record<KatyKind, …>` or `Record<EntryKind, …>`
map, add a `bill_skip` entry there using the same words as above.

- [ ] **Step 6: Teach KATY (Claude) the kind**

`MigraineTracker/supabase/functions/manna-mascot/prompt.ts`:
- line 24 `KINDS`: add `'bill_skip',` after `'bill_paid',`.
- in the `kind` description, after `bill_paid: they paid one of their listed bills.` add
  ` bill_skip: they won't pay one of their listed bills this time (bill_id); no amount needed.`
- `bill_id` description: `'bill_paid only: the id of the bill from the list.'` →
  `'bill_paid and bill_skip only: the id of the bill from the list.'`
- after the rule line `- bill_paid: leave account_id out unless they named one (the bill knows its account).` add:
  `- Skipping one of their bills this time ("skip Netflix this month", "laktaw muna Meralco") is "bill_skip" with its bill_id, status ready. It saves no payment.`

`MigraineTracker/supabase/functions/manna-mascot/clean.ts`:
- `...(kind === 'bill_paid' && bills.has(e.bill_id as string) && { bill_id: e.bill_id as string }),` →
  `...((kind === 'bill_paid' || kind === 'bill_skip') && bills.has(e.bill_id as string) && { bill_id: e.bill_id as string }),`
- `if (kind !== 'note' && entry.amount == null) need('amount')` →
  `if (kind !== 'note' && kind !== 'bill_skip' && entry.amount == null) need('amount')`
- `if (kind === 'bill_paid' && !entry.bill_id) need('what')` →
  `if ((kind === 'bill_paid' || kind === 'bill_skip') && !entry.bill_id) need('what')`
- `if (entry.status === 'needs' && !entry.missing && entry.amount == null && kind !== 'note') entry.missing = 'amount'` →
  `if (entry.status === 'needs' && !entry.missing && entry.amount == null && kind !== 'note' && kind !== 'bill_skip') entry.missing = 'amount'`
- below that line, change `if (entry.status === 'needs' && !entry.missing && entry.amount != null) entry.missing = 'what'` to
  `if (entry.status === 'needs' && !entry.missing && (entry.amount != null || kind === 'bill_skip')) entry.missing = 'what'`

- [ ] **Step 7: Run the whole app suite**

Run: `cd Manna/app && npm test && npx tsc -b`
Expected: all pass, no type errors.

- [ ] **Step 8: Commit both repos**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna"
git add app/src/lib/katy.ts app/src/lib/assistant.ts app/src/lib/record.ts app/src/components/capture/SavedCard.tsx app/src/lib/record.test.ts app/src/lib/katyReach.test.ts
git commit -m "KATY: \"skip Netflix\" skips a bill this time, with Undo

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
cd ../MigraineTracker
git add supabase/functions/manna-mascot/prompt.ts supabase/functions/manna-mascot/clean.ts
git commit -m "Manna: KATY can skip a bill this time (bill_skip)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- supabase/functions/manna-mascot/prompt.ts supabase/functions/manna-mascot/clean.ts
```

---

### Task 8: Check the date, then deploy (ask first)

**Files:** none changed unless the check finds a fault.

- [ ] **Step 1: See what's deployed**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker" && npx supabase functions list`
Note the `UPDATED_AT` of `manna-mcp` and compare it with `git log -1 --format=%ci -- supabase/functions/manna-mcp`
before this work (commit `684c187`). If the deployed one is older, the old build explains the Dec 3 date. Either way,
`todayIn('Asia/Manila')` is computed per request, so a fresh deploy reports today.

- [ ] **Step 2: Ask the user before deploying**

Tell the user what will go live (`manna-mcp` 0.4.0 and `manna-mascot` with `bill_skip`) and ask for the go-ahead. Only
then run:

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker"
npx supabase functions deploy manna-mcp --no-verify-jwt
npx supabase functions deploy manna-mascot
```

Check `manna-mascot`'s deploy flags in its `index.ts` header comment first, and use those if they differ.

- [ ] **Step 3: Confirm**

Ask the user to run `overview` or `list_bills` through their Claude connector and check that `today` is today's
date in Manila. Then ask them to push both repos when they're ready.
