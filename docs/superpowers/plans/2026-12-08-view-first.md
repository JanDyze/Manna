# View first Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tapping a bill, goal, budget, account, person, place or gallery picture opens a read-only view, like an
entry in Activity. Edit is a button on it.

**Architecture:**
- The ticket look from `EntrySheet` becomes a shared `TicketSheet` component, along with a tap-twice `DeleteButton` and
  a small `EntryList` of entries.
- The history each view lists comes from pure functions in `lib/views.ts`, which are unit-tested.
- Each list page keeps its existing form sheet. It gains a view sheet, and its open state becomes
  `{ id, mode: 'view' | 'edit' }`.

**Tech Stack:** React 19 + TypeScript (Vite) and vitest. All code is in `Manna/app/src`.

Spec: `docs/superpowers/specs/2026-12-08-view-first-design.md`.

## Global Constraints

- Everything is in the Manna repo, `C:\Users\Jan Dyze\OneDrive\Desktop\Quoder\Manna`.
- `app/supabase/` is untracked and isn't ours. Never add it. Commit only the files you changed, by name. Never use
  `git add -A`, `git add .` or `--amend`.
- Commit messages are a plain sentence ending with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Run `npx tsc -b` and `npm test` from `Manna/app` before each commit.
- The view must look like `EntrySheet`: the same `ticket` classes, the same actions row (`entry-actions`), and the same
  tap-twice Delete (it arms for 3.2 seconds and shows "Tap again").
- Adding something new still opens the form directly.
- Edit opens today's form. Saving or going back returns to the view. Deleting from the view closes it.
- Words are plain and match the app's tone (see `EntrySheet.tsx`). Use the app's money and date helpers (`peso`,
  `shortDate`, `dueLabel`, `frequencyLabel`, `paymentsLeftLabel`) rather than formatting by hand.
- Don't deploy.

---

### Task 1: Shared pieces, history lists, and EntrySheet on top of them

**Files:**
- Create: `app/src/components/Ticket.tsx`
- Create: `app/src/lib/views.ts`
- Create: `app/src/lib/views.test.ts`
- Modify: `app/src/components/EntrySheet.tsx`, to use `TicketSheet` and `DeleteButton` with no visible change

**Interfaces:**
- Produces, in `components/Ticket.tsx`:
  ```ts
  export function TicketSheet(props: {
    label: string                     // the sheet's accessible name, e.g. "Meralco details"
    ticketClass?: string              // extra class on <article class="ticket">, e.g. "ticket-expense"
    mark: ReactNode                   // the tile or picture at the top left
    pills?: ReactNode                 // inside .ticket-pills
    title: ReactNode                  // h2.ticket-title
    amount?: ReactNode                // p.ticket-amt.num
    sub?: ReactNode                   // p.ticket-date (a date or a short line)
    details?: ReactNode               // p.ticket-details
    children?: ReactNode              // the <div><dt/><dd/></div> rows inside <dl class="ticket-rows">
    after?: ReactNode                 // inside the ticket, after the rows: a list, KATY's line
    actions: ReactNode                // the pinned foot, usually <div className="entry-actions">…</div>
    onClose: () => void
    sheetRef?: RefObject<SheetHandle | null>  // pass one in to close the sheet from an action (it slides away)
  }): JSX.Element

  /** Tap twice to delete: the first tap arms it ("Tap again") for 3.2 s. */
  export function DeleteButton(props: { onDelete: () => void | Promise<void>; busy?: boolean; label?: string }): JSX.Element

  /** A short list of entries, newest first; tapping one calls onOpen(id). Empty → the `empty` text. */
  export function EntryList(props: { txs: Tx[]; onOpen: (id: string) => void; empty?: string; title?: string }): JSX.Element
  ```
- Produces, in `lib/views.ts`:
  ```ts
  /** Entries paid toward a bill (linked by recurring_id), newest first. */
  export function billPayments(billId: string, txs: Tx[]): Tx[]
  /** A goal's money put in (+) and taken out (−), newest first. */
  export function goalMoves(goalId: string, entries: GoalEntry[]): GoalEntry[]
  /** Spending this month that counts toward a category: the entry's own category, or any of its items'. Newest first. */
  export function budgetEntries(categoryId: string, month: string, txs: Tx[]): Tx[]
  /** Entries that moved money in or out of an account (account_id or to_account_id), newest first, at most `limit`. */
  export function accountEntries(accountId: string, txs: Tx[], limit?: number): Tx[]   // limit defaults to 30
  ```
  "Newest first" means `occurred_on` descending. On the same day, keep the order of `day_order` if it is set,
  otherwise array order reversed, so the latest added comes first. Check how ActivityPage sorts a day, and use the same
  rule.

- [ ] **Step 1: Write the failing tests in `lib/views.test.ts`**

  Use the fixtures in `lib/testing.ts` (`baseData`, `ACC`, `CAT`, `BILL_ID`) where they fit. Build small `Tx` objects
  inline as other tests do (`as Tx`). Cover these:
  - `billPayments`: only entries whose `recurring_id` is the bill, newest first.
  - `goalMoves`: only that goal's entries, newest first, with negative amounts kept.
  - `budgetEntries`: an expense in the category this month is in. One from last month is out. An income in that
    category is out. An expense in another category with an item in this category is in. A history-only expense
    (`affects_balance: false`) is in, because it still counts as spending.
  - `accountEntries`: matches on `account_id` and on `to_account_id`, newest first, and respects `limit`.

  For `budgetEntries`, use `categoryShares` from `lib/money.ts` to decide whether an entry counts toward the category.
  Use `isSpend` from `lib/parties.ts`, or whatever `monthTotals` uses to decide what counts as spending, so the list
  matches the budget's spent figure.

- [ ] **Step 2: Run them to see them fail:** `npx vitest run src/lib/views.test.ts`.

- [ ] **Step 3: Write `lib/views.ts`**, then make the tests pass.

- [ ] **Step 4: Write `components/Ticket.tsx`**
  - Move the ticket markup out of `EntrySheet.tsx` (lines ~108-257: `Sheet` → `.ticket-wrap` → `article.ticket` →
    `.ticket-top` with the close `icon-btn`, title, amount, date, details, `.ticket-tear`, `dl.ticket-rows`) into
    `TicketSheet`, with the slots named above. The close button calls the sheet's `close()`, so it slides away.
  - Take `DeleteButton` from EntrySheet's delete button and its `confirm` timer.
  - For `EntryList`, find the row component that DebtPage uses for its repayments list (it opens `EntrySheet` on tap)
    or the one ActivityPage uses for an entry row, and reuse it. Don't draw a new row style. If it can't be reused
    as is, build the list from the same classes. Show at most the entries given; the caller slices.
  - Then rewrite `EntrySheet.tsx` on top of `TicketSheet` and `DeleteButton`. Its output must render the same DOM
    structure and classes as before.

- [ ] **Step 5: Check and commit**
  - Run `npx tsc -b && npm test`; it must be clean and all tests must pass.
  - Commit `components/Ticket.tsx`, `components/EntrySheet.tsx`, `lib/views.ts` and `lib/views.test.ts` with the
    message "A shared ticket sheet for read-only views, and the history lists they show".

---

### Task 2: Bills open as a view

**Files:**
- Modify: `app/src/pages/plan/BillsTab.tsx`

**Interfaces:**
- Consumes `TicketSheet`, `DeleteButton` and `EntryList` (Task 1), `billPayments` (Task 1), and `EntrySheet`.

- [ ] **Step 1: Page state.**
  - Replace `editing` with `open: { bill: Recurring; mode: 'view' | 'edit' } | 'new' | null`.
  - Tapping a bill card (line ~84) or a fully-paid name (line ~118) sets `{ bill, mode: 'view' }`. Paused bills are
    only listed as text today; make each name a tappable link the same way as the fully-paid ones.
  - "Add a bill" sets `'new'`.
  - Change the card button's `aria-label` from `Edit ${title}` to `${title} details`.
  - Also hold `entry: string | null` for an `EntrySheet` opened from the payments list. Render it after the view
    sheet so it stacks on top.

- [ ] **Step 2: `BillView`, a new function in the same file, built with `TicketSheet`.**
  - `mark`: the same `Tile` the card uses.
  - `pills`: kind ("Bill", "Income", "Giving", "Card payment"), plus "Paused" when inactive with payments left (or
    unlimited), plus "Fully paid" when `payments_left === 0`.
  - `title`: the bill's title. `amount`: `peso(amount)`. `sub`: the next due date as
    `shortDate(next_due) · dueLabel(next_due)` when active. Leave it out when paused or finished.
  - Rows:
    - How often (`frequencyLabel`);
    - Paid from / Into (the account with `AccountMark`), and To (the card) for card payments;
    - Category (glyph and name);
    - Payments left (`paymentsLeftLabel`), when set.
  - `after`: an `EntryList` titled "Payments", showing `billPayments(bill.id, data.transactions)` (the latest 12).
    Its empty text is "No payments recorded yet". Tapping an entry opens it in `EntrySheet`.
  - Actions (`entry-actions`):
    - `DeleteButton`. On delete: remove the bill, toast "Bill deleted", close. Past payments stay. Keep the old
      dialog's line "Past payments stay in Activity." as the toast text: "Bill deleted · past payments stay in
      Activity".
    - "Skip this one" (`btn soft`), only when active. It uses `skipBill`, as the form did.
    - Edit (`btn grow-btn`, pen glyph), which switches to the form.
    - When active, also a primary Pay button with the same label logic as the card ("Received", "Pay the last one",
      "Mark paid"), using the page's `pay`. Put it first, or make it the `grow-btn` with Edit as a `btn soft`, so
      that paying stays the obvious action. Match EntrySheet's arrangement as closely as the space allows.

- [ ] **Step 3: The form, in edit mode.**
  - `BillSheet` keeps its fields and Save.
  - Remove its Skip and Delete buttons (they live on the view now) and the `useConfirm` it no longer needs.
  - Its `onClose` after saving returns to the view: the page sets `mode: 'view'`, with the bill re-read from the store
    by id so the view shows the saved values.
  - For a new bill, closing returns to nothing, as now.
  - Make sure the view re-reads the bill from `data.recurring` by id on every render, so it updates after a save or a
    payment. If the bill is gone, close.

- [ ] **Step 4: Check and commit**
  - Run `npx tsc -b && npm test`.
  - If you can, look at it in the app with `?mock` (the `run` skill) at a 360px width. Otherwise say so in the
    report.
  - Commit with the message "Bills open as a view first; Edit, Pay and Skip are on it".

---

### Task 3: Goals open as a view

**Files:**
- Modify: `app/src/pages/plan/GoalsTab.tsx`

**Interfaces:**
- Consumes `TicketSheet`, `DeleteButton` (Task 1), and `goalMoves` (Task 1).

- [ ] **Step 1:** The same page-state change as for bills. Tapping a goal card (line ~57) opens `{ goal, mode:
  'view' }`. "Add money" on the card still opens `AddMoneySheet` directly. Creating a new goal opens the form.
- [ ] **Step 2: `GoalView`, built with `TicketSheet`.**
  - `mark`: the goal's icon tile, as on its card.
  - `pills`: "Done" when `closed_at` is set.
  - `title`: the name.
  - `amount`: saved, as "₱x of ₱target". Use the same saved figure the card shows: find how GoalsTab computes it and
    reuse that.
  - `sub`: the deadline (`target_on`) when set, as the card words it.
  - Rows:
    - Progress (percentage, plus the card's progress bar if it is a simple element);
    - Account, if goals have one (check `GoalSheet`'s fields);
    - Still to go (target − saved, when positive).
  - `after`: a list titled "Money in and out" of `goalMoves` (latest 12). Each row is the date, the note if any, and
    the amount, with + for in and − for out (`amount in` and `amount` classes, as elsewhere). These aren't
    transactions, so the rows don't open anything. Find how goal entries relate to transactions in `lib/actions.ts`
    (around lines 100-130). If a goal entry has a linked transaction id, open it in `EntrySheet` on tap; otherwise
    rows are plain. Empty text: "Nothing put in yet".
  - Actions:
    - `DeleteButton`, which does what GoalSheet's delete did;
    - "Mark done" (`btn soft`) while open, or "Reopen" when done, if GoalSheet supports reopening, doing what
      GoalSheet's buttons did;
    - "Add money" (`btn soft`), which opens `AddMoneySheet` on top;
    - Edit (`btn grow-btn`).
- [ ] **Step 3:** Remove Mark done and Delete from `GoalSheet` (they're on the view). Saving returns to the view, as
  for bills.
- [ ] **Step 4:** Run `npx tsc -b && npm test`, look at it with `?mock` if possible, and commit with the message "Goals
  open as a view first".

---

### Task 4: Budgets open as a view

**Files:**
- Modify: `app/src/pages/plan/BudgetsTab.tsx`

**Interfaces:**
- Consumes `TicketSheet`, `DeleteButton`, `EntryList` (Task 1), `budgetEntries` (Task 1), and `EntrySheet`.

- [ ] **Step 1:** The same page-state change. Tapping a budget row (line ~70) opens the view. Adding a budget opens
  the form.
- [ ] **Step 2: `BudgetView`.**
  - `mark`: the category's glyph tile.
  - `title`: the category name.
  - `amount`: `peso(budget.amount)` with " a month" in the sub line.
  - `sub`: "Spent ₱x · ₱y left" for this month, or "₱y over". Reuse exactly the spent figure and the wording/tone the
    budgets list shows.
  - Rows: This month (spent of amount, with the list's progress bar if simple), and Last month (spent), if easy to
    compute with the same helper.
  - `after`: an `EntryList` titled "This month", showing `budgetEntries(category_id, thisMonth, data.transactions)`.
    Empty text: "Nothing spent here this month". Tapping an entry opens `EntrySheet` on top.
  - Actions: `DeleteButton` (what BudgetSheet's delete did) and Edit.
- [ ] **Step 3:** Remove Delete from `BudgetSheet`. Saving returns to the view.
- [ ] **Step 4:** Run `npx tsc -b && npm test`, look at it with `?mock` if possible, and commit with the message
  "Budgets open as a view first".

---

### Task 5: Accounts and cards open as a view

**Files:**
- Modify: `app/src/pages/SettingsPage.tsx` (`accountRow` ~line 179, `AccountSheet` ~line 400)

**Interfaces:**
- Consumes `TicketSheet`, `DeleteButton`, `EntryList` (Task 1), `accountEntries` (Task 1), and `EntrySheet`.

- [ ] **Step 1:** Tapping an account row opens `{ account, mode: 'view' }`. Adding an account opens the form.
- [ ] **Step 2: `AccountView`.**
  - `mark`: `AccountMark` (tile).
  - `pills`: kind label and "Archived".
  - `title`: the name.
  - `amount`: its balance, from the same `balances` helper the row uses.
  - Rows:
    - for cards: Limit, and Left to spend (`cardStatus`, as the row or sheet shows it);
    - Opening balance;
    - Entries (count).
  - `after`: an `EntryList` titled "Recent", showing `accountEntries(id, data.transactions)` (30). Empty text: "No
    entries yet". Tapping opens `EntrySheet` on top.
  - Actions: `DeleteButton`, Archive / Unarchive (`btn soft`), and Edit, all doing what `AccountSheet` did. Keep any
    refusal or warning AccountSheet shows before deleting an account that has entries. If it used a confirm dialog with
    an important warning, keep that dialog on the view's Delete instead of the tap-twice button, and say so in the
    report.
- [ ] **Step 3:** Remove the actions that moved to the view from `AccountSheet`. Saving returns to the view.
- [ ] **Step 4:** Run `npx tsc -b && npm test`, look at it with `?mock` if possible, and commit with the message
  "Accounts and cards open as a view first".

---

### Task 6: People, places and gallery pictures: show, then Edit

**Files:**
- Modify: `app/src/pages/InsightsView.tsx` (`PartySheet` ~line 176)
- Modify: `app/src/pages/GalleryPage.tsx` (`ImageSheet` ~line 76)

- [ ] **Step 1: `PartySheet`.**
  - Today the name is an always-on input that saves on blur, and the picture button changes the picture right away.
  - Show the name as the heading text instead, with the picture beside it as now, not tappable.
  - Add an Edit button in a foot `entry-actions` row. It switches the sheet to the current editing UI (name input and
    picture button), with Save and Cancel. Save does what blur did (the same rename and validation). Cancel restores
    the view.
  - Stats and the entries list stay as they are.
  - If PartySheet had a Delete, it moves to the foot as `DeleteButton`.
- [ ] **Step 2: `ImageSheet`.**
  - Show the label as text ("No label" in a faint style when empty).
  - An "Edit label" button turns it into the input, with Save and Cancel.
  - Delete becomes `DeleteButton` in a foot `entry-actions` row. Keep "where it's used" as it is. If the old confirm
    dialog warned that the picture is in use, keep that dialog for in-use pictures and say so in the report.
- [ ] **Step 3:** Run `npx tsc -b && npm test`, look at it with `?mock` if possible, and commit with the message
  "People, places and pictures show first; Edit to change them".
