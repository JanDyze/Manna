# Weekly challenges that grow the camp

Date: 2026-12-10 · Status: approved design (the user chose: a mix picked by KATY, the camp grows, weekly pick 1 of 3,
a built-in catalog; "just proceed")

## Goal

Make Manna fun to come back to, and make that fun pay off in money kept. Each Monday KATY offers three challenges
picked from the person's own spending. They take one. Progress follows their entries with no ticking off. A win adds
something to the camp on Today, and says what it saved.

## Decisions

| Topic | Decision |
|---|---|
| Where challenges come from | A built-in catalog of 7 kinds, tuned to the person's numbers. No Claude call. |
| Rhythm | A week is Monday to Sunday (Manila). Three offers each week; take one, until Thursday's end. One challenge a week. |
| "Usual" | The median of the 8 full weeks before this week. Only entries before the week starts count, so the offers don't move during the week. |
| Measuring | The whole week counts, including days before the challenge was taken. |
| Reward | Each win adds the next camp item (12 in order), then a palm toward Elim's seventy (Exodus 15:27). |
| Losing | No penalty and no streak to break. KATY is kind about it. A missed week leaves nothing in the camp. |
| What a win saved | Shown on the win and summed on the Challenges page. A win with savings offers to put them in a goal. |
| Out of scope | Push notifications for challenges, the connector, Claude-written challenges, more than one challenge a week. |

## The catalog

Each kind has: when it is offered, the target, how progress is read, and what a win "saved". Amounts are rounded to
₱50 (targets) or ₱1 (savings). "Spending" means `expense` entries (history-only ones too, as in the month's
spending total); transfers, giving, income and loan rows (`debt_out`, `debt_in`) don't count. A split counts my share
(its expense row), as elsewhere.

| Kind | Offered when | Title (example) | Won when | Saved |
|---|---|---|---|---|
| `trim_category` | One of the top 3 categories by usual weekly spending, usual ≥ ₱300 | "Food under ₱1,200 this week" | The category's spending this week ≤ target, where target = 80% of usual | usual − actual, at least 0 |
| `skip_place` | A place with spending in ≥ 4 of the 8 weeks, usual ≥ ₱150 | "No Jollibee this week" | No spending at that place all week | the place's usual |
| `no_spend_days` | Always | "2 no-spend days" | That many days with no spending; target = usual no-spend days + 1, between 1 and 4 | usual daily spending × target |
| `goal_push` | An open goal (not closed, not reached) | "₱500 into Emergency fund by Sunday" | Goal entries this week add up to ≥ target. Target = what's left ÷ weeks to the deadline, or 5% of what's left with no deadline; between ₱100 and what's left, rounded to ₱50 | the amount put in |
| `settle_up` | An open split IOU owed to me | "Get Mike's ₱250 back" | It's fully paid back this week (closed and not let go) | the amount paid back this week |
| `log_daily` | Usual logging days < 5 a week | "Log something every day" | An entry on each of the 7 days | 0 ("7 of 7 days") |
| `tithe_early` | The month's tithe is still to give, and the week's Wednesday is in that month | "Set apart your tithe by Wednesday" | The month's tithe is given by Wednesday's end | 0 |

**Picking three.** Score each candidate (bigger usual amounts score higher for spending kinds; `settle_up` scores by
amount; habits score low), then take the best three with at least one spending kind (`trim_category`, `skip_place`,
`no_spend_days`) and no two of the same kind. Last week's kind is skipped when another candidate exists. With fewer
than 3 candidates, offer what there is. A person with under 2 weeks of entries gets only `log_daily` and
`no_spend_days` (no usual yet: target 1 day).

**Early ends.** `goal_push`, `settle_up` and `tithe_early` are won the moment they're reached. The others are decided
when the week ends; until then a broken one shows as lost ("Jollibee on Tuesday. Next week, then.") but is still
recalculated, so deleting a mistaken entry brings it back.

## The camp grows

The nth win earns the nth item, drawn into the Today scene in a fixed place that keeps clear of the jar, the manna and
KATY. Items stay forever (deleting entries later doesn't take them away).

1. a clay lamp by a tent (lit at night) · 2. a water jar · 3. a goat · 4. an omer basket of manna (Exodus 16:16) ·
5. a cooking fire (smoke by day, glow at night) · 6. a tribe's banner (Numbers 2:2) · 7. two sheep · 8. Miriam's
tambourine (Exodus 15:20) · 9. a donkey · 10. a woven rug · 11. a spring with a little pool (Exodus 15:27) ·
12. lambs.

After twelve, each win plants a palm, up to seventy (Elim had "twelve wells of water, and threescore and ten palm
trees"). The Challenges page shows "Palms: 3 of 70".

## Data

New table `manna.challenges`, one row per taken challenge:

| Column | Type |
|---|---|
| `id` | uuid pk |
| `user_id` | uuid, the owner (as other tables, RLS by `auth.uid()`) |
| `week_start` | date, a Monday; unique with `user_id` |
| `kind` | text, one of the 7 kinds |
| `params` | jsonb: `{category_id?, place_id?, goal_id?, debt_id?, days?}` |
| `title` | text, as offered (1–80 characters) |
| `target` | numeric(14,2), nullable (habit kinds) |
| `usual` | numeric(14,2), nullable |
| `status` | text: `active`, `won` or `missed` |
| `saved` | numeric(14,2), set when won |
| `reward` | int, the item number the win earned (1–12 for items, 13+ for palms), set when won |
| `finished_at` | timestamptz |
| `created_at` | timestamptz default now() |

No foreign keys into `params`: a deleted category, place, goal or IOU leaves the challenge as history; progress for
an active one whose subject is gone shows "That one's gone; skip to next week." Skipping a week's offers isn't
stored: it's kept on the device (localStorage), like "What's new seen".

The app loads `challenges` as an optional table (as the gallery and KATY's chats), so it opens before the migration.

## The app

- **`app/src/lib/challenges.ts`** (pure, tested): `weekOf(date)`, `usualWeeks(data, weekStart)`,
  `offers(data, weekStart, lastKind?)`, `progress(challenge, data, today)` → `{state: 'on' | 'won' | 'lost', value,
  target, line, daysLeft}`, `settle(challenge, data, today)` → the patch to store when it ends (status, saved,
  finished_at), `rewardFor(n)` → `{n, name, kind: 'item' | 'palm'}`, and `CAMP_ITEMS`.
- **Today, a "This week" card** below the spending card:
  - offers (not taken, not skipped, before Friday): three rows, each with its title and a short why ("you usually
    spend ₱1,500 on food"); tap one, then **Take it**; "Not this week" skips;
  - active: the title, a progress bar and line ("₱640 of ₱1,200 · 3 days left");
  - won: KATY's cheer, the item earned, "You kept ₱420", and **Put it in a goal** when saved > 0 and a goal is open
    (opens the goal's Add money with the amount filled in);
  - missed: a kind line and "New ones on Monday";
  - Friday to Sunday with nothing taken: hidden.
  - The card links to **/challenges**.
- **Ending a challenge.** When Today (or /challenges) opens, an active challenge that is won early or whose week has
  ended is saved with `settle()`. The win's reward is the number of earlier wins + 1.
- **/challenges page:** total kept by challenges, the camp's items (each with the challenge and date that earned it,
  and the items still to come as outlines), palms "n of 70", and past weeks (won or missed).
- **Scene:** a new prop `camp: number` (the number of wins) draws items 1..min(n, 12) and palms for the rest.
- **KATY on Today (`mood()`):** after the stale IOU line and before the tithe: offers waiting on Monday–Thursday:
  "New challenges are in. Want one?"; won this week: "We did it! A {item} for the camp."; active and close (≥ 80% or
  one day left and on track): "Almost there: {line}." Action `cheer` for a win, `nod` otherwise.
- **KATY in chat:** the context gains `challenge: {title, line, state}` for this week, and the mascot prompt says she
  can mention it when asked how the week is going. She doesn't start or skip challenges.
- **Mock data** (`?mock`): five past wins, so the demo camp shows items.
- **What's new 0.10.0.**

## Errors and edge cases

- Two devices take a challenge in the same week: the unique key refuses the second; the app reloads and shows the
  one that was taken.
- An entry edited after a challenge ended doesn't change its result.
- A week with no entries at all still counts for `no_spend_days`; a new person's first week has no `usual`, so the
  savings line is left out.
- Time zone: weeks and days follow the app's `today()` (Manila).

## Testing

- Unit tests for `challenges.ts`: usual (median, only before the week), each kind's eligibility, target and progress,
  picking three (variety, a spending kind, last week's kind skipped, a new person), early wins, lost-then-restored,
  `settle()` savings, `rewardFor()` past 12.
- `mood()` lines and their priority.
- The migration checked by reading and, if Docker is on, run locally.
- `tsc` and the full suite; a look at Today and /challenges with `?mock` if a browser is available.

## Added 2026-12-10: the Camp view and dressing KATY (the user asked for both)

### The Camp view (`/camp`)
- A full-screen page that is only the scene: the whole camp at the current time of day, with every item won and
  palms, no cards over it. A close button (top left) goes back; a small "Challenges" link at the bottom opens
  /challenges; KATY stands in the camp (the Mascot, in her current look).
- On a phone in portrait the scene is framed so the whole ground (all 400 viewBox units wide) shows, the sky fills
  the space above it, and nothing is cropped at the sides.
- Tapping an item shows a small label above it: "Goat · Dec 14 · No Jollibee · kept ₱420" (the challenge that earned
  it). Tapping elsewhere hides it. Palms show "Palm 3 of 70" with the same details.
- Opened from a small "See the camp" button on the Today scene and from the Challenges page's camp section.

### Dressing KATY
- KATY's look = a cape colour plus up to three accessories (one for the head, one for the face, one at the neck),
  drawn into her SVG so they move with her in every action.
- Capes: Navy (her own), Olive and Clay are free. Accessories and more capes unlock with challenge wins:

| Wins | Unlocks |
|---|---|
| 1 | a sampaguita flower (head) |
| 2 | Teal cape |
| 3 | a salakot (head) |
| 4 | Rose cape |
| 6 | round glasses (face) |
| 8 | Gold cape |
| 10 | a woven headband (head) |
| 12 | a star pin (neck), the logo's morning star |
| 15 | Night-sky cape (deep blue with little stars) |
| 20 | a crown of olive leaves (head) |

- Stored on `manna.settings.katy_look jsonb not null default '{}'` as `{cape?: string, head?: string, face?: string,
  neck?: string}`; missing keys mean her own look. Unknown or still-locked keys are ignored when drawing.
- **Dress KATY** sheet: KATY large in the middle with the chosen look (she does `happy` on each change), cape
  swatches, and a row per slot (None + each accessory). Locked ones are faint with "Win 3 challenges". Save applies
  everywhere at once. Opened from Settings (a "KATY's look" row), the Challenges page and the Camp view.
- A win that unlocks something says so on the win card: "And KATY can wear a salakot now."

## Added 2026-12-11: match the reference art

The user's target: `docs/superpowers/specs/assets/camp-reference.png` (three phones: the Camp by day, the Camp by
night, Today). "Keep on working til you meet this." Where the reference and earlier sections disagree, the reference
wins for looks; data and behaviour stay as built.

### The Camp (screens 1 and 2)
- One portrait screen, no sideways panning: the whole camp fits.
- Header: round cream × (left) and shirt (right) buttons; centred "Manna" wordmark and "Tap anything to see what earned it."
- Sky in the top ~30%: by day a warm pale sky, a friendly cartoon sun with rays, soft clouds; at night deep navy, many
  stars and sparkles, a crescent moon. Dawn and dusk blend between, as the Scene's palette does.
- Horizon: soft layered pink-sand mountains, many palms along the horizon and both sides.
- Mid: big dark goat-hair tents left and right (doors glow warm at night).
- Ground (lower ~60%): warm sand with manna flakes scattered everywhere, grass tufts and small stones; the earned items,
  large and detailed with soft dark outlines like KATY's, each in its own spot: oil lamp, water jar, goat, omer basket of
  manna, cooking fire (logs, flame, warm glow on the sand), tribe's banner with a wheat emblem, two fluffy sheep,
  tambourine, donkey with a red saddle cloth, patterned red rug, spring pool ringed with stones, two lambs. Palms past 12
  wins join the horizon and sides.
- Foreground: KATY large (about 40% of the width) bottom left, in her saved look; the golden pot, big and full of
  manna, bottom right.
- Bottom centre: a cream pill "Challenges" with an open-book icon.
- At night the same camp in cool tones; the fire, lamp and tent doors glow.

### Today (screen 3)
- The header banner shows the camp at sunrise (palms, tents, dunes) with KATY and her speech bubble beside her.
- "Available now" (the free-to-use card): the amount large and centred, with laurel sprigs either side; the accounts
  row stays below it.
- The month's spending card: a donut of the month's spending by category (top 3 categories + Others, with a legend of
  amounts) and the budget % in its middle, beside the cumulative line chart with light axis labels.
- The "This week" win card: title, a green "Won" pill, "You kept ₱420", the earned item's drawing on the right with a
  sparkle, and "Put it in a goal" (gold) and "See the camp" (cream) side by side.
