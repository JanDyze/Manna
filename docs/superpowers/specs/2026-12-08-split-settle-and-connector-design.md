# Split and settle, several people per entry, and connector fixes

Date: 2026-12-08 · Status: approved design

## Goal

Three pieces, built in this order because each leans on the one before:

- **A. Connector fixes.** Make big reviews through the Manna connector (`manna-mcp`) take a few calls instead of dozens,
  and cover bill cases it can't express today.
- **B. Entry shape.** Items without a price, more than one person on an entry, and a built-in loan-payments category.
- **C. Split and settle.** Short-lived IOUs: "I paid ₱500, ₱250 is mine and ₱250 comes back to me", and "Mike paid
  for me, I'll pay him back". They settle within days, so they sit apart from real loans.

Code lives in two repos: the app in `Manna/app/`, and the database and Edge Functions (`manna-mcp`, `manna-mascot`)
in `MigraineTracker/supabase/`.

## Decisions

| Topic | Decision |
|---|---|
| Order | A → B → C. |
| When "someone paid for me" counts as spending | The day it happened, not the day I pay them back. |
| Where IOUs show | Owed page, a **To settle** section above Loans; each links to its entry. |
| Open too long | After 7 days KATY mentions it on Today. The IOU offers **Make it a loan** and **Let it go**. |
| Shares | Equal by default, me included; every share editable; my share may be ₱0. |
| Several people, no IOU | Insights divides the amount evenly between the people. With IOUs, each person's share is used. |
| Split storage | Two kinds of linked rows (approach 1): an expense for my share + an IOU per person built on `manna.debts`. Spending totals stay untouched. |
| Bill skip | Already in the app ("Skip this one"). Added to the connector and KATY. Skipping doesn't count `payments_left` down. |

## A. Connector fixes (`manna-mcp`)

1. **`update_entries`** (new). Up to 100 changes in one call: `changes: [{id, ...the update_entry fields}]`. Each change
   is checked first; if any is invalid, nothing is saved and the error names the entry. Returns a count and, per
   entry, what changed. The `update_entry` code is split into a "make the patch" step (shared) and a "save" step.
2. **Link an entry to a bill.**
   - `pay_bill` gains `entry` (an entry id). Instead of inserting a new entry it sets the entry's `recurring_id` (and
     its note if it has none), then moves the bill on exactly as a payment does (next due, `payments_left`). The
     entry's kind must match the bill's kind (expense, income or giving; a card payment adopts only a transfer to the
     bill's card). An entry already linked to a bill is refused.
   - `update_entry` / `update_entries` gain `bill` (id or exact title; empty string unlinks). This only links, for
     old payments; the bill's schedule doesn't move.
3. **A finished bill.** `add_bill` accepts `payments_left: 0`: the bill is saved with `active: false` and is reported
   as finished; it never reminds. Its past payments are linked with `update_entries` + `bill`.
4. **`skip_bill`** (new). Moves the bill to its next due date without an entry; `payments_left` doesn't change.
   Refused for a paused or finished bill. Returns the skipped date and the new one.
5. **`list_entries` compact mode.** `compact: true` returns each entry as `{id, date, kind, amount, note, category,
   place, person}` (a loan entry's person is the loan's) and allows `limit` up to 500. Totals and `truncated` are
   unchanged. Piece B adds `with_people`.
6. **Date check.** `todayIn('Asia/Manila')` is computed per request and is correct in the source. Compare the deployed
   `manna-mcp` with the repo (version string in `overview`); redeploy if older. No code change unless the check
   finds a real fault.
7. **Version.** Bump the connector's reported version and describe the new tools in `mcp.ts`'s instructions.

KATY (`manna-mascot` + `app/src/lib/katy.ts`) learns "skip Netflix", using the app's existing `skipBill`.

## B. Entry shape

### Items without a price
- An item is `{name, amount?, qty?, category_id?}`. `amount` may be missing or null; `qty` is an optional whole
  number ≥ 1.
- Only priced items count toward the breakdown: they still add up to at most the entry's amount, and the rest counts
  under the entry's category, as today.
- The app shows an unpriced item with its quantity and no figure ("Utensils", "Coke ×2"). The Add form lets the
  amount be left blank. Category shares in the app, KATY's figures and the connector skip unpriced items.
- The database comment on `transactions.items` is updated; the shape check (an array) is unchanged.

### More than one person
- New column `transactions.with_people uuid[] not null default '{}'`: people besides `person_id`. `person_id` stays
  the first person, so nothing that reads it breaks. An entry's people = `person_id` + `with_people`, no repeats.
- The same-owner trigger checks every id in `with_people`. Deleting a person removes them from every
  `with_people` (a trigger on `manna.people`).
- Insights "who your money goes to": an entry's amount is divided evenly between its people; for a split, each
  person gets their IOU share instead.
- Picking people: the Add form gains "Someone else too" for more people after the first. KATY and the connector
  keep `person` (the first person) and add `with_people: [names]` for the rest. `list_entries`' `person` filter
  matches any of an entry's people. `tag_entries` stays as it is; `update_entries` sets `with_people` in bulk.

### Loan payments category
- New expense category **Loan payments** (icon chosen from those Glyph already draws). Added to
  `manna.ensure_defaults()` for new users, and a migration adds it for existing users who don't have a category of
  that name.
- `add_bill`'s description suggests it for installments, and the app's bill form puts it first when the bill has
  `payments_left`.

## C. Split and settle

### Data
- `manna.debts` gains:
  - `kind text not null default 'loan' check (kind in ('loan', 'split'))`;
  - `entry_id uuid references manna.transactions (id) on delete set null`: the entry the split came from.
- No new tables. An IOU is a debt with `kind = 'split'`; paying it back is the existing loan payment
  (`debt_in` / `debt_out` with `debt_id`).

### What a split records

**I paid.** Dinner ₱1,500 from GCash with Mike and MJ, equal:
- an expense ₱500 (my share) in the dinner's category, with the place, note and people;
- for each other person, an IOU (`owed_to_me`, `kind = 'split'`, `entry_id` = the expense, principal = their share)
  and its money row (`debt_out` ₱500 from GCash).
- GCash drops ₱1,500; spending counts ₱500.

**Someone paid for me.** Mike paid lunch ₱300, all mine:
- a history-only expense ₱300 (`affects_balance = false`): it counts as spending that day, and no balance moves;
- an IOU (`i_owe`, `kind = 'split'`, `entry_id` = the expense, principal ₱300) with no money row.
- Paying Mike back is a loan payment (`debt_out` from an account): the balance drops then, and it isn't spending.

**My share ₱0.** There is no expense; only the IOU and its money row. The note goes on the IOU's title.

Shares must add up to the total. Each share is > 0 except mine, which can be 0.

### Changing and deleting
- Changing a split's total or shares rewrites the expense, the IOUs' principals and their money rows together, as
  long as no IOU has repayments yet. (Revised: the people can't change; delete and add again for that.)
- Deleting a split entry deletes its IOUs and their money rows (tap twice, as for any entry). If any IOU has
  repayments, deleting is refused: "Mike already paid back ₱250. Delete that payment first."

### Settling and stale IOUs
- **Settle.** "Mike paid me back" (KATY), the Owed page's existing payment flow, or the connector's
  `record_loan_payment`. Fully paid closes the IOU as now.
- **Stale.** An IOU open for 7+ days is stale. Today's KATY line names the oldest one ("Mike still owes ₱250 from
  dinner"). It doesn't push a notification.
- **Make it a loan.** Asks for a due date; sets `kind = 'loan'` and `due_on`. It moves from To settle to Loans.
- **Let it go.** (Revised while planning.)
  - Owed to me: the IOU is closed with note "Let go", and a history-only expense (or giving, if I choose "it was a
    gift") of what's left is added in the entry's category, dated today. Balances don't move, since the money already
    left with the IOU's money row. Spending counts it. The IOU and any repayments stay as history.
  - I owe: the IOU is closed (`closed_at`) with note "Let go". My expense stays; no money moves.

### App
- **Add form / entry sheet:** a **Split** row: pick people, who paid (me / one of them), equal shares shown, tap a
  share to change it. Saving and undo go through `app/src/lib/record.ts`.
- **Activity:** a split shows as one row with the full total and "split · yours ₱500". The IOU money rows are folded
  into it, not listed separately.
- **Owed page:** a **To settle** section above Loans: person, amount, the entry ("Dinner · Nov 15"), days open; a stale
  one is marked. Tapping opens the IOU with Settle, Make it a loan and Let it go.
- **Today:** KATY's line for the oldest stale IOU, in the existing priority order below bills due.

### KATY and the connector
- KATY: "dinner 1500 with Mike and MJ, hati", "Mike paid my lunch 300", "Mike paid me back", "let Mike's 250 go".
- Connector:
  - `add_entry` gains `split: {paid_by?: person, shares?: [{person, amount}], my_share?: number}`. With no shares it
    divides equally among `people` and me.
  - `list_loans` shows a `kind` and the linked entry; `status` gains `to_settle`.
  - New `resolve_iou`: `{id, action: 'make_loan' | 'let_go', due_on?, as?: 'expense' | 'giving'}`.

## Errors and edge cases
- Shares don't add up → refused with the difference.
- A person on a split who isn't in the people list yet is added, as with loans.
- A split entry can't become history-only or change kind; its account can change (money rows follow).
- Entries made before this change have empty `with_people` and no IOUs; nothing about them changes.

## Testing
- Unit tests (vitest, app): share division and rounding (₱1,000 ÷ 3), category shares skipping unpriced items,
  Insights person division, IOU stale detection, let-go conversion, record/undo of a split.
- Connector: `update_entries` all-or-nothing, `pay_bill` with `entry`, `add_bill` finished, `skip_bill`, compact
  list size, `add_entry` split rows and balances, `resolve_iou` both ways.
- The migration is run against the local database (`setup-local-db.cmd`) before release.

## Out of scope
- Several payers on one entry (I and Mike both paid part).
- Push notifications for stale IOUs.
- Sharing an IOU with the other person.
