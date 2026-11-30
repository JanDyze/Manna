# Gallery, Logos and Icons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Places, people, breakdown items and entries can show a picture (Manna icon, brand tile, or own gallery image) from one picker, mostly filled in automatically; about 50 new icons.

**Architecture:** One `picture` text value (`icon:<name>` | `brand:<key>` | `gallery:<uuid>`) on places, people, transactions and breakdown items. A new `manna.gallery` table holds the person's images (files in the existing private bucket). Brand tiles and icons are app code. One `<Picture>` component draws any picture; one `PicturePicker` sheet chooses one.

**Tech Stack:** React 19 + TS + Vite 8 + Vitest (app, `C:\Dyze\Manna\app`), Supabase Postgres (`C:\Dyze\MigraineTracker\supabase`), the icon generator `C:\Dyze\Manna\assets\icons\gen-stickers.mjs` (Node).

Spec: `docs/superpowers/specs/2026-11-30-gallery-icons-design.md`.

## Global Constraints

- Picture values: exactly `icon:<name>` or `brand:<key>` matching `^[a-z0-9-]{1,40}$` after the prefix, or `gallery:<uuid>`; null = none.
- A picked picture always wins over an automatic one. Automatic place pictures come from brand matching on the place name (whole words, case-insensitive); automatic item/entry icons come from the entry-icon rules.
- Categories and goals stay icon names only.
- Gallery images live in the `manna-receipts` bucket in the owner's folder via the existing `uploadPhoto`/`keepPhoto`; receipts are never added to the gallery.
- Deleting a gallery image in use asks first; afterwards uses fall back to automatic picture or initials.
- Brand tiles: brand colour background, short label (1–4 chars) in the contrasting colour; no official artwork. Text contrast ≥ 3:1 at tile sizes.
- Old app versions keep working: `photo_path` columns stay; the new store table loads only once the migration is applied (deploy order: `db push` before app).
- Copy is warm and plain. Files in both repos use CRLF line endings; keep new files CRLF (except files that are LF today).
- Commands: PowerShell with `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')` first; Git Bash has docker/curl/python/perl but no node.
- Local stack running (`supabase_db_MigraineTracker`), Vite dev server on 5181. Test user test@example.com / manna-test-123.

---

### Task 1: Gallery table, picture columns, owner checks (database)

**Files:**
- Create: `C:\Dyze\MigraineTracker\supabase\migrations\20261202000000_manna_gallery.sql`
- Test: `C:\Dyze\MigraineTracker\supabase\tests\manna_gallery.sql`

**Interfaces:**
- Produces: table `manna.gallery(id, user_id, path, label, created_at)`; `picture text` on `manna.places`, `manna.people`, `manna.transactions`; `check_same_owner()` covering gallery ids (row `picture` and `items[].picture`); same-owner triggers on places and people; backfill; delete trigger.

- [ ] **Step 1: Write the failing test** — create `supabase/tests/manna_gallery.sql`:

```sql
-- Gallery and pictures. Run: docker exec -i supabase_db_MigraineTracker psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/manna_gallery.sql
begin;
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  ga uuid; gb uuid; pl uuid; pe uuid; acc uuid; t uuid;
begin
  insert into auth.users (id, email, aud, role) values (a, 'gal-a@example.com', 'authenticated', 'authenticated'), (b, 'gal-b@example.com', 'authenticated', 'authenticated');
  insert into manna.gallery (user_id, path, label) values (a, a || '/x.jpg', 'Store') returning id into ga;
  insert into manna.gallery (user_id, path) values (b, b || '/y.jpg') returning id into gb;

  -- good shapes are accepted
  insert into manna.places (user_id, name, picture) values (a, 'Jollibee', 'brand:jollibee') returning id into pl;
  update manna.places set picture = 'icon:rice' where id = pl;
  update manna.places set picture = 'gallery:' || ga where id = pl;
  insert into manna.people (user_id, name, picture) values (a, 'Mama', 'gallery:' || ga) returning id into pe;

  -- bad shapes are refused
  begin update manna.places set picture = 'http://evil' where id = pl; raise exception 'bad shape accepted';
  exception when check_violation then null; end;
  begin update manna.places set picture = 'icon:Rice!' where id = pl; raise exception 'bad icon name accepted';
  exception when check_violation then null; end;

  -- someone else's gallery image is refused, on a row and inside items
  begin update manna.places set picture = 'gallery:' || gb where id = pl; raise exception 'foreign gallery on place accepted';
  exception when insufficient_privilege then null; end;
  insert into manna.accounts (user_id, name, kind, opening_balance, sort) values (a, 'Wallet', 'cash', 0, 0) returning id into acc;
  begin
    insert into manna.transactions (user_id, kind, amount, account_id, items) values (a, 'expense', 10, acc, jsonb_build_array(jsonb_build_object('name','x','amount',5,'category_id',null,'picture','gallery:' || gb)));
    raise exception 'foreign gallery in items accepted';
  exception when insufficient_privilege then null; end;
  insert into manna.transactions (user_id, kind, amount, account_id, picture, items) values (a, 'expense', 10, acc, 'gallery:' || ga, jsonb_build_array(jsonb_build_object('name','x','amount',5,'category_id',null,'picture','icon:rice'))) returning id into t;

  -- deleting a gallery image clears its uses
  delete from manna.gallery where id = ga;
  assert (select picture from manna.places where id = pl) is null, 'place picture cleared';
  assert (select picture from manna.people where id = pe) is null, 'person picture cleared';
  assert (select picture from manna.transactions where id = t) is null, 'entry picture cleared';
end $$;

-- the gallery is owner-only
set local role authenticated;
do $$ begin
  assert (select count(*) from manna.gallery) = 0, 'anonymous-ish session sees no gallery rows';
end $$;
rollback;

-- backfill: photo_path became a gallery row and picture (run against a scratch copy of the logic)
begin;
do $$
declare u uuid := gen_random_uuid(); p uuid;
begin
  insert into auth.users (id, email, aud, role) values (u, 'gal-c@example.com', 'authenticated', 'authenticated');
  insert into manna.places (user_id, name, photo_path) values (u, 'Sari-sari', u || '/old.jpg') returning id into p;
  perform manna.backfill_gallery();
  assert (select picture from manna.places where id = p) = 'gallery:' || (select id from manna.gallery where user_id = u and path = u || '/old.jpg'), 'backfilled';
  perform manna.backfill_gallery();
  assert (select count(*) from manna.gallery where user_id = u) = 1, 'backfill is idempotent';
end $$;
rollback;
select 'manna_gallery: all checks passed' as result;
```

- [ ] **Step 2: Run it to verify it fails**

Run (Git Bash): `cd /c/Dyze/MigraineTracker && docker exec -i supabase_db_MigraineTracker psql -U postgres -v ON_ERROR_STOP=1 < supabase/tests/manna_gallery.sql`
Expected: FAIL with `relation "manna.gallery" does not exist`.

- [ ] **Step 3: Write the migration** — `supabase/migrations/20261202000000_manna_gallery.sql`:

```sql
-- Manna: a picture on places, people, entries and breakdown items, and each person's own gallery.
-- picture is 'icon:<name>' (a Manna icon), 'brand:<key>' (a starter brand tile drawn by the app) or
-- 'gallery:<id>' (one of the person's own images). Gallery files live in the private manna-receipts bucket,
-- in the owner's folder.

create table manna.gallery (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  path        text not null check (length(path) between 3 and 300),
  label       text check (label is null or length(trim(label)) between 1 and 80),
  created_at  timestamptz not null default now(),
  unique (user_id, path)
);
create index gallery_user_idx on manna.gallery (user_id, created_at desc);

alter table manna.gallery enable row level security;
create policy "Owner reads" on manna.gallery for select to authenticated using ((select auth.uid()) = user_id);
create policy "Owner inserts" on manna.gallery for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Owner updates" on manna.gallery for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Owner deletes" on manna.gallery for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on manna.gallery from anon;
grant select, insert, update, delete on manna.gallery to authenticated;
grant all on manna.gallery to service_role;

-- the picture value: a short, safe shape only
create function manna.valid_picture(p text) returns boolean language sql immutable as $$
  select p is null or p ~ '^(icon|brand):[a-z0-9-]{1,40}$' or p ~ '^gallery:[0-9a-f-]{36}$'
$$;
alter table manna.places add column picture text constraint places_picture_shape check (manna.valid_picture(picture));
alter table manna.people add column picture text constraint people_picture_shape check (manna.valid_picture(picture));
alter table manna.transactions add column picture text constraint transactions_picture_shape check (manna.valid_picture(picture));

comment on column manna.places.picture is 'icon:<name> | brand:<key> | gallery:<uuid>; null = automatic (brand by name) or initials.';
comment on column manna.people.picture is 'icon:<name> | brand:<key> | gallery:<uuid>; null = initials.';
comment on column manna.transactions.picture is 'icon:<name> | brand:<key> | gallery:<uuid>; null = automatic icon.';

-- the same-owner check now covers gallery pictures on places, people and entries, and inside items
create or replace function manna.check_same_owner() returns trigger
language plpgsql set search_path = '' as $$
declare
  ref record;
begin
  for ref in
    select * from (values
      ('accounts', case when tg_table_name in ('transactions', 'recurring') then to_jsonb(new) ->> 'account_id' end),
      ('accounts', case when tg_table_name in ('transactions', 'recurring') then to_jsonb(new) ->> 'to_account_id' end),
      ('categories', case when tg_table_name in ('transactions', 'recurring', 'budgets') then to_jsonb(new) ->> 'category_id' end),
      ('debts', case when tg_table_name = 'transactions' then to_jsonb(new) ->> 'debt_id' end),
      ('recurring', case when tg_table_name = 'transactions' then to_jsonb(new) ->> 'recurring_id' end),
      ('people', case when tg_table_name in ('debts', 'transactions') then to_jsonb(new) ->> 'person_id' end),
      ('places', case when tg_table_name = 'transactions' then to_jsonb(new) ->> 'place_id' end),
      ('goals', case when tg_table_name = 'goal_entries' then to_jsonb(new) ->> 'goal_id' end),
      ('gallery', case when tg_table_name in ('places', 'people', 'transactions') and (to_jsonb(new) ->> 'picture') like 'gallery:%'
                       then substr(to_jsonb(new) ->> 'picture', 9) end)
    ) as r (tbl, id)
    where r.id is not null
    union all
    select 'categories', item ->> 'category_id'
    from jsonb_array_elements(case when tg_table_name = 'transactions' and jsonb_typeof(to_jsonb(new) -> 'items') = 'array'
                                   then to_jsonb(new) -> 'items' else '[]'::jsonb end) as item
    where item ->> 'category_id' is not null
    union all
    select 'gallery', substr(item ->> 'picture', 9)
    from jsonb_array_elements(case when tg_table_name = 'transactions' and jsonb_typeof(to_jsonb(new) -> 'items') = 'array'
                                   then to_jsonb(new) -> 'items' else '[]'::jsonb end) as item
    where (item ->> 'picture') like 'gallery:%'
  loop
    if not exists (
      select 1 from (
        select id, user_id from manna.accounts where ref.tbl = 'accounts'
        union all select id, user_id from manna.categories where ref.tbl = 'categories'
        union all select id, user_id from manna.debts where ref.tbl = 'debts'
        union all select id, user_id from manna.recurring where ref.tbl = 'recurring'
        union all select id, user_id from manna.people where ref.tbl = 'people'
        union all select id, user_id from manna.places where ref.tbl = 'places'
        union all select id, user_id from manna.goals where ref.tbl = 'goals'
        union all select id, user_id from manna.gallery where ref.tbl = 'gallery'
      ) o
      where o.id = ref.id::uuid and o.user_id = new.user_id
    ) then
      raise exception 'manna: % % does not belong to this user', ref.tbl, ref.id using errcode = '42501';
    end if;
  end loop;
  return new;
end;
$$;

create trigger places_same_owner before insert or update on manna.places
  for each row execute function manna.check_same_owner();
create trigger people_same_owner before insert or update on manna.people
  for each row execute function manna.check_same_owner();

-- deleting a gallery image clears it wherever it was the picture (items inside entries: the app clears them)
create function manna.clear_gallery_uses() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v text := 'gallery:' || old.id;
begin
  update manna.places set picture = null where user_id = old.user_id and picture = v;
  update manna.people set picture = null where user_id = old.user_id and picture = v;
  update manna.transactions set picture = null where user_id = old.user_id and picture = v;
  return old;
end;
$$;
create trigger gallery_clear_uses after delete on manna.gallery
  for each row execute function manna.clear_gallery_uses();

-- existing place and person photos become gallery images (safe to run again)
create function manna.backfill_gallery() returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into manna.gallery (user_id, path)
  select user_id, photo_path from manna.places where photo_path is not null
  union
  select user_id, photo_path from manna.people where photo_path is not null
  on conflict (user_id, path) do nothing;
  update manna.places p set picture = 'gallery:' || g.id
    from manna.gallery g where g.user_id = p.user_id and g.path = p.photo_path and p.picture is null;
  update manna.people p set picture = 'gallery:' || g.id
    from manna.gallery g where g.user_id = p.user_id and g.path = p.photo_path and p.picture is null;
end;
$$;
revoke all on function manna.backfill_gallery() from public, anon, authenticated;
select manna.backfill_gallery();
```

- [ ] **Step 4: Apply and test**

PowerShell: `Set-Location C:\Dyze\MigraineTracker; npx supabase migration up` → expect `Applying migration 20261202000000_manna_gallery.sql...`.
Git Bash: the Step 2 command → last line `manna_gallery: all checks passed`. Also re-run `supabase/tests/manna_ai_usage.sql` (must still pass).

- [ ] **Step 5: Commit** (MigraineTracker; trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`): `Manna: gallery, pictures on places, people and entries`.

---

### Task 2: Picture values, brands and gallery helpers (app logic)

**Files:**
- Modify: `app/src/lib/types.ts`, `app/src/lib/store.tsx`, `app/src/lib/testing.ts`, `app/src/lib/mock.ts` (add `gallery: []` to every `Data` literal)
- Create: `app/src/lib/picture.ts`, `app/src/lib/brands.ts`, `app/src/lib/gallery.ts`
- Test: `app/src/lib/picture.test.ts`, `app/src/lib/gallery.test.ts`

**Interfaces:**
- Produces:
  - types: `GalleryImage = { id: string; path: string; label: string | null; created_at?: string }`; `Place.picture?`, `Person.picture?`, `Tx.picture?`, `TxItem.picture?` (all `string | null`); `Tables.gallery`.
  - `picture.ts`: `type Picture = { kind: 'icon'; name: string } | { kind: 'brand'; key: string } | { kind: 'gallery'; id: string }`; `parsePicture(v?: string | null): Picture | null`; `formatPicture(p: Picture): string`; `autoPicture(kind: 'place' | 'item' | 'entry', name: string | null | undefined): string | null` (place → `brand:<key>` via `brandFor`; item/entry → `icon:<name>` via `iconFromNote`).
  - `brands.ts`: `type BrandTile = { key: string; name: string; group: BrandGroup; bg: string; fg: string; label: string; words: string[]; logo?: string }`; `BRAND_GROUPS: BrandGroup[]`; `BRANDS: BrandTile[]`; `brandByKey(key): BrandTile | undefined`; `brandFor(name): BrandTile | undefined` (whole-word, case-insensitive, longest word wins).
  - `gallery.ts`: `addToGallery(store, photo: Photo, label?: string | null): Promise<GalleryImage>`; `renameGallery(store, id, label)`; `galleryUses(data, id): { places: number; people: number; entries: number; items: number }`; `deleteGallery(store, id): Promise<void>` (clears item pictures in transactions that use it, removes the row, removes the file).

- [ ] **Step 1: Types and store.** In `types.ts` add `GalleryImage`, the `picture?: string | null` fields, and `gallery: GalleryImage` in `Tables`. In `store.tsx` add `gallery: []` to `EMPTY` and `gallery: ['created_at', false]` to `ORDER`. In `testing.ts` `baseData()` add `gallery: []`. In `mock.ts` add `gallery: []` to the empty data literal.

- [ ] **Step 2: Write the failing tests.** `picture.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { autoPicture, formatPicture, parsePicture } from './picture'
import { brandFor, BRANDS } from './brands'

describe('picture values', () => {
  it('parses the three shapes and rejects anything else', () => {
    expect(parsePicture('icon:rice')).toEqual({ kind: 'icon', name: 'rice' })
    expect(parsePicture('brand:jollibee')).toEqual({ kind: 'brand', key: 'jollibee' })
    expect(parsePicture('gallery:6f1c2b0e-1d2a-4c3b-9f00-1234567890ab')).toEqual({ kind: 'gallery', id: '6f1c2b0e-1d2a-4c3b-9f00-1234567890ab' })
    for (const bad of [null, undefined, '', 'rice', 'icon:', 'icon:Rice', 'http://x', 'gallery:nope']) expect(parsePicture(bad)).toBeNull()
  })
  it('formats back', () => {
    expect(formatPicture({ kind: 'brand', key: 'shell' })).toBe('brand:shell')
  })
})

describe('brands', () => {
  it('has unique keys, short labels and valid colours', () => {
    const keys = BRANDS.map((b) => b.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const b of BRANDS) {
      expect(b.key).toMatch(/^[a-z0-9-]{1,40}$/)
      if (!b.logo) {
        expect(b.label.length).toBeGreaterThan(0)
        expect(b.label.length).toBeLessThanOrEqual(4)
        expect(b.bg).toMatch(/^#[0-9a-f]{6}$/i)
        expect(b.fg).toMatch(/^#[0-9a-f]{6}$/i)
      }
    }
    expect(BRANDS.length).toBeGreaterThanOrEqual(80)
  })
  it('matches place names by whole words', () => {
    expect(brandFor('Jollibee SM North')?.key).toBe('jollibee')
    expect(brandFor('mcdo')?.key).toBe('mcdonalds')
    expect(brandFor('711 near office')?.key).toBe('seven-eleven')
    expect(brandFor('Seven Eleven')?.key).toBe('seven-eleven')
    expect(brandFor('SM Hypermarket')?.key).toBe('sm-hypermarket')
    expect(brandFor('Shell Magallanes')?.key).toBe('shell')
    expect(brandFor('shellfish stall')).toBeUndefined()
    expect(brandFor('Lola’s sari-sari')).toBeUndefined()
    expect(brandFor('BDO')?.logo).toBeTruthy()
  })
})

describe('autoPicture', () => {
  it('gives places their brand and items an icon', () => {
    expect(autoPicture('place', 'Puregold Cubao')).toBe('brand:puregold')
    expect(autoPicture('place', 'Aling Nena')).toBeNull()
    expect(autoPicture('item', 'Rice 5kg')).toBe('icon:rice')
    expect(autoPicture('item', null)).toBeNull()
  })
})
```

`gallery.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest'
vi.mock('./assistant', async (orig) => ({ ...(await orig<typeof import('./assistant')>()), keepPhoto: vi.fn(async () => 'user-1/2026-11-30-abc.jpg') }))
vi.mock('./photos', async (orig) => ({ ...(await orig<typeof import('./photos')>()), removePhoto: vi.fn(async () => undefined) }))
import { addToGallery, deleteGallery, galleryUses, renameGallery } from './gallery'
import { removePhoto } from './photos'
import { ACC, baseData, fakeStore } from './testing'
import type { Photo } from './photos'

const photo = { blob: new Blob(), url: 'blob:x', base64: 'AAA', type: 'image/jpeg' } as Photo

describe('gallery', () => {
  it('adds, renames and counts uses', async () => {
    const s = fakeStore(baseData())
    const g = await addToGallery(s, photo, 'Store front')
    expect(s.current().gallery).toHaveLength(1)
    expect(g).toMatchObject({ path: 'user-1/2026-11-30-abc.jpg', label: 'Store front' })
    await renameGallery(s, g.id, 'Sari-sari')
    expect(s.current().gallery[0].label).toBe('Sari-sari')
    await s.insert('places', { name: 'Aling Nena', note: null, picture: `gallery:${g.id}` })
    expect(galleryUses(s.current(), g.id)).toEqual({ places: 1, people: 0, entries: 0, items: 0 })
  })
  it('deleting clears item pictures, the row and the file', async () => {
    const s = fakeStore(baseData())
    const g = await addToGallery(s, photo)
    await s.insert('transactions', { kind: 'expense', amount: 10, occurred_on: '2026-11-30', account_id: ACC.wallet, to_account_id: null, category_id: null, debt_id: null, recurring_id: null, note: null, items: [{ name: 'Rice', amount: 5, category_id: null, picture: `gallery:${g.id}` }] })
    await deleteGallery(s, g.id)
    expect(s.current().gallery).toHaveLength(0)
    expect(s.current().transactions[0].items?.[0].picture).toBeNull()
    expect(removePhoto).toHaveBeenCalledWith('user-1/2026-11-30-abc.jpg')
  })
})
```

- [ ] **Step 3: Run tests, verify they fail** (`npm test` → `Cannot find module './picture'`).

- [ ] **Step 4: Write `picture.ts`:**

```ts
// A picture on a place, person, entry or breakdown item: one of Manna's icons, a starter brand tile, or an
// image from the person's own gallery. Stored as one short text value.
import { brandFor } from './brands'
import { iconFromNote } from './entryIcon'

export type Picture = { kind: 'icon'; name: string } | { kind: 'brand'; key: string } | { kind: 'gallery'; id: string }

const NAME = /^[a-z0-9-]{1,40}$/
const UUID = /^[0-9a-f-]{36}$/

export function parsePicture(v?: string | null): Picture | null {
  if (!v) return null
  const i = v.indexOf(':')
  const kind = v.slice(0, i)
  const rest = v.slice(i + 1)
  if (kind === 'icon' && NAME.test(rest)) return { kind, name: rest }
  if (kind === 'brand' && NAME.test(rest)) return { kind, key: rest }
  if (kind === 'gallery' && UUID.test(rest)) return { kind, id: rest }
  return null
}

export function formatPicture(p: Picture): string {
  return p.kind === 'icon' ? `icon:${p.name}` : p.kind === 'brand' ? `brand:${p.key}` : `gallery:${p.id}`
}

/** The picture something gets when none was picked: a place's brand tile, an item's or entry's icon. */
export function autoPicture(kind: 'place' | 'item' | 'entry', name: string | null | undefined): string | null {
  if (!name?.trim()) return null
  if (kind === 'place') {
    const b = brandFor(name)
    return b ? `brand:${b.key}` : null
  }
  const icon = iconFromNote(name)
  return icon ? `icon:${icon}` : null
}
```

- [ ] **Step 5: Write `brands.ts`.** Bank logos come from `banks.ts` (its `BRANDS`/exports — read the file; it exports a list with `key`, `name`, `logo`, `match`). Shape:

```ts
// Starter brand tiles: common Philippine stores and services, each drawn by the app as a tile in the brand's
// colours with a short label (no official artwork), plus the bank and e-wallet logos from banks.ts. Names and
// colours only label the person's own spending; Manna isn't affiliated with these companies (see
// assets/brands/NOTES.md).
import { BANKS } from './banks' // adjust to banks.ts's actual export name

export type BrandGroup = 'Fast food' | 'Coffee & milk tea' | 'Groceries & convenience' | 'Malls & pharmacy' | 'Getting around' | 'Bills & telco' | 'Online & subscriptions' | 'Banks & e-wallets'
export const BRAND_GROUPS: BrandGroup[] = ['Fast food', 'Coffee & milk tea', 'Groceries & convenience', 'Malls & pharmacy', 'Getting around', 'Bills & telco', 'Online & subscriptions', 'Banks & e-wallets']
export type BrandTile = { key: string; name: string; group: BrandGroup; bg: string; fg: string; label: string; words: string[]; logo?: string }

const t = (group: BrandGroup, key: string, name: string, bg: string, fg: string, label: string, words: string[] = []): BrandTile => ({ key, name, group, bg, fg, label, words: [name, ...words] })

const TILES: BrandTile[] = [
  t('Fast food', 'jollibee', 'Jollibee', '#e21b22', '#ffc81f', 'JB', ['jolibee', 'chickenjoy']),
  t('Fast food', 'mcdonalds', "McDonald's", '#da291c', '#ffc72c', 'M', ['mcdonalds', 'mcdo', 'mcdonald']),
  t('Fast food', 'kfc', 'KFC', '#a3080c', '#ffffff', 'KFC'),
  t('Fast food', 'chowking', 'Chowking', '#e31837', '#ffd100', 'CK'),
  t('Fast food', 'mang-inasal', 'Mang Inasal', '#006a3a', '#ffd100', 'MI', ['inasal']),
  t('Fast food', 'greenwich', 'Greenwich', '#00843d', '#ffffff', 'GW'),
  t('Fast food', 'shakeys', "Shakey's", '#d71920', '#ffffff', 'S', ['shakeys', 'shakey']),
  t('Fast food', 'burger-king', 'Burger King', '#d62300', '#f5ebdc', 'BK'),
  t('Fast food', 'maxs', "Max's", '#c8102e', '#ffffff', 'Max', ['maxs']),
  t('Fast food', 'red-ribbon', 'Red Ribbon', '#c8102e', '#ffffff', 'RR'),
  t('Fast food', 'goldilocks', 'Goldilocks', '#e4007c', '#ffffff', 'G'),
  t('Coffee & milk tea', 'starbucks', 'Starbucks', '#00704a', '#ffffff', 'SB', ['sbux']),
  t('Coffee & milk tea', 'bos-coffee', "Bo's Coffee", '#4b2e1e', '#f2e3c6', "Bo's", ['bos coffee']),
  t('Coffee & milk tea', 'tim-hortons', 'Tim Hortons', '#c8102e', '#ffffff', 'TH', ['timmies']),
  t('Coffee & milk tea', 'dunkin', "Dunkin'", '#f5821f', '#5b1a37', 'DD', ['dunkin donuts', 'dunkin']),
  t('Coffee & milk tea', 'coffee-bean', 'Coffee Bean', '#5c2d91', '#ffffff', 'CB', ['coffee bean and tea leaf', 'cbtl']),
  t('Coffee & milk tea', 'gong-cha', 'Gong cha', '#c8102e', '#ffffff', 'GC', ['gongcha']),
  t('Coffee & milk tea', 'chatime', 'Chatime', '#6e2c91', '#ffffff', 'CT'),
  t('Coffee & milk tea', 'tiger-sugar', 'Tiger Sugar', '#1a1a1a', '#f5a623', 'TS'),
  t('Groceries & convenience', 'puregold', 'Puregold', '#00843d', '#ffd100', 'PG'),
  t('Groceries & convenience', 'sm-supermarket', 'SM Supermarket', '#0055a5', '#ffffff', 'SMS'),
  t('Groceries & convenience', 'sm-hypermarket', 'SM Hypermarket', '#0055a5', '#ffd100', 'SMH'),
  t('Groceries & convenience', 'robinsons-supermarket', 'Robinsons Supermarket', '#00a651', '#ffffff', 'RS'),
  t('Groceries & convenience', 'savemore', 'Savemore', '#e31b23', '#ffffff', 'Sv'),
  t('Groceries & convenience', 'landers', 'Landers', '#c8102e', '#ffffff', 'L'),
  t('Groceries & convenience', 's-and-r', 'S&R', '#d2232a', '#ffffff', 'S&R', ['snr', 's and r']),
  t('Groceries & convenience', 'seven-eleven', '7-Eleven', '#008163', '#ffffff', '7', ['711', '7 eleven', 'seven eleven', '7-11', 'seven-eleven']),
  t('Groceries & convenience', 'ministop', 'Ministop', '#0054a6', '#ffe600', 'MS'),
  t('Groceries & convenience', 'familymart', 'FamilyMart', '#00a0e9', '#ffffff', 'FM', ['family mart']),
  t('Groceries & convenience', 'alfamart', 'Alfamart', '#e31e24', '#ffffff', 'A'),
  t('Groceries & convenience', 'dali', 'Dali', '#e30613', '#ffffff', 'D', ['dali everyday']),
  t('Malls & pharmacy', 'sm', 'SM', '#0055a5', '#ffffff', 'SM', ['sm mall', 'sm city', 'sm megamall', 'sm north', 'sm moa', 'mall of asia']),
  t('Malls & pharmacy', 'ayala-malls', 'Ayala Malls', '#00573f', '#ffffff', 'A', ['ayala', 'trinoma', 'glorietta', 'greenbelt', 'up town center']),
  t('Malls & pharmacy', 'robinsons', 'Robinsons', '#e21e26', '#ffffff', 'R', ['robinsons mall', 'robinsons place', 'robinsons galleria']),
  t('Malls & pharmacy', 'mercury-drug', 'Mercury Drug', '#e31b23', '#ffffff', 'MD', ['mercury']),
  t('Malls & pharmacy', 'watsons', 'Watsons', '#00a0af', '#ffffff', 'W'),
  t('Malls & pharmacy', 'rose-pharmacy', 'Rose Pharmacy', '#e4007c', '#ffffff', 'R'),
  t('Malls & pharmacy', 'generika', 'Generika', '#ed1c24', '#ffe600', 'G'),
  t('Malls & pharmacy', 'southstar-drug', 'Southstar Drug', '#0072bc', '#ffffff', 'SS', ['southstar']),
  t('Getting around', 'grab', 'Grab', '#00b14f', '#ffffff', 'G', ['grabcar', 'grab car', 'grabtaxi']),
  t('Getting around', 'angkas', 'Angkas', '#00a5e3', '#ffffff', 'A'),
  t('Getting around', 'joyride', 'JoyRide', '#3d2b83', '#ffffff', 'JR', ['joy ride']),
  t('Getting around', 'beep', 'beep', '#f15a22', '#ffffff', 'b', ['beep card', 'beep load']),
  t('Getting around', 'petron', 'Petron', '#003da5', '#ffffff', 'P'),
  t('Getting around', 'shell', 'Shell', '#fbce07', '#dd1d21', 'S'),
  t('Getting around', 'caltex', 'Caltex', '#0057b8', '#ffffff', 'C'),
  t('Getting around', 'seaoil', 'Seaoil', '#e31b23', '#ffffff', 'SO', ['sea oil']),
  t('Getting around', 'cebu-pacific', 'Cebu Pacific', '#ffd200', '#0e5a9c', '5J', ['cebupac', 'cebu pac']),
  t('Getting around', 'pal', 'Philippine Airlines', '#00205b', '#ffffff', 'PAL', ['pal', 'philippine airlines']),
  t('Getting around', 'airasia', 'AirAsia', '#e60000', '#ffffff', 'AA', ['air asia']),
  t('Bills & telco', 'meralco', 'Meralco', '#f37021', '#ffffff', 'M'),
  t('Bills & telco', 'maynilad', 'Maynilad', '#0072bc', '#ffffff', 'My'),
  t('Bills & telco', 'manila-water', 'Manila Water', '#0083b3', '#ffffff', 'MW'),
  t('Bills & telco', 'pldt', 'PLDT', '#e31b23', '#ffffff', 'PLDT', ['pldt fiber', 'pldt home']),
  t('Bills & telco', 'globe', 'Globe', '#0057b8', '#ffffff', 'G', ['globe at home', 'gomo', 'tm']),
  t('Bills & telco', 'smart', 'Smart', '#00843d', '#ffffff', 'S', ['smart load', 'tnt']),
  t('Bills & telco', 'converge', 'Converge', '#d94a14', '#ffffff', 'C', ['converge ict', 'bida fiber']),
  t('Bills & telco', 'dito', 'DITO', '#e30613', '#ffffff', 'D'),
  t('Bills & telco', 'cignal', 'Cignal', '#e31b23', '#ffffff', 'C'),
  t('Online & subscriptions', 'shopee', 'Shopee', '#ee4d2d', '#ffffff', 'S'),
  t('Online & subscriptions', 'lazada', 'Lazada', '#0f146d', '#ffffff', 'L'),
  t('Online & subscriptions', 'tiktok-shop', 'TikTok Shop', '#000000', '#25f4ee', 'TT', ['tiktok']),
  t('Online & subscriptions', 'foodpanda', 'foodpanda', '#d70f64', '#ffffff', 'fp', ['food panda']),
  t('Online & subscriptions', 'grabfood', 'GrabFood', '#00b14f', '#ffffff', 'GF', ['grab food']),
  t('Online & subscriptions', 'netflix', 'Netflix', '#000000', '#e50914', 'N'),
  t('Online & subscriptions', 'spotify', 'Spotify', '#1db954', '#000000', 'S'),
  t('Online & subscriptions', 'youtube', 'YouTube', '#ff0000', '#ffffff', 'YT', ['youtube premium']),
  t('Online & subscriptions', 'apple', 'Apple', '#1d1d1f', '#ffffff', 'A', ['icloud', 'app store', 'apple music']),
  t('Online & subscriptions', 'google', 'Google', '#ffffff', '#1a73e8', 'G', ['google one', 'google play']),
]
```

Then `BRANDS = [...TILES, ...banks mapped to { key: bank.key (kebab-case), name, group: 'Banks & e-wallets', bg: '#ffffff', fg: '#1e2b45', label: initials (≤ 4), words: [name], logo: bank.logo }]`. Matching: build one whole-word, case-insensitive regex per brand from its `words` (escape regex specials; treat spaces/hyphens as `[\s-]*`); bank entries may also keep their existing `match` regex. `brandFor(name)` returns the brand whose matched word is longest (so "SM Hypermarket" beats "SM"); undefined if none. `brandByKey(key)`. Contrast note: `google` uses a white tile with a border in the UI.

Also create `C:\Dyze\Manna\assets\brands\NOTES.md`: one paragraph saying tiles are drawn by the app from brand names and colours only, to label the person's own spending, that the names are their owners' trademarks and Manna isn't affiliated; bank logos' sources are in `assets/banks/SOURCES.md`.

- [ ] **Step 6: Write `gallery.ts`:**

```ts
// The person's own images, kept once and reused for places, people, entries and breakdown items.
// Files live in the private photo bucket (the same helper as receipts); rows in manna.gallery.
import type { Data, useStore } from './store'
import type { GalleryImage, Tx } from './types'
import { keepPhoto } from './assistant'
import { removePhoto, type Photo } from './photos'

type Store = ReturnType<typeof useStore>

export async function addToGallery(store: Store, photo: Photo, label?: string | null): Promise<GalleryImage> {
  const path = await keepPhoto(store.current().settings.user_id, photo)
  const existing = store.current().gallery.find((g) => g.path === path)
  if (existing) return existing
  return store.insert('gallery', { path, label: label?.trim() ? label.trim().slice(0, 80) : null })
}

export async function renameGallery(store: Store, id: string, label: string) {
  await store.update('gallery', id, { label: label.trim() ? label.trim().slice(0, 80) : null })
}

export function galleryUses(data: Data, id: string) {
  const v = `gallery:${id}`
  return {
    places: data.places.filter((p) => p.picture === v).length,
    people: data.people.filter((p) => p.picture === v).length,
    entries: data.transactions.filter((t) => t.picture === v).length,
    items: data.transactions.filter((t) => (t.items ?? []).some((i) => i.picture === v)).length,
  }
}

/** Remove an image: its uses inside breakdown items are cleared here; places, people and entries by the database (and here, for the in-memory copy). */
export async function deleteGallery(store: Store, id: string) {
  const v = `gallery:${id}`
  const img = store.current().gallery.find((g) => g.id === id)
  for (const t of store.current().transactions) {
    if (!(t.items ?? []).some((i) => i.picture === v)) continue
    await store.update('transactions', t.id, { items: (t.items ?? []).map((i) => (i.picture === v ? { ...i, picture: null } : i)) } as Partial<Tx>)
  }
  await store.remove('gallery', id)
  for (const p of store.current().places) if (p.picture === v) await store.update('places', p.id, { picture: null })
  for (const p of store.current().people) if (p.picture === v) await store.update('people', p.id, { picture: null })
  for (const t of store.current().transactions) if (t.picture === v) await store.update('transactions', t.id, { picture: null } as Partial<Tx>)
  if (img) void removePhoto(img.path)
}
```

Note: in the real database the delete trigger already cleared those columns; the follow-up updates are idempotent (setting null again). To avoid needless writes against the database, skip the three loops when not in demo mode only if `store.current()` already shows null — they will, after a reload; keep them (correctness over a few writes).

- [ ] **Step 7: Tests pass** (`npm test`: new tests + existing 47). `npx tsc -b` clean.

- [ ] **Step 8: Commit** (Manna): `Gallery: picture values, brand tiles and gallery helpers`.

---

### Task 3: About 50 new icons, and items/entries learn them

**Files:**
- Modify: `C:\Dyze\Manna\assets\icons\gen-stickers.mjs` (new `icon(...)` calls; `GROUPS`); generated outputs `app/src/components/icons-more.ts`, `app/src/icons-more.css`, `assets/icons/manna-stickers.html` (run the generator; don't hand-edit outputs)
- Modify: `app/src/lib/entryIcon.ts` (RULES)
- Test: `app/src/lib/entryIcon.test.ts` (new)

**Interfaces:** Produces exactly these **50** new icon names (lowercase, none exist today):
`ricesack, milk, canned, oil, sugar, coffeepack, noodlepack, chips, softdrink, waterjug, ice, condiments, veggies, meat, frozen, eggtray, formula, diaper, petfood, shampoo, soap, toothpaste, tissue, lotion, towel, hanger, detergent, spray, broom, trashbag, bucket, faucet, aircon, lpg, ricecooker, battery, charger, simcard, vitamins, syrup, firstaid, glasses, doctor, notebook, beepcard, tricycle, parking, toll, padala, atm`.

This is a drawing task (design judgement). Requirements:
- Same family as the existing stickers: 24×24 viewBox, rounded 1.8 strokes in `currentColor` (from the shared CSS), gold accent via classes `ic-a` (gold fill, no stroke), `ic-af` (gold fill + outline) or `ic-s` (gold stroke); simple, legible at 20px; no text glyphs.
- Each icon gets one small animation using existing keyframes (`ic-bounce`, `ic-hop`, `ic-sway`, `ic-swing`, `ic-steam`, `ic-beat`, `ic-rock`, `ic-drip`, `ic-float`, `ic-wave`, `ic-blink`, `ic-burst`, `ic-glint`, `ic-spin360`, `ic-flap`, `ic-launch`, `ic-turnkey`, …) like the existing `icon(...)` calls.
- Groups: add a new group `['Groceries & items', [...]]` right after 'Food & drink' with ricesack, milk, canned, oil, sugar, coffeepack, noodlepack, chips, softdrink, waterjug, ice, condiments, veggies, meat, frozen, eggtray, formula, diaper, petfood; put shampoo, soap, toothpaste, tissue, lotion, towel, hanger into 'Shopping & care'; detergent, spray, broom, trashbag, bucket, faucet, aircon, lpg, ricecooker, battery, charger, simcard into 'Home & bills'; vitamins, syrup, firstaid, glasses, doctor into 'Health & family'; beepcard, tricycle, parking, toll into 'Getting around'; padala, atm into 'Money'; notebook into 'Health & family' next to school/book.
- Verify visually: run `node assets/icons/gen-stickers.mjs` (PowerShell with PATH), open `assets/icons/manna-stickers.html` in headless Edge with playwright-core (scratch script outside the repo; `npm i playwright-core@1.49.1` in a scratch folder) and screenshot the new groups at 2× scale; Read the screenshot and fix any icon that is unclear, off-centre, clipped, or inconsistent in weight. Include the final screenshot path in the report.
- entryIcon RULES: add rules (before the general ones they'd otherwise fall into) so these map: `rice\s*\d|sack of rice|bigas` → ricesack (keep plain "rice" → rice), `milk|gatas|bear brand|alaska` → milk, `canned|sardines|corned|spam|tuna` → canned, `cooking oil|\boil\b` → oil, `sugar|asukal` → sugar, `coffee pack|3 ?in ?1|nescafe|great taste|kopiko` → coffeepack (before hotcoffee), `lucky me|instant noodles|pancit canton` → noodlepack, `chips|piattos|nova|chippy|oishi` → chips, `softdrink|soft drink|coke|pepsi|royal|sprite|mountain dew` → softdrink, `water jug|gallon|refill|mineral water|wilkins` → waterjug, `\bice\b|yelo` → ice, `ketchup|soy sauce|toyo|vinegar|suka|condiments` → condiments, `vegetables|gulay|veggies` → veggies, `pork|beef|meat|karne` → meat, `frozen|hotdog pack|tocino|longganisa` → frozen, `eggs? tray|tray of eggs` → eggtray, `formula|bonna|nido|enfagrow` → formula, `diapers?|pampers|eq dry` → diaper, `pet food|dog food|cat food|pedigree|whiskas` → petfood, `shampoo|conditioner` → shampoo, `soap|sabon|safeguard` → soap, `toothpaste|colgate|close ?up` → toothpaste, `tissue|toilet paper` → tissue, `lotion|sunscreen` → lotion, `towel` → towel, `detergent|ariel|tide|surf|downy` → detergent, `cleaning spray|disinfectant|lysol` → spray, `broom|walis|mop` → broom, `trash bag|garbage` → trashbag, `pail|bucket|timba` → bucket, `plumber|faucet|gripo` → faucet, `aircon|air ?con|ac repair` → aircon, `lpg|gasul|solane|petron gasul` → lpg, `rice cooker` → ricecooker, `battery|batteries` → battery, `charger|power ?bank` → charger, `sim card|\bsim\b` → simcard, `notebook|school supplies|ballpen` → notebook, `vitamins|ceelin|enervon` → vitamins, `syrup|cough|biogesic|neozep` → syrup, `first aid|bandage|band-?aid|betadine` → firstaid, `glasses|eyeglasses|optical` → glasses, `check-?up|doctor|consultation|clinic` → doctor (put before existing health rules if they'd catch it), `beep|stored value card` → beepcard, `tricycle|trike` → tricycle (before transport), `parking` → parking, `toll|rfid|easytrip|autosweep` → toll, `padala|remittance|palawan|cebuana|lbc` → padala, `\batm\b|withdraw` → atm (after the fee rule).
- Tests (`entryIcon.test.ts`): at least 15 cases from the list ("Rice 5kg" → ricesack, "Lucky Me" → noodlepack, "Palawan padala" → padala, "Gasul refill" → lpg, "Safeguard soap" → soap, "Pampers" → diaper, "Parking SM" → parking, "Easytrip load" → toll, "Biogesic" → syrup, plus 3 existing ones that must not change: "Jollibee" → chicken, "Starbucks latte" → hotcoffee, "Grab to the office" → whatever it maps to today).
- Note `autoPicture('item', 'Rice 5kg')` in Task 2's test expects `icon:rice`; with this task it becomes `icon:ricesack` — update that one assertion in `picture.test.ts` in this task.

- [ ] Steps: write `entryIcon.test.ts` (fails) → add icons in the generator + groups → run generator → screenshot-check and refine → add RULES → tests pass → `npx tsc -b` → commit (Manna): `Icons: about 50 new ones for groceries, care, home, health and getting around`.

---

### Task 4: `<Picture>` and the picture picker

**Files:**
- Create: `app/src/components/Picture.tsx`, `app/src/components/PicturePicker.tsx`
- Modify: `app/src/index.css` (append styles), `app/src/components/IconPicker.tsx` (export its grid pieces if reuse needs it)

**Interfaces:**
- `Picture({ value, auto, name, size = 40, round = false, fallbackIcon }: { value?: string | null; auto?: string | null; name?: string; size?: number; round?: boolean; fallbackIcon?: string })` — draws `value ?? auto`: icon → `<Glyph>` on a soft tile; brand → tile (`bg`, `fg`, `label`, font scaled to size; bank brands show their logo image); gallery → the image via `usePhotoUrl(path)` (path from `store.data.gallery`), cover-cropped; nothing / unknown → initials of `name` (or `fallbackIcon` glyph if no name). `round` = circle (people), else rounded square. `aria-hidden` (callers label things).
- `PicturePicker({ value, name, kind, onPick, onClose }: { value?: string | null; name?: string; kind: 'place' | 'person' | 'item' | 'entry'; onPick: (v: string | null) => void; onClose: () => void })` — a `Sheet` with tabs Icons · Logos · My gallery · Photo (people open on My gallery; places on Logos; items and entries on Icons). A search box filters the active tab (icons by name and by `ICON_WORDS` aliases if you add a small map, brands by `words`). "Suggested" row at the top of Icons/Logos from `autoPicture(kind === 'person' ? 'item' : kind, name)` and `brandFor(name)`. My gallery: grid of `<Picture value={'gallery:'+id}>` newest first, with an "Add photo" tile. Photo tab: `PickPhoto` (camera/gallery) → `addToGallery(store, photo, name)` → `onPick('gallery:'+id)`. A "No picture" button calls `onPick(null)`. The current value is marked `aria-pressed`. Tapping any choice calls `onPick(v)` and closes.

- [ ] Steps: write the two components (follow existing patterns: `Sheet`, `Glyph`, `IconPicker`'s groups from `ICON_GROUPS`, `useStore`, `usePhotoUrl`) and the CSS (tiles: `.pic`, `.pic.round`, `.pic-brand`, `.pic-icon`, `.pic-img`, picker grid reusing `.icon-grid` sizing; the Google tile gets a 1px `var(--line)` border). `npx tsc -b`, `npx oxlint src/components`, `npm test` (no regressions). Commit (Manna): `Pictures: one component to draw them and one picker to choose them`.

---

### Task 5: Saving with pictures (parties, record, undo)

**Files:**
- Modify: `app/src/lib/parties.ts` (`PartyDraft` gains `picture?: string | null`; `ensureParty`), `app/src/lib/record.ts` (`UndoRecord`, `recordEntry`, `undoRecord`), `app/src/lib/testing.ts` (if helpers needed)
- Test: `app/src/lib/record.test.ts` (add cases)

**Interfaces:**
- `PartyDraft = { id: string | null; name: string; photo: Photo | null; picture?: string | null }`. `ensureParty` returns `{ id, created, photoPath, galleryId }`:
  - a new photo → `addToGallery(store, photo, name)` → picture `gallery:<id>` (also keep writing `photo_path` with the same path for older app versions); `galleryId` = the new gallery row's id when it was created by this call.
  - an explicit `picture` → stored as is.
  - a new place with neither → `picture: autoPicture('place', name)` (may be null).
  - an existing party: set `picture` only if a photo or explicit picture was given (old photo-replacement behaviour: don't delete the previous gallery image).
- `KatyEntry`/form: `recordEntry` writes `picture` on the transaction when `e.picture` is set (add `picture?: string | null` to `KatyEntry` in katy.ts), and keeps item `picture`s.
- `UndoRecord` gains `createdGallery: string[]` (ids); `undoRecord` deletes those gallery rows (via `deleteGallery`) when nothing else uses them (`galleryUses` all zero after the entry is removed).
- Tests: (1) a new place "Puregold Cubao" saved via recordEntry gets `picture: 'brand:puregold'`; (2) a new person with a photo creates one gallery row and `picture: 'gallery:<id>'`, and undo removes the person and the gallery row; (3) an existing place keeps its picture when none is given; (4) an entry with `picture: 'icon:rice'` stores it.

- [ ] Steps: failing tests → implement → `npm test` all green → `npx tsc -b` → commit (Manna): `Pictures: new places get their tile, photos go to the gallery, undo cleans up`.

---

### Task 6: Pictures in the app (fields, sheets, rows, gallery page, demo data, release)

**Files:**
- Modify: `app/src/components/Party.tsx` (`PartyAvatar` → uses `<Picture>`; the round button opens `PicturePicker`; chips show pictures), `app/src/pages/InsightsView.tsx` (rows and PartySheet use `<Picture>`; the sheet's picture opens `PicturePicker` and saves `picture` via `store.update`), `app/src/components/Party.tsx` `ItemsEditor` (a small picture button per item: shows `item.picture ?? autoPicture('item', name)`, opens the picker, stores `picture` in the draft; `ItemDraft` gains `picture`; `cleanItems`/`toDrafts` carry it), `app/src/lib/parties.ts` (ItemDraft helpers), `app/src/pages/AddPage.tsx` (Details step: optional "Picture" row → picker → entry `picture` saved for new and edited entries), `app/src/components/EntrySheet.tsx` (tile shows `<Picture>` when the entry has a picture; Where/For rows and breakdown items show pictures), `app/src/pages/ActivityPage.tsx` and `app/src/pages/TodayPage.tsx` recent list (row tile shows the entry's picture when set, else today's icon), InsightsView "What you buy most" (item picture/auto icon).
- Create: `app/src/pages/GalleryPage.tsx` (route `/gallery` in App.tsx; Settings row "My gallery" with the image count in `SettingsPage.tsx`): grid, Add photo (`PickPhoto` multiple → `addToGallery` each), tap an image → small sheet with the image, a label field (rename on blur/Enter), "Delete" (uses `galleryUses`; if in use, confirm with `useConfirm` stating the counts) .
- Modify: `app/src/lib/mock.ts` (sample places get no stored picture so brand matching shows; one sample person and one place get `picture` from a demo gallery entry — in demo mode `photoUrl` reads the in-memory map, so add one gallery row whose path is registered in that map with a small inline SVG data URL of a store front drawn in code; items get pictures via auto icons), `app/src/lib/version.ts` (0.7.0 release: "Pictures for places, people and items"; notes on the picker, starter logos, My gallery, new icons), `app/package.json` version `0.7.0`, `C:\Dyze\Manna\README.md` (a short "Pictures and My gallery" section; migration name).

- [ ] Steps: implement; `npx tsc -b`; `npx oxlint src` (no new errors); `npm test` all green; commit (Manna): `Manna 0.7.0: pictures for places, people and items`.

---

### Task 7: Browser and layout check

**Files:**
- Create: `app/scripts/check-pictures.mjs` (playwright-core, already a devDependency)

- [ ] Script (demo mode, Edge headless, viewports 390×844 and 360×640, `localStorage manna.seenVersion = '9.9.9'`): open Insights (`/activity?mock&v=insights`) → screenshot; open a place sheet → tap its picture → picker opens → screenshot each tab (Icons, Logos, My gallery, Photo); pick a logo → sheet shows it; open `/add?mock` → amount → Continue → Food → type place "Jollibee" → its tile shows on the field → screenshot; Continue → Break down → add an item "Rice 5kg" → its icon shows → screenshot; open `/gallery?mock` → screenshot. For every screen, measure that the last visible content's bottom is above the bottom nav's top (if `nav.nav` exists) and below the top bar (`.topbar`/`.act-head`) — print measurements; fail if any overlap > 2px. Save screenshots to `app/e2e-shots/pictures/`.
- [ ] Run it; Read the screenshots; fix any overlap or broken picture found (note fixes in the report). Commit (Manna): `Pictures: browser and layout check`.
