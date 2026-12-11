# Achievements (badges) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Badges for giving, goals, debts, habits, budget and challenges, plus six secret ones, kept on a shelf on the Challenges page.

**Architecture:** A pure `lib/badges.ts` derives earned badges from the store's tables; earned keys are kept in `manna.settings.badges` so they stick; the app announces new ones with a KATY toast. One `Badge` SVG component draws the medallions.

**Tech Stack:** React 19 + TS + Vite + vitest (app in `Manna/app`); Supabase migrations in `MigraineTracker/supabase/migrations`.

Spec: `docs/superpowers/specs/2026-12-11-achievements-design.md` — the badge tables there (keys, names, riddles, rules) are the exact values.

## Global Constraints

- Badge keys, names, riddles and rules exactly as the spec's two tables.
- Storage: `manna.settings.badges jsonb not null default '{}'`, shape `{ [key]: 'YYYY-MM-DD' }`.
- Badges are never removed once saved.
- Older database (column missing): show derived badges, save nothing, announce nothing; `pat_pat` in localStorage key `manna.badges.pat`.
- Unfound secret badges never show their name or rule — only "???" and the riddle.
- Art: outline `#3F2C1B`, three tones, hand-tuned paths ("smooth and not-obvious-AI-slop").
- Commits: explicit paths only; never `git add -A`; `app/supabase/` (Manna) and the owner's uncommitted MigraineTracker files are not ours.
- Tests: `npx tsc -b && npm test` from `Manna/app` must pass.

### Task 1: The rules and the column

**Files:** Create `MigraineTracker/supabase/migrations/20261211000000_manna_badges.sql`, `Manna/app/src/lib/badges.ts`, `Manna/app/src/lib/badges.test.ts`. Modify `Manna/app/src/lib/types.ts` (`Settings.badges?: Record<string, string>`), `Manna/app/src/lib/store.tsx` (default `badges: {}`; treat a missing column like `katy_look`), `Manna/app/src/lib/mock.ts` (a few earned badges in the demo).

**Produces:**
- `type BadgeKey` (the 24 keys), `type BadgeDef = { key; name; how; secret: boolean; riddle?: string; group: 'giving'|'goals'|'debts'|'habits'|'budget'|'challenges'|'secret' }`, `BADGES: BadgeDef[]` in shelf order.
- `type BadgeData = { txs; categories; goals; goalEntries; debts; balanceChecks; budgets; challenges; settings }`.
- `earned(d: BadgeData, now: string /* YYYY-MM-DD */): Map<BadgeKey, { on: string; why: string }>` — `pat_pat` never derived.
- `newBadges(saved: Record<string,string>, found: Map<...>): { key, on }[]` (in found, not in saved).
- `isFirstRun(saved): boolean` (empty map).

- [ ] Migration: `alter table manna.settings add column if not exists badges jsonb not null default '{}'::jsonb;`
- [ ] Tests first, one `describe` per badge: a dataset that earns it (assert the date and that `why` names the entry/goal/etc.) and one that just misses it. Edge cases: `faithful` ignores the current month; `sabbath` needs a past Sunday after the first entry and ignores balance fixes; `night_owl` uses local time of `created_at`; `loaves` matches item names and the note, case-insensitive, English and Filipino words from the spec; `all_square` needs at least one debt ever; `under_budget` only finished months with budgets; spending counted like `monthTotals` (no fixes, split shares).
- [ ] Implement; run tests; commit "Badges: the rules, and a place to keep them".

### Task 2: The shelf and the medallions

**Files:** Create `Manna/app/src/components/Badge.tsx` (`Badge({ badgeKey, state: 'earned'|'locked'|'secret', size })`), `Manna/app/src/components/Badges.tsx` (`BadgeShelf`, `BadgeSheet`). Modify `Manna/app/src/pages/ChallengesPage.tsx` (shelf under the camp list), `Manna/app/src/index.css` or a new `Badges.css`.

- [ ] One medallion frame (rim, face, optional ribbon by group) + a glyph per badge (24 small drawings: a sheaf, a heart-hand, a lamp, a star, a flag, a target, three flags, an hourglass, a broken chain, balanced scales, a 7-day calendar, a 30 calendar, coins, a peso on scales, a fence, a laurel, four laurels, a tent, 777, an owl/moon, a resting mat, bread and fish, a paw/hand, an empty bowl).
- [ ] Shelf: three per row at 360px, groups in BADGES order, count "9 of 24". Earned = colour + date; locked = faded + `how`; secret unfound = "?" + riddle.
- [ ] Sheet on tap: large medallion, name, `why`, date.
- [ ] Screenshot `/challenges?mock` at 390 and 360, iterate; commit "A shelf of badges".

### Task 3: Earning them

**Files:** Modify `Manna/app/src/lib/store.tsx` or a small hook `Manna/app/src/lib/useBadges.ts` (compare + save + announce), `Manna/app/src/components/Mascot.tsx` or its large users (`Scene.tsx` banner, `CampPage.tsx`) for the 7-tap `pat_pat`, `Manna/app/src/lib/katyReads.ts` (count + newest), `Manna/app/src/lib/version.ts` (0.11.0 with What's new: the camp redrawn, Today's new look, badges).

- [ ] On load and after each save: `found = earned(...)`; first run → save all, one toast "KATY found N badges you'd already earned."; else new ones → save, toast "A badge: <name>." / "N new badges." with "See it" → `/challenges#badges`.
- [ ] `pat_pat`: 7 taps on KATY within 3 s records it (settings or localStorage), with a tiny happy wiggle.
- [ ] Tests for the hook's decision logic (pure part); screenshots of the toast; commit "Badges: KATY tells you when you earn one".
