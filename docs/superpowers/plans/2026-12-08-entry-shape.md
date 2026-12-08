# Entry shape (piece B) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entries can name more than one person, broken-down items can be without a price (and carry a quantity), and
everyone gets a "Loan payments" spending category. This works in the app, in KATY and in the connector.

**Architecture:** One database migration adds `transactions.with_people uuid[]` (people besides `person_id`). It also
updates the same-owner check, removes a deleted person from those lists, and adds the category. Items stay
`jsonb`. An item's `amount` may be null, and items gain an optional `qty`. Every sum of items counts only priced
items. Insights divides an entry's amount evenly between its people. The app, KATY's Edge Function (`manna-mascot`)
and the connector (`manna-mcp`) each learn both shapes.

**Tech Stack:** Postgres (Supabase migrations), React + TypeScript app (vitest), Deno Edge Functions (connector tests
run with vitest from the app).

Spec: `docs/superpowers/specs/2026-12-08-split-settle-and-connector-design.md`, section B. Naming decided while planning:
the extra people are `with_people` everywhere (column, KATY field, connector argument), with `person` still the first
person. `tag_entries` doesn't take extra people, because `update_entries` covers that.

## Global Constraints

- Two repos under `C:\Users\Jan Dyze\OneDrive\Desktop\Quoder\`: `Manna` (app, docs) and `MigraineTracker` (database,
  Edge Functions).
- `MigraineTracker` has unrelated work already staged (`app/src/components/Boat.tsx`, `app/src/index.css`,
  `app/src/pages/DiaryPage.tsx`). Commit there only with explicit paths (`git commit -m "…" -- <paths>`). Never use a
  bare `git commit`, `git add -A` or `--amend`.
- In `Manna`, `app/supabase/` is untracked and isn't ours. Never add it.
- Commit messages: `Manna MCP: …` for connector-only commits, `Manna: …` for other MigraineTracker commits, a plain
  sentence in Manna. Each ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- App tests: `cd Manna/app && npm test`; type check `npx tsc -b`. Connector tests: `cd Manna/app && npm run test:mcp`.
- Old rows must keep working: `with_people` defaults to `{}`, an item without `amount` is new, and nothing about
  existing entries changes.
- Words shown to the person and to Claude are plain: "an item without a price", "people it was with or for".
- Don't deploy anything (Task 8 asks first).

---

### Task 1: Database migration

**Files:**
- Create: `MigraineTracker/supabase/migrations/20261208000000_manna_people_items_loans.sql`

**Interfaces:**
- Produces:
  - column `manna.transactions.with_people uuid[] not null default '{}'`;
  - the same-owner trigger also checks every id in `with_people`;
  - deleting a person removes them from every `with_people`;
  - an expense category named exactly `Loan payments` (icon `coins`) for every existing user, and for new users
    through `manna.ensure_defaults()`.

- [ ] **Step 1: Write the migration**

Create the file with exactly this content:

```sql
-- Manna: an entry can name more than one person ("dinner with Mike and MJ"), a broken-down item can be without a
-- price or carry a quantity ("Utensils", "Coke x2"), and everyone gets a "Loan payments" spending category for
-- installments.

-- People besides person_id. person_id stays the first person, so everything that reads it keeps working.
alter table manna.transactions add column with_people uuid[] not null default '{}';
comment on column manna.transactions.with_people is
  'People besides person_id the money was spent with or for ("dinner with Mike and MJ": person_id Mike, with_people {MJ}).';
create index transactions_with_people_idx on manna.transactions using gin (with_people) where with_people <> '{}';

comment on column manna.transactions.items is
  'Breakdown of the total: [{"name": text, "amount": number|null, "qty": integer|null, "category_id": uuid|null, "picture": text|null}]. '
  'Priced items add up to at most the amount; whatever is left counts under the entry''s own category. An item without '
  'an amount only says what was bought.';

-- The same-owner check now covers every person in with_people too.
create or replace function manna.check_same_owner() returns trigger
language plpgsql set search_path = '' as $$
declare
  ref record;
begin
  for ref in
    select * from (values
      ('accounts', case when tg_table_name in ('transactions', 'recurring') then to_jsonb(new) ->> 'account_id' end),
      ('accounts', case when tg_table_name in ('transactions', 'recurring') then to_jsonb(new) ->> 'to_account_id' end),
      ('categories', case when tg_table_name in ('transactions', 'recurring', 'budgets') then to_jsonb(new) ->> 'category_id' end),
      ('debts', case when tg_table_name = 'transactions' then to_jsonb(new) ->> 'debt_id' end),
      ('recurring', case when tg_table_name = 'transactions' then to_jsonb(new) ->> 'recurring_id' end),
      ('people', case when tg_table_name in ('debts', 'transactions') then to_jsonb(new) ->> 'person_id' end),
      ('places', case when tg_table_name = 'transactions' then to_jsonb(new) ->> 'place_id' end),
      ('goals', case when tg_table_name = 'goal_entries' then to_jsonb(new) ->> 'goal_id' end),
      ('gallery', case when tg_table_name in ('places', 'people', 'transactions') and (to_jsonb(new) ->> 'picture') like 'gallery:%'
                       then substr(to_jsonb(new) ->> 'picture', 9) end)
    ) as r (tbl, id)
    where r.id is not null
    union all
    select 'categories', item ->> 'category_id'
    from jsonb_array_elements(case when tg_table_name = 'transactions' and jsonb_typeof(to_jsonb(new) -> 'items') = 'array'
                                   then to_jsonb(new) -> 'items' else '[]'::jsonb end) as item
    where item ->> 'category_id' is not null
    union all
    select 'gallery', substr(item ->> 'picture', 9)
    from jsonb_array_elements(case when tg_table_name = 'transactions' and jsonb_typeof(to_jsonb(new) -> 'items') = 'array'
                                   then to_jsonb(new) -> 'items' else '[]'::jsonb end) as item
    where (item ->> 'picture') like 'gallery:%'
    union all
    select 'people', who
    from jsonb_array_elements_text(case when tg_table_name = 'transactions' and jsonb_typeof(to_jsonb(new) -> 'with_people') = 'array'
                                        then to_jsonb(new) -> 'with_people' else '[]'::jsonb end) as who
  loop
    if not exists (
      select 1 from (
        select id, user_id from manna.accounts where ref.tbl = 'accounts'
        union all select id, user_id from manna.categories where ref.tbl = 'categories'
        union all select id, user_id from manna.debts where ref.tbl = 'debts'
        union all select id, user_id from manna.recurring where ref.tbl = 'recurring'
        union all select id, user_id from manna.people where ref.tbl = 'people'
        union all select id, user_id from manna.places where ref.tbl = 'places'
        union all select id, user_id from manna.goals where ref.tbl = 'goals'
        union all select id, user_id from manna.gallery where ref.tbl = 'gallery'
      ) o
      where o.id = ref.id::uuid and o.user_id = new.user_id
    ) then
      raise exception 'manna: % % does not belong to this user', ref.tbl, ref.id using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

-- Deleting a person takes them off every entry they were with (person_id already clears itself: on delete set null).
create or replace function manna.forget_person() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  update manna.transactions set with_people = array_remove(with_people, old.id)
  where user_id = old.user_id and old.id = any (with_people);
  return old;
end;
$$;

create trigger people_forget before delete on manna.people
  for each row execute function manna.forget_person();

-- "Loan payments": installments on a motorbike, a gadget, a bank loan. Added for everyone who doesn't have it yet,
-- after their other spending categories.
insert into manna.categories (user_id, kind, name, icon, sort)
select s.user_id, 'expense', 'Loan payments', 'coins',
       coalesce((select max(c.sort) + 1 from manna.categories c where c.user_id = s.user_id and c.kind = 'expense'), 0)
from manna.settings s
where not exists (
  select 1 from manna.categories c where c.user_id = s.user_id and c.kind = 'expense' and lower(trim(c.name)) = 'loan payments'
);

-- New users get it from the start.
create or replace function manna.ensure_defaults() returns void
language plpgsql security invoker set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then
    raise exception 'manna: not signed in' using errcode = '42501';
  end if;
  if exists (select 1 from manna.settings where user_id = me) then
    return;
  end if;

  insert into manna.settings (user_id) values (me);

  insert into manna.accounts (user_id, name, kind, sort) values
    (me, 'Wallet', 'cash', 0),
    (me, 'GCash', 'ewallet', 1);

  insert into manna.categories (user_id, kind, name, icon, sort) values
    (me, 'expense', 'Food', 'food', 0),
    (me, 'expense', 'Transport', 'transport', 1),
    (me, 'expense', 'Bills', 'bolt', 2),
    (me, 'expense', 'Rent', 'home', 3),
    (me, 'expense', 'Groceries', 'basket', 4),
    (me, 'expense', 'Health', 'heart', 5),
    (me, 'expense', 'Family', 'people', 6),
    (me, 'expense', 'Shopping', 'bag', 7),
    (me, 'expense', 'Fun', 'spark', 8),
    (me, 'expense', 'Subscriptions', 'repeat', 9),
    (me, 'expense', 'Loan payments', 'coins', 10),
    (me, 'expense', 'Other', 'dot', 11),
    (me, 'income', 'Salary', 'briefcase', 0),
    (me, 'income', 'Side work', 'tool', 1),
    (me, 'income', 'Gift', 'gift', 2),
    (me, 'income', 'Other', 'dot', 3),
    (me, 'giving', 'Tithe', 'wheat', 0),
    (me, 'giving', 'Offering', 'hands', 1),
    (me, 'giving', 'Missions', 'globe', 2),
    (me, 'giving', 'Helping others', 'heart', 3);
end;
$$;
```

- [ ] **Step 2: Check `coins` is an icon the app draws**

Run: `grep -c '"coins"' "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app/src/components/icons-more.ts"`
Expected: `1` or more. If it's 0, replace both `'coins'` in the migration with `'bank'`.

- [ ] **Step 3: Apply it to the local database if it's running**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker" && npx supabase status`
- If it says the local stack is running, run `npx supabase migration up --local` and expect it to finish without
  errors.
- If it isn't running (Docker off), don't start it. Write "local database not running; migration not applied" in the
  report. The final review reads the SQL instead.

- [ ] **Step 4: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker"
git add supabase/migrations/20261208000000_manna_people_items_loans.sql
git commit -m "Manna: entries can name more than one person, items can be without a price, and a Loan payments category

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- supabase/migrations/20261208000000_manna_people_items_loans.sql
```

---

### Task 2: App: items without a price (logic)

**Files:**
- Modify: `Manna/app/src/lib/types.ts:43` (`TxItem`)
- Modify: `Manna/app/src/lib/money.ts:106-117` (`categoryShares`)
- Modify: `Manna/app/src/lib/parties.ts` (`topItems`, `ItemDraft`, `newItem`, `toDrafts`, `cleanItems`, `itemsSum`; new `itemLabel`, `parseQty`)
- Modify: `Manna/app/src/lib/record.ts:129` (items check in `checkReady`)
- Modify: `Manna/app/src/lib/katy.ts` (`normalize` items filter, ~line 139)
- Modify: `Manna/app/src/lib/store.tsx:34` (`clean`)
- Test: `Manna/app/src/lib/parties.test.ts`, `Manna/app/src/lib/money.test.ts`, `Manna/app/src/lib/record.test.ts`

**Interfaces:**
- Produces:
  - `TxItem = { name: string; amount: number | null; qty?: number | null; category_id: string | null; picture?: string | null }`;
  - `ItemDraft` gains `qty: string`;
  - `itemLabel(i: TxItem): string` ("Coke ×2");
  - `parseQty(s: string): number | null` (whole number 1–999);
  - `itemsSum` counts priced items only.

- [ ] **Step 1: Write the failing tests**

Append to `Manna/app/src/lib/parties.test.ts`, and add `itemLabel, itemsSum, parseQty` to its import from `./parties`:

```ts
describe('items without a price', () => {
  it('keeps a named line with no amount, with its quantity', () => {
    const drafts = [
      { key: 'a', name: 'Utensils', amount: '', qty: '', category_id: null },
      { key: 'b', name: 'Coke', amount: '', qty: '2', category_id: null },
      { key: 'c', name: 'Rice', amount: '50', qty: '', category_id: null },
      { key: 'd', name: '', amount: '', qty: '', category_id: null },
    ]
    expect(cleanItems(drafts)).toEqual([
      { name: 'Utensils', amount: null, category_id: null },
      { name: 'Coke', amount: null, qty: 2, category_id: null },
      { name: 'Rice', amount: 50, category_id: null },
    ])
  })
  it('round-trips through drafts', () => {
    const drafts = toDrafts([{ name: 'Coke', amount: null, qty: 2, category_id: null }])
    expect(drafts[0]).toMatchObject({ name: 'Coke', amount: '', qty: '2' })
  })
  it('sums only priced items', () => {
    expect(itemsSum([{ name: 'Utensils', amount: null, category_id: null }, { name: 'Rice', amount: 50, category_id: null }])).toBe(50)
  })
  it('labels a quantity', () => {
    expect(itemLabel({ name: 'Coke', amount: null, qty: 2, category_id: null })).toBe('Coke ×2')
    expect(itemLabel({ name: 'Rice', amount: 50, qty: 1, category_id: null })).toBe('Rice')
  })
  it('reads a quantity', () => {
    expect(parseQty('3')).toBe(3)
    expect(parseQty('')).toBeNull()
    expect(parseQty('0')).toBeNull()
    expect(parseQty('abc')).toBeNull()
  })
  it('top items count an unpriced line without adding to the total', () => {
    const top = topItems([tx('2026-11-02', [{ name: 'Coke', amount: null, qty: 2, category_id: null }, { name: 'Coke', amount: 30, category_id: null }])])
    expect(top).toEqual([{ name: 'Coke', total: 30, count: 2, picture: null }])
  })
})
```

Append to `Manna/app/src/lib/money.test.ts`. If `categoryShares` isn't imported there yet, add it to the import from `./money`:

```ts
describe('category shares with items without a price', () => {
  it('counts only priced items; the rest stays with the entry', () => {
    const shares = categoryShares({ amount: 300, category_id: 'food', items: [
      { name: 'Utensils', amount: null, category_id: 'home' },
      { name: 'Coke', amount: 100, category_id: 'drinks' },
    ] })
    expect(Object.fromEntries(shares)).toEqual({ drinks: 100, food: 200 })
  })
})
```

Append inside `describe('checkReady', …)` in `Manna/app/src/lib/record.test.ts`:

```ts
  it('items without a price don’t count toward the total', () => {
    const r = checkReady(ready({ amount: 100, items: [{ name: 'Utensils', amount: null, category_id: null }, { name: 'Coke', amount: 100, category_id: null }] }), baseData(), ON)
    expect(r.status).toBe('ready')
  })
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npx vitest run src/lib/parties.test.ts src/lib/money.test.ts src/lib/record.test.ts`
Expected: FAIL. `itemLabel` and `parseQty` aren't exported, `cleanItems` drops the unpriced lines, and the shares
include a `home` share of 0.

- [ ] **Step 3: Implement**

`types.ts` line 43:

```ts
/** One line of a broken-down total. amount null = no price (it only says what was bought); priced items add up to at most the entry's amount. */
export type TxItem = { name: string; amount: number | null; qty?: number | null; category_id: string | null; picture?: string | null }
```

`money.ts`, the loop in `categoryShares`:

```ts
  for (const i of t.items ?? []) {
    // an item without a price only says what was bought
    if (i.amount == null) continue
    const cat = i.category_id ?? t.category_id
    itemized += i.amount
    if (cat) out.set(cat, (out.get(cat) ?? 0) + i.amount)
  }
```

`parties.ts`:
- In `topItems`, replace `s.total = Math.round((s.total + i.amount) * 100) / 100` with
  `s.total = Math.round((s.total + (i.amount ?? 0)) * 100) / 100`.
- Replace everything from `/** A breakdown line as it's typed. */` to the end of the file with:

```ts
/** A breakdown line as it's typed. */
export type ItemDraft = { key: string; name: string; amount: string; qty: string; category_id: string | null; picture?: string | null }

export const newItem = (category_id: string | null): ItemDraft => ({ key: crypto.randomUUID(), name: '', amount: '', qty: '', category_id })

export const toDrafts = (items: TxItem[] | null | undefined): ItemDraft[] =>
  (items ?? []).map((i) => ({
    key: crypto.randomUUID(),
    name: i.name,
    amount: i.amount == null ? '' : String(i.amount),
    qty: i.qty ? String(i.qty) : '',
    category_id: i.category_id,
    ...(i.picture && { picture: i.picture }),
  }))

/** A quantity as typed: a whole number from 1 to 999, else none. */
export function parseQty(s: string): number | null {
  const n = Number(s.trim())
  return s.trim() && Number.isInteger(n) && n >= 1 && n <= 999 ? n : null
}

/**
 * The lines worth keeping: ones with a name or an amount. A line with an amount but no name is just "Item"; a line
 * with a name but no amount is kept without a price. A picked picture rides along.
 */
export function cleanItems(drafts: ItemDraft[]): TxItem[] {
  const out: TxItem[] = []
  for (const d of drafts) {
    const name = d.name.trim().slice(0, 80)
    const price = parseAmount(d.amount)
    const amount = price && price > 0 ? price : null
    if (!name && amount == null) continue
    const qty = parseQty(d.qty)
    out.push({ name: name || 'Item', amount, ...(qty && { qty }), category_id: d.category_id, ...(d.picture && { picture: d.picture }) })
  }
  return out
}

/** What the priced items add up to (items without a price add nothing). */
export const itemsSum = (items: TxItem[]) => Math.round(items.reduce((s, i) => s + (i.amount ?? 0), 0) * 100) / 100

/** An item as shown: its name, and its quantity when more than one. */
export const itemLabel = (i: TxItem) => (i.qty && i.qty > 1 ? `${i.name} ×${i.qty}` : i.name)
```

`record.ts`, in `checkReady`, replace
`const itemized = round2((out.items ?? []).reduce((s, i) => s + i.amount, 0))` with
`const itemized = round2((out.items ?? []).reduce((s, i) => s + (i.amount ?? 0), 0))`.

`katy.ts`, in `normalize`, replace the `items:` line with:

```ts
      items: Array.isArray(e.items)
        ? (e.items as TxItem[])
            .filter((x) => x && typeof x.name === 'string' && x.name.trim() && (x.amount == null || (typeof x.amount === 'number' && x.amount > 0)))
            .map((x) => keepPicture({ ...x, amount: x.amount ?? null, ...(Number.isInteger(x.qty) && (x.qty as number) >= 1 ? { qty: x.qty } : { qty: undefined }) }))
        : undefined,
```

`store.tsx` line 34:

```ts
  if (Array.isArray(r.items)) r.items = (r.items as { amount: unknown }[]).map((i) => ({ ...i, amount: i.amount == null ? null : Number(i.amount) }))
```

- [ ] **Step 4: Run the tests and the type check**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npm test && npx tsc -b`
Expected: tests pass. `tsc` may report places that use `i.amount` as a number. Fix each one by counting a missing
price as nothing (`i.amount ?? 0`) in sums, or by showing nothing where a price is printed. The exceptions are
`Party.tsx` and `EntrySheet.tsx`, which Task 3 rewrites; there, use `?? 0` for now. List every place you touched in the
report.

- [ ] **Step 5: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna"
git add app/src/lib/types.ts app/src/lib/money.ts app/src/lib/parties.ts app/src/lib/record.ts app/src/lib/katy.ts app/src/lib/store.tsx app/src/lib/parties.test.ts app/src/lib/money.test.ts app/src/lib/record.test.ts
# plus any file tsc made you touch, by name
git commit -m "Items can be without a price, or carry a quantity

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: App: items without a price (screens)

**Files:**
- Modify: `Manna/app/src/components/Party.tsx` (`ItemsEditor`, ~lines 115-192)
- Modify: `Manna/app/src/components/EntrySheet.tsx` (lines 83-84 and the breakdown list ~200-225)
- Modify: `Manna/app/src/index.css` (after `.item-amt` ~line 1534)

**Interfaces:**
- Consumes: `itemLabel`, `itemsSum`, `ItemDraft.qty` (Task 2).

- [ ] **Step 1: The editor takes a quantity, and the price is optional**

In `ItemsEditor` (`Party.tsx`):
- Change the amount input's `placeholder="0"` to `placeholder="No price"`.
- In `item-line-bottom`, add a quantity input before the `<select>`:

```tsx
                <input className="input item-qty" aria-label={`Item ${n + 1} quantity`} inputMode="numeric" placeholder="×1" value={it.qty} onChange={(e) => set(it.key, { qty: e.target.value.replace(/[^\d]/g, '').slice(0, 3) })} />
```

`index.css`, after the `.item-amt` rule:

```css
.item-qty { width: 4.5rem; flex: none; text-align: center; }
```

- [ ] **Step 2: The entry sheet shows quantities and leaves the price blank**

`EntrySheet.tsx`:
- Add `itemLabel` and `itemsSum` to the imports: `import { itemLabel, itemsSum } from '../lib/parties'`.
- Replace line 84 (`const itemized = …`) with `const itemized = itemsSum(items)`.
- In the breakdown list, replace `{i.name}` with `{itemLabel(i)}`, and replace
  `<span className="num">{peso(i.amount)}</span>` with `<span className="num">{i.amount != null ? peso(i.amount) : ''}</span>`.

- [ ] **Step 3: Check it builds and looks right**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npx tsc -b && npm test`
Expected: clean, all tests pass.

Then use the `run` skill to start the app and check two things, with screenshots in the report:
- In Add → Spending → "Break it down", an item with a name and quantity but no price saves.
- That entry's sheet shows "Coke ×2" with no amount.

If the app can't be launched in this environment, say so in the report.

- [ ] **Step 4: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna"
git add app/src/components/Party.tsx app/src/components/EntrySheet.tsx app/src/index.css
git commit -m "Breakdowns: a quantity on each item, and items without a price show none

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: App: more than one person (logic)

**Files:**
- Modify: `Manna/app/src/lib/types.ts` (`Tx`: add `with_people`)
- Modify: `Manna/app/src/lib/parties.ts` (new `entryPeople`, `partyIds`; `partyStats`, `byUse` use them)
- Modify: `Manna/app/src/lib/katy.ts` (`KatyEntry.with_people`; `normalize`)
- Modify: `Manna/app/src/lib/record.ts` (`RecordOptions.others`, `UndoRecord.createdPeople`, `save`, `undoRecord`)
- Test: `Manna/app/src/lib/parties.test.ts`, `Manna/app/src/lib/record.test.ts`

**Interfaces:**
- Produces:
  - `Tx.with_people?: string[] | null`;
  - `entryPeople(t: Pick<Tx, 'person_id' | 'with_people'>): string[]`: the person first, no repeats;
  - `partyIds(t: Tx, k: PartyKind): string[]`;
  - `partyStats` divides each entry's amount evenly between its people;
  - `KatyEntry.with_people?: string[]` (names);
  - `RecordOptions.others?: PartyDraft[]`;
  - `UndoRecord.createdPeople?: { id: string }[]`.

- [ ] **Step 1: Write the failing tests**

Append to `parties.test.ts`, and add `entryPeople, partyStats` to the import:

```ts
describe('more than one person', () => {
  const dinner = { kind: 'expense', amount: 1500, occurred_on: '2026-11-15', person_id: 'p-mike', with_people: ['p-mj', 'p-mike'] } as Tx
  it('lists the people once, the first person first', () => {
    expect(entryPeople(dinner)).toEqual(['p-mike', 'p-mj'])
    expect(entryPeople({ person_id: null, with_people: null })).toEqual([])
  })
  it('divides the amount evenly between them in the stats', () => {
    const stats = partyStats([dinner], 'person')
    expect(stats.map((s) => [s.id, s.total, s.count])).toEqual([['p-mike', 750, 1], ['p-mj', 750, 1]])
  })
})
```

Append to `record.test.ts`, after the loan test:

```ts
  it('saves more than one person, and undo removes the new ones', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ amount: 1500, person: 'Mike', with_people: ['MJ', 'Mike'] }))
    const t = s.current().transactions[0]
    const id = (name: string) => s.current().people.find((p) => p.name === name)!.id
    expect(t.person_id).toBe(id('Mike'))
    expect(t.with_people).toEqual([id('MJ')])
    await undoRecord(s, rec)
    expect(s.current().people).toHaveLength(0)
  })
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npx vitest run src/lib/parties.test.ts src/lib/record.test.ts`
Expected: FAIL. `entryPeople` isn't exported, and `with_people` isn't saved.

- [ ] **Step 3: Implement**

`types.ts`, in `Tx` after `person_id`:

```ts
  /** people besides person_id it was spent with or for ("dinner with Mike and MJ") */
  with_people?: string[] | null
```

`parties.ts`, right after `partyKey`:

```ts
/** Everyone an entry names: its person first, then the people it was with or for, each once. */
export function entryPeople(t: Pick<Tx, 'person_id' | 'with_people'>): string[] {
  return [...new Set([t.person_id, ...(t.with_people ?? [])].filter((x): x is string => !!x))]
}

/** Who or where an entry names, for a kind: its place, or its people. */
export const partyIds = (t: Tx, k: PartyKind): string[] => (k === 'place' ? (t.place_id ? [t.place_id] : []) : entryPeople(t))
```

Replace `partyStats` and `byUse` with:

```ts
/** For each person or place: how much, how many times, and when last. An entry with several people is divided evenly. */
export function partyStats(txs: Tx[], k: PartyKind, test: (t: Tx) => boolean = isOut): PartyStat[] {
  const by = new Map<string, PartyStat>()
  for (const t of txs) {
    if (!test(t)) continue
    const ids = partyIds(t, k)
    for (const id of ids) {
      const s = by.get(id) ?? { id, total: 0, count: 0, last: t.occurred_on }
      s.total = Math.round((s.total + t.amount / ids.length) * 100) / 100
      s.count++
      if (t.occurred_on > s.last) s.last = t.occurred_on
      by.set(id, s)
    }
  }
  return [...by.values()].sort((a, b) => b.total - a.total || b.count - a.count)
}

/** People and places in the order they're most used (any kind of entry), then by name: for suggestions. */
export function byUse(list: (Person | Place)[], txs: Tx[], k: PartyKind) {
  const n = new Map<string, number>()
  for (const t of txs) for (const id of partyIds(t, k)) n.set(id, (n.get(id) ?? 0) + 1)
  return [...list].sort((a, b) => (n.get(b.id) ?? 0) - (n.get(a.id) ?? 0) || a.name.localeCompare(b.name))
}
```

If `partyKey` is no longer used anywhere after this (`grep -rn partyKey app/src`), leave it; other files may import it.

`katy.ts`:
- In `KatyEntry`, after `person?: string`, add:
  ```ts
  /** other people it was spent with or for, besides person */
  with_people?: string[]
  ```
- In `normalize`, after the `items:` property, add:
  ```ts
      with_people: Array.isArray(e.with_people)
        ? [...new Set((e.with_people as unknown[]).filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 60)))].slice(0, 10)
        : undefined,
  ```

`record.ts`:
- `RecordOptions`, after `person?: PartyDraft`:
  ```ts
  /** the Add form's other people it was with or for */
  others?: PartyDraft[]
  ```
- `UndoRecord`, after `createdPerson?: { id: string }`:
  ```ts
  /** other people this save added (with_people) */
  createdPeople?: { id: string }[]
  ```
- Add `entryPeople` to the import from `./parties`.
- In `save`, right after the three lines that handle `person` (`const person = …`, `if (person.created …`, `if (person.galleryId …`), add:

```ts
  // the other people it was with or for: each one added if new, never the first person twice
  const othersDrafts = transfer ? [] : (opts.others ?? (e.with_people ?? []).map((name) => ({ id: null, name, photo: partyPhoto('person', name) })))
  const others: string[] = []
  for (const d of othersDrafts) {
    const o = await ensureParty(store, 'person', d)
    if (o.galleryId) rec.createdGallery.push(o.galleryId)
    if (!o.id || o.id === person.id || others.includes(o.id)) continue
    others.push(o.id)
    if (o.created) (rec.createdPeople ??= []).push({ id: o.id })
  }
```

  and in the `store.insert('transactions', { … })` object, after `...(person.id && { person_id: person.id }),` add
  `...(others.length && { with_people: others }),`.
- In `undoRecord`, replace the block that removes `rec.createdPerson`:

```ts
  const p = rec.createdPerson
  if (p && !usedBy('person_id', p.id) && !store.current().debts.some((d) => d.id !== rec.debtId && d.person_id === p.id)) {
    await store.remove('people', p.id)
  }
```

  with:

```ts
  const personUsed = (id: string) =>
    store.current().transactions.some((t) => !gone.has(t.id) && entryPeople(t).includes(id)) || store.current().debts.some((d) => d.id !== rec.debtId && d.person_id === id)
  for (const p of [rec.createdPerson, ...(rec.createdPeople ?? [])]) {
    if (p && !personUsed(p.id)) await store.remove('people', p.id)
  }
```

  Keep the `usedBy` helper if the place check still uses it.

- [ ] **Step 4: Run the tests and the type check**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npm test && npx tsc -b`
Expected: all pass, no type errors.

- [ ] **Step 5: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna"
git add app/src/lib/types.ts app/src/lib/parties.ts app/src/lib/katy.ts app/src/lib/record.ts app/src/lib/parties.test.ts app/src/lib/record.test.ts
git commit -m "An entry can name more than one person; Insights divides it between them

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: App: more than one person (screens)

**Files:**
- Modify: `Manna/app/src/pages/AddPage.tsx` (state ~line 77, save ~lines 218-257, fields ~lines 345-455)
- Modify: `Manna/app/src/components/EntrySheet.tsx` (`who`, ~line 82, and its `<div>` ~lines 154-161)
- Modify: `Manna/app/src/pages/InsightsView.tsx` (`PartySheet`, ~lines 188-197)
- Modify: `Manna/app/src/components/capture/SavedCard.tsx` (`who`, ~line 44)

**Interfaces:**
- Consumes: `entryPeople`, `partyIds` (Task 4), `RecordOptions.others`, `Tx.with_people`, `KatyEntry.with_people`.

- [ ] **Step 1: Add form, "Someone else too"**

`AddPage.tsx`:
- Add `type Person` to the `../lib/types` import.
- After the `person` state, add:

```tsx
  // the other people it was with or for ("dinner with Mike and MJ"); the first one is `person`
  const [others, setOthers] = useState<PartyDraft[]>(() =>
    (editing?.with_people ?? [])
      .map((id) => data.people.find((x) => x.id === id))
      .filter((p): p is Person => !!p)
      .map((p) => ({ id: p.id, name: p.name, photo: null })),
  )
```

- Right after the `personField` constant, add:

```tsx
  const othersFields = (
    <>
      {others.map((o, i) => (
        <PartyField
          key={i}
          kind="person"
          id={`person-${i + 2}`}
          label="And"
          placeholder="Name"
          value={o}
          onChange={(d) => setOthers(others.map((x, j) => (j === i ? d : x)))}
          options={personOptions}
        />
      ))}
      {kind !== 'income' && person.name.trim() && others.length < 9 && (
        <button type="button" className="btn soft sm" onClick={() => setOthers([...others, emptyParty])}>
          <Glyph name="plus" size={16} /> Someone else too
        </button>
      )}
    </>
  )
```

- In the `step === 'what'` section, put `{othersFields}` right after each of the two `{personField}`.
- In `submit`, in the editing branch inside `if (hasParties) { … }`, after the `row.person_id` line, add:

```tsx
          const otherIds: string[] = []
          for (const o of others) {
            const id = await resolveParty(store, 'person', o)
            if (id && id !== personId && !otherIds.includes(id)) otherIds.push(id)
          }
          if (otherIds.length || editing.with_people?.length) row.with_people = otherIds
```

  and in the `else if (kind === 'transfer')` branch add `if (editing.with_people?.length) row.with_people = []`.
- In the `recordEntry(…)` options object, change
  `{ place: hasParties ? place : undefined, person: hasParties ? person : undefined, affectsBalance: … }` to
  `{ place: hasParties ? place : undefined, person: hasParties ? person : undefined, others: hasParties ? others : undefined, affectsBalance: … }`.

- [ ] **Step 2: Entry sheet shows everyone**

`EntrySheet.tsx`:
- Add `import { entryPeople } from '../lib/parties'`. If Task 3 already added an import from `../lib/parties`, add
  `entryPeople` to that one instead.
- Replace `const who = t.person_id ? look.person.get(t.person_id) : undefined` with:

```tsx
  const people = entryPeople(t).map((id) => look.person.get(id)).filter((p): p is NonNullable<typeof p> => !!p)
```

- Replace the `{who && ( … )}` block with:

```tsx
              {people.length > 0 && (
                <div>
                  <dt>{t.kind === 'income' ? 'Sent by' : t.kind === 'giving' ? 'Given to' : people.length > 1 ? 'With' : 'For'}</dt>
                  <dd>
                    {people.map((p, i) => (
                      <span key={p.id}>
                        {i > 0 && ', '}
                        <PartyAvatar kind="person" name={p.name} picture={p.picture} path={p.photo_path} size={22} /> {p.name}
                      </span>
                    ))}
                  </dd>
                </div>
              )}
```

  If `who` is used anywhere else in the file, replace that use with `people[0]`.

- [ ] **Step 3: A person's sheet in Insights counts entries they were with**

`InsightsView.tsx`, in `PartySheet`:
- Add `partyIds` to the import from `../lib/parties`.
- Replace
  `const mine = data.transactions.filter((t) => t[key] === id && inAccount(accountId)(t)).sort(…)` with
  `const mine = data.transactions.filter((t) => partyIds(t, kind).includes(id) && inAccount(accountId)(t)).sort((a, b) => (a.occurred_on < b.occurred_on ? 1 : -1))`.
- Replace `const outSum = outs.reduce((s, t) => s + t.amount, 0)` with
  `const outSum = outs.reduce((s, t) => s + t.amount / partyIds(t, kind).length, 0)`, and do the same for `inSum`.
- If `key` is no longer used, remove that line.

- [ ] **Step 4: KATY's card names everyone**

`SavedCard.tsx`, replace the `const who = e.person ? … : undefined` line with:

```tsx
    const everyone = [e.person, ...(e.with_people ?? [])].filter((x): x is string => !!x?.trim())
    const names = everyone.length > 1 ? `${everyone.slice(0, -1).join(', ')} and ${everyone.at(-1)}` : everyone[0]
    const who = names ? `${e.kind === 'income' ? 'from' : e.kind === 'giving' ? 'to' : e.kind === 'lend' ? 'to' : e.kind === 'borrow' ? 'from' : everyone.length > 1 ? 'with' : 'for'} ${names}` : undefined
```

- [ ] **Step 5: Check it builds, and look at it**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npx tsc -b && npm test`
Expected: clean, all tests pass.

Then use the `run` skill to check these, with screenshots in the report:
- Add → Spending: type a person, tap "Someone else too", add a second person, save.
- The entry's sheet shows both names.
- Activity → Insights lists both people with half the amount each.

If the app can't be launched here, say so.

- [ ] **Step 6: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna"
git add app/src/pages/AddPage.tsx app/src/components/EntrySheet.tsx app/src/pages/InsightsView.tsx app/src/components/capture/SavedCard.tsx
git commit -m "Add form, entry sheet and Insights: more than one person on an entry

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Connector: items without a price, more than one person, Loan payments

**Files:**
- Modify: `MigraineTracker/supabase/functions/manna-mcp/money.ts` (`TxItem`, `Tx`, `clean`, `categoryShares`)
- Modify: `MigraineTracker/supabase/functions/manna-mcp/tools.ts` (`ITEMS_ARG`, `itemsArg`, `itemsFit`, `entryView`, `compactView`, `list_entries` person filter and search, `ENTRY_FIELDS`, `PartyRefs`, `entryPatch`, `resolveParties` and its callers, `addEntry`)
- Modify: `MigraineTracker/supabase/functions/manna-mcp/manage.ts` (`addBill` default category; `deletePerson` count)
- Modify: `MigraineTracker/supabase/functions/manna-mcp/mcp.ts` (version `0.5.0`, instructions)
- Test: `MigraineTracker/supabase/functions/manna-mcp/entries.test.ts`, `bills.test.ts`, `mcp.test.ts`

**Interfaces:**
- Consumes: the test helpers `fakeDb`, `baseData`, `tx`, `CAT`, `ACC`, `BILL`.
- Produces:
  - tool argument `with_people` (a list of names or ids) on `add_entry`, `update_entry` and `update_entries`;
  - the output field `with_people: [names]` in entry views;
  - items whose `amount` is optional and that take a `qty`.

- [ ] **Step 1: Write the failing tests**

Append to `entries.test.ts`:

```ts
describe('more than one person', () => {
  it('add_entry saves the other people, adding new names once', async () => {
    const { call, data } = fakeDb()
    const r = await call('add_entry', { kind: 'expense', amount: 1500, account: 'Wallet', category: 'Food', person: 'Mike', with_people: ['MJ', 'mike'] })
    const id = (name: string) => data.people.find((p) => p.name === name)!.id
    expect(data.transactions[0]).toMatchObject({ person_id: id('Mike'), with_people: [id('MJ')] })
    expect(r.recorded.with_people).toEqual(['MJ'])
    expect(r.added).toEqual(['person "Mike"', 'person "MJ"'])
  })
  it('update_entries sets and clears them, and list_entries finds the entry by any of its people', async () => {
    const d = baseData()
    d.transactions.push(tx({ id: 't1', amount: 1500 }))
    const { call, data } = fakeDb(d)
    await call('update_entries', { changes: [{ id: 't1', person: 'Mike', with_people: ['MJ'] }] })
    expect(data.transactions[0].with_people).toHaveLength(1)
    const found = await call('list_entries', { person: 'MJ', compact: true })
    expect(found.entries).toEqual([expect.objectContaining({ id: 't1', person: 'Mike', with_people: ['MJ'] })])
    await call('update_entry', { id: 't1', with_people: [] })
    expect(data.transactions[0].with_people).toEqual([])
  })
})

describe('items without a price', () => {
  it('saves a named item with no amount, with its quantity, and only priced items count', async () => {
    const { call, data } = fakeDb()
    const r = await call('add_entry', { kind: 'expense', amount: 100, account: 'Wallet', category: 'Food', items: [{ name: 'Utensils' }, { name: 'Coke', qty: 2, amount: 100 }] })
    expect(data.transactions[0].items).toEqual([{ name: 'Utensils', amount: null, category_id: null }, { name: 'Coke', amount: 100, qty: 2, category_id: null }])
    expect(r.recorded.items).toEqual([{ name: 'Utensils' }, { name: 'Coke', amount: 100, qty: 2 }])
    const report = await call('spending_report')
    expect(report.spent).toBe(100)
  })
  it('still refuses priced items that add up to more than the amount', async () => {
    const { call } = fakeDb()
    await expect(call('add_entry', { kind: 'expense', amount: 50, account: 'Wallet', items: [{ name: 'Utensils' }, { name: 'Coke', amount: 60 }] })).rejects.toThrow(/add up to 60/)
  })
})
```

Append to `bills.test.ts`:

```ts
describe('Loan payments', () => {
  it('a new bill that ends goes under Loan payments when no category is given', async () => {
    const d = baseData()
    d.categories.push({ id: 'cat-loans', name: 'Loan payments', kind: 'expense', icon: 'coins', sort: 3, archived: false })
    const { call, data } = fakeDb(d)
    await call('add_bill', { title: 'Burgman', amount: 9000, next_due: '2026-12-15', payments_left: 3 })
    expect(data.recurring.at(-1)!.category_id).toBe('cat-loans')
  })
})
```

In `mcp.test.ts`, change `'reports 0.4.0'` and `toBe('0.4.0')` to `'reports 0.5.0'` and `toBe('0.5.0')`, and add
`expect(INSTRUCTIONS).toContain('with_people')` to the second test.

- [ ] **Step 2: Run them to see them fail**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npm run test:mcp`
Expected: the new tests FAIL (unknown argument handling, items required to have amounts, version).

- [ ] **Step 3: Implement in `money.ts`**

- `TxItem`:
  ```ts
  /** One line of a broken-down total. amount null = no price (it only says what was bought); priced items add up to at most the entry's amount. */
  export type TxItem = { name: string; amount: number | null; qty?: number | null; category_id: string | null; picture?: string | null }
  ```
- In `Tx`, after `person_id?: string | null; place_id?: string | null`, add:
  ```ts
  /** people besides person_id it was spent with or for (migration 20261208000000) */
  with_people?: string[] | null
  ```
- In `clean`, replace the `items` line with:
  ```ts
  if (Array.isArray(r.items)) r.items = (r.items as { amount: unknown }[]).map((i) => ({ ...i, amount: i.amount == null ? null : Number(i.amount) }))
  ```
- In `categoryShares`, make the loop skip unpriced items:
  ```ts
  for (const i of t.items ?? []) {
    if (i.amount == null) continue
    const cat = i.category_id ?? t.category_id
    itemized += Number(i.amount)
    if (cat) out.set(cat, (out.get(cat) ?? 0) + Number(i.amount))
  }
  ```
- Search `money.ts` for any other `.amount` read on an item (`grep -n "i.amount\|item.amount" money.ts`), and count a
  missing price as 0 there.

- [ ] **Step 4: Implement in `tools.ts`**

Items:
- `ITEMS_ARG`:
  ```ts
  export const ITEMS_ARG = {
    type: 'array',
    maxItems: 40,
    description: 'The total broken down into items, like [{"name": "Graham nests", "qty": 13, "amount": 390}]. An item can be without a price ("Utensils"), which only says what was bought. Priced items add up to at most the amount; the rest counts under the entry\'s category. An item\'s category (same kind as the entry) is only needed when it differs from the entry\'s.',
    items: obj({ name: S('What it was.', { maxLength: 80 }), amount: N('Pesos, more than zero. Leave it out when there\'s no price.'), qty: N('How many, a whole number (optional).'), category: S('Optional: a category of the same kind, when different from the entry\'s.') }, ['name']),
  }
  ```
- In `itemsArg`, replace the body of the `.map` callback with:
  ```ts
      if (!raw || typeof raw !== 'object') throw new ToolError(`Item ${i + 1} should be {"name", "amount"}.`)
      const it = raw as Args
      const name = text(it, 'name', { required: true, max: 80 })!
      const amount = money(it, 'amount')
      const q = it.qty
      if (q != null && (typeof q !== 'number' || !Number.isInteger(q) || q < 1 || q > 999)) throw new ToolError(`Item ${i + 1}: "qty" should be a whole number from 1 to 999.`)
      const ref = text(it, 'category')
      const category_id = ref ? pickCategory(d, ref, kind as CategoryKind).id : null
      return { name, amount, ...(q != null && { qty: q as number }), category_id }
  ```
- `itemsFit`: `const sum = round2(items.reduce((s, i) => s + (i.amount ?? 0), 0))`.
- In `entryView`, replace the `items` mapping with:
  ```ts
      items: t.items.map((i) => ({ name: i.name, ...(i.amount != null && { amount: i.amount }), ...(i.qty && { qty: i.qty }), ...(i.category_id && { category: n.category.get(i.category_id) ?? null }) })),
  ```

People:
- Add this helper next to `PERSON_ARG`:
  ```ts
  export const WITH_PEOPLE_ARG = {
    type: 'array',
    items: { type: 'string', maxLength: 60 },
    maxItems: 10,
    description: 'Other people it was spent with or for, besides person (names or ids; a new name is added to their people). "Dinner with Mike and MJ": person "Mike", with_people ["MJ"]. Replaces the list; [] clears it.',
  }

  /** with_people from an argument: names or ids, checked. undefined = not given; null or [] = none. */
  export function peopleArg(a: Args): string[] | null {
    const v = a.with_people
    if (v === undefined) return null
    if (v === null) return []
    if (!Array.isArray(v) || !v.every((x) => typeof x === 'string')) throw new ToolError('"with_people" should be a list of names, like ["MJ"].')
    if (v.length > 10) throw new ToolError('At most 10 other people.')
    return (v as string[]).map((x) => x.trim()).filter(Boolean).map((x) => {
      if (x.length > 60) throw new ToolError(`"${x.slice(0, 20)}…" is too long for a name (60 characters at most).`)
      return x
    })
  }

  /** The people named, looked up or added, as ids: each once, never the entry's first person. */
  async function withPeopleIds(d: Data, db: Db, refs: string[], first: string | null | undefined, made: Map<string, string>, added: string[]): Promise<string[]> {
    const ids: string[] = []
    for (const ref of refs) {
      const p = await partyFor(d, db, 'person', ref, made)
      if (!p) continue
      if (p.added) added.push(`person "${p.name}"`)
      if (p.id !== first && !ids.includes(p.id)) ids.push(p.id)
    }
    return ids
  }
  ```
- `entryView`: after the `person` line, add
  `...(t.with_people?.length && { with_people: t.with_people.map((id) => n.person.get(id) ?? null) }),`
- `compactView`: after the `person` line, add the same.
- `list_entries`:
  - In the person filter, replace `return like(t.person_id, n.person, person) || like(loan?.person_id, n.person, person)` with
    `return like(t.person_id, n.person, person) || (t.with_people ?? []).some((id) => like(id, n.person, person)) || like(loan?.person_id, n.person, person)`.
  - In the search `hay` list, add `...(t.with_people ?? []).map((id) => n.person.get(id))` after `t.person_id && n.person.get(t.person_id),`.
  - Add ` (or anyone else it was with)` to the `person` argument's description.
- `ENTRY_FIELDS`: add `with_people: WITH_PEOPLE_ARG,` after `person`.
- `PartyRefs`: `type PartyRefs = { place?: string | null; person?: string | null; with_people?: string[] }`.
- `entryPatch`:
  - Make `wantsParties` also true when `a.with_people !== undefined`.
  - After the place/person loop that fills `parties`, add `const others = peopleArg(a); if (others) parties.with_people = others`.
  - Change the "Nothing to change" message to list `with_people` too.
- `resolveParties`: add a final parameter `t?: Tx`. After the place/person loop, add:
  ```ts
    if (parties.with_people) {
      const first = 'person_id' in patch ? patch.person_id : t?.person_id
      patch.with_people = await withPeopleIds(d, db, parties.with_people, first, made, added)
    }
  ```
  Then pass `t` at both call sites: in `update_entry`, `resolveParties(d, db, parties, patch, new Map(), t)`; in
  `update_entries`, `resolveParties(d, db, p.parties, p.patch, made, p.t)`.
- `CHANGED_NAME`: add `with_people: 'with_people'`. This isn't strictly needed, since unknown keys pass through, but
  it keeps the list complete.
- `addEntry`:
  - Add `with_people: WITH_PEOPLE_ARG,` to its schema after `person`.
  - After `const items = itemsArg(a, d, kind)`, add `const others = peopleArg(a)`.
  - Extend the transfer refusal so it also triggers on `others?.length`.
  - After `if (person) row.person_id = person.id`, add:
    ```ts
        const addedNames = [place?.added && `place "${place.name}"`, person?.added && `person "${person.name}"`].filter(Boolean) as string[]
        if (others?.length) {
          const ids = await withPeopleIds(d, db, others, person?.id ?? null, made, addedNames)
          if (ids.length) row.with_people = ids
        }
    ```
  - Replace the `...((place?.added || person?.added) && { added: … })` line in the result with
    `...(addedNames.length && { added: addedNames }),`.
  - In its description, after "name the place (store) and person", add ` (and anyone else it was with, in with_people)`.

- [ ] **Step 5: Implement in `manage.ts` and `mcp.ts`**

`manage.ts`:
- In `addBill`, before the existing default-category line (`if (!row.category_id && kind !== 'transfer') …`), add:
  ```ts
      // installments go under Loan payments when they have it
      if (!row.category_id && kind === 'expense' && row.payments_left != null) row.category_id = d.categories.find((c) => c.kind === 'expense' && !c.archived && lower(c.name) === 'loan payments')?.id ?? null
  ```
- In the `addBill` description, after `Give payments_left for something that ends`, add
  ` (installments on a motorbike, a gadget or a bank loan go under the "Loan payments" category by default)`.
- In `deletePerson`, replace
  `const named = d.transactions.filter((t) => t.person_id === p.id).length`
  with
  `const named = d.transactions.filter((t) => t.person_id === p.id || (t.with_people ?? []).includes(p.id)).length`.

`mcp.ts`:
- `version: '0.4.0'` → `version: '0.5.0'`.
- In `INSTRUCTIONS`, replace `Spending, income and giving can name a place (the store or establishment) and a person (who it was spent on, sent to, given to or received from), and break the total into items ("Graham nests x13").` with
  `Spending, income and giving can name a place (the store or establishment), a person (who it was spent on, sent to, given to or received from) and others it was with (with_people: "dinner with Mike and MJ" is person Mike, with_people [MJ]), and break the total into items ("Graham nests", qty 13). An item can be without a price ("Utensils"); only priced items count toward the total.`

- [ ] **Step 6: Run all connector tests**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npm run test:mcp`
Expected: all pass.

Then type check the connector:

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npx tsc --noEmit --ignoreConfig --allowImportingTsExtensions --skipLibCheck --target es2022 --moduleResolution bundler --module esnext --strict ../../MigraineTracker/supabase/functions/manna-mcp/tools.ts ../../MigraineTracker/supabase/functions/manna-mcp/manage.ts ../../MigraineTracker/supabase/functions/manna-mcp/money.ts ../../MigraineTracker/supabase/functions/manna-mcp/mcp.ts
```

Expected: no output (clean).

- [ ] **Step 7: Commit**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker"
git add supabase/functions/manna-mcp/money.ts supabase/functions/manna-mcp/tools.ts supabase/functions/manna-mcp/manage.ts supabase/functions/manna-mcp/mcp.ts supabase/functions/manna-mcp/entries.test.ts supabase/functions/manna-mcp/bills.test.ts supabase/functions/manna-mcp/mcp.test.ts
git commit -m "Manna MCP: with_people, items without a price, Loan payments for installments (0.5.0)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- supabase/functions/manna-mcp/money.ts supabase/functions/manna-mcp/tools.ts supabase/functions/manna-mcp/manage.ts supabase/functions/manna-mcp/mcp.ts supabase/functions/manna-mcp/entries.test.ts supabase/functions/manna-mcp/bills.test.ts supabase/functions/manna-mcp/mcp.test.ts
```

---

### Task 7: KATY (Claude side) and the bill form

**Files:**
- Modify: `MigraineTracker/supabase/functions/manna-mascot/prompt.ts` (`EntryOut` type ~line 38; the entry schema's `person` and `items` ~lines 83-87; rules ~line 140)
- Modify: `MigraineTracker/supabase/functions/manna-mascot/clean.ts` (items ~lines 43-46; entry ~line 57)
- Modify: `Manna/app/src/pages/plan/BillsTab.tsx` (`cats`, ~line 153)

**Interfaces:**
- Consumes: `KatyEntry.with_people` and items with `amount: null` (Tasks 2 and 4), which the app now accepts.

- [ ] **Step 1: The prompt**

`prompt.ts`:
- In the `EntryOut` type, after `person?: string`, add `with_people?: string[]`. Change the items line to
  `items?: { name: string; amount: number | null; qty?: number; category_id: string | null }[]`.
- In the entry schema, after the `person: { … }` property, add:
  ```ts
            with_people: { type: 'array', items: { type: 'string' }, description: 'Other people it was spent with or for, besides person. "Dinner with Mike and MJ": person "Mike", with_people ["MJ"]. Reuse known names.' },
  ```
- In the `items` property: in its inner `properties`, add `qty: { type: 'integer' }`, and make `required` only
  `['name']` if it lists `amount`. Append this to its description: ` An item they named without a price ("utensils and Coke") is an item without amount; never invent a price.`
- After the rule `- Never invent amounts.`, add:
  `- Several people on one entry: the first is person, the rest go in with_people.`

- [ ] **Step 2: The cleaning**

`clean.ts`:
- Replace the `items` construction with:
  ```ts
      const items = (Array.isArray(e.items) ? e.items : [])
        .slice(0, 40)
        .map((i: Record<string, unknown>) => ({
          name: str(i.name, 80),
          amount: money(i.amount),
          ...(Number.isInteger(i.qty) && (i.qty as number) >= 1 && (i.qty as number) <= 999 && { qty: i.qty as number }),
          category_id: okCat(i.category_id) ? (i.category_id as string) : null,
        }))
        .filter((i): i is { name: string; amount: number | null; qty?: number; category_id: string | null } => !!i.name)
  ```
- After the `...(str(e.person, 60) && { person: str(e.person, 60) }),` line, add:
  ```ts
        ...(Array.isArray(e.with_people) && {
          with_people: [...new Set((e.with_people as unknown[]).map((x) => str(x, 60)).filter((x): x is string => !!x && x !== str(e.person, 60)))].slice(0, 10),
        }),
  ```
- Check how `str` and `money` are defined at the top of `clean.ts`. `str` must return `string | null|undefined` for
  non-strings, and `money` must return `null` for a missing value. If either doesn't, adapt the two snippets to match.

- [ ] **Step 3: The bill form puts Loan payments first for installments**

`BillsTab.tsx`, replace
`const cats = card ? [] : data.categories.filter((c) => c.kind === kind && !c.archived)` with:

```tsx
  const isLoans = (c: { name: string }) => c.name.trim().toLowerCase() === 'loan payments'
  // something with payments left is usually an installment: Loan payments comes first
  const cats = card ? [] : data.categories.filter((c) => c.kind === kind && !c.archived).sort((a, b) => (left.trim() ? Number(isLoans(b)) - Number(isLoans(a)) : 0))
```

- [ ] **Step 4: Check**

Run: `cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npx tsc -b && npm test`
Expected: clean, all pass.

Then type check the mascot files:

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/Manna/app" && npx tsc --noEmit --ignoreConfig --allowImportingTsExtensions --skipLibCheck --target es2022 --moduleResolution bundler --module esnext --strict ../../MigraineTracker/supabase/functions/manna-mascot/clean.ts ../../MigraineTracker/supabase/functions/manna-mascot/prompt.ts
```

Expected: no output.

- [ ] **Step 5: Commit both repos**

```bash
cd "C:/Users/Jan Dyze/OneDrive/Desktop/Quoder/MigraineTracker"
git add supabase/functions/manna-mascot/prompt.ts supabase/functions/manna-mascot/clean.ts
git commit -m "Manna: KATY names everyone on an entry and keeps items without a price

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" -- supabase/functions/manna-mascot/prompt.ts supabase/functions/manna-mascot/clean.ts
cd ../Manna
git add app/src/pages/plan/BillsTab.tsx
git commit -m "Bills: Loan payments comes first for something with payments left

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 8: Deploy (ask first)

The order matters: database → app → connector → KATY. The database must have `with_people` before any app writes it.

- [ ] **Step 1: Ask the user.** Name what goes live and in which order, and wait for a yes.
- [ ] **Step 2: Database:** `cd MigraineTracker && npx supabase db push --yes`. Check that it applies only
  `20261208000000_manna_people_items_loans.sql`.
- [ ] **Step 3: App:** `cd Manna/app && npm run build && npx wrangler deploy`.
- [ ] **Step 4: Connector:** `cd MigraineTracker && npx supabase functions deploy manna-mcp --no-verify-jwt --yes`.
- [ ] **Step 5: KATY:** `npx supabase functions deploy manna-mascot --yes`.
- [ ] **Step 6:** Ask the user to try "dinner 1500 with Mike and MJ" with KATY, and "utensils and Coke 85" with a
  breakdown.
