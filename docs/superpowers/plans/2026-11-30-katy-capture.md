# KATY Capture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make KATY the main way to add entries: type or send photos, complete entries save automatically with Undo, missing details are asked with tap-to-answer chips, and a server-enforced monthly limit caps Claude usage.

**Architecture:** The `manna-mascot` Edge Function stays stateless. It counts usage first, then asks Claude for a structured `respond` tool call (reply, ready/needs entries, photo uses). The app decides what is ready (`checkReady`), saves through one shared function (`recordEntry`) that returns an `UndoRecord`, and shows saved and draft cards in a new capture sheet that replaces `MascotChat`.

**Tech Stack:** React 19 + TypeScript + Vite 8 (app, `C:\Dyze\Manna\app`), Supabase Postgres + Deno Edge Functions (`C:\Dyze\MigraineTracker\supabase`), Claude Messages API, Vitest (new, unit tests), Playwright-core (new, end-to-end script).

Spec: `docs/superpowers/specs/2026-11-30-katy-capture-design.md`.

## Global Constraints

- Model: `MANNA_MODEL`, default `claude-haiku-5-5`.
- Monthly limit: `MANNA_AI_MONTHLY_LIMIT`, default `100` units per user per month; a message costs `1 + number of photos`; month boundaries in `Asia/Manila`.
- Allowlist: `MANNA_AI_UNLIMITED`, comma-separated user ids or emails; still counted, never refused.
- At most 4 photos per message; each image ≤ 2,800,000 base64 characters; types `image/jpeg`, `image/png`, `image/webp`.
- History sent: last 8 turns, text only. Duplicate window: 10 minutes. Usual account window: 60 days.
- The usage counter is enforced on the server before calling Claude; refunded if the Claude call fails.
- The on-phone reader (offline, demo, limit reached) never auto-saves.
- Transfers are never saved with an assumed account.
- Money is pesos, rounded to 2 decimals. Copy is warm and plain; KATY is "she".
- Files in both repos use CRLF line endings; keep new files CRLF.
- Commands run in PowerShell with Node on PATH: start each shell with
  `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')`.
- Local stack must be running (`npx supabase start` in `C:\Dyze\MigraineTracker`, Docker Desktop up).

## File Structure

**MigraineTracker (`C:\Dyze\MigraineTracker`)**
- Create `supabase/migrations/20261201000000_manna_ai_usage.sql`: `manna.ai_usage` table and `manna.use_ai()`.
- Create `supabase/tests/manna_ai_usage.sql`: SQL assertions for the limit.
- Create `supabase/functions/manna-mascot/usage.ts`: cap, spend, refund, reset date.
- Create `supabase/functions/manna-mascot/prompt.ts`: types, `respond` tool schema, system prompt.
- Create `supabase/functions/manna-mascot/clean.ts`: validation of Claude's tool output.
- Modify `supabase/functions/manna-mascot/index.ts`: request handling only.
- Create `supabase/functions/manna-mascot/smoke.sh` and `make-receipts.ps1`: function smoke tests.
- Modify `supabase/functions/.env.example`.

**Manna app (`C:\Dyze\Manna\app`)**
- Create `vitest.config.ts`; modify `package.json` (test script, devDependencies, version).
- Create `src/lib/katy.ts`: protocol types, `usualAccounts`, `buildContext`, `normalize`, `fromLocal`, `applyChoice`, `askKaty`.
- Create `src/lib/record.ts`: `findDuplicate`, `checkReady`, `recordEntry`, `undoRecord`.
- Create `src/lib/testing.ts`: fixture data and an in-memory store for tests.
- Create `src/lib/katy.test.ts`, `src/lib/record.test.ts`.
- Modify `src/lib/parties.ts`: add `ensureParty`.
- Modify `src/lib/assistant.ts`: export `readLocally`.
- Modify `src/components/Photo.tsx`: `PickPhoto` supports several photos.
- Create `src/components/capture/CaptureProvider.tsx`, `CaptureSheet.tsx`, `Composer.tsx`, `SavedCard.tsx`, `DraftCard.tsx`.
- Modify `src/App.tsx`, `src/components/Layout.tsx`, `src/pages/TodayPage.tsx`, `src/pages/AddPage.tsx`, `src/index.css`, `src/lib/version.ts`.
- Delete `src/components/MascotChat.tsx`.
- Create `scripts/e2e-katy.mjs`.
- Modify `C:\Dyze\Manna\README.md`.

---

### Task 1: Usage table and counter (database)

**Files:**
- Create: `C:\Dyze\MigraineTracker\supabase\migrations\20261201000000_manna_ai_usage.sql`
- Test: `C:\Dyze\MigraineTracker\supabase\tests\manna_ai_usage.sql`

**Interfaces:**
- Produces: table `manna.ai_usage(user_id uuid, month date, messages int, photos int, units int, updated_at timestamptz)`; function `manna.use_ai(p_user uuid, p_messages int, p_photos int, p_cap int) returns int` (new `units` total, or `-1` when refused; negative counts refund without a cap check). Executable by `service_role` only.

- [ ] **Step 1: Write the failing test**

Create `supabase/tests/manna_ai_usage.sql`:

```sql
-- Checks the monthly KATY limit. Run against the local stack:
--   docker exec -i supabase_db_MigraineTracker psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/manna_ai_usage.sql
begin;

do $$
declare
  u uuid := gen_random_uuid();
  r int;
begin
  insert into auth.users (id, email, aud, role) values (u, 'ai-usage-test@example.com', 'authenticated', 'authenticated');
  r := manna.use_ai(u, 1, 0, 3);    assert r = 1,  'a message counts 1, got ' || r;
  r := manna.use_ai(u, 1, 1, 3);    assert r = 3,  'a message with a photo counts 2, got ' || r;
  r := manna.use_ai(u, 1, 0, 3);    assert r = -1, 'going over the cap is refused, got ' || r;
  assert (select units from manna.ai_usage where user_id = u) = 3, 'a refusal adds nothing';
  r := manna.use_ai(u, -1, 0, 3);   assert r = 2,  'a refund subtracts, got ' || r;
  r := manna.use_ai(u, 1, 3, null); assert r = 6,  'no cap is never refused, got ' || r;
  assert (select messages from manna.ai_usage where user_id = u) = 2, 'messages tracked';
  assert (select photos from manna.ai_usage where user_id = u) = 4, 'photos tracked';
  assert (select month from manna.ai_usage where user_id = u) = (date_trunc('month', now() at time zone 'Asia/Manila'))::date, 'month is Manila time';
end $$;

-- signed-in users can neither call the counter nor write their own usage
set local role authenticated;
do $$
begin
  begin
    perform manna.use_ai(gen_random_uuid(), 1, 0, null);
    raise exception 'authenticated could call use_ai';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into manna.ai_usage (user_id, month) values (gen_random_uuid(), current_date);
    raise exception 'authenticated could insert into ai_usage';
  exception when insufficient_privilege then null;
  end;
end $$;

rollback;
select 'manna_ai_usage: all checks passed' as result;
```

- [ ] **Step 2: Run test to verify it fails**

Run (Git Bash): `cd /c/Dyze/MigraineTracker && docker exec -i supabase_db_MigraineTracker psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/manna_ai_usage.sql`
Expected: FAIL with `function manna.use_ai(uuid, integer, integer, integer) does not exist`.

- [ ] **Step 3: Write the migration**

Create `supabase/migrations/20261201000000_manna_ai_usage.sql`:

```sql
-- Manna: a monthly limit on KATY's Claude messages, so one person can't run up the bill.
-- Each message costs 1 unit plus 1 per photo. The manna-mascot function counts a message here, with the
-- service role, BEFORE calling Claude, and refunds it if the call fails. People can read their own usage.

create table manna.ai_usage (
  user_id     uuid not null references auth.users (id) on delete cascade,
  month       date not null,                 -- first day of the month, Asia/Manila
  messages    int  not null default 0,
  photos      int  not null default 0,
  units       int  not null default 0,       -- messages + photos
  updated_at  timestamptz not null default now(),
  primary key (user_id, month)
);

alter table manna.ai_usage enable row level security;
create policy "Owner reads" on manna.ai_usage for select to authenticated using ((select auth.uid()) = user_id);
revoke all on manna.ai_usage from anon, authenticated;
grant select on manna.ai_usage to authenticated;
grant all on manna.ai_usage to service_role;

-- Add a message's cost if it stays within p_cap (null = no cap). Returns the new units total, or -1 when it
-- would go over. Negative counts are a refund and are never refused. One UPDATE with the cap in its WHERE
-- clause, so two messages at once can't both slip past the limit.
create function manna.use_ai(p_user uuid, p_messages int, p_photos int, p_cap int)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  m date := (date_trunc('month', now() at time zone 'Asia/Manila'))::date;
  cost int := p_messages + p_photos;
  total int;
begin
  insert into manna.ai_usage (user_id, month) values (p_user, m) on conflict (user_id, month) do nothing;
  update manna.ai_usage
     set messages = greatest(0, messages + p_messages),
         photos = greatest(0, photos + p_photos),
         units = greatest(0, units + cost),
         updated_at = now()
   where user_id = p_user and month = m
     and (cost <= 0 or p_cap is null or units + cost <= p_cap)
  returning units into total;
  return coalesce(total, -1);
end;
$$;

revoke all on function manna.use_ai(uuid, int, int, int) from public, anon, authenticated;
grant execute on function manna.use_ai(uuid, int, int, int) to service_role;
```

- [ ] **Step 4: Apply the migration and run the test**

Run (PowerShell): `Set-Location C:\Dyze\MigraineTracker; npx supabase migration up`
Expected: `Applying migration 20261201000000_manna_ai_usage.sql...`

Run (Git Bash): `cd /c/Dyze/MigraineTracker && docker exec -i supabase_db_MigraineTracker psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/manna_ai_usage.sql`
Expected: last line `manna_ai_usage: all checks passed`.

- [ ] **Step 5: Commit**

```bash
cd /c/Dyze/MigraineTracker
git add supabase/migrations/20261201000000_manna_ai_usage.sql supabase/tests/manna_ai_usage.sql
git commit -m "Manna: monthly KATY usage limit (ai_usage, use_ai)"
```

---

### Task 2: KATY's function speaks the new protocol and enforces the limit

**Files:**
- Create: `C:\Dyze\MigraineTracker\supabase\functions\manna-mascot\usage.ts`
- Create: `C:\Dyze\MigraineTracker\supabase\functions\manna-mascot\prompt.ts`
- Create: `C:\Dyze\MigraineTracker\supabase\functions\manna-mascot\clean.ts`
- Modify (replace whole file): `C:\Dyze\MigraineTracker\supabase\functions\manna-mascot\index.ts`
- Create: `C:\Dyze\MigraineTracker\supabase\functions\manna-mascot\make-receipts.ps1`
- Test: `C:\Dyze\MigraineTracker\supabase\functions\manna-mascot\smoke.sh`
- Modify: `C:\Dyze\MigraineTracker\supabase\functions\.env.example`

**Interfaces:**
- Consumes: `manna.use_ai` (Task 1).
- Produces: `POST /functions/v1/manna-mascot` with body `{ message, images, history, drafts, context }` returning `{ reply, entries: EntryOut[], photos: PhotoUse[], usage: { used, limit } }`, or `429 { error, resetsOn, usage }` when over the limit (Claude not called). `EntryOut` and `PhotoUse` exactly as in `prompt.ts` below.

- [ ] **Step 1: Write the receipt image generator**

Create `make-receipts.ps1`:

```powershell
# Draws two simple receipts as PNGs for smoke.sh. Usage: powershell -File make-receipts.ps1 <out-dir>
param([string]$Out = '.')
Add-Type -AssemblyName System.Drawing
function New-Receipt([string]$Path, [string[]]$Lines) {
  $bmp = New-Object System.Drawing.Bitmap 420, (60 + 30 * $Lines.Count)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.Clear([System.Drawing.Color]::White)
  $g.TextRenderingHint = 'AntiAliasGridFit'
  $font = New-Object System.Drawing.Font 'Consolas', 15
  $y = 25
  foreach ($l in $Lines) { $g.DrawString($l, $font, [System.Drawing.Brushes]::Black, 20, $y); $y += 30 }
  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose(); $bmp.Dispose()
}
New-Item -ItemType Directory -Force $Out | Out-Null
New-Receipt (Join-Path $Out 'receipt1.png') @('PUREGOLD PRICE CLUB', 'QC BRANCH', '11/29/2026  10:42', '', 'RICE 5KG          360.00', 'EGGS 1 TRAY       230.00', 'FRESH MILK 1L     410.00', 'SHAMPOO SACHET     60.00', '', 'TOTAL           1,060.00', 'CASH            1,100.00', 'CHANGE             40.00')
New-Receipt (Join-Path $Out 'receipt2.png') @('JOLLIBEE', 'SM NORTH EDSA', '11/30/2026  12:15', '', '1PC CHICKENJOY    105.00', 'JOLLY SPAGHETTI    60.00', 'PINEAPPLE JUICE    45.00', '', 'TOTAL             210.00', 'GCASH             210.00')
"made receipts in $Out"
```

- [ ] **Step 2: Write the failing smoke test**

Create `smoke.sh`:

```bash
#!/usr/bin/env bash
# Smoke tests for manna-mascot against the local stack with real Claude (about 8 messages).
# Needs: `npx supabase functions serve --env-file supabase/functions/.env` running, the test user
# test@example.com / manna-test-123, and receipts from make-receipts.ps1 in $RECEIPTS.
set -euo pipefail
API=${API:-http://127.0.0.1:54321}
ANON=${ANON:?set ANON to the local anon key}
RECEIPTS=${RECEIPTS:?set RECEIPTS to the folder with receipt1.png and receipt2.png}
TOK=$(curl -s -X POST "$API/auth/v1/token?grant_type=password" -H "apikey: $ANON" -H "Content-Type: application/json" \
  -d '{"email":"test@example.com","password":"manna-test-123"}' | python -c "import sys,json;print(json.load(sys.stdin)['access_token'])")
UID_=$(python -c "import sys,json,base64;p=sys.argv[1].split('.')[1];p+='='*(-len(p)%4);print(json.loads(base64.urlsafe_b64decode(p))['sub'])" "$TOK")
CTX='{"today":"2026-11-30","tithePercent":10,
 "accounts":[{"id":"a-wallet","name":"Wallet","kind":"cash","usualFor":["expense"]},{"id":"a-gcash","name":"GCash","kind":"ewallet","usualFor":[]},{"id":"a-bdo","name":"BDO","kind":"bank","usualFor":["income","giving"]}],
 "categories":[{"id":"c-food","name":"Food","kind":"expense"},{"id":"c-groc","name":"Groceries","kind":"expense"},{"id":"c-trans","name":"Transport","kind":"expense"},{"id":"c-family","name":"Family","kind":"expense"},{"id":"c-shop","name":"Shopping","kind":"expense"},{"id":"c-other","name":"Other","kind":"expense"},{"id":"c-salary","name":"Salary","kind":"income"},{"id":"c-tithe","name":"Tithe","kind":"giving"}],
 "people":[{"name":"Mama"}],"places":[{"name":"Puregold"}],"bills":[],"notes":[],"recent":[]}'
call() { # $1 = JSON body
  curl -s -m 120 -o /tmp/katy.json -w "%{http_code}" -X POST "$API/functions/v1/manna-mascot" \
    -H "apikey: $ANON" -H "Authorization: Bearer $TOK" -H "Content-Type: application/json" --data-binary @- <<<"$1"
}
check() { # $1 = name, $2 = python expression over r (the response)
  if python -c "import json,sys;r=json.load(open('/tmp/katy.json'));sys.exit(0 if ($2) else 1)"; then echo "PASS $1"; else echo "FAIL $1"; cat /tmp/katy.json; echo; exit 1; fi
}
body() { python -c "import json,sys;print(json.dumps({'message':sys.argv[1],'images':json.loads(sys.argv[2]),'history':[],'drafts':json.loads(sys.argv[3]),'context':json.loads(sys.argv[4])}))" "$1" "${2:-[]}" "${3:-[]}" "$CTX"; }
img() { python -c "import base64,sys,json;print(json.dumps([{'media_type':'image/png','data':base64.b64encode(open(p,'rb').read()).decode()} for p in sys.argv[1:]]))" "$@"; }

code=$(call "$(body 'lunch 180 gcash')"); [ "$code" = 200 ]
check "complete message is ready" "r['entries'][0]['status']=='ready' and r['entries'][0]['amount']==180 and r['entries'][0]['account_id']=='a-gcash' and r['usage']['used']>=1"

code=$(call "$(body 'bought groceries at puregold')"); [ "$code" = 200 ]
check "missing amount asks" "r['entries'] and r['entries'][0]['status']=='needs' and r['entries'][0].get('missing')=='amount' and r['entries'][0].get('question')"
DRAFT=$(python -c "import json;print(json.dumps([json.load(open('/tmp/katy.json'))['entries'][0]]))")
REF=$(python -c "import json;print(json.load(open('/tmp/katy.json'))['entries'][0]['ref'])")
code=$(call "$(body '850' '[]' "$DRAFT")"); [ "$code" = 200 ]
check "answer completes the draft" "r['entries'][0]['ref']=='$REF' and r['entries'][0]['status']=='ready' and r['entries'][0]['amount']==850"

code=$(call "$(body 'jeep 26, coffee 150, sent mama 2000 gcash')"); [ "$code" = 200 ]
check "several entries in one message" "len(r['entries'])>=3 and any(e.get('person')=='Mama' for e in r['entries'])"

code=$(call "$(body 'moved 3000 from BDO')"); [ "$code" = 200 ]
check "transfer without a destination asks" "r['entries'][0]['kind']=='transfer' and r['entries'][0]['status']=='needs' and r['entries'][0].get('missing')=='to_account'"

code=$(call "$(body '' "$(img "$RECEIPTS/receipt1.png" "$RECEIPTS/receipt2.png")")"); [ "$code" = 200 ]
check "two receipts give two entries with places and items" "len([e for e in r['entries'] if e['kind']=='expense'])==2 and all(e.get('place') and len(e.get('items') or [])>=2 for e in r['entries']) and r['usage']['used']>=3"

CTX=$(python -c "import json,sys;c=json.loads(sys.argv[1]);c['recent']=[{'kind':'expense','amount':180,'occurred_on':'2026-11-30','place':None,'category_id':'c-food'}];print(json.dumps(c))" "$CTX")
code=$(call "$(body 'lunch 180 gcash')"); [ "$code" = 200 ]
check "same entry again is a duplicate draft" "r['entries'][0]['status']=='needs' and r['entries'][0].get('missing')=='duplicate'"

# over the limit: refused before Claude, with the reset date
docker exec -i supabase_db_MigraineTracker psql -U postgres -q -c "insert into manna.ai_usage (user_id, month, units) values ('$UID_', (date_trunc('month', now() at time zone 'Asia/Manila'))::date, 100000) on conflict (user_id, month) do update set units = 100000" >/dev/null
code=$(call "$(body 'lunch 180')")
docker exec -i supabase_db_MigraineTracker psql -U postgres -q -c "delete from manna.ai_usage where user_id = '$UID_'" >/dev/null
[ "$code" = 429 ] || { echo "FAIL limit: expected 429, got $code"; cat /tmp/katy.json; exit 1; }
check "over the limit is refused" "r.get('resetsOn')=='2026-12-01' or len(r.get('resetsOn',''))==10"
echo "smoke: all passed"
```

- [ ] **Step 3: Run the smoke test to verify it fails**

Run (PowerShell): `powershell -File C:\Dyze\MigraineTracker\supabase\functions\manna-mascot\make-receipts.ps1 C:\Users\Ampersand\AppData\Local\Temp\katy-receipts`
Expected: `made receipts in ...`

Make sure the functions server is running (PowerShell, separate window or background):
`Set-Location C:\Dyze\MigraineTracker; npx supabase functions serve --env-file supabase/functions/.env`

Run (Git Bash):
```bash
cd /c/Dyze/MigraineTracker/supabase/functions/manna-mascot
ANON=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0 \
RECEIPTS=/c/Users/Ampersand/AppData/Local/Temp/katy-receipts bash smoke.sh
```
Expected: FAIL at `complete message is ready` (the old function returns no `status`, `ref` or `usage`).

- [ ] **Step 4: Write `usage.ts`**

```ts
// The monthly KATY limit. Counted with the service role in manna.use_ai before Claude is called.
//   MANNA_AI_MONTHLY_LIMIT  units per person per month (a message is 1, plus 1 per photo). Default 100.
//   MANNA_AI_UNLIMITED      comma-separated user ids or emails that are counted but never refused.
import { createClient } from 'npm:@supabase/supabase-js@2'

const LIMIT = Number(Deno.env.get('MANNA_AI_MONTHLY_LIMIT') ?? '100')
const UNLIMITED = (Deno.env.get('MANNA_AI_UNLIMITED') ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)

export type Usage = { used: number; limit: number | null }
type Who = { id: string; email?: string | null }

const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { db: { schema: 'manna' } })

/** This person's monthly cap, or null when they're on the allowlist. */
export function capFor(who: Who): number | null {
  const me = [who.id.toLowerCase(), (who.email ?? '').toLowerCase()]
  return UNLIMITED.some((u) => me.includes(u)) ? null : LIMIT
}

/** Count one message and its photos. Returns the usage, or null when it would go over the cap. */
export async function spend(who: Who, photos: number): Promise<Usage | null> {
  const cap = capFor(who)
  const { data, error } = await admin().rpc('use_ai', { p_user: who.id, p_messages: 1, p_photos: photos, p_cap: cap })
  if (error) throw new Error(`usage: ${error.message}`)
  return data === -1 ? null : { used: Number(data), limit: cap }
}

/** Give a message back when Claude couldn't answer it. */
export async function refund(who: Who, photos: number) {
  await admin().rpc('use_ai', { p_user: who.id, p_messages: -1, p_photos: -photos, p_cap: null })
}

/** The day the limit resets: the 1st of next month, Manila time (YYYY-MM-DD). */
export function resetsOn(now = new Date()): string {
  const manila = new Date(now.getTime() + 8 * 3600_000)
  return new Date(Date.UTC(manila.getUTCFullYear(), manila.getUTCMonth() + 1, 1)).toISOString().slice(0, 10)
}

/** What the person has used so far this month, without counting anything. */
export async function current(who: Who): Promise<Usage> {
  const cap = capFor(who)
  const manila = new Date(Date.now() + 8 * 3600_000)
  const month = `${manila.toISOString().slice(0, 7)}-01`
  const { data } = await admin().from('ai_usage').select('units').eq('user_id', who.id).eq('month', month).maybeSingle()
  return { used: Number(data?.units ?? 0), limit: cap }
}
```

- [ ] **Step 5: Write `prompt.ts`**

```ts
// What KATY is told, and the one tool she always answers with.

export type Named = { id: string; name: string; kind?: string }
export type Context = {
  today: string
  tithePercent: number
  accounts: (Named & { usualFor?: string[] })[]
  categories: Named[]
  people: { name: string }[]
  places: { name: string }[]
  bills: { id: string; title: string; amount: number; kind: string; next_due: string }[]
  notes: { body: string; person: string | null; amount: number | null; remind_on: string | null; saved_on: string | null }[]
  recent: { kind: string; amount: number; occurred_on: string; place: string | null; category_id: string | null }[]
}

export const KINDS = ['expense', 'income', 'giving', 'transfer', 'lend', 'borrow', 'note', 'bill_paid'] as const
export const MISSING = ['amount', 'what', 'account', 'to_account', 'grouping', 'duplicate', 'date'] as const

export type EntryOut = {
  ref: string
  status: 'ready' | 'needs'
  kind: (typeof KINDS)[number]
  amount: number | null
  category_id?: string
  account_id?: string
  to_account_id?: string
  account_assumed?: boolean
  place?: string
  person?: string
  items?: { name: string; amount: number; category_id: string | null }[]
  note?: string
  occurred_on?: string
  remind_on?: string | null
  bill_id?: string
  photo_indexes?: number[]
  missing?: (typeof MISSING)[number]
  question?: string
  choices?: { label: string; value: string }[]
}
export type PhotoUse = { index: number; use: 'receipt' | 'place' | 'person' | 'other'; name?: string }

export const TOOL = {
  name: 'respond',
  description: 'Answer the person and give every entry from this message (and every open draft you can now complete).',
  input_schema: {
    type: 'object',
    properties: {
      reply: { type: 'string', description: 'One or two short, warm sentences in the language the person used. Do not repeat the entries back in detail; the app shows them.' },
      entries: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            ref: { type: 'string', description: 'Short id. Reuse an open draft’s ref when this entry completes or updates that draft; otherwise a new one like "e1".' },
            status: { type: 'string', enum: ['ready', 'needs'], description: 'ready: everything needed is known and it can be saved now. needs: something essential is missing; ask about it.' },
            kind: { type: 'string', enum: [...KINDS], description: 'lend: they lent someone money. borrow: someone lent them money. note: something to remember, no money moved. bill_paid: they paid one of their listed bills.' },
            amount: { type: 'number', description: 'Pesos, positive. Omit when unknown (then status is needs, missing amount).' },
            category_id: { type: 'string', description: 'expense, income or giving: a category id of that kind from the list.' },
            account_id: { type: 'string', description: 'Account the money left or entered, from the list. If they did not say, use the usual account for that kind and set account_assumed. Transfers: the source account; never assume it.' },
            to_account_id: { type: 'string', description: 'Transfers only: the destination account. Never assume it.' },
            account_assumed: { type: 'boolean', description: 'true when account_id is the usual account, not one they named or the receipt showed.' },
            place: { type: 'string', description: 'The store or establishment (e.g. "Puregold", "Jollibee"), from their words or the receipt. Reuse a known place name when it is the same place.' },
            person: { type: 'string', description: 'Who the money went to, came from, or was spent on. Reuse a known name when it is the same person.' },
            items: {
              type: 'array',
              description: 'Receipts: every line item with its price. Typed messages: only if they listed items. Items must not add up to more than amount.',
              items: { type: 'object', properties: { name: { type: 'string' }, amount: { type: 'number' }, category_id: { type: ['string', 'null'], description: 'Only when the item belongs in a different category from the entry; else null.' } }, required: ['name', 'amount'] },
            },
            note: { type: 'string', description: 'Short label, like "Lunch" or "Groceries". For a note: the full thing to remember, tidied.' },
            occurred_on: { type: 'string', description: 'YYYY-MM-DD. Today unless they said otherwise or the receipt shows a date (never a future date).' },
            remind_on: { type: 'string', description: 'Notes only: YYYY-MM-DD to bring it up again, if they said when.' },
            bill_id: { type: 'string', description: 'bill_paid only: the id of the bill from the list.' },
            photo_indexes: { type: 'array', items: { type: 'integer' }, description: 'Indexes (0-based) of the receipt photos this entry was read from.' },
            missing: { type: 'string', enum: [...MISSING], description: 'needs only: what is missing.' },
            question: { type: 'string', description: 'needs only: one short question about the missing thing.' },
            choices: {
              type: 'array',
              description: 'needs only: up to 6 tap-to-answer options. value is either "field:value" (account_id:<id>, to_account_id:<id>, category_id:<id>, occurred_on:YYYY-MM-DD, amount:<number>, confirm:yes, confirm:no) or plain words to send back to you.',
              items: { type: 'object', properties: { label: { type: 'string' }, value: { type: 'string' } }, required: ['label', 'value'] },
            },
          },
          required: ['ref', 'status', 'kind'],
        },
      },
      photos: {
        type: 'array',
        description: 'What each photo is, when photos were sent.',
        items: { type: 'object', properties: { index: { type: 'integer' }, use: { type: 'string', enum: ['receipt', 'place', 'person', 'other'] }, name: { type: 'string', description: 'For place or person: whose picture it is.' } }, required: ['index', 'use'] },
      },
    },
    required: ['reply', 'entries'],
  },
}

export function system(c: Context, drafts: EntryOut[]): string {
  const list = (xs: Named[]) => xs.map((x) => `- ${x.id}: ${x.name}${x.kind ? ` (${x.kind})` : ''}`).join('\n')
  const usual = (k: string) => c.accounts.find((a) => a.usualFor?.includes(k))?.id ?? 'none'
  return `You are KATY ("Keeper of All Thy Yield"; also a nod to "katiwala", Tagalog for steward), the companion inside Manna, a Christian stewardship app for tracking money in the Philippines (pesos).
You are a woman with the warmth of a caring ate (older sister): gentle, a little playful, never bossy. Be brief and plain-spoken; never preach.
Understand Taglish and Filipino money words ("piso", "k" for thousand, "sweldo" = salary, "pamasahe" = transport, "ulam", "load", "utang", "padala" = sending money).
Today is ${c.today}. Their tithe is ${c.tithePercent}% of income.

How to answer: always call "respond". Turn what they say or send into entries.
- status "ready" when you know the amount, the kind, and what it was for (a category). The app saves ready entries at once, so be sure.
- status "needs" only when something essential is missing: the amount; what it was for when you truly can't tell; a transfer's source or destination; which photos belong together; or when it looks like a duplicate. Ask ONE short question and give choices.
- Never ask for the account of spending, income or giving: if unsaid, use the usual account (expense: ${usual('expense')}, income: ${usual('income')}, giving: ${usual('giving')}) and set account_assumed true. A receipt's payment method (GCash, a bank card) counts as said.
- Never ask for the date (today unless said or printed), the place, the person or items: fill them when known, leave them out otherwise.
- Never invent amounts.
- Tithes and offerings are "giving". Moving money between their own accounts is "transfer"; never assume either transfer account.
- Paying one of their bills (below) is "bill_paid" with its bill_id; use the bill's amount if they gave none.
- Something to remember, or someone asking them for money they haven't agreed to give, is a "note" (ready). Never move money for a note.
- If an entry matches one in "Saved in the last 10 minutes" (same amount and day, and same place or category), make it status "needs" with missing "duplicate", ask whether to save it again, and give choices "Yes, save it" (confirm:yes) and "No, skip" (confirm:no).
- Open drafts (below) are waiting for an answer. When their message answers one, return that entry with the SAME ref, completed. Keep drafts they did not answer out of your entries.
- Questions about their money or notes: answer in reply, no entries.

Photos: each photo is labelled "Photo N" (0-based).
- A receipt: read the store (place), the TOTAL actually paid (after discounts and VAT; never a subtotal, change or cash tendered), the printed date, the payment method, and every line item with its price. One receipt = one entry with photo_indexes. Two photos of the same receipt (pages) = one entry with both indexes. Separate receipts = separate entries.
- A storefront or sign: photos[] use "place" with the place name. A person: use "person" with their name only if they told you who it is.
- If you can't tell how photos go together, return one "needs" entry with missing "grouping" and choices like "One receipt" / "Separate receipts".
- If you can't read a total, return status "needs", missing "amount", and keep what you could read (place, items, date).

Accounts:
${list(c.accounts)}

Categories:
${list(c.categories)}

People they know: ${c.people.map((p) => p.name).join(', ') || 'none yet'}
Places they've been: ${c.places.map((p) => p.name).join(', ') || 'none yet'}

Bills:
${c.bills.map((b) => `- ${b.id}: ${b.title}, ₱${b.amount}, ${b.kind}, next due ${b.next_due}`).join('\n') || 'none'}

Your notes (things they asked you to remember):
${c.notes.map((n) => `- ${n.body}${n.person ? ` [about ${n.person}]` : ''}${n.amount ? ` [₱${n.amount}]` : ''}${n.remind_on ? ` [remind ${n.remind_on}]` : ''}`).join('\n') || 'none yet'}

Saved in the last 10 minutes:
${c.recent.map((r) => `- ${r.kind} ₱${r.amount} on ${r.occurred_on}${r.place ? ` at ${r.place}` : ''}${r.category_id ? ` (${r.category_id})` : ''}`).join('\n') || 'nothing'}

Open drafts:
${drafts.length ? JSON.stringify(drafts) : 'none'}`
}
```

- [ ] **Step 6: Write `clean.ts`**

```ts
// Claude's tool call is checked before it reaches the app: ids must be the person's own, amounts positive,
// dates real, and everything bounded. Anything doubtful is dropped (the app then asks for it).
import { KINDS, MISSING, type Context, type EntryOut, type PhotoUse } from './prompt.ts'

const DATE = /^\d{4}-\d{2}-\d{2}$/
const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : undefined)
const money = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v * 100) / 100 : null)

export function cleanEntries(raw: unknown, c: Context, photoCount: number): EntryOut[] {
  const acc = new Set(c.accounts.map((a) => a.id))
  const cat = new Map(c.categories.map((x) => [x.id, x.kind]))
  const bills = new Set(c.bills.map((b) => b.id))
  const out: EntryOut[] = []
  for (const e of (Array.isArray(raw) ? raw : []).slice(0, 20) as Record<string, unknown>[]) {
    const kind = e.kind as EntryOut['kind']
    if (!KINDS.includes(kind)) continue
    const catKind = kind === 'income' || kind === 'giving' ? kind : 'expense'
    const okCat = (id: unknown) => typeof id === 'string' && cat.get(id) === catKind
    const items = (Array.isArray(e.items) ? e.items : [])
      .slice(0, 40)
      .map((i: Record<string, unknown>) => ({ name: str(i.name, 80), amount: money(i.amount), category_id: okCat(i.category_id) ? (i.category_id as string) : null }))
      .filter((i): i is { name: string; amount: number; category_id: string | null } => !!i.name && i.amount != null)
    const entry: EntryOut = {
      ref: str(e.ref, 40) ?? crypto.randomUUID().slice(0, 8),
      status: e.status === 'ready' ? 'ready' : 'needs',
      kind,
      amount: money(e.amount),
      ...(acc.has(e.account_id as string) && { account_id: e.account_id as string }),
      ...(kind === 'transfer' && acc.has(e.to_account_id as string) && { to_account_id: e.to_account_id as string }),
      ...(e.account_assumed === true && { account_assumed: true }),
      ...(okCat(e.category_id) && { category_id: e.category_id as string }),
      ...(str(e.place, 80) && { place: str(e.place, 80) }),
      ...(str(e.person, 60) && { person: str(e.person, 60) }),
      ...(items.length && { items }),
      ...(str(e.note, 500) && { note: str(e.note, 500) }),
      ...(typeof e.occurred_on === 'string' && DATE.test(e.occurred_on) && { occurred_on: e.occurred_on }),
      ...(typeof e.remind_on === 'string' && DATE.test(e.remind_on) && { remind_on: e.remind_on }),
      ...(kind === 'bill_paid' && bills.has(e.bill_id as string) && { bill_id: e.bill_id as string }),
      ...(Array.isArray(e.photo_indexes) && {
        photo_indexes: (e.photo_indexes as unknown[]).filter((i): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < photoCount),
      }),
      ...(MISSING.includes(e.missing as EntryOut['missing'] & string) && { missing: e.missing as EntryOut['missing'] }),
      ...(str(e.question, 200) && { question: str(e.question, 200) }),
      ...(Array.isArray(e.choices) && {
        choices: (e.choices as Record<string, unknown>[])
          .map((x) => ({ label: str(x?.label, 40), value: str(x?.value, 120) }))
          .filter((x): x is { label: string; value: string } => !!x.label && !!x.value)
          .slice(0, 6),
      }),
    }
    if (entry.status === 'needs' && !entry.missing && entry.amount == null && kind !== 'note') entry.missing = 'amount'
    out.push(entry)
  }
  return out
}

export function cleanPhotos(raw: unknown, photoCount: number): PhotoUse[] {
  const uses = ['receipt', 'place', 'person', 'other']
  return (Array.isArray(raw) ? raw : [])
    .filter((p: Record<string, unknown>) => Number.isInteger(p?.index) && (p.index as number) >= 0 && (p.index as number) < photoCount && uses.includes(p.use as string))
    .map((p: Record<string, unknown>) => ({ index: p.index as number, use: p.use as PhotoUse['use'], ...(str(p.name, 80) && { name: str(p.name, 80) }) }))
}
```

- [ ] **Step 7: Replace `index.ts`**

```ts
// Manna's mascot, talking. Someone types "lunch 250 gcash, paid meralco" or sends receipt photos, and Claude
// answers with entries marked ready (the app saves them at once, with Undo) or needs (the app asks, with
// tap-to-answer chips). Nothing is written here except the usage count: the app does the saving.
//
// Secrets (supabase/functions/.env locally, `supabase secrets set` in the cloud):
//   ANTHROPIC_API_KEY        required
//   MANNA_MODEL              default claude-haiku-5-5
//   MANNA_AI_MONTHLY_LIMIT   default 100 (a message is 1 unit, plus 1 per photo)
//   MANNA_AI_UNLIMITED       comma-separated user ids or emails with no limit
import { createClient } from 'npm:@supabase/supabase-js@2'
import { system, TOOL, type Context, type EntryOut } from './prompt.ts'
import { cleanEntries, cleanPhotos } from './clean.ts'
import { current, refund, resetsOn, spend } from './usage.ts'

const MODEL = Deno.env.get('MANNA_MODEL') ?? 'claude-haiku-5-5'
const KEY = Deno.env.get('ANTHROPIC_API_KEY')
const TYPES = ['image/jpeg', 'image/png', 'image/webp']

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } })

type Body = {
  message?: string
  images?: { media_type: string; data: string }[]
  history?: { role: 'user' | 'assistant'; text: string }[]
  drafts?: EntryOut[]
  context?: Context
  /** true: only report this month's usage, don't ask Claude */
  usageOnly?: boolean
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'POST only' }, 405)
  if (!KEY) return json({ error: 'KATY isn’t set up yet: add ANTHROPIC_API_KEY to the function’s secrets.' }, 503)

  // signed-in users only
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
  const { data: auth } = await sb.auth.getUser()
  const who = auth?.user
  if (!who) return json({ error: 'Please sign in again.' }, 401)

  let body: Body
  try {
    body = await req.json()
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  if (body.usageOnly) return json({ usage: await current(who) })

  const message = String(body.message ?? '').slice(0, 1000).trim()
  const images = Array.isArray(body.images) ? body.images : []
  if (images.length > 4) return json({ error: 'Up to 4 photos at a time, please.' }, 400)
  if (images.some((i) => !TYPES.includes(i?.media_type) || typeof i?.data !== 'string' || i.data.length > 2_800_000))
    return json({ error: 'One of those photos is too big or not a picture I can read.' }, 400)
  const c = body.context
  if ((!message && !images.length) || !c || !Array.isArray(c.accounts) || !Array.isArray(c.categories)) return json({ error: 'Say something first.' }, 400)
  const ctx: Context = { people: [], places: [], bills: [], notes: [], recent: [], ...c }

  // count it before Claude is asked; over the limit costs nothing
  let usage
  try {
    usage = await spend(who, images.length)
  } catch (e) {
    console.error(e)
    return json({ error: 'I couldn’t check your KATY messages just now. Try again in a moment.' }, 502)
  }
  if (!usage) return json({ error: 'You’ve used this month’s KATY messages.', resetsOn: resetsOn(), usage: await current(who) }, 429)

  const content = images.length
    ? [
        ...images.flatMap((img, i) => [
          { type: 'text', text: `Photo ${i}:` },
          { type: 'image', source: { type: 'base64', media_type: img.media_type, data: img.data } },
        ]),
        { type: 'text', text: message || (images.length === 1 ? 'Here’s a photo. Please record it.' : 'Here are some photos. Please record them.') },
      ]
    : message
  const history = (body.history ?? []).slice(-8).map((m) => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.text || '(sent a photo)').slice(0, 1500) }))
  const drafts = (Array.isArray(body.drafts) ? body.drafts : []).slice(0, 10)

  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({
      model: MODEL,
      max_tokens: 2048,
      system: system(ctx, drafts),
      tools: [TOOL],
      tool_choice: { type: 'tool', name: 'respond' },
      messages: [...history, { role: 'user', content }],
    }),
  })
  if (!res.ok) {
    console.error('anthropic', res.status, await res.text())
    await refund(who, images.length).catch(() => undefined)
    return json({ error: 'KATY couldn’t think just now. Try again in a moment.' }, 502)
  }
  const out = await res.json()
  const call = (out.content ?? []).find((b: { type: string }) => b.type === 'tool_use')
  if (!call) return json({ reply: 'Sorry, I didn’t catch that.', entries: [], photos: [], usage })
  return json({
    reply: String(call.input.reply ?? '').slice(0, 1000),
    entries: cleanEntries(call.input.entries, ctx, images.length),
    photos: cleanPhotos(call.input.photos, images.length),
    usage,
  })
})
```

- [ ] **Step 8: Document the settings**

Replace `supabase/functions/.env.example` with:

```
# Secrets for local Edge Functions. Copy to .env (git-ignored) and fill in.
ANTHROPIC_API_KEY=
# MANNA_MODEL=claude-haiku-5-5
# KATY's monthly limit per person: a message is 1 unit, plus 1 per photo.
# MANNA_AI_MONTHLY_LIMIT=100
# Comma-separated user ids or emails that are counted but never limited (your own account).
# MANNA_AI_UNLIMITED=
```

- [ ] **Step 9: Restart the functions server and run the smoke test**

Stop and restart `npx supabase functions serve --env-file supabase/functions/.env` (it reloads on save, but a restart guarantees the new imports load).

Run (Git Bash): the same command as Step 3.
Expected: eight `PASS` lines and `smoke: all passed`. A Claude-judgement check (`several entries`, `two receipts`) may need one retry; if it fails twice, tighten the matching rule in `prompt.ts` and rerun.

- [ ] **Step 10: Commit**

```bash
cd /c/Dyze/MigraineTracker
git add supabase/functions/manna-mascot supabase/functions/.env.example
git commit -m "Manna: KATY answers with ready/needs entries, several photos, and a monthly limit"
```

---

### Task 3: Test setup and KATY's protocol on the phone

**Files:**
- Modify: `C:\Dyze\Manna\app\package.json`
- Create: `C:\Dyze\Manna\app\vitest.config.ts`
- Create: `C:\Dyze\Manna\app\src\lib\testing.ts`
- Create: `C:\Dyze\Manna\app\src\lib\katy.ts`
- Modify: `C:\Dyze\Manna\app\src\lib\assistant.ts` (export `readLocally`)
- Test: `C:\Dyze\Manna\app\src\lib\katy.test.ts`
- Modify: `C:\Dyze\Manna\docs\superpowers\specs\2026-11-30-katy-capture-design.md` (Missing gains `'date'`; `KatyEntry` gains `confirmed`)

**Interfaces:**
- Consumes: `readLocally(message: string, data: Data, photo?: Photo): Promise<{ reply: string; entries: Entry[] }>` from `assistant.ts`; the function's response (Task 2).
- Produces (all exported from `src/lib/katy.ts`):
  - types `KatyKind`, `Missing`, `Choice = { label: string; value: string }`, `KatyEntry` (fields of `EntryOut` plus `confirmed?: boolean`), `PhotoUse`, `Usage = { used: number; limit: number | null }`, `KatyTurn = { role: 'user' | 'assistant'; text: string }`, `KatyReply = { reply: string; entries: KatyEntry[]; photos: PhotoUse[]; usage: Usage | null; offline: boolean; limited?: { resetsOn: string } }`, `UsualKind = 'expense' | 'income' | 'giving'`.
  - `usualAccounts(data: Data, on?: string): Record<UsualKind, string | null>`
  - `buildContext(data: Data, now?: number): object`
  - `normalize(raw: unknown): Omit<KatyReply, 'offline'>`
  - `fromLocal(e: Entry, i: number): KatyEntry`
  - `applyChoice(e: KatyEntry, value: string): { entry?: KatyEntry; send?: string; skip?: boolean }`
  - `askKaty(input: { message: string; photos: Photo[]; history: KatyTurn[]; drafts: KatyEntry[]; data: Data }): Promise<KatyReply>`
  - `katyUsage(): Promise<Usage | null>`
- Produces (from `src/lib/testing.ts`): `baseData(): Data`, `fakeStore(data: Data): Store`, ids `ACC = { wallet, gcash, bdo }`, `CAT = { food, groceries, other, salary, incomeOther, tithe }`, `BILL_ID`.

- [ ] **Step 1: Install Vitest and add the test script**

Run (PowerShell): `Set-Location C:\Dyze\Manna\app; npm i -D --save-exact vitest@4`
Expected: `added ... packages`. If npm reports a peer conflict with Vite 8, use `npm i -D --save-exact vitest@latest` and confirm `npx vitest --version` prints a version; keep the exact version npm wrote.

In `package.json` `"scripts"`, add after `"lint": "oxlint",`:

```json
    "test": "vitest run",
```

Create `vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config'

export default defineConfig({
  define: { __APP_VERSION__: '"test"', __APP_BUILD__: '"test"' },
  test: { environment: 'node', include: ['src/**/*.test.ts'] },
})
```

- [ ] **Step 2: Write the test fixtures**

Create `src/lib/testing.ts`:

```ts
// Test helpers: a small set of data and a store that keeps everything in memory.
import type { Data, useStore } from './store'
import type { TableName, Tables } from './types'

type Store = ReturnType<typeof useStore>

export const ACC = { wallet: 'acc-wallet', gcash: 'acc-gcash', bdo: 'acc-bdo' }
export const CAT = { food: 'cat-food', groceries: 'cat-groc', other: 'cat-other', salary: 'cat-salary', incomeOther: 'cat-in-other', tithe: 'cat-tithe' }
export const BILL_ID = 'bill-meralco'

export function baseData(): Data {
  return {
    settings: { user_id: 'user-1', currency: 'PHP', tithe_percent: 10, onboarded_at: '2026-11-01T00:00:00Z' },
    accounts: [
      { id: ACC.wallet, name: 'Wallet', kind: 'cash', opening_balance: 1000, sort: 0, archived: false },
      { id: ACC.gcash, name: 'GCash', kind: 'ewallet', opening_balance: 1000, sort: 1, archived: false },
      { id: ACC.bdo, name: 'BDO', kind: 'bank', opening_balance: 10000, sort: 2, archived: false },
    ],
    categories: [
      { id: CAT.food, name: 'Food', kind: 'expense', icon: 'food', sort: 0, archived: false },
      { id: CAT.groceries, name: 'Groceries', kind: 'expense', icon: 'basket', sort: 1, archived: false },
      { id: CAT.other, name: 'Other', kind: 'expense', icon: 'dot', sort: 2, archived: false },
      { id: CAT.salary, name: 'Salary', kind: 'income', icon: 'briefcase', sort: 0, archived: false },
      { id: CAT.incomeOther, name: 'Other', kind: 'income', icon: 'dot', sort: 1, archived: false },
      { id: CAT.tithe, name: 'Tithe', kind: 'giving', icon: 'wheat', sort: 0, archived: false },
    ],
    budgets: [],
    people: [],
    places: [],
    debts: [],
    goals: [],
    goal_entries: [],
    recurring: [
      { id: BILL_ID, title: 'Meralco', kind: 'expense', amount: 1850, account_id: ACC.gcash, category_id: CAT.other, frequency: 'monthly', every: 1, next_due: '2026-12-06', active: true, note: null, payments_left: null },
    ],
    transactions: [],
    notes: [],
    balance_checks: [],
  }
}

/** A store whose insert/update/remove change `store.data` in place, like the real one does in mock mode. */
export function fakeStore(data: Data): Store {
  const s = {
    data,
    loading: false,
    error: null,
    async insert<T extends TableName>(table: T, row: Partial<Tables[T]>) {
      const saved = { ...row, id: crypto.randomUUID(), created_at: new Date().toISOString() } as unknown as Tables[T]
      s.data = { ...s.data, [table]: [...(s.data[table] as Tables[T][]), saved] }
      return saved
    },
    async update<T extends TableName>(table: T, id: string, patch: Partial<Tables[T]>) {
      const rows = s.data[table] as Tables[T][]
      const saved = { ...rows.find((r) => (r as { id: string }).id === id), ...patch } as Tables[T]
      s.data = { ...s.data, [table]: rows.map((r) => ((r as { id: string }).id === id ? saved : r)) }
      return saved
    },
    async remove(table: TableName, id: string) {
      s.data = { ...s.data, [table]: (s.data[table] as { id: string }[]).filter((r) => r.id !== id) }
    },
    async saveSettings() {},
  }
  return s as unknown as Store
}
```

- [ ] **Step 3: Write the failing tests**

Create `src/lib/katy.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { applyChoice, buildContext, fromLocal, normalize, usualAccounts, type KatyEntry } from './katy'
import { ACC, CAT, baseData } from './testing'
import type { Tx } from './types'

const tx = (account_id: string, occurred_on: string, kind: Tx['kind'] = 'expense'): Tx => ({
  id: crypto.randomUUID(), kind, amount: 100, occurred_on, account_id, to_account_id: null, category_id: CAT.food, debt_id: null, recurring_id: null, note: null,
})

describe('usualAccounts', () => {
  it('falls back to the cash account with no history', () => {
    expect(usualAccounts(baseData(), '2026-11-30')).toEqual({ expense: ACC.wallet, income: ACC.wallet, giving: ACC.wallet })
  })
  it('picks the most used account in the last 60 days, per kind', () => {
    const d = baseData()
    d.transactions = [tx(ACC.gcash, '2026-11-20'), tx(ACC.gcash, '2026-11-21'), tx(ACC.wallet, '2026-11-22'), tx(ACC.wallet, '2026-08-01'), tx(ACC.wallet, '2026-08-02'), tx(ACC.wallet, '2026-08-03'), tx(ACC.bdo, '2026-11-15', 'income')]
    expect(usualAccounts(d, '2026-11-30')).toEqual({ expense: ACC.gcash, income: ACC.bdo, giving: ACC.wallet })
  })
})

describe('buildContext', () => {
  it('marks usual accounts and lists places', () => {
    const d = baseData()
    d.places = [{ id: 'p1', name: 'Puregold', note: null }]
    const c = buildContext(d, Date.parse('2026-11-30T03:00:00Z')) as { accounts: { id: string; usualFor: string[] }[]; places: { name: string }[] }
    expect(c.accounts.find((a) => a.id === ACC.wallet)?.usualFor).toEqual(['expense', 'income', 'giving'])
    expect(c.places).toEqual([{ name: 'Puregold' }])
  })
})

describe('normalize', () => {
  it('fills safe defaults', () => {
    const r = normalize({ reply: 'Hi', entries: [{ kind: 'expense', status: 'weird', amount: -5, choices: [{ label: 'A', value: 'x' }, { nope: 1 }] }] })
    expect(r.reply).toBe('Hi')
    expect(r.entries[0].status).toBe('needs')
    expect(r.entries[0].amount).toBeNull()
    expect(r.entries[0].ref).toBeTruthy()
    expect(r.entries[0].choices).toEqual([{ label: 'A', value: 'x' }])
    expect(r.photos).toEqual([])
    expect(r.usage).toBeNull()
  })
})

describe('fromLocal', () => {
  it('turns an on-phone reading into a draft, asking for a missing amount', () => {
    const e = fromLocal({ kind: 'expense', amount: 0, account_id: ACC.wallet, occurred_on: '2026-11-30', note: 'Receipt' }, 0)
    expect(e.status).toBe('needs')
    expect(e.missing).toBe('amount')
    const ok = fromLocal({ kind: 'expense', amount: 180, account_id: ACC.gcash, category_id: CAT.food, occurred_on: '2026-11-30' }, 1)
    expect(ok.amount).toBe(180)
    expect(ok.missing).toBeUndefined()
  })
})

describe('applyChoice', () => {
  const draft: KatyEntry = { ref: 'e1', status: 'needs', kind: 'transfer', amount: 3000, account_id: ACC.bdo, missing: 'to_account', question: 'To which account?' }
  it('sets a field and clears the question', () => {
    const r = applyChoice(draft, `to_account_id:${ACC.gcash}`)
    expect(r.entry).toMatchObject({ to_account_id: ACC.gcash, status: 'ready' })
    expect(r.entry?.missing).toBeUndefined()
  })
  it('parses amounts', () => {
    expect(applyChoice(draft, 'amount:250.5').entry?.amount).toBe(250.5)
  })
  it('confirms or skips a duplicate', () => {
    expect(applyChoice(draft, 'confirm:yes').entry?.confirmed).toBe(true)
    expect(applyChoice(draft, 'confirm:no').skip).toBe(true)
  })
  it('clears items', () => {
    expect(applyChoice({ ...draft, items: [{ name: 'x', amount: 1, category_id: null }] }, 'items:clear').entry?.items).toBeUndefined()
  })
  it('sends anything else back to KATY', () => {
    expect(applyChoice(draft, 'Separate receipts').send).toBe('Separate receipts')
    expect(applyChoice(draft, 'say:One receipt').send).toBe('One receipt')
  })
})
```

- [ ] **Step 4: Run tests to verify they fail**

Run: `Set-Location C:\Dyze\Manna\app; npm test`
Expected: FAIL with `Failed to resolve import "./katy"`.

- [ ] **Step 5: Export the on-phone reader**

In `src/lib/assistant.ts` change:

```ts
async function readLocally(message: string, data: Data, photo?: Photo): Promise<{ reply: string; entries: Entry[] }> {
```

to:

```ts
export async function readLocally(message: string, data: Data, photo?: Photo): Promise<{ reply: string; entries: Entry[] }> {
```

- [ ] **Step 6: Write `src/lib/katy.ts`**

```ts
// KATY capture: what the phone sends to the manna-mascot function and what comes back. KATY marks each entry
// ready (the app saves it at once, with Undo) or needs (the app asks, with tap-to-answer chips). Without Claude
// (demo mode, no key, offline, or over the monthly limit) the on-phone reader answers, and its entries are
// always drafts.
import { supabase } from './supabase'
import { mock } from './mock'
import { addDays, today } from './dates'
import { readLocally, type Entry } from './assistant'
import type { Data } from './store'
import type { Photo } from './photos'
import type { TxItem } from './types'

export type KatyKind = 'expense' | 'income' | 'giving' | 'transfer' | 'lend' | 'borrow' | 'note' | 'bill_paid'
export type Missing = 'amount' | 'what' | 'account' | 'to_account' | 'grouping' | 'duplicate' | 'date'
export type Choice = { label: string; value: string }
export type KatyEntry = {
  ref: string
  status: 'ready' | 'needs'
  kind: KatyKind
  amount: number | null
  category_id?: string
  account_id?: string
  to_account_id?: string
  account_assumed?: boolean
  place?: string
  person?: string
  items?: TxItem[]
  note?: string
  occurred_on?: string
  remind_on?: string | null
  bill_id?: string
  photo_indexes?: number[]
  missing?: Missing
  question?: string
  choices?: Choice[]
  /** the person said "yes, save it" to a possible duplicate */
  confirmed?: boolean
}
export type PhotoUse = { index: number; use: 'receipt' | 'place' | 'person' | 'other'; name?: string }
export type Usage = { used: number; limit: number | null }
export type KatyTurn = { role: 'user' | 'assistant'; text: string }
export type KatyReply = { reply: string; entries: KatyEntry[]; photos: PhotoUse[]; usage: Usage | null; offline: boolean; limited?: { resetsOn: string } }
export type UsualKind = 'expense' | 'income' | 'giving'

/** Each kind's usual account: the one used most in the last 60 days, else the first cash account, else the first. */
export function usualAccounts(data: Data, on = today()): Record<UsualKind, string | null> {
  const live = data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort)
  const since = addDays(on, -60)
  const pick = (kind: UsualKind) => {
    const n = new Map<string, number>()
    for (const t of data.transactions) if (t.kind === kind && t.occurred_on >= since && t.occurred_on <= on) n.set(t.account_id, (n.get(t.account_id) ?? 0) + 1)
    let best: string | null = null
    let most = 0
    for (const a of live) {
      const c = n.get(a.id) ?? 0
      if (c > most) (best = a.id), (most = c)
    }
    return best ?? (live.find((a) => a.kind === 'cash') ?? live[0])?.id ?? null
  }
  return { expense: pick('expense'), income: pick('income'), giving: pick('giving') }
}

/** What KATY needs to know about the person's money, kept small. */
export function buildContext(data: Data, now = Date.now()) {
  const on = today()
  const usual = usualAccounts(data, on)
  const place = new Map(data.places.map((p) => [p.id, p.name]))
  return {
    today: on,
    tithePercent: data.settings.tithe_percent,
    accounts: data.accounts
      .filter((a) => !a.archived)
      .map((a) => ({ id: a.id, name: a.name, kind: a.kind, usualFor: (Object.keys(usual) as UsualKind[]).filter((k) => usual[k] === a.id) })),
    categories: data.categories.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
    people: data.people.map((p) => ({ name: p.name })),
    places: data.places.map((p) => ({ name: p.name })),
    bills: data.recurring.filter((r) => r.active).map((r) => ({ id: r.id, title: r.title, amount: r.amount, kind: r.kind, next_due: r.next_due })),
    notes: data.notes.filter((n) => !n.done_at).map((n) => ({ body: n.body, person: n.person, amount: n.amount, remind_on: n.remind_on, saved_on: n.created_at?.slice(0, 10) ?? null })),
    recent: data.transactions
      .filter((t) => t.created_at && now - Date.parse(t.created_at) <= 10 * 60_000)
      .map((t) => ({ kind: t.kind, amount: t.amount, occurred_on: t.occurred_on, place: t.place_id ? (place.get(t.place_id) ?? null) : null, category_id: t.category_id })),
  }
}

/** The function's answer, with safe defaults for anything missing or odd. */
export function normalize(raw: unknown): Omit<KatyReply, 'offline'> {
  const r = (raw ?? {}) as Record<string, unknown>
  const entries = (Array.isArray(r.entries) ? r.entries : []) as Record<string, unknown>[]
  return {
    reply: String(r.reply ?? ''),
    entries: entries.map((e, i) => ({
      ...(e as unknown as KatyEntry),
      ref: String(e.ref || `k${Date.now().toString(36)}${i}`),
      status: e.status === 'ready' ? 'ready' : 'needs',
      amount: typeof e.amount === 'number' && e.amount > 0 ? e.amount : null,
      items: Array.isArray(e.items) ? (e.items as TxItem[]).filter((x) => x && typeof x.name === 'string' && typeof x.amount === 'number' && x.amount > 0) : undefined,
      choices: Array.isArray(e.choices) ? (e.choices as Choice[]).filter((c) => c && typeof c.label === 'string' && typeof c.value === 'string') : undefined,
    })),
    photos: Array.isArray(r.photos) ? (r.photos as PhotoUse[]) : [],
    usage: (r.usage as Usage | undefined) ?? null,
  }
}

/** An on-phone reading as a draft: never saved without a tap. */
export function fromLocal(e: Entry, i: number): KatyEntry {
  const noAmount = e.kind !== 'note' && !(e.amount > 0)
  return {
    ref: `local-${Date.now().toString(36)}-${i}`,
    status: 'needs',
    kind: e.kind,
    amount: e.amount > 0 ? e.amount : null,
    account_id: e.account_id || undefined,
    to_account_id: e.to_account_id,
    category_id: e.category_id,
    person: e.person,
    note: e.note,
    occurred_on: e.occurred_on,
    remind_on: e.remind_on ?? null,
    photo_indexes: e.photo ? [0] : undefined,
    ...(noAmount && { missing: 'amount' as const, question: 'How much was it?' }),
  }
}

const FIELDS = ['account_id', 'to_account_id', 'category_id', 'occurred_on', 'amount'] as const
const answered = (e: KatyEntry): KatyEntry => ({ ...e, status: 'ready', missing: undefined, question: undefined, choices: undefined })

/** A tapped chip: fill a field here (no Claude call), confirm or skip a duplicate, or send words back to KATY. */
export function applyChoice(e: KatyEntry, value: string): { entry?: KatyEntry; send?: string; skip?: boolean } {
  if (value === 'confirm:no') return { skip: true }
  if (value === 'confirm:yes') return { entry: { ...answered(e), confirmed: true } }
  if (value === 'items:clear') return { entry: answered({ ...e, items: undefined }) }
  const i = value.indexOf(':')
  const field = value.slice(0, i)
  if (i > 0 && (FIELDS as readonly string[]).includes(field)) {
    const v = value.slice(i + 1)
    const patch: Partial<KatyEntry> = field === 'amount' ? { amount: Number(v) } : { [field]: v, ...(field === 'account_id' && { account_assumed: false }) }
    return { entry: answered({ ...e, ...patch }) }
  }
  return { send: value.startsWith('say:') ? value.slice(4) : value }
}

// set when the function isn't there or has no key, so later messages go straight to the phone's reader
let katyOff = false

async function offline(message: string, photos: Photo[], data: Data): Promise<KatyReply> {
  const local = await readLocally(message, data, photos[0])
  return { reply: local.reply, entries: local.entries.map(fromLocal), photos: [], usage: null, offline: true }
}

/** Send a message (and photos) to KATY. Falls back to the phone's reader when Claude isn't available. */
export async function askKaty(input: { message: string; photos: Photo[]; history: KatyTurn[]; drafts: KatyEntry[]; data: Data }): Promise<KatyReply> {
  const { message, photos, history, drafts, data } = input
  if (mock || katyOff) return offline(message, photos, data)
  try {
    const { data: out, error } = await supabase.functions.invoke('manna-mascot', {
      body: {
        message,
        images: photos.slice(0, 4).map((p) => ({ media_type: p.type, data: p.base64 })),
        history: history.slice(-8),
        drafts: drafts.map(({ confirmed: _c, ...d }) => d),
        context: buildContext(data),
      },
    })
    if (error) {
      const res = (error as { context?: Response }).context
      const detail = await res?.json?.().catch(() => null)
      if (res?.status === 429) {
        const local = await offline(message, photos, data)
        return { ...local, usage: detail?.usage ?? null, limited: { resetsOn: detail?.resetsOn ?? '' } }
      }
      if (res?.status === 404 || res?.status === 503) katyOff = true
      throw new Error(detail?.error ?? 'KATY couldn’t be reached.')
    }
    return { ...normalize(out), offline: false }
  } catch (e) {
    console.warn('KATY: Claude unavailable, reading on the phone instead.', e)
    return offline(message, photos, data)
  }
}

/** This month's usage, for the "messages left" line before the first message. */
export async function katyUsage(): Promise<Usage | null> {
  if (mock || katyOff) return null
  const { data, error } = await supabase.functions.invoke('manna-mascot', { body: { usageOnly: true } })
  return error ? null : ((data?.usage as Usage | undefined) ?? null)
}
```

- [ ] **Step 7: Run tests to verify they pass**

Run: `npm test`
Expected: PASS, `katy.test.ts` 10 tests.

- [ ] **Step 8: Update the spec's types**

In `docs/superpowers/specs/2026-11-30-katy-capture-design.md`, change
`missing?: 'amount'|'what'|'account'|'to_account'|'grouping'|'duplicate',`
to
`missing?: 'amount'|'what'|'account'|'to_account'|'grouping'|'duplicate'|'date',`
and after `choices?: { label: string, value: string }[]` add the line
`  confirmed?: boolean                     // app only: the person confirmed a possible duplicate`.

- [ ] **Step 9: Typecheck and commit**

Run: `npx tsc -b`
Expected: no output, exit 0.

```bash
cd /c/Dyze/Manna
git add app/package.json app/package-lock.json app/vitest.config.ts app/src/lib/testing.ts app/src/lib/katy.ts app/src/lib/katy.test.ts app/src/lib/assistant.ts docs/superpowers/specs/2026-11-30-katy-capture-design.md
git commit -m "KATY capture: protocol, usual accounts and chip answers on the phone"
```

---

### Task 4: Deciding what's ready, saving, and undoing

**Files:**
- Modify: `C:\Dyze\Manna\app\src\lib\parties.ts` (add `ensureParty`)
- Create: `C:\Dyze\Manna\app\src\lib\record.ts`
- Test: `C:\Dyze\Manna\app\src\lib\record.test.ts`

**Interfaces:**
- Consumes: `KatyEntry`, `PhotoUse`, `usualAccounts` (Task 3); `baseData`, `fakeStore`, `ACC`, `CAT`, `BILL_ID` (Task 3); `payBill(s, bill, opts)`, `addDebt(s, input)` from `actions.ts`; `keepPhoto(userId, photo)` from `assistant.ts`; `removePhoto(path)` from `photos.ts`.
- Produces:
  - `ensureParty(store, k: PartyKind, d: PartyDraft): Promise<{ id: string | null; created: boolean; photoPath: string | null }>` in `parties.ts` (`resolveParty` keeps its signature and calls it).
  - In `record.ts`: type `UndoRecord = { txIds: string[]; debtId?: string; noteId?: string; billId?: string; billBefore?: { next_due: string; payments_left: number | null; active: boolean }; createdPlace?: { id: string; photoPath: string | null }; createdPerson?: { id: string; photoPath: string | null }; photoPaths: string[] }`; type `RecordOptions = { place?: PartyDraft; person?: PartyDraft; affectsBalance?: boolean }`; `findDuplicate(data: Data, e: KatyEntry, now?: number): Tx | undefined`; `checkReady(e: KatyEntry, data: Data, on?: string, now?: number): KatyEntry`; `recordEntry(store: Store, e: KatyEntry, photos?: Photo[], uses?: PhotoUse[], opts?: RecordOptions): Promise<UndoRecord>`; `undoRecord(store: Store, rec: UndoRecord): Promise<void>`.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/record.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { checkReady, findDuplicate, recordEntry, undoRecord } from './record'
import { ACC, BILL_ID, CAT, baseData, fakeStore } from './testing'
import type { KatyEntry } from './katy'

const ON = '2026-11-30'
const ready = (e: Partial<KatyEntry>): KatyEntry => ({ ref: 'e1', status: 'ready', kind: 'expense', amount: 180, category_id: CAT.food, account_id: ACC.gcash, occurred_on: ON, ...e })

describe('checkReady', () => {
  it('asks for a missing amount', () => {
    const r = checkReady(ready({ amount: null }), baseData(), ON)
    expect(r).toMatchObject({ status: 'needs', missing: 'amount' })
  })
  it('assumes the usual account', () => {
    const r = checkReady(ready({ account_id: undefined }), baseData(), ON)
    expect(r).toMatchObject({ status: 'ready', account_id: ACC.wallet, account_assumed: true })
  })
  it('never assumes a transfer account', () => {
    const r = checkReady(ready({ kind: 'transfer', account_id: ACC.bdo, category_id: undefined }), baseData(), ON)
    expect(r).toMatchObject({ status: 'needs', missing: 'to_account' })
    expect(r.choices?.map((c) => c.value)).toEqual([`to_account_id:${ACC.wallet}`, `to_account_id:${ACC.gcash}`])
  })
  it('gives spending without a category the Other category', () => {
    expect(checkReady(ready({ category_id: undefined }), baseData(), ON).category_id).toBe(CAT.other)
  })
  it('refuses items that add up to more than the total', () => {
    const r = checkReady(ready({ amount: 100, items: [{ name: 'a', amount: 80, category_id: null }, { name: 'b', amount: 40, category_id: null }] }), baseData(), ON)
    expect(r).toMatchObject({ status: 'needs', missing: 'amount' })
    expect(r.choices?.map((c) => c.value)).toEqual(['amount:120', 'items:clear'])
  })
  it('refuses a date in the future', () => {
    expect(checkReady(ready({ occurred_on: '2026-12-05' }), baseData(), ON)).toMatchObject({ status: 'needs', missing: 'date' })
  })
  it('catches a duplicate, unless confirmed', () => {
    const d = baseData()
    d.transactions = [{ id: 't1', kind: 'expense', amount: 180, occurred_on: ON, account_id: ACC.gcash, to_account_id: null, category_id: CAT.food, debt_id: null, recurring_id: null, note: null, created_at: new Date(Date.now() - 60_000).toISOString() }]
    expect(checkReady(ready({}), d, ON)).toMatchObject({ status: 'needs', missing: 'duplicate' })
    expect(checkReady(ready({ confirmed: true }), d, ON).status).toBe('ready')
    expect(findDuplicate(d, ready({}), Date.now() + 11 * 60_000)).toBeUndefined()
  })
  it('leaves KATY’s own questions alone', () => {
    const e = ready({ status: 'needs', missing: 'grouping', question: 'One receipt?' })
    expect(checkReady(e, baseData(), ON)).toBe(e)
  })
  it('needs a name for a loan', () => {
    expect(checkReady(ready({ kind: 'lend', category_id: undefined }), baseData(), ON)).toMatchObject({ status: 'needs', missing: 'what' })
  })
})

describe('recordEntry and undoRecord', () => {
  it('saves spending with a new place, person and items, and undo removes all of it', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ place: 'Jollibee', person: 'Mama', items: [{ name: 'Chickenjoy', amount: 105, category_id: null }] }))
    const tx = s.data.transactions[0]
    expect(tx).toMatchObject({ amount: 180, place_id: s.data.places[0].id, person_id: s.data.people[0].id, items: [{ name: 'Chickenjoy', amount: 105, category_id: null }] })
    expect(rec.createdPlace?.id).toBe(s.data.places[0].id)
    await undoRecord(s, rec)
    expect(s.data.transactions).toHaveLength(0)
    expect(s.data.places).toHaveLength(0)
    expect(s.data.people).toHaveLength(0)
  })
  it('never removes a place that already existed', async () => {
    const d = baseData()
    d.places = [{ id: 'p1', name: 'Puregold', note: null }]
    const s = fakeStore(d)
    const rec = await recordEntry(s, ready({ place: 'puregold' }))
    expect(s.data.transactions[0].place_id).toBe('p1')
    expect(rec.createdPlace).toBeUndefined()
    await undoRecord(s, rec)
    expect(s.data.places).toHaveLength(1)
  })
  it('records a loan, and undo removes the loan, its money and the new person', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ kind: 'lend', person: 'Ana', category_id: undefined, amount: 500 }))
    expect(s.data.debts).toHaveLength(1)
    expect(s.data.transactions[0]).toMatchObject({ kind: 'debt_out', amount: 500 })
    await undoRecord(s, rec)
    expect(s.data.debts).toHaveLength(0)
    expect(s.data.transactions).toHaveLength(0)
    expect(s.data.people).toHaveLength(0)
  })
  it('pays a bill, and undo puts the bill back', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ kind: 'bill_paid', bill_id: BILL_ID, amount: 1850, category_id: undefined }))
    expect(s.data.recurring[0].next_due).toBe('2027-01-06')
    expect(s.data.transactions[0]).toMatchObject({ recurring_id: BILL_ID, amount: 1850 })
    await undoRecord(s, rec)
    expect(s.data.recurring[0].next_due).toBe('2026-12-06')
    expect(s.data.transactions).toHaveLength(0)
  })
  it('keeps a note, and undo removes it', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ kind: 'note', note: 'Jonathan asked for help', amount: null, category_id: undefined, account_id: undefined }))
    expect(s.data.notes[0].body).toBe('Jonathan asked for help')
    await undoRecord(s, rec)
    expect(s.data.notes).toHaveLength(0)
  })
  it('marks a past entry as history only', async () => {
    const s = fakeStore(baseData())
    await recordEntry(s, ready({}), [], [], { affectsBalance: false })
    expect(s.data.transactions[0].affects_balance).toBe(false)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npm test`
Expected: FAIL with `Failed to resolve import "./record"`.

- [ ] **Step 3: Add `ensureParty` to `parties.ts`**

In `src/lib/parties.ts`, replace the whole `resolveParty` function (from `/**\n * Turn a draft into an id` through its closing `}`) with:

```ts
/**
 * Turn a draft into a person or place: the existing one, or a new one added now. A new photo is kept with it
 * (replacing an old one). Says whether it was created, and the photo path it was created with, so a save can
 * be undone. Empty → null.
 */
export async function ensureParty(store: ReturnType<typeof useStore>, k: PartyKind, d: PartyDraft): Promise<{ id: string | null; created: boolean; photoPath: string | null }> {
  const name = d.name.trim()
  if (!name) return { id: null, created: false, photoPath: null }
  const table = partyTable(k)
  const list = partyList(store.data, k)
  const existing = (d.id ? list.find((p) => p.id === d.id && same(p.name, name)) : undefined) ?? findByName(list, name)
  const photo = d.photo ? await keepPhoto(store.data.settings.user_id, d.photo) : null
  if (existing) {
    if (photo) {
      await store.update(table, existing.id, { photo_path: photo })
      if (existing.photo_path) void removePhoto(existing.photo_path)
    }
    return { id: existing.id, created: false, photoPath: null }
  }
  const row = await store.insert(table, { name: name.slice(0, k === 'place' ? 80 : 60), note: null, ...(photo && { photo_path: photo }) })
  return { id: row.id, created: true, photoPath: photo }
}

/** Turn a draft into an id (see ensureParty). */
export async function resolveParty(store: ReturnType<typeof useStore>, k: PartyKind, d: PartyDraft): Promise<string | null> {
  return (await ensureParty(store, k, d)).id
}
```

- [ ] **Step 4: Write `src/lib/record.ts`**

```ts
// Saving what KATY (or the Add form) recorded, in one place, and taking it back. Every save returns an
// UndoRecord naming exactly what it created, so Undo never touches anything that was there before.
import type { Data, useStore } from './store'
import type { Recurring, Tx } from './types'
import { addDays, today } from './dates'
import { peso } from './money'
import { addDebt, payBill } from './actions'
import { keepPhoto } from './assistant'
import { removePhoto, type Photo } from './photos'
import { ensureParty, findByName, type PartyDraft } from './parties'
import { usualAccounts, type Choice, type KatyEntry, type Missing, type PhotoUse } from './katy'

type Store = ReturnType<typeof useStore>

export type UndoRecord = {
  txIds: string[]
  debtId?: string
  noteId?: string
  billId?: string
  billBefore?: { next_due: string; payments_left: number | null; active: boolean }
  createdPlace?: { id: string; photoPath: string | null }
  createdPerson?: { id: string; photoPath: string | null }
  /** receipt and note photos kept by this save */
  photoPaths: string[]
}

export type RecordOptions = {
  /** the Add form's place and person, with any photo taken there (instead of the entry's names) */
  place?: PartyDraft
  person?: PartyDraft
  /** false: a past entry the balances already include */
  affectsBalance?: boolean
}

const MONEY_KINDS = ['expense', 'income', 'giving']
const round2 = (n: number) => Math.round(n * 100) / 100

/** A matching entry saved in the last 10 minutes: same amount and day, and the same place or category. */
export function findDuplicate(data: Data, e: KatyEntry, now = Date.now()): Tx | undefined {
  if (!e.amount) return undefined
  const day = e.occurred_on ?? today()
  const placeId = e.place ? findByName(data.places, e.place)?.id : undefined
  return data.transactions.find(
    (t) =>
      !!t.created_at &&
      now - Date.parse(t.created_at) <= 10 * 60_000 &&
      Math.abs(t.amount - (e.amount ?? 0)) < 0.005 &&
      t.occurred_on === day &&
      ((!!placeId && t.place_id === placeId) || (!!e.category_id && t.category_id === e.category_id)),
  )
}

/**
 * Whether an entry can be saved now. Returns it ready (with the usual account or the Other category filled in
 * where needed), or as a draft with the one thing to ask and the chips to answer with. KATY's own questions
 * are left as they are.
 */
export function checkReady(e: KatyEntry, data: Data, on = today(), now = Date.now()): KatyEntry {
  if (e.status === 'needs' && e.missing && e.missing !== 'amount') return e
  const accounts = data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort)
  const has = (id?: string) => !!id && accounts.some((a) => a.id === id)
  const need = (base: KatyEntry, missing: Missing, question: string, choices: Choice[] = []): KatyEntry => ({ ...base, status: 'needs', missing, question, choices })
  const accountChoices = (field: 'account_id' | 'to_account_id', except?: string) => accounts.filter((a) => a.id !== except).map((a) => ({ label: a.name, value: `${field}:${a.id}` }))

  if (e.kind === 'note') return (e.note ?? '').trim() ? { ...e, status: 'ready', missing: undefined, question: undefined, choices: undefined } : need(e, 'what', 'What should I remember?')
  if (!e.amount || e.amount <= 0) return e.status === 'needs' && e.missing === 'amount' ? e : need(e, 'amount', 'How much was it?')

  let out: KatyEntry = { ...e }
  if (out.kind === 'bill_paid' && !data.recurring.some((r) => r.id === out.bill_id)) out = { ...out, kind: 'expense', bill_id: undefined }

  if (out.kind === 'transfer') {
    if (!has(out.account_id)) return need(out, 'account', 'Moved from which account?', accountChoices('account_id'))
    if (!has(out.to_account_id) || out.to_account_id === out.account_id) return need(out, 'to_account', 'Moved to which account?', accountChoices('to_account_id', out.account_id))
  } else if (!has(out.account_id)) {
    const k = out.kind === 'income' || out.kind === 'giving' ? out.kind : 'expense'
    const usual = usualAccounts(data, on)[k]
    if (!usual) return need(out, 'account', 'Paid from which account?', accountChoices('account_id'))
    out = { ...out, account_id: usual, account_assumed: true }
  }

  if ((out.kind === 'lend' || out.kind === 'borrow') && !(out.person ?? '').trim()) return need(out, 'what', out.kind === 'lend' ? 'Who did you lend it to?' : 'Who lent it to you?')

  if (MONEY_KINDS.includes(out.kind)) {
    const kind = out.kind
    const ok = data.categories.some((c) => c.id === out.category_id && c.kind === kind && !c.archived)
    if (!ok) {
      const fallback = data.categories.find((c) => c.kind === kind && !c.archived && c.name === 'Other') ?? data.categories.find((c) => c.kind === kind && !c.archived)
      out = { ...out, category_id: fallback?.id }
    }
  }

  const itemized = round2((out.items ?? []).reduce((s, i) => s + i.amount, 0))
  if (itemized > out.amount! + 0.004)
    return need(out, 'amount', `The items add up to ${peso(itemized)}, but the total is ${peso(out.amount!)}. Which is right?`, [
      { label: `Make it ${peso(itemized)}`, value: `amount:${itemized}` },
      { label: `Keep ${peso(out.amount!)}, drop the items`, value: 'items:clear' },
    ])

  if (!out.occurred_on) out = { ...out, occurred_on: on }
  if (out.occurred_on! > addDays(on, 1))
    return need(out, 'date', 'That date is in the future. When was it?', [
      { label: 'Today', value: `occurred_on:${on}` },
      { label: 'Yesterday', value: `occurred_on:${addDays(on, -1)}` },
    ])

  if (!out.confirmed && out.kind !== 'bill_paid' && findDuplicate(data, out, now))
    return need(out, 'duplicate', `You saved ${peso(out.amount!)} like this a few minutes ago. Save it again?`, [
      { label: 'Yes, save it', value: 'confirm:yes' },
      { label: 'No, skip', value: 'confirm:no' },
    ])

  return { ...out, status: 'ready', missing: undefined, question: undefined, choices: undefined }
}

/** Save a ready entry. `photos` are the message's photos; `uses` says which are a place's or person's picture. */
export async function recordEntry(store: Store, e: KatyEntry, photos: Photo[] = [], uses: PhotoUse[] = [], opts: RecordOptions = {}): Promise<UndoRecord> {
  const { data } = store
  const uid = data.settings.user_id
  const rec: UndoRecord = { txIds: [], photoPaths: [] }
  const receipt = (e.photo_indexes ?? []).map((i) => photos[i]).find(Boolean) ?? null
  const partyPhoto = (use: 'place' | 'person', name?: string) => {
    const u = uses.find((x) => x.use === use && (!x.name || !name || x.name.trim().toLowerCase() === name.trim().toLowerCase()))
    return u ? (photos[u.index] ?? null) : null
  }

  if (e.kind === 'note') {
    const image = receipt ? await keepPhoto(uid, receipt) : null
    if (image) rec.photoPaths.push(image)
    const n = await store.insert('notes', { body: (e.note ?? '').trim(), person: e.person?.trim() || null, amount: e.amount && e.amount > 0 ? e.amount : null, remind_on: e.remind_on || null, done_at: null, image_path: image })
    rec.noteId = n.id
    return rec
  }

  if (e.kind === 'lend' || e.kind === 'borrow') {
    const name = (e.person ?? '').trim() || 'Someone'
    const existed = data.people.some((p) => p.name.trim().toLowerCase() === name.toLowerCase())
    const debt = await addDebt(store, {
      personName: name,
      direction: e.kind === 'lend' ? 'owed_to_me' : 'i_owe',
      title: e.note?.trim() || (e.kind === 'lend' ? `Loan to ${name}` : `Borrowed from ${name}`),
      principal: round2(e.amount!),
      startedOn: e.occurred_on ?? today(),
      dueOn: null,
      note: null,
      accountId: e.account_id ?? null,
    })
    rec.debtId = debt.id
    if (!existed) rec.createdPerson = { id: debt.person_id, photoPath: null }
    return rec
  }

  if (e.kind === 'bill_paid') {
    const bill = data.recurring.find((r) => r.id === e.bill_id) as Recurring | undefined
    if (!bill) throw new Error('That bill isn’t on your list anymore.')
    rec.billId = bill.id
    rec.billBefore = { next_due: bill.next_due, payments_left: bill.payments_left ?? null, active: bill.active }
    const { tx } = await payBill(store, bill, { accountId: e.account_id, amount: e.amount ?? undefined, on: e.occurred_on })
    rec.txIds.push(tx.id)
    return rec
  }

  // spending, money in, giving, transfers
  const transfer = e.kind === 'transfer'
  const none = { id: null, created: false, photoPath: null }
  const place = transfer ? none : await ensureParty(store, 'place', opts.place ?? { id: null, name: e.place ?? '', photo: partyPhoto('place', e.place) })
  const person = transfer ? none : await ensureParty(store, 'person', opts.person ?? { id: null, name: e.person ?? '', photo: partyPhoto('person', e.person) })
  if (place.created && place.id) rec.createdPlace = { id: place.id, photoPath: place.photoPath }
  if (person.created && person.id) rec.createdPerson = { id: person.id, photoPath: person.photoPath }
  const receiptPath = receipt ? await keepPhoto(uid, receipt) : null
  if (receiptPath) rec.photoPaths.push(receiptPath)
  const items = !transfer && e.items?.length ? e.items : null
  const tx = await store.insert('transactions', {
    kind: e.kind,
    amount: round2(e.amount!),
    occurred_on: e.occurred_on ?? today(),
    account_id: e.account_id!,
    to_account_id: transfer ? (e.to_account_id ?? null) : null,
    category_id: transfer ? null : (e.category_id ?? null),
    debt_id: null,
    recurring_id: null,
    note: e.note?.trim() || null,
    receipt_path: receiptPath,
    ...(place.id && { place_id: place.id }),
    ...(person.id && { person_id: person.id }),
    ...(items && { items }),
    ...(opts.affectsBalance === false && { affects_balance: false }),
  } as Partial<Tx>)
  rec.txIds.push(tx.id)
  return rec
}

/** Take a save back: its entries, loan, note or bill payment, and any person or place it created that nothing else uses. */
export async function undoRecord(store: Store, rec: UndoRecord): Promise<void> {
  const { data } = store
  const gone = new Set(rec.txIds)
  if (rec.debtId) for (const t of data.transactions) if (t.debt_id === rec.debtId) gone.add(t.id)
  for (const id of gone) await store.remove('transactions', id)
  if (rec.debtId) await store.remove('debts', rec.debtId)
  if (rec.noteId) await store.remove('notes', rec.noteId)
  if (rec.billId && rec.billBefore) await store.update('recurring', rec.billId, rec.billBefore)
  const usedBy = (key: 'place_id' | 'person_id', id: string) => data.transactions.some((t) => !gone.has(t.id) && t[key] === id)
  if (rec.createdPlace && !usedBy('place_id', rec.createdPlace.id)) {
    await store.remove('places', rec.createdPlace.id)
    void removePhoto(rec.createdPlace.photoPath)
  }
  const p = rec.createdPerson
  if (p && !usedBy('person_id', p.id) && !data.debts.some((d) => d.id !== rec.debtId && d.person_id === p.id)) {
    await store.remove('people', p.id)
    void removePhoto(p.photoPath)
  }
  for (const path of rec.photoPaths) void removePhoto(path)
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npm test`
Expected: PASS, `record.test.ts` 15 tests, `katy.test.ts` 10 tests.

- [ ] **Step 6: Typecheck and commit**

Run: `npx tsc -b`
Expected: exit 0.

```bash
cd /c/Dyze/Manna
git add app/src/lib/parties.ts app/src/lib/record.ts app/src/lib/record.test.ts
git commit -m "KATY capture: decide what's ready, save it, and undo it"
```

---

### Task 5: The capture sheet

**Files:**
- Modify: `C:\Dyze\Manna\app\src\components\Photo.tsx` (`PickPhoto` takes several photos)
- Create: `C:\Dyze\Manna\app\src\components\capture\Composer.tsx`
- Create: `C:\Dyze\Manna\app\src\components\capture\SavedCard.tsx`
- Create: `C:\Dyze\Manna\app\src\components\capture\DraftCard.tsx`
- Create: `C:\Dyze\Manna\app\src\components\capture\CaptureSheet.tsx`
- Create: `C:\Dyze\Manna\app\src\components\capture\CaptureProvider.tsx`
- Modify: `C:\Dyze\Manna\app\src\index.css` (append styles)

**Interfaces:**
- Consumes: `askKaty`, `applyChoice`, `katyUsage`, `KatyEntry`, `PhotoUse`, `Usage`, `KatyTurn` (Task 3); `checkReady`, `recordEntry`, `undoRecord`, `UndoRecord` (Task 4); `Sheet`, `SheetHandle`, `Mascot`, `Speech`, `Glyph`, `Thumb`, `PickPhoto`, `useToast`, `useStore`, `useLookups`.
- Produces: `CaptureProvider({ children })`, `useCapture(): { open: (photos?: Photo[]) => void }`. `PickPhoto` gains optional `multiple?: boolean` and `onPickMany?: (photos: Photo[]) => void`; `onPick` becomes optional.

This task is UI; it is verified by typecheck here and by the end-to-end script in Task 7.

- [ ] **Step 1: Let `PickPhoto` take several photos**

In `src/components/Photo.tsx`, replace the `PickPhoto` function with:

```tsx
export function PickPhoto({
  onPick,
  onPickMany,
  multiple,
  onError,
  className,
  children,
  label,
  disabled,
}: {
  onPick?: (p: Photo) => void
  /** several at once (with `multiple`): up to 4 */
  onPickMany?: (ps: Photo[]) => void
  multiple?: boolean
  onError?: (msg: string) => void
  className?: string
  children: ReactNode
  label?: string
  disabled?: boolean
}) {
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  async function picked(files: FileList | null) {
    const list = files ? Array.from(files).slice(0, 4) : []
    if (!list.length) return
    setBusy(true)
    try {
      const ps = await Promise.all(list.map((f) => shrink(f)))
      if (onPickMany) onPickMany(ps)
      else onPick?.(ps[0])
    } catch (e) {
      onError?.((e as Error).message)
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }
  return (
    <>
      <button type="button" className={className} aria-label={label} disabled={busy || disabled} aria-busy={busy} onClick={() => input.current?.click()}>
        {children}
      </button>
      <input ref={input} type="file" accept="image/*" multiple={multiple} hidden onChange={(e) => picked(e.target.files)} />
    </>
  )
}
```

- [ ] **Step 2: Write `Composer.tsx`**

```tsx
import { useEffect, useRef, useState, type FormEvent } from 'react'
import type { Photo } from '../../lib/photos'
import { Glyph } from '../Glyph'
import { PickPhoto, Thumb } from '../Photo'

// the browser's own speech-to-text, where there is one
type Recognition = { lang: string; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { results: { 0: { transcript: string } }[] }) => void; onend: () => void; onerror: () => void }
const Speech = (window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition ??
  (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition

/** The message box: words, up to 4 photos, the mic, and Send. */
export function Composer({ busy, onSend, initialPhotos = [], onError }: { busy: boolean; onSend: (text: string, photos: Photo[]) => void; initialPhotos?: Photo[]; onError: (msg: string) => void }) {
  const [text, setText] = useState('')
  const [photos, setPhotos] = useState<Photo[]>(initialPhotos)
  const [listening, setListening] = useState(false)
  const box = useRef<HTMLTextAreaElement>(null)
  const rec = useRef<Recognition | null>(null)
  useEffect(() => {
    box.current?.focus({ preventScroll: true })
    return () => rec.current?.stop()
  }, [])

  const canSend = !busy && (!!text.trim() || photos.length > 0)
  function send(e?: FormEvent) {
    e?.preventDefault()
    if (!canSend) return
    onSend(text.trim(), photos)
    setText('')
    setPhotos([])
  }
  function listen() {
    if (!Speech) return
    if (listening) return rec.current?.stop()
    const r = new Speech()
    r.lang = 'en-PH'
    r.interimResults = false
    r.onresult = (ev) => setText((t) => `${t} ${ev.results[0][0].transcript}`.trim())
    r.onend = () => setListening(false)
    r.onerror = () => setListening(false)
    rec.current = r
    setListening(true)
    r.start()
  }

  return (
    <form className="kcompose" onSubmit={send}>
      {photos.length > 0 && (
        <div className="kcompose-photos">
          {photos.map((p, i) => (
            <Thumb key={p.url} src={p.url} size={56} label={`Photo ${i + 1}`} onRemove={() => setPhotos(photos.filter((x) => x !== p))} />
          ))}
        </div>
      )}
      <div className="kcompose-row">
        <PickPhoto
          className="icon-btn"
          label="Add photos"
          multiple
          disabled={photos.length >= 4}
          onPickMany={(ps) => setPhotos((cur) => [...cur, ...ps].slice(0, 4))}
          onError={onError}
        >
          <Glyph name="camera" size={22} />
        </PickPhoto>
        <textarea
          ref={box}
          rows={Math.min(4, Math.max(1, text.split('\n').length))}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), send())}
          placeholder={listening ? 'Listening…' : photos.length ? 'Add a word about them, or just send' : 'What did you spend or receive?'}
          aria-label="Message to KATY"
          maxLength={1000}
          enterKeyHint="send"
        />
        {Speech && (
          <button type="button" className={`icon-btn${listening ? ' is-on' : ''}`} aria-label={listening ? 'Stop listening' : 'Speak'} aria-pressed={listening} onClick={listen}>
            <Glyph name="mic" size={20} />
          </button>
        )}
        <button className="icon-btn send" aria-label="Send" disabled={!canSend}>
          <Glyph name="send" size={20} />
        </button>
      </div>
    </form>
  )
}
```

- [ ] **Step 3: Write `SavedCard.tsx`**

```tsx
import { useLookups } from '../../lib/store'
import { peso } from '../../lib/money'
import type { KatyEntry } from '../../lib/katy'
import { Glyph } from '../Glyph'

const KIND_WORD: Record<KatyEntry['kind'], string> = { expense: 'Spent', income: 'Received', giving: 'Given', transfer: 'Moved', lend: 'Lent', borrow: 'Borrowed', note: 'Note', bill_paid: 'Bill paid' }

/** The words for an entry, shared by saved and draft cards. */
export function useEntryWords() {
  const look = useLookups()
  return (e: KatyEntry) => {
    const cat = e.category_id ? look.category.get(e.category_id)?.name : undefined
    const acc = e.account_id ? look.account.get(e.account_id)?.name : undefined
    const to = e.to_account_id ? look.account.get(e.to_account_id)?.name : undefined
    const title = e.kind === 'note' ? (e.note ?? 'Note') : e.note || e.place || cat || KIND_WORD[e.kind]
    const who = e.person ? `${e.kind === 'income' ? 'from' : e.kind === 'giving' ? 'to' : e.kind === 'lend' ? 'to' : e.kind === 'borrow' ? 'from' : 'for'} ${e.person}` : undefined
    const line = [
      e.kind === 'transfer' ? `${acc ?? '?'} → ${to ?? '?'}` : cat,
      e.place && e.place !== title ? e.place : undefined,
      who,
      e.kind !== 'transfer' && acc ? `${acc}${e.account_assumed ? ' (usual)' : ''}` : undefined,
      e.items?.length ? `${e.items.length} item${e.items.length === 1 ? '' : 's'}` : undefined,
    ]
      .filter(Boolean)
      .join(' · ')
    const sign = e.kind === 'income' || e.kind === 'borrow' ? '+' : e.kind === 'note' || e.kind === 'transfer' ? '' : '−'
    const amount = e.amount ? `${sign}${peso(e.amount)}` : e.kind === 'note' ? '' : '₱—'
    return { title, line, amount }
  }
}

export function SavedCard({ entry, undone, busy, onUndo, onChange }: { entry: KatyEntry; undone: boolean; busy: boolean; onUndo: () => void; onChange?: () => void }) {
  const words = useEntryWords()(entry)
  return (
    <article className={`kcard saved${undone ? ' is-undone' : ''}`} aria-label={`${undone ? 'Undone' : 'Saved'}: ${words.title} ${words.amount}`}>
      <div className="kcard-top">
        <span className="kcard-ic" aria-hidden="true">
          <Glyph name={undone ? 'close' : 'check'} size={16} />
        </span>
        <div className="grow">
          <p className="kcard-title">{words.title}</p>
          {words.line && <p className="kcard-sub">{words.line}</p>}
        </div>
        <span className="kcard-amt num">{words.amount}</span>
      </div>
      {undone ? (
        <p className="kcard-note">Undone</p>
      ) : (
        <div className="kcard-actions">
          <button type="button" className="chip" onClick={onUndo} disabled={busy}>
            Undo
          </button>
          {onChange && (
            <button type="button" className="chip" onClick={onChange} disabled={busy}>
              Change
            </button>
          )}
        </div>
      )}
    </article>
  )
}
```

- [ ] **Step 4: Write `DraftCard.tsx`**

```tsx
import type { KatyEntry } from '../../lib/katy'
import { useEntryWords } from './SavedCard'

const MISSING_WORD: Record<NonNullable<KatyEntry['missing']>, string> = {
  amount: 'How much?',
  what: 'What for?',
  account: 'Which account?',
  to_account: 'To which account?',
  grouping: 'Which photos go together?',
  duplicate: 'Already saved?',
  date: 'When?',
}

/** An entry KATY couldn't save yet: what's missing, her question, and chips to answer. */
export function DraftCard({ entry, offline, busy, error, onChoose, onSave, onSkip }: { entry: KatyEntry; offline: boolean; busy: boolean; error?: string; onChoose: (value: string) => void; onSave: () => void; onSkip: () => void }) {
  const words = useEntryWords()(entry)
  const askOnly = !!entry.missing
  return (
    <article className="kcard draft" aria-label={`Needs a check: ${words.title}`}>
      <div className="kcard-top">
        <span className="kcard-ic" aria-hidden="true">?</span>
        <div className="grow">
          <p className="kcard-title">{words.title}</p>
          {words.line && <p className="kcard-sub">{words.line}</p>}
        </div>
        <span className={`kcard-amt num${entry.missing === 'amount' ? ' is-missing' : ''}`}>{words.amount}</span>
      </div>
      {entry.missing && <p className="kcard-missing">{MISSING_WORD[entry.missing]}</p>}
      {entry.question && <p className="kcard-q">{entry.question}</p>}
      {error && (
        <p className="kcard-err" role="alert">
          Couldn’t save: {error}
        </p>
      )}
      {!!entry.choices?.length && (
        <div className="chips kcard-choices">
          {entry.choices.map((c) => (
            <button key={c.value} type="button" className="chip" disabled={busy} onClick={() => onChoose(c.value)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      {(!askOnly || error) && (
        <div className="kcard-actions">
          <button type="button" className="chip" onClick={onSkip} disabled={busy}>
            Skip
          </button>
          <button type="button" className="chip on" onClick={onSave} disabled={busy || entry.status !== 'ready'}>
            {error ? 'Try again' : offline ? 'Save' : 'Save it'}
          </button>
        </div>
      )}
    </article>
  )
}
```

- [ ] **Step 5: Write `CaptureSheet.tsx`**

```tsx
import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../../lib/store'
import { peso } from '../../lib/money'
import { fromISODate } from '../../lib/dates'
import { applyChoice, askKaty, katyUsage, type KatyEntry, type KatyTurn, type PhotoUse, type Usage } from '../../lib/katy'
import { checkReady, recordEntry, undoRecord, type UndoRecord } from '../../lib/record'
import type { Photo } from '../../lib/photos'
import { Glyph } from '../Glyph'
import { Mascot, type MascotAction } from '../Mascot'
import { Speech as Typed } from '../Speech'
import { Sheet, type SheetHandle } from '../Sheet'
import { Thumb } from '../Photo'
import { useToast } from '../Toast'
import { Composer } from './Composer'
import { SavedCard } from './SavedCard'
import { DraftCard } from './DraftCard'

type CardState = 'draft' | 'saving' | 'saved' | 'undone' | 'skipped'
type Card = { key: string; entry: KatyEntry; photos: Photo[]; uses: PhotoUse[]; state: CardState; undo?: UndoRecord; error?: string; offline: boolean }
type Line = { id: string; role: 'user'; text: string; photos: Photo[] } | { id: string; role: 'katy'; text: string; cards: string[]; notice?: string }

const newId = () => crypto.randomUUID()
const longDay = (s: string) => (s ? fromISODate(s).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : 'the 1st')
const TX_KINDS = ['expense', 'income', 'giving', 'transfer', 'bill_paid']

/**
 * KATY's capture sheet: say what happened or send photos. Complete entries save at once (with Undo and
 * Change); anything missing comes back as a draft with one question and chips to answer.
 */
export function CaptureSheet({ initialPhotos = [], onClose }: { initialPhotos?: Photo[]; onClose: () => void }) {
  const store = useStore()
  const nav = useNavigate()
  const toast = useToast()
  const sheet = useRef<SheetHandle>(null)
  const end = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [cards, setCards] = useState<Record<string, Card>>({})
  const [busy, setBusy] = useState(false)
  const [usage, setUsage] = useState<Usage | null>(null)
  const [mood, setMood] = useState<MascotAction>('wave')
  const [talking, setTalking] = useState(false)
  // handlers run after awaits; read the latest store and cards, not the ones from when they started
  const storeRef = useRef(store)
  storeRef.current = store
  const cardsRef = useRef(cards)
  cardsRef.current = cards

  useEffect(() => {
    void katyUsage().then((u) => u && setUsage(u))
  }, [])
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [lines, cards, busy])

  const patch = (key: string, p: Partial<Card>) => setCards((cs) => ({ ...cs, [key]: { ...cs[key], ...p } }))

  async function commit(key: string, entry: KatyEntry, photos: Photo[], uses: PhotoUse[]) {
    patch(key, { state: 'saving', entry, error: undefined })
    try {
      const undo = await recordEntry(storeRef.current, entry, photos, uses)
      patch(key, { state: 'saved', undo })
      return true
    } catch (err) {
      patch(key, { state: 'draft', error: (err as Error).message })
      return false
    }
  }

  function summary(c: Card): string {
    const e = c.entry
    return `saved ${e.kind} ${e.amount ? peso(e.amount) : ''}${e.place ? ` at ${e.place}` : ''}${e.note ? ` (${e.note})` : ''}`.trim()
  }

  async function send(text: string, photos: Photo[]) {
    if (busy || (!text && !photos.length)) return
    const history: KatyTurn[] = lines.map((l) =>
      l.role === 'user'
        ? { role: 'user', text: l.text || `(sent ${l.photos.length} photo${l.photos.length === 1 ? '' : 's'})` }
        : { role: 'assistant', text: [l.text, ...l.cards.map((k) => cardsRef.current[k]).filter((c) => c?.state === 'saved').map(summary)].filter(Boolean).join(' · ') },
    )
    const open = Object.values(cardsRef.current).filter((c) => c.state === 'draft')
    setLines((ls) => [...ls, { id: newId(), role: 'user', text, photos }])
    setBusy(true)
    setMood('think')
    const reply = await askKaty({ message: text, photos, history, drafts: open.map((c) => c.entry), data: storeRef.current.data })
    if (reply.usage) setUsage(reply.usage)

    const fresh: Record<string, Card> = {}
    const order: string[] = []
    const replaced = new Set<string>()
    for (const raw of reply.entries) {
      const prior = open.find((c) => c.entry.ref === raw.ref)
      const key = prior?.key ?? newId()
      if (prior) replaced.add(prior.key)
      const own = prior && !raw.photo_indexes?.length ? prior.photos : photos
      const uses = prior && !raw.photo_indexes?.length ? prior.uses : reply.photos
      fresh[key] = { key, entry: checkReady(raw, storeRef.current.data), photos: own, uses, state: 'draft', offline: reply.offline }
      order.push(key)
    }
    const notice = reply.limited
      ? `You’ve used this month’s KATY messages. They come back on ${longDay(reply.limited.resetsOn)}. Meanwhile I read it on the phone; check before saving.`
      : reply.offline
        ? 'KATY’s offline, so I read it on the phone. Check before saving.'
        : undefined
    setLines((ls) => [...ls.map((l) => (l.role === 'katy' ? { ...l, cards: l.cards.filter((k) => !replaced.has(k)) } : l)), { id: newId(), role: 'katy', text: reply.reply, cards: order, notice }])
    setCards((cs) => ({ ...cs, ...fresh }))
    setBusy(false)

    let saved = 0
    for (const key of order) {
      const c = fresh[key]
      if (!c.offline && c.entry.status === 'ready' && (await commit(key, c.entry, c.photos, c.uses))) saved++
    }
    setMood(saved ? 'happy' : order.length ? 'think' : 'nod')
  }

  async function choose(key: string, value: string) {
    const c = cardsRef.current[key]
    if (!c) return
    const r = applyChoice(c.entry, value)
    if (r.skip) return patch(key, { state: 'skipped' })
    if (r.send != null) return send(r.send, [])
    const entry = checkReady(r.entry!, storeRef.current.data)
    if (entry.status !== 'ready') return patch(key, { entry })
    if (c.offline) return patch(key, { entry })
    await commit(key, entry, c.photos, c.uses)
  }

  async function saveDraft(key: string) {
    const c = cardsRef.current[key]
    if (!c) return
    const entry = checkReady({ ...c.entry, ...(c.entry.missing ? {} : { status: 'ready' as const }) }, storeRef.current.data)
    if (entry.status !== 'ready') return patch(key, { entry })
    await commit(key, entry, c.photos, c.uses)
  }

  async function undo(key: string) {
    const c = cardsRef.current[key]
    if (!c?.undo) return
    patch(key, { state: 'saving' })
    try {
      await undoRecord(storeRef.current, c.undo)
      patch(key, { state: 'undone' })
      setMood('nod')
    } catch (err) {
      patch(key, { state: 'saved' })
      toast(`Couldn’t undo: ${(err as Error).message}`, 'worry')
    }
  }

  function change(key: string) {
    const id = cardsRef.current[key]?.undo?.txIds[0]
    if (!id) return
    nav(`/add/${id}`)
    sheet.current?.close()
  }

  function closed() {
    const n = Object.values(cardsRef.current).filter((c) => c.state === 'saved').length
    if (n) toast(n === 1 ? '1 entry saved' : `${n} entries saved`, 'cheer')
    onClose()
  }

  const left = usage?.limit != null ? Math.max(0, usage.limit - usage.used) : null
  const head = (
    <header className={`chat-head${talking ? ' is-talking' : ''}`}>
      <Mascot action={mood} size={56} />
      <div className="grow">
        <h2>Tell KATY</h2>
        <p className="small muted">{left != null && left <= 20 ? `${left} KATY message${left === 1 ? '' : 's'} left this month` : 'I’ll save it. You can undo anything.'}</p>
      </div>
      <button
        type="button"
        className="link kfill"
        onClick={() => {
          nav('/add')
          sheet.current?.close()
        }}
      >
        Fill it in myself
      </button>
      <button type="button" className="icon-btn" aria-label="Close" onClick={() => sheet.current?.close()}>
        <Glyph name="close" size={22} />
      </button>
    </header>
  )

  const foot = <Composer busy={busy} onSend={(t, p) => void send(t, p)} initialPhotos={initialPhotos} onError={(m) => toast(m, 'worry')} />

  return (
    <Sheet ref={sheet} label="Tell KATY" className="chat capture" head={head} foot={foot} bodyProps={{ className: 'chat-log', 'aria-live': 'polite' }} onClose={closed}>
      {lines.length === 0 && (
        <div className="chat-line assistant">
          <p className="chat-bubble">What did you spend or receive? Type it, or send photos of receipts. I’ll ask only if something’s missing.</p>
        </div>
      )}
      {lines.map((l, i) =>
        l.role === 'user' ? (
          <div key={l.id} className="chat-line user">
            {l.photos.length > 0 && (
              <span className="chat-photos">
                {l.photos.map((p, n) => (
                  <Thumb key={p.url} src={p.url} size={72} label={`Photo ${n + 1}`} />
                ))}
              </span>
            )}
            {l.text && <p className="chat-bubble">{l.text}</p>}
          </div>
        ) : (
          <div key={l.id} className="chat-line assistant">
            {l.notice && <p className="knotice small">{l.notice}</p>}
            {l.text && (i === lines.length - 1 ? <Typed className="chat-bubble" text={l.text} delay={80} onTalking={setTalking} /> : <p className="chat-bubble">{l.text}</p>)}
            {l.cards.length > 0 && (
              <div className="kcards">
                {l.cards.map((k) => {
                  const c = cards[k]
                  if (!c || c.state === 'skipped') return null
                  if (c.state === 'saved' || c.state === 'undone' || (c.state === 'saving' && c.undo))
                    return <SavedCard key={k} entry={c.entry} undone={c.state === 'undone'} busy={c.state === 'saving'} onUndo={() => void undo(k)} onChange={c.undo?.txIds.length && TX_KINDS.includes(c.entry.kind) ? () => change(k) : undefined} />
                  return <DraftCard key={k} entry={c.entry} offline={c.offline} busy={c.state === 'saving' || busy} error={c.error} onChoose={(v) => void choose(k, v)} onSave={() => void saveDraft(k)} onSkip={() => patch(k, { state: 'skipped' })} />
                })}
              </div>
            )}
          </div>
        ),
      )}
      {busy && (
        <div className="chat-line assistant">
          <p className="chat-bubble reading" aria-label="KATY is thinking">
            <i />
            <i />
            <i />
          </p>
        </div>
      )}
      <div ref={end} />
    </Sheet>
  )
}
```

- [ ] **Step 6: Write `CaptureProvider.tsx`**

```tsx
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Photo } from '../../lib/photos'
import { CaptureSheet } from './CaptureSheet'

type Capture = { open: (photos?: Photo[]) => void }
const Ctx = createContext<Capture | null>(null)

/** Lets any screen open KATY's capture sheet (the + button, Today's "Tell KATY"). */
export function CaptureProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<{ photos: Photo[] } | null>(null)
  const open = useCallback((photos: Photo[] = []) => setShown({ photos }), [])
  const value = useMemo(() => ({ open }), [open])
  return (
    <Ctx.Provider value={value}>
      {children}
      {shown && <CaptureSheet initialPhotos={shown.photos} onClose={() => setShown(null)} />}
    </Ctx.Provider>
  )
}

export function useCapture(): Capture {
  const c = useContext(Ctx)
  if (!c) throw new Error('useCapture must be used inside CaptureProvider')
  return c
}
```

- [ ] **Step 7: Append the styles**

Append to `src/index.css` (CRLF line endings):

```css
/* ---- KATY capture: saved and draft cards, the composer ---- */
.capture .kfill { font-size: 13px; white-space: nowrap; margin-right: 4px; }
.kcards { display: flex; flex-direction: column; gap: 8px; margin-top: 6px; width: 100%; }
.kcard { background: var(--surface); border: 1px solid var(--line); border-radius: 18px; padding: 12px 14px; box-shadow: var(--shadow); display: flex; flex-direction: column; gap: 8px; }
.kcard-top { display: flex; align-items: center; gap: 10px; }
.kcard-ic { width: 28px; height: 28px; border-radius: 99px; display: grid; place-items: center; flex: none; font-weight: 700; }
.kcard.saved .kcard-ic { background: var(--good-soft); color: var(--good); }
.kcard.draft { border-color: var(--gold); }
.kcard.draft .kcard-ic { background: var(--gold-soft); color: var(--gold-ink); }
.kcard-title { margin: 0; font-weight: 600; }
.kcard-sub { margin: 0; font-size: 13px; color: var(--ink-2); }
.kcard-amt { font-weight: 700; white-space: nowrap; }
.kcard-amt.is-missing { color: var(--gold-ink); }
.kcard-missing { margin: 0; font-size: 12px; font-weight: 700; letter-spacing: .04em; text-transform: uppercase; color: var(--gold-ink); }
.kcard-q { margin: 0; font-size: 15px; }
.kcard-err { margin: 0; font-size: 13px; color: var(--bad); }
.kcard-note { margin: 0; font-size: 13px; color: var(--ink-2); }
.kcard-actions { display: flex; gap: 8px; justify-content: flex-end; }
.kcard-choices { gap: 6px; }
.kcard.is-undone { opacity: .6; box-shadow: none; }
.kcard.is-undone .kcard-title, .kcard.is-undone .kcard-amt { text-decoration: line-through; }
.knotice { margin: 0 0 6px; padding: 8px 12px; border-radius: 12px; background: var(--gold-soft); color: var(--gold-ink); }
.chat-photos { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; margin-bottom: 4px; }
.kcompose { display: flex; flex-direction: column; gap: 8px; }
.kcompose-photos { display: flex; gap: 8px; flex-wrap: wrap; }
.kcompose-row { display: flex; align-items: flex-end; gap: 6px; }
.kcompose-row textarea { flex: 1; min-width: 0; resize: none; border: 1px solid var(--line); border-radius: 18px; background: var(--surface); color: var(--ink); font: inherit; font-size: 16px; padding: 11px 14px; line-height: 1.35; }
.kcompose-row textarea:focus { outline: 2px solid var(--gold); outline-offset: 0; border-color: transparent; }
```

- [ ] **Step 8: Typecheck and lint**

Run: `npx tsc -b; npx oxlint src/components/capture`
Expected: tsc exit 0; oxlint shows only warnings of the kinds already in the codebase (`prefer-tag-over-role`, `no-autofocus`), no errors.

- [ ] **Step 9: Commit**

```bash
cd /c/Dyze/Manna
git add app/src/components/Photo.tsx app/src/components/capture app/src/index.css
git commit -m "KATY capture: the sheet, saved and draft cards, and a photo-friendly composer"
```

---

### Task 6: Wire it in: + button, Today, Add form, What's new

**Files:**
- Modify: `C:\Dyze\Manna\app\src\App.tsx`
- Modify: `C:\Dyze\Manna\app\src\components\Layout.tsx`
- Modify: `C:\Dyze\Manna\app\src\pages\TodayPage.tsx`
- Modify: `C:\Dyze\Manna\app\src\pages\AddPage.tsx`
- Delete: `C:\Dyze\Manna\app\src\components\MascotChat.tsx`
- Modify: `C:\Dyze\Manna\app\src\lib\version.ts`, `C:\Dyze\Manna\app\package.json` (version `0.6.0`)
- Modify: `C:\Dyze\Manna\README.md`

**Interfaces:**
- Consumes: `CaptureProvider`, `useCapture` (Task 5); `recordEntry`, `RecordOptions` (Task 4); `KatyKind` (Task 3).
- Produces: the + button and Today's "Tell KATY" open the capture sheet; `/add` remains for "Fill it in myself", the Today quick links and Edit; new entries from the Add form save through `recordEntry`.

- [ ] **Step 1: Provide the capture sheet app-wide**

In `src/App.tsx`, add the import after the other component imports:

```tsx
import { CaptureProvider } from './components/capture/CaptureProvider'
```

and in `Gate`, wrap the returned fragment's contents. Replace:

```tsx
  return (
    <>
    <Routes>
```

with:

```tsx
  return (
    <CaptureProvider>
    <Routes>
```

and replace the end of that return:

```tsx
    <Updates />
    </>
  )
}
```

with:

```tsx
    <Updates />
    </CaptureProvider>
  )
}
```

- [ ] **Step 2: Make the + button open KATY**

In `src/components/Layout.tsx`, add `import { useCapture } from './capture/CaptureProvider'` with the other imports, add `const capture = useCapture()` after `const nav = useNavigate()` in `Layout`, and replace:

```tsx
                const go = () => morph('open', () => nav('/add'), btn)
```

with:

```tsx
                const go = () => capture.open()
```

Change the link's `aria-label="Add an entry"` to `aria-label="Tell KATY what you spent or received"`. `morph` is now unused in `Layout.tsx`: remove it from its import line but keep `settled` (still used by `useLayoutEffect`). If `nav` becomes unused, remove `const nav = useNavigate()` and the `useNavigate` import; `tsc -b` and `oxlint` will say.

- [ ] **Step 3: Point Today's KATY buttons at the sheet**

In `src/pages/TodayPage.tsx`:
- Replace `import { MascotChat } from '../components/MascotChat'` with `import { useCapture } from '../components/capture/CaptureProvider'`.
- Replace `  const [talk, setTalk] = useState(false)` with `  const capture = useCapture()`.
- Replace every `setTalk(true)` with `capture.open()` (three places: the scene bubble, KATY in the scene, `QuickActions onKaty`).
- Delete the line `      {talk && <MascotChat onClose={() => setTalk(false)} />}`.

- [ ] **Step 4: Remove the old chat**

Run (Git Bash): `cd /c/Dyze/Manna/app && git rm src/components/MascotChat.tsx && grep -rn "MascotChat" src || echo "no references left"`
Expected: `no references left`.

- [ ] **Step 5: Save new entries from the Add form through `recordEntry`**

In `src/pages/AddPage.tsx` add imports:

```tsx
import { recordEntry } from '../lib/record'
import type { KatyKind } from '../lib/katy'
```

Then replace the block that starts with `      // who, where and the breakdown: only sent when there's something to say, so older rows stay as they were` and ends with `        await store.insert('transactions', { ...row, debt_id: null, recurring_id: null })` with:

```tsx
      const kept = hasParties && itemsOpen ? cleanItems(items) : []
      if (editing) {
        // who, where and the breakdown: only sent when there's something to say, so older rows stay as they were
        if (hasParties) {
          const placeId = await resolveParty(store, 'place', place)
          const personId = await resolveParty(store, 'person', person)
          if (placeId || editing.place_id) row.place_id = placeId
          if (personId || editing.person_id) row.person_id = personId
          if (kept.length || editing.items?.length) row.items = kept.length ? kept : null
        } else if (kind === 'transfer') {
          if (editing.place_id) row.place_id = null
          if (editing.person_id) row.person_id = null
          if (editing.items?.length) row.items = null
        }
        row.receipt_path = receipt ? await keepPhoto(data.settings.user_id, receipt) : keptPath
        await store.update('transactions', editing.id, row)
        if (editing.receipt_path && editing.receipt_path !== row.receipt_path) void removePhoto(editing.receipt_path)
      } else {
        await recordEntry(
          store,
          {
            ref: 'form',
            status: 'ready',
            kind: kind as KatyKind,
            amount: value,
            account_id: accountId,
            to_account_id: kind === 'transfer' ? (toAccountId ?? undefined) : undefined,
            category_id: kind === 'transfer' ? undefined : (categoryId ?? undefined),
            note: note.trim() || undefined,
            occurred_on: date,
            items: kept.length ? kept : undefined,
            photo_indexes: receipt ? [0] : undefined,
          },
          receipt ? [receipt] : [],
          [],
          { place: hasParties ? place : undefined, person: hasParties ? person : undefined, affectsBalance: history ? false : undefined },
        )
```

The lines after it (`        if (repeat && kind !== 'transfer') {` … the recurring insert … the closing `}` of the else) stay unchanged. Check the old `if (editing) { … } else {` lines that followed `row.receipt_path = …` are gone, so there is exactly one `if (editing)` / `else` pair.

- [ ] **Step 6: What's new and the version**

In `app/package.json` set `"version": "0.6.0"`.

In `src/lib/version.ts`, add as the first element of `RELEASES`:

```ts
  {
    version: '0.6.0',
    date: '2026-12-01',
    title: 'Just tell KATY',
    notes: [
      { icon: 'chat', text: 'The + button now opens KATY. Type what happened (“lunch 180, jeep 26”) or send photos of receipts, and she saves it right away. Undo and Change sit on every entry she saves.' },
      { icon: 'camera', text: 'Send up to 4 photos at once. Each receipt becomes its own entry, with the store and every item on it. A photo of a store or a person becomes their picture.' },
      { icon: 'spark', text: 'If something’s missing, KATY asks one short question with buttons to tap. She uses your usual account when you don’t say which one.' },
      { icon: 'cart', text: 'Entries can say where you spent and who it was for, and break a total into items. Activity → Insights shows where you spend the most and who you send to.' },
      { icon: 'list', text: 'Prefer the old way? “Fill it in myself” is at the top of KATY’s sheet.' },
    ],
  },
```

- [ ] **Step 7: Update the README**

In `C:\Dyze\Manna\README.md`, replace the section from `## Talking to KATY (Claude)` up to (not including) `## Try it now (no database needed)` with:

```markdown
## Talking to KATY (Claude)

The + button (and KATY or "Ask KATY" on Today) opens KATY's sheet. Say what happened in plain words (Taglish works),
"lunch 180 gcash, jeep 26, sent Mama 2,000", or send up to 4 photos of receipts. KATY saves complete entries at once,
each with **Undo** and **Change**; when something essential is missing (the amount, what it was for, a transfer's
account, or a likely duplicate) she asks one question with buttons to tap. She uses your usual account (the one you
used most for that kind in the last 60 days) when you don't name one, and reads receipts into the store, the total and
every item. "Fill it in myself" opens the step-by-step form. Saving and undo live in `app/src/lib/record.ts`; the
conversation in `app/src/components/capture/` and `app/src/lib/katy.ts`.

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
```

- [ ] **Step 8: Typecheck, lint, unit tests**

Run: `Set-Location C:\Dyze\Manna\app; npx tsc -b; npx oxlint src; npm test`
Expected: tsc exit 0; oxlint no errors; tests PASS (25).

- [ ] **Step 9: Commit**

```bash
cd /c/Dyze/Manna
git add -A app/src app/package.json README.md
git commit -m "Manna 0.6.0: just tell KATY"
```

---

### Task 7: End-to-end check in the browser

**Files:**
- Create: `C:\Dyze\Manna\app\scripts\e2e-katy.mjs`
- Modify: `C:\Dyze\Manna\app\package.json` (devDependency `playwright-core`, script `e2e:katy`)

**Interfaces:**
- Consumes: the running app (`npm run dev`), the local stack with the migration applied, `functions serve` with the key, the test user `test@example.com` / `manna-test-123` (onboarded), Microsoft Edge installed.

- [ ] **Step 1: Install the driver**

Run: `Set-Location C:\Dyze\Manna\app; npm i -D --save-exact playwright-core@1.49.1`

Add to `package.json` scripts: `"e2e:katy": "node scripts/e2e-katy.mjs"`.

- [ ] **Step 2: Write the script**

Create `scripts/e2e-katy.mjs`:

```js
// End-to-end check of KATY capture against the local stack, in headless Edge.
// Needs: npm run dev (port 5181), npx supabase start, functions serve with ANTHROPIC_API_KEY,
// and the onboarded test user test@example.com / manna-test-123. Screenshots go to ./e2e-shots.
import { chromium } from 'playwright-core'
import { mkdirSync } from 'node:fs'

const BASE = process.env.BASE ?? 'http://localhost:5181'
const OUT = 'e2e-shots'
mkdirSync(OUT, { recursive: true })
const browser = await chromium.launch({ channel: 'msedge', headless: true })
const page = await browser.newPage({ viewport: { width: 400, height: 860 } })
await page.addInitScript(() => localStorage.setItem('manna.seenVersion', '9.9.9'))
const errors = []
page.on('pageerror', (e) => errors.push(String(e)))
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.png` })
const fail = async (msg) => { await shot('failure'); console.error('FAIL', msg); await browser.close(); process.exit(1) }
const step = async (name, fn) => { try { await fn(); console.log('PASS', name) } catch (e) { await fail(`${name}: ${e.message}`) } }

await step('sign in', async () => {
  await page.goto(`${BASE}/?mock=off`)
  await page.waitForTimeout(1500)
  if (await page.locator('input[type="password"]').count()) {
    await page.locator('input[type="email"]').fill('test@example.com')
    await page.locator('input[type="password"]').fill('manna-test-123')
    await page.locator('form button[type="submit"], form button:not([type])').last().click()
  }
  await page.getByRole('link', { name: /Tell KATY what you spent/ }).waitFor({ timeout: 15000 })
})

await step('+ opens KATY and a complete message saves', async () => {
  await page.getByRole('link', { name: /Tell KATY what you spent/ }).click()
  await page.getByLabel('Message to KATY').fill('lunch 180 gcash')
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByRole('article', { name: /^Saved:/ }).first().waitFor({ timeout: 60000 })
  await shot('1-saved')
})

await step('undo takes it back', async () => {
  await page.getByRole('button', { name: 'Undo' }).first().click()
  await page.getByText('Undone').first().waitFor({ timeout: 10000 })
})

await step('a missing amount asks, and the answer saves', async () => {
  await page.getByLabel('Message to KATY').fill('bought groceries at puregold')
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByRole('article', { name: /^Needs a check:/ }).first().waitFor({ timeout: 60000 })
  await shot('2-draft')
  await page.getByLabel('Message to KATY').fill('850')
  await page.getByRole('button', { name: 'Send' }).click()
  await page.getByRole('article', { name: /^Saved:.*850/ }).first().waitFor({ timeout: 60000 })
})

await step('a transfer asks for the account with chips', async () => {
  await page.getByLabel('Message to KATY').fill('moved 500 from BDO')
  await page.getByRole('button', { name: 'Send' }).click()
  const draft = page.getByRole('article', { name: /^Needs a check:/ }).last()
  await draft.waitFor({ timeout: 60000 })
  await draft.getByRole('button', { name: 'GCash' }).click()
  await page.getByRole('article', { name: /^Saved:.*500/ }).last().waitFor({ timeout: 15000 })
  await shot('3-transfer')
})

await step('"Fill it in myself" opens the form', async () => {
  await page.getByRole('button', { name: 'Fill it in myself' }).click()
  await page.getByText('New entry').waitFor({ timeout: 10000 })
})

if (errors.length) await fail(`page errors: ${errors.join(' | ')}`)
console.log('e2e: all passed')
await browser.close()
```

- [ ] **Step 3: Run it**

Run: `Set-Location C:\Dyze\Manna\app; npm run e2e:katy`
Expected: six `PASS` lines and `e2e: all passed`. Look at `e2e-shots/1-saved.png`, `2-draft.png` and `3-transfer.png` to confirm the cards read well.

- [ ] **Step 4: Check the offline path in demo mode**

Run (PowerShell) a quick check that demo mode only drafts:

```powershell
Set-Location C:\Dyze\Manna\app
@'
import { chromium } from 'playwright-core'
const b = await chromium.launch({ channel: 'msedge', headless: true })
const p = await b.newPage({ viewport: { width: 400, height: 860 } })
await p.addInitScript(() => localStorage.setItem('manna.seenVersion', '9.9.9'))
await p.goto('http://localhost:5181/?mock')
await p.getByRole('link', { name: /Tell KATY what you spent/ }).click()
await p.getByLabel('Message to KATY').fill('lunch 180 gcash')
await p.getByRole('button', { name: 'Send' }).click()
await p.getByRole('article', { name: /^Needs a check:/ }).first().waitFor({ timeout: 20000 })
const saved = await p.getByRole('article', { name: /^Saved:/ }).count()
console.log(saved === 0 ? 'PASS demo mode only drafts' : 'FAIL demo mode auto-saved')
await b.close()
'@ | Set-Content -Encoding utf8 e2e-shots\demo-check.mjs
node e2e-shots\demo-check.mjs
```
Expected: `PASS demo mode only drafts`.

- [ ] **Step 5: Commit**

Add `e2e-shots/` to `C:\Dyze\Manna\app\.gitignore` (new line), then:

```bash
cd /c/Dyze/Manna
git add app/scripts/e2e-katy.mjs app/package.json app/package-lock.json app/.gitignore
git commit -m "KATY capture: end-to-end check"
```
