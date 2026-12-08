# Manna — faithful money journal

A mobile-first web app (installable PWA) for tracking spending, budgets, bills, giving and loans, to be a faithful steward of God's provision. It's built the same way as Might, and it shares the same database and logins.

- `app/`: Vite + React + TypeScript frontend
- the database: Manna's migration lives with Might's in `../MigraineTracker/supabase/` (one shared OneDyze stack for every app)
- `assets/`: logo and mascot sources (`logo/README.md` has the logo's meaning and colours; `mascot/mascot-actions.html` previews the mascot's 10 actions)

## The theme: morning in the camp (Exodus 16)

The Today screen is a living scene of the Israelite camp in the wilderness:

- **Manna on the sand is this month's budget.** The ground starts covered, and flakes are gathered up as you spend. Over budget, the ground is bare and cracked and the sun burns hot.
- **The sky follows the clock, minute by minute:** night, dawn with the morning star (the logo's star), midday, sunset, dusk, then night again with the moon, stars and glowing tents. The sun and moon cross on arcs.
- **Manna falls with the dew in the night** (Numbers 11:9), and in the morning it lies glistening on the ground (Exodus 16:13–14). Clouds gather when spending runs ahead of an even pace through the month. In December a parol hangs on a tent.
- **The palms are Elim's** (Exodus 15:27). The layers drift apart a little as you scroll.
- **The golden pot of manna** (Hebrews 9:4) was laid up before the LORD so later generations would remember His provision (Exodus 16:32–34). Here it stands for your savings, provision laid up wisely (Proverbs 21:20). It fills as your goals grow, and tapping it opens Goals.
- **Quail come in at evening** (Exodus 16:13) when income arrived in the last few days. They take a few quick beats, then glide, and they cross only now and then.
- **The mascot is KATY: Keeper of All Thy Yield.** The name also nods to *katiwala*, Tagalog for steward, the one entrusted with someone else's goods. She has the warmth of a caring older sister, but she never calls herself “ate”: she is just KATY. KATY reacts:
  - it waves in the morning;
  - it looks alert when a bill is due within 3 days, or today, or is late;
  - it worries when you're over budget;
  - it cheers on payday;
  - it shows a heart once the tithe is given;
  - it sleeps after 10 pm.

Its line in the speech bubble says why.

## First run

A new user goes through a short setup: welcome, then:
1. where their money is (with starting balances);
2. which categories they spend on (all ticked by default);
3. a monthly plan (Food, Transport, Bills and Groceries come pre-filled);
4. their tithe (10% by default);
5. done.

KATY talks you through each step:: the words type out in a speech bubble with soft kalimba notes on a five-note scale (made in the browser, no audio files) while her mouth moves; the speaker button mutes it. Every step starts filled in, so tapping Continue is enough, and Skip keeps the defaults. Settings → "Walk through setup again" reopens it to edit.
The finished time is saved in `settings.onboarded_at`. Anyone who already has entries is treated as set up.

## Talking to KATY (Claude)

The + button (and KATY or "Ask KATY" on Today) opens KATY's sheet. Say what happened in plain words (Taglish works),
"lunch 180 gcash, jeep 26, sent Mama 2,000", or send up to 4 photos of receipts. KATY saves complete entries at once,
each with **Undo** and **Change**; when something essential is missing (the amount, what it was for, a transfer's
account, or a likely duplicate) she asks one question with buttons to tap. She uses your usual account (the one you
used most for that kind in the last 60 days) when you don't name one, and reads receipts into the store, the total and
every item. "Fill it in myself" opens the step-by-step form. Saving and undo live in `app/src/lib/record.ts`; the
conversation in `app/src/components/capture/` and `app/src/lib/katy.ts`.

Beyond entries, KATY sets things up and answers from your figures, with Claude or on the phone alone:
"new goal laptop 40k by June", "ipon 1000 for the laptop goal", "new bill Netflix 549 monthly on the 15th",
"Ana paid me back 500", "budget food 6000", "paid Meralco"; and "how much is left for food?", "who owes me?",
"how are my goals?", "magkano pera ko?", "what bills are due?", "how much is my tithe?". Each has Undo like an entry.
The figures come from `app/src/lib/katyReads.ts`. Conversations are kept (`katy_chats`): the clock in KATY's
header, or Settings → Past chats with KATY, lists them to read again or carry on.

The Anthropic key never goes in the app. It lives with the Edge Function `manna-mascot`
(`MigraineTracker/supabase/functions/manna-mascot/`), which uses `claude-haiku-5-5` by default (`MANNA_MODEL`).

**Monthly limit:** each person gets `MANNA_AI_MONTHLY_LIMIT` units a month (default 100; a message is 1, plus 1 per
photo), counted in `manna.ai_usage` by the function before Claude is called (migration
`20261201000000_manna_ai_usage.sql`). `MANNA_AI_UNLIMITED` (comma-separated user ids or emails) lifts the limit for your
own account. Over the limit, or offline, the phone's own reader takes over and nothing saves without a tap.

- **Local:** copy `MigraineTracker/supabase/functions/.env.example` to `.env` (git-ignored) and put your key in it.
  Then from `MigraineTracker` run `npx supabase functions serve --env-file supabase/functions/.env` while the stack is up.
- **Cloud:** `npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-... MANNA_AI_UNLIMITED=<your user id>` then
  `npx supabase db push` and `npx supabase functions deploy manna-mascot`.

In demo mode (`?mock`), a small rule-based reader stands in for Claude, so you can try it without a key (its entries
always wait for a tap).

## Try it now (no database needed)

```sh
cd app
npm install
npm run dev -- --host
```

Open http://localhost:5181/?mock for sample data. Nothing is saved in this mode.

- `?mock=over` shows an over-budget month.
- `?mock=new` shows a first-time user, starting at setup.
- Add `&hour=6`, `&hour=18.6` or `&hour=23` to see the scene at any time; fractions work.
- `?mock=off` leaves demo mode.

## The database: one stack for every app

Manna shares the OneDyze Supabase project with Might (and Kept), so it also shares Might's local stack.
Its tables live in their own `manna` schema; logins are shared, so sign in with your Might account.

- Migrations in `MigraineTracker/supabase/migrations/`: `20261117000000_manna_schema.sql`, `20261118000000_manna_onboarding.sql`, `20261118000100_manna_no_bank_default.sql`, `20261118000200_manna_notes.sql`, `20261118000300_manna_balance_checks.sql`, `20261118000400_manna_receipts.sql`, `20261118000500_manna_connector_keys.sql`, `20261120000000_manna_notifications.sql`, `20261130000000_manna_places_items.sql`, `20261201000000_manna_ai_usage.sql`, `20261202000000_manna_gallery.sql`
- `MigraineTracker/supabase/config.toml` exposes `manna` and allows Manna's dev address (port 5181) for sign-in redirects
- `app/.env.local` points at the same local API and key as Might

### Local (Might's Docker stack)

```sh
cd MigraineTracker
npx supabase migration up      # adds the manna schema; Might's data stays
npx supabase stop
npx supabase start             # restart so the API serves the new schema
cd ../Manna/app
npm install
npm run dev -- --host          # http://localhost:5181
```

### Cloud (OneDyze)

From `MigraineTracker`, `npx supabase db push` now sends Manna's migration too (it only creates the
`manna` schema; nothing of Might's or Kept's changes). Then, in the dashboard:

1. Project Settings → Data API → Exposed schemas: add `manna` (keep the others).
2. Authentication → URL Configuration: add Manna's address under Redirect URLs (and as a Google origin if you use Google sign-in).
3. Put the cloud URL and anon key in Manna's deploy settings.

| Table | What it holds |
|---|---|
| `settings` | Currency and tithe percentage (one row per user) |
| `accounts` | Wallet, GCash, bank, card, savings; each with a starting balance |
| `categories` | Expense, income and giving categories |
| `budgets` | A monthly limit per expense category |
| `recurring` | Bills and regular income, with the next due date |
| `transactions` | Every movement of money: expense, income, giving, transfer, loan money out or in |
| `people` | People: the ones in your loans, and who money goes to or comes from (with an optional photo) |
| `places` | Stores and establishments money goes to or comes from (with an optional photo) |
| `debts` | Each loan: who, which way, how much, due when |
| `goals` | Savings goals |
| `goal_entries` | Money put into or taken out of a goal |
| `notes` | KATY's notes |
| `balance_checks` | Month-end checks |
| `connector_keys` | Links that let Claude reach your Manna (hashed, revocable) |
| `notify_settings` | What reminders each person wants: evening summary, alerts, email |
| `push_subscriptions` | The devices that get push notifications |
| `notify_log` | Which summaries and alerts were sent, so each goes out once |

Every row belongs to one user and only they can read or change it (row-level security). A trigger also
stops a row from pointing at someone else's account or category. The first sign-in runs
`manna.ensure_defaults()`, which creates a Wallet and a GCash account and starter categories (setup then asks which bank you use).

## Manna in Claude (MCP)

Manna is also an MCP server, so Claude itself (claude.ai, the desktop and mobile apps) can read and record your Manna:
"how much is left for food this month?", "who still owes me?", "paid Meralco 1,850 from BDO", "Ana paid back 500".
It's the Edge Function `manna-mcp` (`MigraineTracker/supabase/functions/manna-mcp/`), stateless Streamable HTTP, with no extra packages.

**Connecting:** Settings → Claude → "Make a link for Claude" gives a private link,
`https://<project>.supabase.co/functions/v1/manna-mcp/mk_…`. In Claude, Settings → Connectors → Add custom connector,
name it Manna and paste the link. The `mk_` key in the link says whose Manna it is: only its SHA-256 hash is stored
(`manna.connector_keys`), it's shown once, and it can be revoked from the same screen (it stops working within a minute).
Up to 5 links at once. The key also works as `Authorization: Bearer mk_…` for clients that send headers.

**Tools: full access.** Claude can do everything the app can (49 tools).

- Everyday (`tools.ts`): `overview` (start here), `get_setup`, `list_entries`, `spending_report`, `list_bills`, `list_loans`,
  `list_goals`, `list_notes`, `add_entry`, `update_entry`, `pay_bill`, `record_loan`, `record_loan_payment`, `add_to_goal`,
  `add_note`, `update_note`.
- Everything else (`manage.ts`): entries (`get_entry` with a receipt-photo link, `delete_entry`, `remove_receipt_photo`);
  accounts (`list_accounts`, `add_account`, `update_account`, `delete_account` with `move_entries_to`); categories and budgets
  (`list_categories`, `add_category`, `update_category`, `delete_category`, `set_budget`); bills (`add_bill`, `update_bill`
  incl. pause, `delete_bill`); people and loans (`add_person`, `update_person`, `delete_person`, `update_loan` incl. close/reopen,
  `delete_loan`); goals (`add_goal`, `update_goal`, `delete_goal`, `list_goal_entries`, `update_goal_entry`, `delete_goal_entry`);
  `delete_note`; `update_settings` (tithe %, currency, setup done); the month-end check (`list_month_checks`,
  `record_month_check`, `delete_month_check`); and connector links (`list_connector_links`, `update_connector_link` to rename or revoke).

Deletes are permanent and behave like the app's own (deleting a loan deletes its entries; deleting an account needs
`move_entries_to` when entries use it). They carry MCP's `destructiveHint`, and the server's instructions tell Claude to
confirm before deleting, to confirm implied entries, and to report back exactly what it saved. Making a new link stays
in the app, because a key is shown only once.

**How it stays one person's:** the function runs with the service role, and every read and write is pinned to the key's
owner by `user_id`; the same-owner triggers still refuse a row pointing at someone else's account or category.
The money maths (`money.ts`) is a port of `app/src/lib/money.ts` and `dates.ts`, so Claude sees the same figures as the
app; change both together. "Today" is Philippine time (`MANNA_TZ`, default `Asia/Manila`).

**Deploying (cloud):**

```sh
cd MigraineTracker
npx supabase db push                                       # adds connector_keys
npx supabase functions deploy manna-mcp --no-verify-jwt    # Claude sends no Supabase login; the key is the login
```

`config.toml` already sets `verify_jwt = false` for `manna-mcp`. No secret to set: Supabase gives the function its URL and service key.

**Trying it locally:** `npx supabase migration up`, then `npx supabase functions serve`, make a link in the local app
(it'll point at `http://127.0.0.1:54321/…`). Claude on the web can't reach your machine, so test with the MCP Inspector
(`npx @modelcontextprotocol/inspector`, transport "Streamable HTTP", paste the link) or Claude Desktop through
`npx mcp-remote <link>`.

## Reminders (push notifications and email)

Settings → Reminders. KATY reaches the person outside the app:

- **Each evening** at their hour (5–11 PM, default 9): the day in a line: spent, what's left for the month and a day's share of it, tomorrow's bills. On their chosen weekday (default Sunday) the **week's** summary comes instead, and on a month's last day the **month's**, with the tithe and a nudge to close it. One notification an evening.
- **Alerts**, 8 AM to 10 PM only, each once: a bill due tomorrow, today, or late; a budget at 80% or over (and the whole plan over); a loan due (what you owe: the day before and on the day; what you're owed: on the day); a note on its remind day; a card with less than a tenth of its limit left. Several at once arrive as one notification.
- **Email** (optional): the week's and month's summaries, and the alerts, to the sign-in address.

Tapping a notification opens the page it's about. Turning reminders on is per device; what's sent is per person. Signing out turns this device off.

**How it works:** the app subscribes the device with Web Push (`app/src/lib/push.ts`, `public/sw.js`) and saves it through `manna.save_push_subscription()`. Every hour pg_cron runs `manna.notify_tick()`, which calls the Edge Function `manna-notify` (`MigraineTracker/supabase/functions/manna-notify/`). The function works out what's due (`compose.ts`, using the same money maths as `manna-mcp`), sends it, and writes each one to `manna.notify_log` so it goes out once. The Web Push encryption and VAPID signing (`webpush.ts`) use plain WebCrypto, so no packages are needed. Email goes through [Resend](https://resend.com). Migration: `20261120000000_manna_notifications.sql`.

**Phones:** Android with Chrome works from the browser or the installed app. iPhone and iPad need iOS 16.4 or later and Manna added to the Home Screen; the sheet says so.

**Setting it up (cloud), once:**

```sh
npx web-push generate-vapid-keys            # keep these; changing them later strands every device
cd MigraineTracker
npx supabase db push                        # tables, the RPC, pg_cron/pg_net and the hourly job
npx supabase secrets set VAPID_PUBLIC_KEY=… VAPID_PRIVATE_KEY=… VAPID_SUBJECT=mailto:you@example.com MANNA_NOTIFY_SECRET=<long random string>
# optional email:  npx supabase secrets set RESEND_API_KEY=re_… MANNA_EMAIL_FROM="KATY from Manna <katy@yourdomain>" MANNA_APP_URL=https://<manna's address>
npx supabase functions deploy manna-notify --no-verify-jwt
```

Then in the dashboard's SQL editor, tell the hourly job where to call and with which secret (the same `MANNA_NOTIFY_SECRET`):

```sql
select vault.create_secret('https://<project>.supabase.co/functions/v1/manna-notify', 'manna_notify_url');
select vault.create_secret('<MANNA_NOTIFY_SECRET>', 'manna_notify_secret');
```

Until both are in Vault the job does nothing. Without `RESEND_API_KEY` the email switches say email isn't set up. Resend's test sender (`onboarding@resend.dev`) only delivers to your own Resend account's address; verify a domain to send from your own.

**Locally:** put the same keys in `MigraineTracker/supabase/functions/.env` (see `.env.example`), run `npx supabase functions serve`, and use `http://supabase_kong_MigraineTracker:8000/functions/v1/manna-notify` as the Vault URL (the database reaches the gateway inside Docker). Push needs the service worker, so try it on `npm run build && npm run preview`, not the dev server. To run a round by hand: `select manna.notify_tick();`, and the reply is in `net._http_response`.

## Deploy

The same as Might: Cloudflare Workers static assets.

If the release adds a migration, run `npx supabase db push` (from `MigraineTracker`) before deploying the app, so the app never asks for a table the database doesn't have yet. (A missing `gallery` table alone doesn't stop the app from opening; it just shows an empty gallery.)

1. `cd app && npm run build && npx wrangler deploy`. The build needs the cloud values in `app/.env.production.local`
   (`VITE_SUPABASE_URL=https://<project>.supabase.co` and `VITE_SUPABASE_ANON_KEY=` the publishable key). Vite prefers
   it over `.env.local` for builds only, so `npm run dev` stays on the local database. Without it the build points at
   `127.0.0.1:54321` and the deployed app can't sign in. Check with
   `grep -o 'https://[a-z]*\.supabase\.co\|127.0.0.1:54321' dist/assets/*.js` before deploying.
2. Or connect the repo in Cloudflare with these settings:
   - root `app`
   - build command `npm run build`
   - output directory `dist`
   - environment variables `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` and `NODE_VERSION=22`

The PWA works offline for opening the app, but saving needs a connection.

## What's where

| Screen | File |
|---|---|
| Today (the camp scene, balances, spending, tithe, bills, owed) | `app/src/pages/TodayPage.tsx`, `app/src/components/Scene.tsx` |
| Add or edit an entry | `app/src/pages/AddPage.tsx` |
| Activity, by day, with filters and search | `app/src/pages/ActivityPage.tsx` |
| Plan: budgets, bills, goals | `app/src/pages/PlanPage.tsx`, `app/src/pages/plan/` |
| Owed and loan detail | `app/src/pages/OwedPage.tsx`, `app/src/pages/DebtPage.tsx` |
| Settings: accounts, tithe, categories, theme | `app/src/pages/SettingsPage.tsx` |
| First-run setup | `app/src/pages/OnboardingPage.tsx` |
| Talking to the mascot | `app/src/components/MascotChat.tsx`, `app/src/lib/assistant.ts`, `../MigraineTracker/supabase/functions/manna-mascot/` |
| Reminders (push, email) | `app/src/components/Reminders.tsx`, `app/src/lib/push.ts`, `app/public/sw.js`, `../MigraineTracker/supabase/functions/manna-notify/` |
| Manna in Claude (MCP server, connector links) | `../MigraineTracker/supabase/functions/manna-mcp/`, `app/src/components/ConnectClaude.tsx` |
| What the mascot does and says; verses | `app/src/lib/words.ts` |
| Money maths | `app/src/lib/money.ts` |
| Data loading and saving (and demo data) | `app/src/lib/store.tsx`, `app/src/lib/mock.ts` |

## Bank and e-wallet logos

Accounts named after a bank or e-wallet (BDO, BPI, Metrobank, Landbank, UnionBank, Security Bank, PNB, RCBC, China Bank, GCash, Maya, GoTyme, SeaBank, CIMB, MariBank, Wise) show that brand's logo, and setup offers them as chips. The tiles live in `app/src/assets/banks/` (list in `app/src/lib/banks.ts`); `assets/banks/` keeps the originals, their sources and the script that makes the tiles. The logos are their owners' trademarks, used only to label your own accounts.

## Who, where, and the breakdown

On the Category step of an entry (spending, money in, giving), **Where did you spend it?** (or **Where from?**) and **For or with someone?** (or **Who sent it?**, **Given to**) take a place and a person. Type a name or tap one used before; a new name is added when the entry is saved. The round picture beside each box chooses their picture (see below).

On the Details step, **Break down this total** splits the amount into items, each with its own category ("Rice ₱320, Groceries; Shampoo ₱240, Shopping"). The items can add up to less than the total (the rest stays under the entry's category) but not more. Budgets and the plan count each item under its own category (`categoryShares` in `app/src/lib/money.ts`, mirrored in `manna-mcp/money.ts`).

**Activity → Insights** ranks where you spend the most, who you spend on or send to, who you receive from, and the items you buy most, for this month, 3 months, this year or all time. Tap a person or place to see their totals and recent entries, rename them, or change their picture.

Columns: `transactions.place_id`, `transactions.person_id`, `transactions.items` (jsonb), `people.photo_path`, and the `places` table. Photos go in the same private `manna-receipts` bucket as receipts (migration `20261130000000_manna_places_items.sql`).

## Pictures and My gallery

Places, people, entries and breakdown items can each wear a picture. Tap any round or square picture (beside **Where?** and **Who?**, on an item in the breakdown, the **Picture** row on an entry's Details step, or the big picture on a person or place in Insights) and choose from four tabs:

- **Icons**: Manna's own icon set, searchable, with a suggestion from the name ("Rice" → a rice bowl).
- **Logos**: starter tiles for common Philippine stores, food chains, malls, transport and billers (`app/src/lib/brands.ts`), drawn by the app as a colored tile with the brand's initials, plus the banks and e-wallets, which use the same logo images as accounts (see below). A new place named after one gets its tile by itself; places without a picture show it too.
- **My gallery**: your own photos, kept once and reused anywhere.
- **Photo**: take or choose a new photo; it goes into the gallery and becomes the picture.

Without a pick, places show their brand tile (if any) or initials, people their initials, and entries and items the icon their words point to. **Settings → My gallery** lists your images: add several at once, give each a label, or delete one (Manna says what still uses it; those go back to their icon or initials).

Stored as one short value on `places.picture`, `people.picture`, `transactions.picture` and each item's `picture` in `transactions.items`: `icon:<name>`, `brand:<key>` or `gallery:<id>`. Gallery rows live in `manna.gallery`; the files sit in the private `manna-receipts` bucket in your own folder (migration `20261202000000_manna_gallery.sql`). When the migration runs, existing place and person photos (`photo_path`) become gallery images and those places' and people's picture; `photo_path` is still written for older app versions. Choosing "No picture" or deleting the gallery image clears it too.

## Receipt photos

Snap a receipt and KATY fills in the entry.

- **Quick capture:** the camera button beside "Tell KATY" on Today, the camera in KATY's chat, or "Scan a receipt" on the Add page. The phone offers both the camera and the gallery.
- **What happens:** the photo is shrunk on the phone (about 1280px JPEG), and KATY (Claude, through `manna-mascot`) reads the total actually paid, the store, the date and the payment method. She proposes one entry; nothing is saved until you check it. On the Add page she fills the form in instead.
- **Where it's kept:** the private Storage bucket `manna-receipts`, in your own folder (`<user id>/…`). Storage policies only let you read or change your own folder (migration `20261118000400_manna_receipts.sql`). The path is on `transactions.receipt_path`; notes can carry a photo too (`notes.image_path`).
- **Seeing it later:** entries with a receipt show a small receipt mark in Activity. Open the entry to see, replace or remove the photo. Deleting the entry deletes the photo.
- **Demo mode:** KATY can't read pictures there, so she keeps the photo and asks you to type the total.
- **Needs** `ANTHROPIC_API_KEY` set for the function, the same as chatting with KATY.

## KATY's notes

Tell KATY "take note…" (or tap + on the notes page) to keep something in mind without moving money: "Jonathan asked if I could help with his father's medicine; not yet." Notes can name a person, an amount and a day to bring it up. They show on Today under "KATY remembers", KATY's bubble mentions them on their day, and Claude reads the open ones so you can ask "what did Jonathan ask?". Table: `notes` (`20261118000200_manna_notes.sql`).

## Month-end check

In the last days of a month (and the first days of the next) Today shows "Close November". The check (also in Settings) asks what each account really holds, shows the difference from the record per account, and lets you record it as spending you forgot to log, money in you forgot to log, or leave it with a note. Below it is the month's plan against actual, category by category. Past checks are kept. Table: `balance_checks` (`20261118000300_manna_balance_checks.sql`).

## Scripture

Every verse in the app is the King James Version (public domain), checked word for word against the KJV text, with "LORD" in capitals where the printed KJV has it. Each one is used in keeping with its context; `app/src/lib/words.ts` lists them.
