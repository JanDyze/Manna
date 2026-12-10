# Weekly challenges Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Each Monday KATY offers three challenges picked from the person's own data; they take one; a win adds an item to the Today camp and says what it saved.

**Architecture:** One new table (`manna.challenges`, a row per taken challenge). Everything else is derived: a pure module `app/src/lib/challenges.ts` computes offers, progress, results and rewards from the loaded data. Today shows a card, the Scene draws the earned items, a `/challenges` page shows the history, and KATY mentions it.

**Tech Stack:** React 19 + TypeScript + Vite + vitest (app, `Manna/app`); Supabase Postgres migration (`MigraineTracker/supabase/migrations`); Deno Edge Function `manna-mascot` (KATY's Claude side).

Spec: `docs/superpowers/specs/2026-12-10-challenges-design.md`. Read it; every task implicitly includes it.

## Global Constraints

- A week is Monday to Sunday by the app's `today()` (local date strings `YYYY-MM-DD`, `app/src/lib/dates.ts`).
- Usual = median of the 8 full weeks before the week's Monday, counting only entries dated before that Monday.
- Spending = `expense` entries (history-only included); not transfers, giving, income, `debt_out`, `debt_in`.
- Targets round to ₱50; savings round to ₱1. Saved is never below 0.
- One challenge per week (unique `user_id, week_start`). Offers can be taken until Thursday's end.
- Rewards: wins 1–12 earn `CAMP_ITEMS[n-1]`; win 13+ plants palm `n-12`, up to 70.
- App copy: plain, short, warm; KATY never says "ate". Peso via `peso()` from `app/src/lib/money.ts`.
- UI: action rows at most 3 buttons; at 360px nothing overflows; reuse `card`, `Sheet`, `Tile`, `Glyph`, `btn` classes.
- Commit with explicit paths only (never `git add -A`); `Manna/app/supabase/` and MigraineTracker's `app/` changes and `.png` files are the user's and stay uncommitted. Messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Tests: `npx tsc -b && npm test` from `Manna/app`.

---

### Task 1: Table, types, loading and demo data

**Files:**
- Create: `MigraineTracker/supabase/migrations/20261210000000_manna_challenges.sql`
- Modify: `Manna/app/src/lib/types.ts`, `Manna/app/src/lib/store.tsx`, `Manna/app/src/lib/mock.ts`
- Test: `Manna/app/src/lib/store.test.ts` (if it covers optional tables; otherwise none)

**Interfaces:**
- Produces: `type ChallengeKind = 'trim_category' | 'skip_place' | 'no_spend_days' | 'goal_push' | 'settle_up' | 'log_daily' | 'tithe_early'`; `type Challenge = { id: string; week_start: string; kind: ChallengeKind; params: { category_id?: string; place_id?: string; goal_id?: string; debt_id?: string; days?: number }; title: string; target: number | null; usual: number | null; status: 'active' | 'won' | 'missed'; saved: number | null; reward: number | null; finished_at: string | null; created_at?: string }`; `Data.challenges: Challenge[]`.

- [ ] **Step 1: Migration.** Mirror `20261202000000_manna_gallery.sql` lines 6–27 (table, index, RLS, four owner policies, revoke from anon, grants):

```sql
-- Manna: weekly challenges. One row per challenge the person took; offers are worked out in the app.
create table manna.challenges (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start  date not null check (extract(isodow from week_start) = 1),
  kind        text not null check (kind in ('trim_category', 'skip_place', 'no_spend_days', 'goal_push', 'settle_up', 'log_daily', 'tithe_early')),
  params      jsonb not null default '{}' check (jsonb_typeof(params) = 'object'),
  title       text not null check (length(trim(title)) between 1 and 80),
  target      numeric(14,2),
  usual       numeric(14,2),
  status      text not null default 'active' check (status in ('active', 'won', 'missed')),
  saved       numeric(14,2) check (saved is null or saved >= 0),
  reward      int check (reward is null or reward >= 1),
  finished_at timestamptz,
  created_at  timestamptz not null default now(),
  unique (user_id, week_start)
);
create index challenges_user_idx on manna.challenges (user_id, week_start desc);

alter table manna.challenges enable row level security;
create policy "Owner reads" on manna.challenges for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner inserts" on manna.challenges for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owner updates" on manna.challenges for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owner deletes" on manna.challenges for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on manna.challenges from anon;
grant select, insert, update, delete on manna.challenges to authenticated;
grant all on manna.challenges to service_role;

comment on table manna.challenges is 'Weekly challenges the person took. params: {category_id?, place_id?, goal_id?, debt_id?, days?}; reward: the camp item number a win earned (13+ = palms).';
```

Check the gallery migration's exact policy wording and copy it if it differs.

- [ ] **Step 2: Types and store.** Add the types above to `types.ts` and `challenges` to `TableName`/`Tables`. In `store.tsx`: `challenges: []` in `EMPTY`, add `'challenges'` to `OPTIONAL`, `challenges: ['week_start', false]` to `ORDER`, and `'usual', 'saved'` to `MONEY` (`target` is already there).
- [ ] **Step 3: Demo data.** In `mock.ts`, five won challenges in the five weeks before the mock's current week (rewards 1–5, a mix of kinds with plausible titles and savings), so `?mock` shows a camp with five items.
- [ ] **Step 4:** `npx tsc -b && npm test`; commit both repos ("Challenges: the table, types and demo data").

---

### Task 2: `challenges.ts`, the rules

**Files:**
- Create: `Manna/app/src/lib/challenges.ts`, `Manna/app/src/lib/challenges.test.ts`

**Interfaces:**
- Consumes: `Data` (store), `Challenge`/`ChallengeKind` (Task 1), `addDays`, `fromISODate`, `today` (dates), `debtLeft`/`debtPaid`, `tithe`, `goalSaved`, `peso`, `round2` (money), `wasLetGo`, `iousOf` (split).
- Produces (later tasks use exactly these):

```ts
export const CAMP_ITEMS: { n: number; key: string; name: string }[] // 12, in the spec's order; key e.g. 'lamp', 'jar', 'goat', 'omer', 'fire', 'banner', 'sheep', 'tambourine', 'donkey', 'rug', 'spring', 'lambs'
export const PALMS = 70
export function weekOf(day: string): string                 // that week's Monday
export function weekEnd(weekStart: string): string          // its Sunday
export function canTake(weekStart: string, on: string): boolean // Monday..Thursday of that week
export type Offer = { kind: ChallengeKind; params: Challenge['params']; title: string; why: string; target: number | null; usual: number | null }
export function offers(data: Data, weekStart: string, lastKind?: ChallengeKind | null): Offer[]
export type Progress = { state: 'on' | 'won' | 'lost' | 'gone'; value: number; target: number | null; line: string; daysLeft: number; done: boolean } // done: the result is final now (an early win, or the week is over)
export function progress(c: Challenge, data: Data, on: string): Progress
export function settle(c: Challenge, data: Data, on: string, winsBefore: number): Partial<Challenge> | null // null while still running
export function rewardFor(n: number): { n: number; kind: 'item' | 'palm'; key: string; name: string } // n = the reward number
export function campCount(challenges: Challenge[]): number  // wins so far
export function keptTotal(challenges: Challenge[]): number
export function thisWeek(challenges: Challenge[], on: string): Challenge | undefined
```

- [ ] **Step 1: Write the failing tests** in `challenges.test.ts`, building small `Data` objects by hand (see `split.test.ts` / `money.test.ts` for helpers). Cover:
  - `weekOf('2026-12-10')` (a Thursday) = `'2026-12-07'`; `weekOf` of a Monday is itself; of a Sunday is the Monday before. `canTake` true Mon–Thu, false Fri–Sun.
  - usual: median of 8 weeks, entries on or after the Monday ignored; weeks with no entries count as 0.
  - `trim_category`: offered for a top-3 category with usual ≥ 300; target = 80% of usual rounded to 50; progress value = this week's spending in it; won at week end when ≤ target; saved = usual − actual; lost (state 'lost', not done) mid-week when over, and back to 'on' after the entry is removed.
  - `skip_place`: offered only with spending there in ≥ 4 of 8 weeks and usual ≥ 150; any spending there this week → lost; saved = usual.
  - `no_spend_days`: target = usual no-spend days + 1 clamped 1..4; a day with only a transfer is a no-spend day; won at week end.
  - `goal_push`: target from what's left ÷ weeks to `target_on`, or 5% of what's left; clamped to [100, left] and rounded to 50; won (done) as soon as goal entries this week reach it; saved = amount put in this week.
  - `settle_up`: offered for an open `owed_to_me` split IOU; won (done) when closed this week and not let go; a let-go close → lost.
  - `log_daily`: offered only when usual logging days < 5; won when all 7 days have an entry.
  - `tithe_early`: offered when the month's tithe isn't done and Wednesday is in the same month; won when `tithe(...)` counting giving dated ≤ Wednesday is done.
  - picking: at most 3, at least one of trim/skip/no-spend, no repeated kind, `lastKind` avoided when something else qualifies; fewer than 2 weeks of history → only `log_daily` and `no_spend_days` (target 1, `usual` null).
  - `settle()`: returns null while running; at week end returns `{status: 'won', saved, reward: winsBefore + 1, finished_at}` or `{status: 'missed', saved: null, reward: null, finished_at}`; an early win settles mid-week.
  - `rewardFor(1)` lamp, `rewardFor(12)` lambs, `rewardFor(13)` palm 1, `rewardFor(82)` palm 70, `rewardFor(90)` still palm 70.
  - a subject that's gone (category/place/goal/IOU deleted) → state 'gone', line "That one's gone. New ones on Monday.", settles as missed at week end.
- [ ] **Step 2:** Run `npx vitest run src/lib/challenges.test.ts` and see them fail.
- [ ] **Step 3: Implement** to the spec's catalog table, with `line` texts such as "₱640 of ₱1,200 · 3 days left", "No Jollibee so far · 4 days left", "Jollibee on Tuesday. Next week, then.", "1 of 2 no-spend days", "₱300 of ₱500 in Emergency fund", "Mike has paid ₱100 of ₱250", "5 of 7 days logged", and `why` texts such as "You usually spend ₱1,500 a week on food." Scoring: spending kinds by usual amount; `settle_up` by amount; `goal_push` medium; habits low.
- [ ] **Step 4:** All tests pass; `npx tsc -b && npm test`; commit "Challenges: offers, progress and rewards, from your own numbers".

---

### Task 3: The camp grows (Scene)

**Files:**
- Modify: `Manna/app/src/components/Scene.tsx`, `Manna/app/src/index.css` (only for any animation)

**Interfaces:**
- Consumes: `CAMP_ITEMS`, `PALMS` (Task 2).
- Produces: `SceneProps.camp?: number` (wins; default 0).

- [ ] **Step 1:** Draw items 1..min(camp, 12) as small SVG groups inside the existing layers, in fixed positions that avoid the jar (`translate(322 268)`), the manna flakes' area and KATY (read the layout in `Scene.tsx` and `TodayPage.tsx`). Scale like the tents (items about 6–14 units tall in the 400×300 viewBox). Use the scene's night/day colours (`tentColour`-style). Lamp and fire glow at night (reuse `sc-tent-glow`); the fire smokes faintly by day. Spring: a small pool with a glint. Each item has a `<title>` with its name for screen readers off (the scene is `aria-hidden`, so skip titles).
- [ ] **Step 2:** Palms for wins beyond 12: `camp - 12` palms (max 70), small and in rows along the far edge of the mid layer, smaller the farther back, reusing the existing palm path at a smaller scale.
- [ ] **Step 3:** Pass `camp` from `TodayPage` (`campCount(data.challenges)`), and from the collapsed scene too if it renders the mid layer.
- [ ] **Step 4:** `npx tsc -b && npm test`; if a browser is available, look at `?mock` (5 items) and with `camp` set to 12 and 30 in a temporary local change (don't commit it). Commit "The camp grows: an item for each challenge won".

---

### Task 4: Today's "This week" card, results, and KATY's line

**Files:**
- Create: `Manna/app/src/components/ChallengeCard.tsx`
- Modify: `Manna/app/src/pages/TodayPage.tsx`, `Manna/app/src/lib/words.ts` (`mood`), `Manna/app/src/lib/words.test.ts`, `Manna/app/src/index.css` (only if needed)

**Interfaces:**
- Consumes: Task 2's `offers`, `progress`, `settle`, `thisWeek`, `canTake`, `weekOf`, `rewardFor`, `campCount`.
- Produces: `useChallengeSettle()` hook (in `ChallengeCard.tsx` or `lib/challenges.ts`'s React-free sibling): on mount and when data changes, settles any `active` challenge whose `settle()` returns a patch (`store.update('challenges', id, patch)`), once per id.

- [ ] **Step 1: `mood()`** gains `challenge?: { state: 'offers' | 'won' | 'close'; line?: string; item?: string }`. After the stale IOU line, before `titheDone`: offers → `{action: 'nod', line: 'New challenges are in. Want one?'}`; won this week → `{action: 'cheer', line: 'We did it! A ${item} for the camp.'}`; close → `{action: 'nod', line: 'Almost there: ${line}.'}`. Tests for each and for priority (a bill due in ≤3 days and a stale IOU still come first; tithe comes after).
- [ ] **Step 2: The card**, placed after the spending card on Today:
  - offers (no challenge this week, `canTake`, not skipped on this device for this week — localStorage key `manna.challenge.skip` = week start): heading "This week's challenge", three rows (title + `why`); tapping a row selects it; **Take it** inserts the row (`week_start`, `kind`, `params`, `title`, `target`, `usual`, `status: 'active'`); "Not this week" stores the skip. A unique-key error reloads the data and shows the taken one.
  - active: title, a progress bar (`value/target`, none for habit kinds without target), the `line`.
  - won: the item earned (its `Tile`/drawing name), "You kept ₱420" when saved > 0, and **Put it in a goal** when saved > 0 and a goal is open: navigate to the goal's Add money with the amount filled (check `GoalsTab.tsx` for how Add money opens; add a route/query param if needed).
  - missed: a kind line ("Not this time. New ones on Monday.").
  - Friday–Sunday with nothing taken, or skipped: the card isn't shown.
  - The card's header links to `/challenges`.
- [ ] **Step 3:** Settle on open (the hook), then compute the `mood()` input: offers waiting (Mon–Thu, none taken, not skipped), won this week (status won and `week_start` = this week), close (state 'on' and value/target ≥ 0.8, or daysLeft ≤ 1).
- [ ] **Step 4:** `npx tsc -b && npm test`; commit "Today: this week's challenge, and KATY cheers a win".

---

### Task 5: The Challenges page

**Files:**
- Create: `Manna/app/src/pages/ChallengesPage.tsx`
- Modify: the router (`Manna/app/src/App.tsx` or where routes live), `Manna/app/src/index.css` (only if needed)

- [ ] **Step 1:** Route `/challenges`, with the app's usual page header and back.
- [ ] **Step 2:** Sections:
  - "Kept so far" — `keptTotal` and the number of wins.
  - "Your camp" — the 12 items in order: earned ones with the challenge title and date ("Dec 14 · No Jollibee · kept ₱420"); the rest as faint outlines with "Win a challenge to add it". Then "Palms: n of 70" once past 12.
  - "Past weeks" — newest first: title, won (kept ₱…) or missed.
  - This week's challenge at the top, the same states as the card (reuse `ChallengeCard`).
- [ ] **Step 3:** Settle on open (same hook). `npx tsc -b && npm test`; commit "Challenges page: what you've kept and what the camp has grown".

---

### Task 6: KATY knows, What's new 0.10.0

**Files:**
- Modify: `Manna/app/src/lib/katyReads.ts`, `MigraineTracker/supabase/functions/manna-mascot/prompt.ts`, `Manna/app/src/lib/version.ts`, `Manna/app/package.json`, `Manna/app/package-lock.json`

- [ ] **Step 1:** KATY's context gains `challenge: { title, line, state } | null` for this week (from `thisWeek` + `progress`). In `prompt.ts`, describe the field: she can mention it when asked how the week is going, cheer a win, and doesn't start or skip challenges.
- [ ] **Step 2:** Version 0.10.0 (package.json and the lock's first two `version` fields) and a `RELEASES` entry dated 2026-12-10 in KATY's voice, with icons that exist in `components/icons.ts` / `Glyph.tsx`: weekly challenges picked from your own spending; the camp grows with each win (name a few items and Elim's 70 palms); what a win kept, and putting it in a goal; no streaks to break.
- [ ] **Step 3:** `npx tsc -b && npm test`; type-check the mascot (`npx tsc --noEmit --ignoreConfig --allowImportingTsExtensions --skipLibCheck --target es2022 --moduleResolution bundler --module esnext --strict ../../MigraineTracker/supabase/functions/manna-mascot/prompt.ts ../../MigraineTracker/supabase/functions/manna-mascot/clean.ts`); commit both repos.

---

### Task 7: Deploy (ask first)

- [ ] DB: from MigraineTracker, `npx supabase db push --remote --dry-run`, then `--yes`.
- [ ] App: `app/.env.production.local` present; `npm run build`; `grep -o 'https://[a-z]*\.supabase\.co\|127.0.0.1:54321' dist/assets/*.js` shows only the cloud URL; `npx wrangler deploy`; check the live bundle the same way.
- [ ] `npx supabase functions deploy manna-mascot --yes`.

---

## Added tasks (the user asked for a full-screen camp and for dressing KATY)

Read the spec's "Added 2026-12-10" section. Task 6 (KATY knows, What's new) moves to the end and its notes cover these too.

### Task 7: The Camp view

**Files:** Create `Manna/app/src/pages/CampPage.tsx`; modify `Scene.tsx` (a `full` framing mode), the router, `TodayPage.tsx` ("See the camp" button), `ChallengesPage.tsx` (a link), `index.css`.

**Interfaces:** Consumes `CAMP_SPOTS`, `onItem` (Task 3), `rewardFor`, `campCount`, `CAMP_ITEMS` (Task 2), `Mascot` with the current look (Task 8 adds the look; until then the default).

- [ ] Route `/camp`: full viewport, the Scene with `full` framing (whole ground width visible in portrait, sky extends above; adjust `preserveAspectRatio`/layout as needed without changing the normal Today framing), KATY standing in the camp, a close button (back), a "Challenges" link at the bottom.
- [ ] Tapping an item (`onItem(n)`) shows a label anchored above its `CAMP_SPOTS` position: item name · date won · challenge title · "kept ₱…" (when saved > 0). Tap elsewhere hides it. Pure helper `campLabel(n, challenges)` in `challenges.ts`, tested.
- [ ] "See the camp" button on the Today scene (small, unobtrusive, not over KATY's speech) and a link in the Challenges page's camp section.
- [ ] `npx tsc -b && npm test`; commit "The camp, full screen: tap an item to see what earned it".

### Task 8: Dress KATY

**Files:** Migration (append to `MigraineTracker/supabase/migrations/20261210000000_manna_challenges.sql`, not yet applied): `alter table manna.settings add column katy_look jsonb not null default '{}' check (jsonb_typeof(katy_look) = 'object');`. Create `Manna/app/src/lib/katyLook.ts` (+ test), `Manna/app/src/components/DressKaty.tsx`; modify `Mascot.tsx`, `types.ts` (`Settings.katy_look`), `store.tsx` defaults, `SettingsPage.tsx`, `ChallengesPage.tsx`, `CampPage.tsx`, the win card (`ChallengeCard.tsx`).

**Interfaces:**
- `katyLook.ts`: `CAPES: {key, name, colour, free?: true, wins?: number}[]`, `ACCESSORIES: {key, name, slot: 'head' | 'face' | 'neck', wins: number}[]`, `type KatyLook = {cape?: string; head?: string; face?: string; neck?: string}`, `unlocked(wins): {capes: string[]; accessories: string[]}`, `effectiveLook(look, wins): KatyLook` (drops locked/unknown keys), `newUnlock(winsBefore, winsAfter): string | null` (the name of what a win just unlocked).
- `Mascot` gains an optional `look?: KatyLook` prop; with none it reads the saved look from the store (if a store is mounted) through a small hook, so every existing `<Mascot>` shows the chosen look without edits. Cape colour: replace the cape fill (`#2A457E` in `assets/manna-mascot.svg`; check which shapes use it and that nothing else does) with the cape's colour; accessories: SVG groups inserted inside the right `mm-upper` group so they move with her, positioned on her head (tuft at about 150,47), face (eyes) and neck (clasp). Night-sky cape adds small stars.
- [ ] Tests for `unlocked`, `effectiveLook`, `newUnlock`.
- [ ] The Dress KATY sheet as the spec describes; Settings gets a "KATY's look" row.
- [ ] `npx tsc -b && npm test`; commit both repos ("Dress KATY: capes and accessories you unlock with challenges").
