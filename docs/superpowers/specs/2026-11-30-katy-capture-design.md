# KATY capture: add entries by talking or sending photos

Date: 2026-11-30 · Status: approved design, awaiting spec review

## Goal

Make KATY the main way to record money. The person types what happened or sends photos; KATY saves what is
complete straight away and asks only for what is missing. The step-by-step Add form stays as a fallback.
A monthly per-user limit keeps the Claude bill bounded.

## Decisions

| Topic | Decision |
|---|---|
| Model provider | Claude (already integrated in `manna-mascot`). Gemini is not used. |
| Manual Add form | Kept as a fallback ("Fill it in myself") and for editing. |
| Auto-save | Entries KATY marks *ready* save immediately, with Undo and Change on each card. |
| Account not said | Use the person's usual account for that kind; show it as assumed ("Wallet (usual)"). |
| Several photos | KATY decides: separate receipts → separate entries; pages of one receipt → one entry; a storefront or a person's photo → that place's or person's picture. Ask only when unclear. |
| Receipt detail | Total, store (place) and line items with categories (breakdown). |
| Architecture | Approach A: KATY proposes, the app saves. The function stays stateless. |
| Monthly limit | 100 units per user per month; a message costs 1 + 1 per photo. Enforced on the server. Owner allowlisted. |

## 1. Experience

### Opening
The centre + button in the bottom bar opens the **capture sheet** (a full-height bottom sheet) instead of
`/add`. "Tell KATY" on Today opens the same sheet. The sheet accepts initial photos (pre-attached to the
composer) for future use; nothing opens it with a photo yet.
The header shows KATY and a **Fill it in myself** link that opens `/add`.

The composer has a multi-line message box (placeholder "What did you spend or receive?"), a photo button
(camera or gallery, several at once, at most 4 per message), the mic where the browser supports it, and Send.
There are no suggestion chips.

### A turn
The person's message shows as a bubble with photo thumbnails. KATY's reply has:

- **Saved cards**: one per entry saved this turn. Title (note, place or category), amount, a line
  "category · account · who", "N items" when broken down, assumed values marked "(usual)". Actions: **Undo**
  and **Change** (opens `/add/:id`).
- **Draft cards**: one per entry missing something. The missing part is highlighted, KATY asks one short
  question, and **answer chips** appear (accounts, categories, Today/Yesterday, people, "Yes, save it" /
  "No, skip" for duplicates). Tapping a chip or typing an answer completes the draft, which then saves and
  becomes a saved card.
- **A plain answer** when the person only asked something. Nothing is saved.

KATY asks only for: the amount; what it was for when it cannot be inferred; a transfer's missing account;
which photos belong together when unclear; whether a likely duplicate should be saved. She does not ask for
the account (usual is assumed), the date (today unless said or printed), or place, person and items (filled
when known, else empty).

### Undo and closing
Undo stays on each saved card while the sheet is open. After the sheet closes, entries are deleted the normal
way from Activity. Closing shows a toast ("3 entries saved"); Today is already up to date.

When the person has 20 or fewer units left, the header shows "12 KATY messages left this month".

## 2. App ↔ function contract

### Request (`POST manna-mascot`)
```ts
{
  message: string,                       // may be empty when photos are sent
  images: { media_type: 'image/jpeg'|'image/png'|'image/webp', data: string }[],  // 0–4, each ≤ ~2.8 MB base64
  history: { role: 'user'|'assistant', text: string }[],   // last 8 turns, text only
  drafts: DraftIn[],                     // open drafts, so an answer completes the right one
  context: {
    today: string, tithePercent: number,
    accounts: { id, name, kind, usualFor: ('expense'|'income'|'giving')[] }[],
    categories: { id, name, kind }[],
    people: { name }[], places: { name }[],
    bills: { id, title, amount, kind, next_due }[],
    notes: { body, person, amount, remind_on, saved_on }[],
    recent: { kind, amount, occurred_on, place, category_id }[]   // last 10 minutes, for duplicates
  }
}
```
Assistant turns in `history` include a one-line summary of what was saved ("saved ₱180 Food at Jollibee").
Earlier photos are not re-sent; a draft carries what KATY already read from them.

### Response
The function forces one tool call, `respond`, and returns:
```ts
{
  reply: string,
  entries: EntryOut[],
  photos: { index: number, use: 'receipt'|'place'|'person'|'other', name?: string }[],
  usage: { used: number, limit: number | null }   // limit null = unlimited
}

type EntryOut = {
  ref: string,                            // stable id; a draft keeps its ref across turns
  status: 'ready' | 'needs',
  kind: 'expense'|'income'|'giving'|'transfer'|'lend'|'borrow'|'note'|'bill_paid',
  amount: number | null,
  category_id?: string, account_id?: string, to_account_id?: string,
  account_assumed?: boolean,
  place?: string, person?: string,
  items?: { name: string, amount: number, category_id: string | null }[],
  note?: string, occurred_on?: string, remind_on?: string | null,
  bill_id?: string,                       // kind bill_paid
  photo_indexes?: number[],               // receipt photos this entry came from
  missing?: 'amount'|'what'|'account'|'to_account'|'grouping'|'duplicate'|'date',
  question?: string,
  choices?: { label: string, value: string }[]
  confirmed?: boolean                     // app only: the person confirmed a possible duplicate
}
```
`DraftIn` is an `EntryOut` with `status: 'needs'` as last returned (photo data stays on the phone).

### Usual account
Computed on the phone: for each kind, the account used most in the last 60 days (ties → lowest `sort`);
with no history, the first cash account, else the first account. Sent as `usualFor`. If KATY returns a ready
spending entry with no `account_id`, the app fills the usual one and marks it assumed.

### Saving (app side)
`lib/record.ts` is the one place entries are written, used by the capture sheet and by `AddPage`:

```ts
recordEntry(store, entry, photos): Promise<UndoRecord>
undoRecord(store, rec: UndoRecord): Promise<void>
type UndoRecord = { txIds: string[], debtId?: string, noteId?: string, billId?: string, billBefore?: Partial<Recurring>,
                    createdPlaceId?: string, createdPersonId?: string, photoPaths: string[] }
```
Order: resolve or create place and person (`resolveParty`) → upload receipt photo(s) → insert the row(s).
`bill_paid` uses the existing `payBill` action. Party photos (`photos[].use = 'place'|'person'`) are attached
with `resolveParty`'s photo path.

## 3. Failure and edge cases

- **Claude unreachable** (offline, function missing, no key): the on-phone reader runs as today and its
  results are **always drafts** that need a tap to save. The sheet says "KATY's offline; I read it on the
  phone. Check before saving."
- **Limit reached**: the function returns `429 { error, resetsOn }` without calling Claude. The app shows
  "You've used this month's KATY messages. They come back on December 1." and continues as offline.
- **Save fails**: the card becomes a draft with "Couldn't save · Try again". An empty place or person created
  before the failure is left (harmless, reused next time).
- **Undo** removes the entry and its receipt photo; a place or person created by that save and used nowhere
  else; a loan's debt and its payment; a bill payment restores the bill's previous due date and
  `payments_left`. Existing people and places are never removed.
- **Transfers**: auto-saved only when both accounts are named; otherwise a draft (`missing: 'to_account'` or
  `'account'`). No assumption for transfers.
- **Loans and notes**: auto-saved, with Undo.
- **Duplicates**: a ready entry matching one saved in the last 10 minutes (same amount and day, and same place
  or category) is turned into a draft with `missing: 'duplicate'` ("Already saved this one?"). Checked by
  KATY from `context.recent` and again by the app before saving.
- **Totals**: items adding up to more than the amount, or a date more than 1 day in the future, are never
  auto-saved; the app turns such an entry into a draft.
- **Grouping unclear**: one draft with `missing: 'grouping'` and choices like "One receipt" / "Separate
  receipts".

## 4. Changes

### Database (MigraineTracker migration `20261201000000_manna_ai_usage.sql`)
- `manna.ai_usage (user_id uuid, month date, messages int, photos int, units int, updated_at, primary key (user_id, month))`.
  RLS: owner can select; no insert/update/delete for `authenticated`.
- `manna.use_ai(p_user uuid, p_messages int, p_photos int, p_cap int) returns int`: atomically adds
  `p_messages + p_photos` units (and the message and photo counts) only when the new units stay `<= p_cap` (or
  `p_cap` is null), returning the new total, or `-1` when refused. Negative values give a refund. Executable by
  `service_role` only.

### `manna-mascot` function
- `usage.ts`: reads `MANNA_AI_MONTHLY_LIMIT` (default 100) and `MANNA_AI_UNLIMITED` (comma-separated user ids
  or emails); calls `use_ai` with the service role before Claude; month in Asia/Manila.
- `prompt.ts`: system prompt (ready vs needs rules, usual accounts, receipts with line items, several photos,
  transfers, duplicates, bills) and the `respond` tool schema.
- `index.ts`: validation (≤ 4 images, sizes, types), usage, Claude call (`MANNA_MODEL`, default
  `claude-haiku-5-5`, capped `max_tokens`), response shaping including `usage`.
- `.env.example` documents the two new settings.

### App
- `lib/record.ts` (new): `recordEntry`, `undoRecord`, duplicate check, usual-account helper.
- `lib/assistant.ts`: new request and response types, multiple photos, drafts; on-phone reader returns drafts.
- `components/capture/` (new): `CaptureSheet.tsx`, `Composer.tsx`, `SavedCard.tsx`, `DraftCard.tsx`;
  replaces `components/MascotChat.tsx`.
- The centre + button and Today's "Tell KATY" open the capture sheet; `/add` remains for
  "Fill it in myself" and Edit. `AddPage` saves through `lib/record.ts`.
- `lib/version.ts`: a "What's new" entry.

## 5. Testing

- `tsc -b` and `oxlint`.
- Database, against the local stack: the limit stops at exactly 100; photos add units; the allowlisted user
  is never refused; an authenticated user cannot write `ai_usage` or call `use_ai`.
- Function, with real Claude locally (about 20–30 messages): complete message → ready; missing amount →
  needs with a question; several entries in one message; two generated receipt images → two entries with
  places and items; transfer without the second account → needs; the same receipt twice → duplicate draft;
  over the limit → 429 with no Claude call.
- Browser (Playwright against the local stack): send → saved card → Undo; draft answered with a chip; "Fill
  it in myself"; offline fallback in demo mode produces drafts only.

## Out of scope

- Gemini support.
- Editing an entry by talking ("change that to 250") beyond the Change button.
- Showing usage history or billing in the app.
- Changes to the Claude connector (`manna-mcp`).
