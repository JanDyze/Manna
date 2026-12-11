# Achievements (badges) — design

Date: 2026-12-11. Asked for by the owner: "also achievements, like giving or achieving a goal or something. or even easter egg achievements". Choices made: a badge on a shelf is the reward (the camp stays the reward for challenges); secret badges show as ??? with a riddle from KATY.

## What the owner sees

- **A shelf of badges** on the Challenges page, under the camp list: hand-drawn round medallions in a grid, three across at 360px. Earned ones are in colour with the date; not-yet-earned ones are a faded outline with their name and how to earn them; secret ones not yet found show "???" and KATY's riddle.
- Tapping a badge opens a small sheet: the medallion large, its name, what earned it ("Your first gift: ₱500 to Church, Nov 3"), the date.
- **When one is earned**, KATY (in her look) says so in a toast: "A badge: First fruits." with a "See it" action to the shelf. If several are earned at once, one toast: "3 new badges."
- **The first time** badges appear (after this update), everything already earned from past entries is put on the shelf quietly, with one toast: "KATY found 9 badges you'd already earned."
- Badges are never taken away.

## The badges

Visible (18):

| key | name | earned when |
|---|---|---|
| first_gift | First fruits | the first giving entry |
| cheerful_giver | Cheerful giver | 10 giving entries |
| faithful | Faithful | the month's tithe fully given 3 calendar months in a row (per `tithe()`), months before this one |
| christmas_giver | Christmas giver | a giving entry dated Dec 25 |
| first_goal | A place to aim | the first goal made |
| goal_reached | Reached it | a goal's saved amount reaches its target |
| three_goals | Three for three | three goals reached |
| ahead_of_time | Ahead of time | a goal reached on or before its target date |
| clean_slate | Clean slate | the first debt closed or paid off |
| all_square | All square | had a debt before, and now nothing open either way |
| week_logged | A week of it | entries on 7 days in a row |
| month_logged | A month of it | entries on 30 days in a row |
| first_check | Counted | the first balance check |
| to_the_peso | To the peso | a balance check where recorded equals actual |
| under_budget | Kept within | a finished month with budgets where spending ≤ the budget total |
| first_win | First win | the first challenge won |
| four_wins | Four wins | 4 challenges won |
| camp_complete | The whole camp | 12 challenges won |

Secret (6), shown as ??? with the riddle until found:

| key | name | riddle | earned when |
|---|---|---|---|
| sevens | Seven sevens | Perfection, three times over. | an entry of exactly ₱777 |
| night_owl | Midnight manna | The camp sleeps, but you don't. | an entry created between 00:00 and 03:59 local time (`created_at`) |
| sabbath | Sabbath rest | On the seventh day… | a past Sunday with no expense entries, after the first entry ever |
| loaves | Loaves and fishes | Five and two. | one entry whose items (or note) mention both bread (bread, tinapay, pandesal, loaf) and fish (fish, isda, tuna, bangus, tilapia, sardines) |
| pat_pat | Pat pat | She likes a little attention. | tapping KATY 7 times within 3 seconds, on the camp's KATY (on Today a tap opens her chat at once) |
| zero | Content | Nothing left, nothing lacking. | a balance check where actual is exactly ₱0 |

## How it works

- **`lib/badges.ts`** (pure, tested): `BADGES` (key, name, how, secret, riddle, glyph), and `earned(data, now) → Map<key, { on: date, why: string }>` computed from the store's tables. Each rule returns the date it first became true and a one-line reason, or nothing. `pat_pat` is never derived; it is only recorded.
- **Kept, not recomputed**: earned badges are saved in `manna.settings.badges` jsonb, `{ key: 'YYYY-MM-DD' }` (migration `20261211000000_manna_badges.sql`, default `'{}'`). On load the app compares `earned()` with the saved map; new keys are saved and announced. The save is `manna.add_badges(p jsonb)` (`badges = badges || p` in one statement, returning the whole map), one write at a time, so two saves at once never drop each other's badges; a database without the function is treated like an older database. This makes badges stick even when the condition stops being true (all_square), and lets `pat_pat` be recorded directly.
- **First run**: if `settings.badges` is empty and `earned()` finds several, save them all and show the single "found N" toast.
- **Older database** (no `badges` column): the shelf still shows what `earned()` finds; nothing is saved or announced; `pat_pat` lives in localStorage, per user id. Same pattern as `katy_look`.
- **Medallions**: one `Badge` SVG component — a round medallion with a rim (gold for earned, faded for not yet), a ribbon for giving/goal ones, and a glyph per badge drawn in the camp's style (outline `#3F2C1B`, three tones). Secret unfound: a plain rim with "?".
- KATY knows the badges: `katyReads` gets the count and the newest one, so she can mention them.
- "What's new" 0.11.0 lists the camp redraw and badges.

## Testing

`badges.test.ts`: each rule with a minimal dataset, true and false cases, the date chosen, never-recomputed behaviour (diff of saved vs earned), first-run batching, the riddles not leaking names for unfound secrets.
