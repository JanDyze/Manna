# Split and settle (piece C) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Short-lived IOUs. "I paid ₱1,500 for dinner with Mike and MJ, we split it" records my ₱500 as spending and two
₱500 IOUs owed to me. "Mike paid my lunch ₱300" records ₱300 spending now and an IOU I owe Mike. IOUs sit in a **To
settle** section on the Owed page, can be settled, made into a loan, or let go. KATY mentions one that has been open a
week. Works in the app, KATY and the connector.

**Architecture:**
- An IOU is a `manna.debts` row with `kind = 'split'` and `entry_id`, the expense it came from.
- Paying it back is the existing loan payment (`debt_in`/`debt_out` with `debt_id`).
- All split logic lives in one app module, `lib/split.ts`, which is pure and unit-tested and feeds `record.ts`. The
  connector gets its own version in `manna-mcp/split.ts`.
- Screens read IOUs through helpers, so the money rows an IOU creates are folded into the split entry in Activity.

**Tech Stack:** Postgres (Supabase migration), React 19 + TS app (vitest), Deno Edge Functions (connector tests run with
vitest from the app: `npm run test:mcp`).

Spec: `docs/superpowers/specs/2026-12-08-split-settle-and-connector-design.md`, section C. Decided while planning, and
these override the spec:
- **Let it go, money owed to me:** the IOU is **closed** with note "Let go", and a **history-only** expense (or giving)
  of what's left is added in the entry's category, dated today. That entry has `affects_balance: false`, the IOU's
  person and the note "<title> · <person>'s share". Balances don't move, because the money already left with the IOU's
  money row. Spending counts it. The IOU and any repayments stay as history.
- **Let it go, money I owe:** the IOU is closed with note "Let go". Nothing else changes.
- **Editing a split:** the total and the shares can change while no IOU has a repayment. The people can't change; to
  change who's in it, delete the entry and add it again.
- **Deleting a split entry:** tap twice as for any entry, and it deletes its IOUs and their money rows. There's no
  separate Undo.

## Global Constraints

- Two repos under `C:\Users\Jan Dyze\OneDrive\Desktop\Quoder\`: `Manna` (the app and docs) and `MigraineTracker` (the
  database and Edge Functions).
- MigraineTracker has unrelated staged work (`app/src/components/Boat.tsx`, `app/src/index.css`,
  `app/src/pages/DiaryPage.tsx`) and untracked PNGs. Commit there only with explicit paths:
  `git commit -m "…" -- <paths>`. In Manna, never add `app/supabase/`. Never use a bare `git commit` in
  MigraineTracker, and never use `git add -A`, `git add .` or `--amend` in either repo.
- Commit messages: `Manna MCP: …` for connector commits, `Manna: …` for other MigraineTracker commits, and a plain
  sentence in Manna. Each ends with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- App: run `npx tsc -b && npm test` from `Manna/app`. Connector: run `npm run test:mcp` from `Manna/app`.
- Old data keeps working. Every existing debt is `kind = 'loan'` with no `entry_id`, and loans behave exactly as
  before everywhere.
- Money rules (they must hold in the app, KATY and the connector alike):
  - Shares add up to the total, within 0.005.
  - Every other person's share is greater than 0. My share may be 0.
  - Equal shares go to me and each person. Leftover centavos go to me first.
  - **I paid:**
    - An expense of my share (when my share is more than 0) from the account, with the category, place, note,
      `person_id` (the first other) and `with_people` (the rest).
    - Per other person, an IOU: `direction 'owed_to_me'`, `kind 'split'`, `entry_id` (the expense, or null when my
      share is 0), `principal` (their share), `title` (the note, or the category name, or "Split"), `started_on`
      (the date).
    - Per IOU, a `debt_out` row of their share from the same account, with `debt_id`.
  - **Someone else paid:**
    - A **history-only** expense of my share (which must be more than 0), with `person_id` the payer.
    - One IOU: `direction 'i_owe'`, `kind 'split'`, `entry_id` (the expense), principal (my share), no money row.
  - An IOU is **stale** when it is open and its `started_on` is 7 or more days before today.
- Words are plain: "Split", "Yours", "To settle", "Make it a loan", "Let it go", "Settle".
- Don't deploy (Task 9 asks first).

---

### Task 1: Database: IOUs are debts with a kind and an entry

**Files:**
- Create: `MigraineTracker/supabase/migrations/20261209000000_manna_split_iou.sql`

**Interfaces:**
- Produces:
  - `manna.debts.kind text not null default 'loan' check (kind in ('loan','split'))`;
  - `manna.debts.entry_id uuid references manna.transactions(id) on delete set null`;
  - the same-owner check covers `debts.entry_id`.

- [ ] **Step 1: Write the migration**

```sql
-- Manna: split and settle. A short-lived IOU ("I paid dinner, Mike owes me his ₱500"; "Mike paid my lunch") is a debt
-- with kind 'split', linked to the entry it came from. Paying it back is an ordinary loan payment.

alter table manna.debts
  add column kind text not null default 'loan' check (kind in ('loan', 'split')),
  add column entry_id uuid references manna.transactions (id) on delete set null;

comment on column manna.debts.kind is
  'loan = a real loan (Owed page, Loans); split = a short-lived IOU from a shared expense (Owed page, To settle).';
comment on column manna.debts.entry_id is
  'For a split: the expense it came from (my share). Null when my share was 0 or the entry was deleted.';

create index debts_entry_idx on manna.debts (entry_id) where entry_id is not null;
```

Then re-create `manna.check_same_owner()`. Copy it **exactly** from
`20261208000000_manna_people_items_loans.sql` and change only two things:
- Add one row to the `values` list:
  `('transactions', case when tg_table_name = 'debts' then to_jsonb(new) ->> 'entry_id' end),`
- Add one branch to the owner lookup union:
  `union all select id, user_id from manna.transactions where ref.tbl = 'transactions'`

- [ ] **Step 2: Check** that `debts_same_owner` still fires on insert and update (it's defined in
  `20261117000000_manna_schema.sql:251`, so nothing to change). Read the whole file once more as SQL. If Docker is
  running, run `npx supabase migration up --local`; if it isn't, say so in the report.

- [ ] **Step 3: Commit** in MigraineTracker, with the explicit path, and the message "Manna: IOUs from split
  expenses are debts with kind 'split' and the entry they came from".

---

### Task 2: App: the split logic (`lib/split.ts`), with tests

**Files:**
- Modify: `Manna/app/src/lib/types.ts` (`Debt`: add `kind?: 'loan' | 'split'`, `entry_id?: string | null`)
- Create: `Manna/app/src/lib/split.ts`
- Create: `Manna/app/src/lib/split.test.ts`

**Interfaces (Produces):**

```ts
export type Share = { person: string; amount: number }          // person = a name (new or existing) or a person id
export type SplitDraft = {
  paidBy: 'me' | string          // 'me' or the payer's name or id
  shares: Share[]                // the other people's shares (paidBy 'me'); ignored when someone else paid
  myShare: number                // my share, 0 allowed only when I paid
}

/** Equal shares of total among me and n others, in centavos; leftover centavos go to me first. Returns [me, ...others]. */
export function equalShares(total: number, others: number): number[]

/** The reason a split can't be saved, in plain words, or null. */
export function splitProblem(total: number, s: SplitDraft): string | null

/** IOUs that came from an entry. */
export function iousOf(entryId: string, debts: Debt[]): Debt[]

/** True for the money row an IOU was created with (folded into the split entry in Activity), not a repayment. */
export function isIouOpening(t: Tx, debts: Debt[]): boolean

/** An entry's full total when it's a split I paid: my share + the others' shares. */
export function splitTotal(t: Tx, debts: Debt[]): number

/** Open IOUs open for 7 days or more, oldest first. */
export function staleIous(debts: Debt[], txs: Tx[], today: string): Debt[]

/** What a repayment already covered, per IOU, for refusals ("Mike already paid back ₱250"). */
export function repaid(debt: Debt, txs: Tx[]): number
```

Store operations, also in `split.ts`, use the same `Store` type as `record.ts` and `actions.ts`:

```ts
/** Saves an expense as a split. Returns what was made, for undo. */
export async function saveSplit(store: Store, base: Partial<Tx> & { amount: number; account_id: string; occurred_on: string },
  s: SplitDraft, resolvePerson: (ref: string) => Promise<{ id: string; created: boolean }>): Promise<{ txIds: string[]; debtIds: string[]; createdPeople: string[] }>

/** Changes a split's total and shares (same people). Refused once any IOU has a repayment. */
export async function updateSplit(store: Store, entry: Tx, total: number, shares: { debtId: string; amount: number }[], myShare: number): Promise<void>

/** Deletes a split entry with its IOUs and their money rows. Refused once any IOU has a repayment. */
export async function deleteSplit(store: Store, entry: Tx): Promise<void>

/** Turns an IOU into an ordinary loan with a due date. */
export async function makeLoan(store: Store, debt: Debt, dueOn: string | null): Promise<void>

/** Lets an IOU go (see the plan header for exactly what each direction does). */
export async function letGo(store: Store, debt: Debt, as: 'expense' | 'giving'): Promise<{ entryId: string | null }>
```

Behaviour:
- `saveSplit` follows the money rules in Global Constraints exactly.
  - It inserts the expense first (when there is one), then each IOU, then each IOU's `debt_out` row (when I paid).
  - It gets people through `resolvePerson`. `record.ts` passes its `ensureParty`-based resolver, so new names are added
    once and undo can remove them.
  - Someone else paid: the expense is `affects_balance: false` and `person_id` is the payer. There is one `i_owe` IOU
    and no money row.
  - Look at `addDebt` in `lib/actions.ts:49` for how a debt and its money row are inserted (columns, `closed_at: null`,
    note), and match it.
- `updateSplit`:
  - It refuses with `` `${name} already paid back ${peso(x)}. Shares can't change after a payment.` ``.
  - Otherwise it updates the expense amount (my share), each IOU's principal, and each IOU's `debt_out` row amount.
  - It checks with `splitProblem` first.
  - If my share goes from 0 to more, or from more to 0, it refuses with "Delete and add it again to change whose
    share is zero." Keep it simple.
- `deleteSplit`:
  - It refuses with `` `${name} already paid back ${peso(x)}. Delete that payment first.` ``.
  - Otherwise it removes each IOU's money rows, then the IOU, then the entry.
- `letGo`:
  - Money owed to me: insert an expense (or giving) of `debtLeft(debt, txs)` with `affects_balance: false`, dated
    today, in the entry's category (or none), with `person_id` the IOU's person and the note
    `` `${debt.title} · ${name}'s share` ``. Then set `closed_at = now` and append "Let go" to the note, as
    `forgiveDebt` appends its text.
  - Money I owe: only close it with "Let go".
  - If nothing is left, just close it.
- `makeLoan`: sets `kind: 'loan'` and `due_on`.

- [ ] **Step 1: Write the failing tests in `lib/split.test.ts`**

  Use `fakeStore`, `baseData`, `ACC` and `CAT` from `lib/testing.ts`. Cover:
  - `equalShares(1000, 2)` is `[333.34, 333.33, 333.33]`, and `equalShares(1500, 2)` is `[500, 500, 500]`.
  - `splitProblem`:
    - Shares that don't add up are refused, and the message names the difference.
    - A 0 share for another person is refused.
    - My share 0 is allowed when I paid.
    - My share 0 is refused when someone else paid.
  - `saveSplit`, I paid ₱1,500 from GCash with Mike and MJ, equal:
    - One expense of ₱500 with `person_id` Mike and `with_people` [MJ].
    - Two IOUs, `kind 'split'`, `owed_to_me`, principal 500, `entry_id` the expense.
    - Two `debt_out` rows of 500 from GCash.
    - `balances()` drops GCash by 1,500, and `monthTotals` spending is 500.
  - `saveSplit`, my share 0: no expense; the IOUs have `entry_id` null.
  - `saveSplit`, Mike paid ₱300:
    - A history-only expense of 300 with `person_id` Mike.
    - One IOU, `i_owe`, principal 300, with no money row.
    - The balance is unchanged and spending is 300.
  - `isIouOpening`: true for the `debt_out` an IOU was made with, false for a repayment `debt_in`, false for a
    `kind 'loan'` debt's row.
  - `splitTotal` of the ₱500 expense is 1,500.
  - `staleIous`: one open IOU started 7 days ago is in, one started 6 days ago is out, a closed one is out, and a loan
    is out.
  - `updateSplit` changes all three rows. It is refused after a repayment, and the message names the person and the
    amount.
  - `deleteSplit` removes everything, and is refused after a repayment.
  - `letGo` on money owed to me with ₱100 of ₱500 repaid:
    - It closes the IOU and adds a history-only expense of 400.
    - The balance is unchanged and spending rises by 400.
  - `letGo` on money I owe closes the IOU and adds nothing.
  - `makeLoan` sets kind and due date.

- [ ] **Step 2: Run them to see them fail:** `npx vitest run src/lib/split.test.ts`.
- [ ] **Step 3: Write `split.ts` and the `Debt` type fields**, then make the tests pass.
- [ ] **Step 4:** Run `npx tsc -b && npm test`, then commit types.ts, split.ts and split.test.ts with the message
  "Split and settle: the money rules, in one tested module".

---

### Task 3: App: KATY's and the Add form's way in (record.ts, katy.ts)

**Files:**
- Modify: `Manna/app/src/lib/katy.ts`
- Modify: `Manna/app/src/lib/record.ts`
- Modify: `Manna/app/src/lib/assistant.ts`
- Modify: `Manna/app/src/components/capture/SavedCard.tsx`
- Test: `Manna/app/src/lib/record.test.ts`, `Manna/app/src/lib/katy.test.ts`

**Interfaces:**
- Consumes `saveSplit` and `letGo` (Task 2).
- Produces:
  - `KatyEntry.split?: { paid_by?: string; shares?: { person: string; amount: number }[]; my_share?: number }`;
  - a new kind `let_go`, with `debt_id` and `let_go_as?: 'expense' | 'giving'`;
  - `RecordOptions.split?: SplitDraft`;
  - `UndoRecord.debtIds?: string[]`.

- [ ] **Step 1: The failing tests (`record.test.ts`)**
  - Recording `ready({ amount: 1500, person: 'Mike', with_people: ['MJ'], split: {} })` saves an equal split, as in
    Task 2. Undo removes everything, including Mike and MJ if this save created them.
  - `split: { paid_by: 'Mike' }` with amount 300 saves the someone-else-paid shape.
  - `let_go` with a split IOU's `debt_id` closes it (as Task 2's `letGo` does), and undo reopens it. Undo of a let-go
    deletes the added history entry and clears `closed_at` and the "Let go" note.
- [ ] **Step 2: Implement**
  - `katy.ts`:
    - Add `let_go` to `KatyKind` and `KINDS`.
    - Add `split` and `let_go_as` to `KatyEntry`.
    - In `normalize`, keep `split` only on `expense`. Sanitize it: `paid_by` is a string of at most 60 characters,
      `shares` is at most 10 of `{person: string ≤ 60, amount > 0}`, and `my_share` is ≥ 0.
  - `record.ts`:
    - `checkReady`: an expense with `split` needs `person` or `with_people` (otherwise `missing` 'what'). It must pass
      `splitProblem` once shares are filled from `equalShares` when absent. KATY's "hati" with no shares means equal.
    - In `save`, an expense with `split` (or `opts.split`) goes through `saveSplit`. Its resolver uses `ensureParty`
      exactly as the people loop does, recording created people in `rec.createdPeople`. Record `rec.txIds` and
      `rec.debtIds`.
    - Add the `let_go` branch.
    - In undo: remove `rec.debtIds` with their rows, before the txs. Reverse a let-go: remove the added entry, then
      reopen and restore the note.
  - `assistant.ts`:
    - On-phone rules: "hati", "split", "kkb" or "share" on an expense with people sets `split: {}`. "<name> paid for
      me" or "<name> paid my <x>" sets `split: { paid_by: name }`. Follow how the file's other regex rules are
      written; keep it small.
    - The pending kind union gains `let_go`.
  - `SavedCard.tsx`:
    - A split shows "Split with Mike and MJ · yours ₱500".
    - Someone-else-paid shows "Mike paid · you owe ₱300".
    - `let_go` shows "Let go · ₱250 from Mike".
- [ ] **Step 3:** Run `npx tsc -b && npm test`, then commit with the message "KATY and saving understand splits and
  letting an IOU go".

---

### Task 4: App: the Add form's Split row, and editing a split

**Files:**
- Modify: `Manna/app/src/pages/AddPage.tsx`
- Modify: `Manna/app/src/index.css` (only if a new class is needed)

**Interfaces:**
- Consumes `equalShares`, `splitProblem`, `updateSplit` and `iousOf` (Task 2), and `RecordOptions.split` (Task 3).

- [ ] **Step 1: New spending.**
  - When the kind is spending and at least one person is named (`person` or `others`), show a **Split** switch row
    under the people fields: "Split it with them".
  - When it's on:
    - A "Paid by" segmented choice: **Me**, plus each named person.
    - **Paid by me:** one line per person plus **Yours**, each with an amount input that defaults to `equalShares`
      (me first). The defaults recompute when the total or the people change, until the person edits a share; after
      that, keep their numbers. Under the lines, show "Adds up to ₱X of ₱Y" when it's off, as an inline error on
      save. Yours may be 0.
    - **Paid by someone else:** one **Yours** input. It defaults to the whole amount when only the payer is named,
      otherwise to an equal share. Note that the account isn't charged: the step that asks the account says "Paid by
      Mike: nothing leaves your accounts now" and skips the account requirement. The entry still needs an account
      value for the row, so use the default account. Check how history-only entries do this (`affectsBalance`) and
      follow it.
  - Pass `split` to `recordEntry` in the options.
- [ ] **Step 2: Editing a split entry** (an expense with `iousOf(t.id, debts)` non-empty).
  - The Split row shows the shares (people fixed, amounts editable) and saves through `updateSplit`. Show its refusal
    as the form's error.
  - The amount field becomes the **total**: my share plus the others.
  - The switch can't be turned off. Show "To undo a split, delete the entry and add it again".
  - Kind and history-only can't change for a split.
- [ ] **Step 3:** Run `npx tsc -b && npm test`. Look at the form with `?mock` if you can drive a browser; otherwise say
  so. Commit with the message "Add form: split a shared expense, or note who paid for you".

---

### Task 5: App: Activity and the entry sheet show a split as one thing

**Files:**
- Modify: `Manna/app/src/pages/ActivityPage.tsx`
- Modify: `Manna/app/src/components/EntrySheet.tsx`
- Modify: `Manna/app/src/pages/InsightsView.tsx` and `Manna/app/src/lib/parties.ts` (`partyStats`)
- Test: `Manna/app/src/lib/parties.test.ts`

**Interfaces:**
- Consumes `isIouOpening`, `splitTotal`, `iousOf`, `deleteSplit` and `repaid` (Task 2).

- [ ] **Step 1: Activity.**
  - Leave out rows where `isIouOpening(t, data.debts)` is true, both in the list and in day totals, if day totals sum
    rows. Check how day totals are built and keep them right: the expense counts once.
  - A split expense row shows `splitTotal` as its amount, with a sub line "Split · yours ₱500".
  - A someone-else-paid row shows "Mike paid · you owe ₱300".
  - Search finds a split by its people (that already works through `with_people`).
- [ ] **Step 2: Entry sheet.**
  - For a split, the amount is the total.
  - Add a row "Yours" with my share.
  - Add one row per IOU: the person's avatar and name, their share, and its state ("open", "settled", or "₱100 of
    ₱250 back"). Each links to `/owed/<debt id>` as `ticket-link`, the way the loan row does today.
  - For someone-else-paid: a "Paid by" row and an "You owe" row with the same link.
  - **Delete** on a split calls `deleteSplit`, and its refusal shows as a toast.
  - **Again today** (copy) is hidden for a split.
  - **Edit** goes to the Add form as now (Task 4 handles it).
- [ ] **Step 3: Insights shares (`partyStats`).**
  - Give it an optional `debts` argument. For a person, an entry with IOUs gives each IOU's person their share
    (principal), and that entry's own amount isn't divided among its people.
  - Someone-else-paid entries count under the payer at the full amount, as now.
  - Update the InsightsView caller and `PartySheet` sums to pass `data.debts`.
  - Test: a ₱500 split expense with Mike ₱500 and MJ ₱500 IOUs gives Mike 500 and MJ 500.
- [ ] **Step 4:** Run `npx tsc -b && npm test`, then commit with the message "Activity and the entry sheet show a split
  as one entry with each person's share".

---

### Task 6: App: To settle on the Owed page, the IOU's actions, and KATY's nudge

**Files:**
- Modify: `Manna/app/src/pages/OwedPage.tsx`
- Modify: `Manna/app/src/pages/DebtPage.tsx`
- Modify: `Manna/app/src/lib/words.ts` (`mood`) and `Manna/app/src/pages/TodayPage.tsx`
- Test: the tests for `mood`, if any exist (grep `words.test` or `mood(`), otherwise a new `words.test.ts` for the
  new line

**Interfaces:**
- Consumes `staleIous`, `makeLoan` and `letGo` (Task 2).

- [ ] **Step 1: The Owed page.**
  - Above "They owe you" and "You owe", add a **To settle** section listing open `kind 'split'` debts.
  - Each row shows the person, what's left, and the entry ("Dinner · Nov 15", from `entry_id` if it still exists,
    else the title), plus "open 9 days".
  - A stale one gets a `pill gold` "A week+".
  - Loans sections list only `kind !== 'split'`.
  - The hero totals include both.
  - The "Show settled" list includes both.
- [ ] **Step 2: The IOU page** (`DebtPage` for a `kind 'split'` debt).
  - Title it "To settle".
  - The existing Pay / Got paid becomes **Settle**, through the same PaymentSheet.
  - Add **Make it a loan** (asks a "Pay back by" date with `DateField`, then `makeLoan`, toast "Now a loan").
  - Add **Let it go**:
    - For money owed to you, ask "Count it as spending or as a gift?" with two buttons, Spending or Giving, then
      `letGo`. Toast "Let go · counted as spending".
    - For money you owe, confirm "Mark it as let go? Nothing is paid." then `letGo`.
  - Keep the actions row at most three buttons: Settle as the main one, plus Make it a loan and Let it go. Move the
    rest into the details as `ticket-link` buttons if the page uses that style; otherwise follow the page's existing
    layout.
  - Delete stays as it is. Deleting an IOU deletes its money rows; the expense stays.
  - Link to the entry ("From: Dinner · Nov 15") when `entry_id` is set.
- [ ] **Step 3: KATY on Today.**
  - Compute `stale = staleIous(data.debts, data.transactions, today)[0]` in TodayPage and pass it to `mood()`.
  - In `mood()`, after "bill due in ≤ 3 days" and before "titheDone", a stale IOU gives:
    - money owed to me: "Mike still owes you ₱250 from Dinner.";
    - money I owe: "You still owe Mike ₱300 from Lunch.";
  - Use a fitting existing mascot action, such as `think`. Tapping KATY's line or card goes to `/owed/<id>`, if the
    Today line supports a link; if not, leave it as text.
  - Add a test for the new line and its priority.
- [ ] **Step 4:** Run `npx tsc -b && npm test`, then commit with the message "Owed page: To settle, with Settle, Make it
  a loan and Let it go; KATY mentions a week-old IOU".

---

### Task 7: KATY's Claude side (manna-mascot)

**Files:**
- Modify: `MigraineTracker/supabase/functions/manna-mascot/prompt.ts`
- Modify: `MigraineTracker/supabase/functions/manna-mascot/clean.ts`

- [ ] **Step 1: The prompt.**
  - Add `let_go` to `KINDS`.
  - Add `split` to the entry schema (object: `paid_by` string, `shares` array of `{person, amount}`, `my_share`
    number), with a description:
    - "For a shared expense. 'Dinner 1500 with Mike and MJ, hati' → person Mike, with_people [MJ], split {} (equal).
      'Mike paid my lunch 300' → amount 300, person Mike, split {paid_by: 'Mike'}. Give shares only when they said
      the amounts."
  - Add `let_go_as` ('expense' | 'giving').
  - Rules:
    - "Hati, split, KKB, share with people → split. Someone paid for me → split with paid_by."
    - "'Let Mike's 250 go' / 'never mind what Mike owes' → let_go with that IOU's debt_id."
    - "'Mike paid me back' works for IOUs too (loan_paid)."
  - Context: the loans list sent to the model must include IOUs with their kind. Find where `c.loans` is built (in the
    app's context builder in `lib/katy.ts` or `lib/assistant.ts`, and in the prompt text), and add `kind` so the model
    can tell them apart. If the app builds the context, add the app change to Task 3's files instead and note it.
- [ ] **Step 2: The cleaning.**
  - `split` is kept only on expense and sanitized as in Task 3.
  - `let_go` requires a known `debt_id` (validate against the loans set, as `loan_paid` does), otherwise ask 'what'.
  - `let_go_as` is kept only when valid.
- [ ] **Step 3:** Type check the two files with the command used in piece B:
  ```
  npx tsc --noEmit --ignoreConfig --allowImportingTsExtensions --skipLibCheck --target es2022 --moduleResolution bundler --module esnext --strict ../../MigraineTracker/supabase/functions/manna-mascot/clean.ts ../../MigraineTracker/supabase/functions/manna-mascot/prompt.ts
  ```
  run from `Manna/app`. Then commit the two files with explicit paths and the message "Manna: KATY records splits and
  lets IOUs go".

---

### Task 8: Connector (manna-mcp)

**Files:**
- Create: `MigraineTracker/supabase/functions/manna-mcp/split.ts`
- Create: `MigraineTracker/supabase/functions/manna-mcp/split.test.ts`
- Modify: `tools.ts` (`loanView`, `list_loans`, `add_entry`, `update_entry`), `manage.ts` (`delete_entry`,
  `delete_loan`, `update_loan`), `money.ts` (the `Debt` type), and `mcp.ts` (version `0.6.0`, instructions)

**Interfaces:**
- Produces:
  - `add_entry` gains `split: {paid_by?, shares?: [{person, amount}], my_share?}`;
  - `list_loans` shows `kind` ("loan" or "IOU from a split"), `entry` (date and title), and status `to_settle` for
    open IOUs; a `status` argument value `to_settle` filters IOUs;
  - a new tool `resolve_iou`: `{loan, action: 'make_loan' | 'let_go', due_on?, as?: 'expense' | 'giving'}`.

- [ ] **Step 1: Tests (`split.test.ts`)**, with `fakeDb` and `baseData` from `testing.ts`:
  - `add_entry` with split equal saves the rows of the money rules.
  - Paid by someone else saves the history-only expense and an `i_owe` IOU.
  - Shares that don't add up are refused, and the message names the difference.
  - `list_loans status:'to_settle'` lists the IOUs.
  - `resolve_iou make_loan` and `let_go` (both directions) behave as the app's `letGo` and `makeLoan`.
  - `delete_entry` on a split expense deletes its IOUs, and is refused after a repayment.
  - `update_entry` on a split expense:
    - changing `amount` is refused with "Change a split's shares in the app, or delete it and add it again";
    - note, category, place and date still change.
- [ ] **Step 2: Implement.**
  - `split.ts` mirrors the app's rules: `equalShares` and `splitProblem` copied as is, and `saveSplit` written against
    the connector's `Db` and `Data`, resolving people with `partyFor`.
  - `add_entry` routes to it when `split` is given. That requires kind expense and at least one person. For paid-by-
    someone-else, `account` is optional; use the default account as history-only entries do.
  - Describe the argument plainly in the schema.
  - Update `INSTRUCTIONS` with one paragraph on splits and IOUs.
- [ ] **Step 3:** Run `npm run test:mcp` and the connector tsc command from piece B (it lists tools.ts, manage.ts,
  money.ts, mcp.ts; add split.ts). Commit with explicit paths and the message "Manna MCP: splits, IOUs to settle,
  and resolve_iou (0.6.0)".

---

### Task 9: Deploy (ask first)

Order: database → app → manna-mcp → manna-mascot.

- [ ] Ask the user.
- [ ] `npx supabase db push --remote` from MigraineTracker, with `SUPABASE_DB_PASSWORD` loaded from its `.env`, after a
  `--dry-run` that must list only `20261209000000_manna_split_iou.sql`.
- [ ] `npm run build && npx wrangler deploy` from `Manna/app`.
- [ ] `npx supabase functions deploy manna-mcp --no-verify-jwt --yes`, then
  `npx supabase functions deploy manna-mascot --yes`.
- [ ] Ask the user to reload, then try:
  - "dinner 1500 with Mike and MJ, hati";
  - "Mike paid my lunch 300";
  - the Owed page's To settle section.
