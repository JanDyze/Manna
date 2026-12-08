// Who and where: the people and places money goes to or comes from, how often, and how much.
import type { useStore } from './store'
import type { Person, Place, Tx, TxItem } from './types'
import { addToGallery, deleteGallery } from './gallery'
import { autoPicture } from './picture'
import { removePhoto, type Photo } from './photos'
import { parseAmount } from './money'
import { iousOf } from './split'
import type { Debt } from './types'

export type PartyKind = 'place' | 'person'

/** A person or place as it's being typed in the form: an existing one (id), or a new name to add on save. */
export type PartyDraft = { id: string | null; name: string; photo: Photo | null; picture?: string | null }

export const emptyParty: PartyDraft = { id: null, name: '', photo: null }

export const partyTable = (k: PartyKind) => (k === 'place' ? 'places' : 'people') as 'places' | 'people'
export const partyKey = (k: PartyKind) => (k === 'place' ? 'place_id' : 'person_id') as 'place_id' | 'person_id'

/** Everyone an entry names: its person first, then the people it was with or for, each once. */
export function entryPeople(t: Pick<Tx, 'person_id' | 'with_people'>): string[] {
  return [...new Set([t.person_id, ...(t.with_people ?? [])].filter((x): x is string => !!x))]
}

/** Who or where an entry names, for a kind: its place, or its people. */
export const partyIds = (t: Tx, k: PartyKind): string[] => (k === 'place' ? (t.place_id ? [t.place_id] : []) : entryPeople(t))

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

/** The list for a kind, as stored. */
export function partyList(data: ReturnType<typeof useStore>['data'], k: PartyKind): (Person | Place)[] {
  return k === 'place' ? data.places : data.people
}

/** An existing person or place with this exact name (case and spaces don't matter). */
export function findByName(list: (Person | Place)[], name: string) {
  return name.trim() ? list.find((p) => same(p.name, name)) : undefined
}

/**
 * What a picture picked in the form becomes when the name is retyped. A picked logo belonged to the old name, so a
 * new name drops it and gets its own tile; icons and photos stay, unless the new name is a different existing
 * person or place, which keeps its own picture. undefined = no picture picked here.
 */
export function keepOnRename(p: string | null | undefined, list: (Person | Place)[], pickedId: string | undefined, name: string): string | null | undefined {
  const other = findByName(list, name)
  if (other && other.id !== pickedId) return undefined
  return p?.startsWith('brand:') ? undefined : p
}

/**
 * Turn a draft into a person or place: the existing one, or a new one added now. A new photo goes into the gallery
 * and becomes its picture (the path is also kept in photo_path for older app versions); an explicit picture is
 * stored as is; a new place with neither gets its brand tile if it has one. Says whether it was created, the photo
 * path and the gallery row this call added, so a save can be undone. Empty -> null.
 */
export async function ensureParty(
  store: ReturnType<typeof useStore>,
  k: PartyKind,
  d: PartyDraft,
): Promise<{ id: string | null; created: boolean; photoPath: string | null; galleryId: string | null }> {
  const name = d.name.trim()
  if (!name) return { id: null, created: false, photoPath: null, galleryId: null }
  const table = partyTable(k)
  const list = partyList(store.current(), k)
  const existing = (d.id ? list.find((p) => p.id === d.id && same(p.name, name)) : undefined) ?? findByName(list, name)
  let photoPath: string | null = null
  let galleryId: string | null = null
  let picture: string | null = d.picture ?? null
  if (d.photo) {
    const before = new Set(store.current().gallery.map((g) => g.id))
    const g = await addToGallery(store, d.photo, name)
    photoPath = g.path
    if (!before.has(g.id)) galleryId = g.id
    picture = `gallery:${g.id}`
  }
  try {
    if (existing) {
      if (picture || photoPath) await store.update(table, existing.id, { ...(photoPath && { photo_path: photoPath }), ...(picture && { picture }) })
      // "No picture" chosen for one that had a picture
      // (an older photo_path would otherwise come back as the picture)
      else if (d.picture === null && (existing.picture || existing.photo_path)) await store.update(table, existing.id, { picture: null, photo_path: null })
      if (photoPath && existing.photo_path && existing.photo_path !== photoPath && !store.current().gallery.some((g) => g.path === existing.photo_path)) void removePhoto(existing.photo_path)
      return { id: existing.id, created: false, photoPath: null, galleryId }
    }
    if (!picture && k === 'place') picture = autoPicture('place', name)
    const row = await store.insert(table, { name: name.slice(0, k === 'place' ? 80 : 60), note: null, ...(photoPath && { photo_path: photoPath }), ...(picture && { picture }) })
    return { id: row.id, created: true, photoPath, galleryId }
  } catch (err) {
    // a gallery row this call added would be left with nothing pointing at it
    if (galleryId) await deleteGallery(store, galleryId).catch(() => {})
    throw err
  }
}

/** Turn a draft into an id (see ensureParty). */
export async function resolveParty(store: ReturnType<typeof useStore>, k: PartyKind, d: PartyDraft): Promise<string | null> {
  return (await ensureParty(store, k, d)).id
}

/** What counts toward "where the money goes": spending and giving. Income counts toward "where it comes from". */
export const isOut = (t: Tx) => (t.kind === 'expense' || t.kind === 'giving') && !t.is_adjustment
export const isIn = (t: Tx) => t.kind === 'income' && !t.is_adjustment
/** Spending only: what "where you spend the most" ranks. Balance fixes aren't spending. */
export const isSpend = (t: Tx) => t.kind === 'expense' && !t.is_adjustment

export type PartyStat = { id: string; total: number; count: number; last: string }

/**
 * What an entry counts for one person or place: an even division among its people, except that an entry with IOUs
 * gives each IOU's person their share (the principal), and nobody else anything.
 */
export function shareOf(t: Tx, k: PartyKind, id: string, debts: Debt[] = []): number {
  if (k === 'person') {
    const owed = iousOf(t.id, debts).filter((d) => d.direction === 'owed_to_me')
    if (owed.length) return owed.filter((d) => d.person_id === id).reduce((s, d) => s + d.principal, 0)
  }
  return t.amount / partyIds(t, k).length
}

/** For each person or place: how much, how many times, and when last. An entry with several people is divided evenly. */
export function partyStats(txs: Tx[], k: PartyKind, test: (t: Tx) => boolean = isOut, debts: Debt[] = []): PartyStat[] {
  const by = new Map<string, PartyStat>()
  for (const t of txs) {
    if (!test(t)) continue
    let ids = partyIds(t, k)
    if (k === 'person') {
      const owed = iousOf(t.id, debts).filter((d) => d.direction === 'owed_to_me')
      if (owed.length) ids = [...new Set(owed.map((d) => d.person_id))]
    }
    for (const id of ids) {
      const s = by.get(id) ?? { id, total: 0, count: 0, last: t.occurred_on }
      s.total = Math.round((s.total + shareOf(t, k, id, debts)) * 100) / 100
      s.count++
      if (t.occurred_on > s.last) s.last = t.occurred_on
      by.set(id, s)
    }
  }
  return [...by.values()].sort((a, b) => b.total - a.total || b.count - a.count)
}

/** People and places in the order they're most used (any kind of entry), then by name: for suggestions. */
export function byUse(list: (Person | Place)[], txs: Tx[], k: PartyKind) {
  const n = new Map<string, number>()
  for (const t of txs) for (const id of partyIds(t, k)) n.set(id, (n.get(id) ?? 0) + 1)
  return [...list].sort((a, b) => (n.get(b.id) ?? 0) - (n.get(a.id) ?? 0) || a.name.localeCompare(b.name))
}

/** The items bought most, by name, from broken-down entries. `picture` is the latest one picked for that name. */
export function topItems(txs: Tx[]) {
  const by = new Map<string, { name: string; total: number; count: number; picture: string | null; on: string }>()
  for (const t of txs) {
    if (!isOut(t)) continue
    for (const i of t.items ?? []) {
      const k = i.name.trim().toLowerCase()
      if (!k) continue
      const s = by.get(k) ?? { name: i.name.trim(), total: 0, count: 0, picture: null, on: '' }
      if (i.picture && t.occurred_on >= s.on) {
        s.picture = i.picture
        s.on = t.occurred_on
      }
      s.total = Math.round((s.total + (i.amount ?? 0)) * 100) / 100
      s.count++
      by.set(k, s)
    }
  }
  return [...by.values()].map(({ name, total, count, picture }) => ({ name, total, count, picture })).sort((a, b) => b.total - a.total)
}

/** A breakdown line as it's typed. */
export type ItemDraft = { key: string; name: string; amount: string; qty: string; category_id: string | null; picture?: string | null }

export const newItem = (category_id: string | null): ItemDraft => ({ key: crypto.randomUUID(), name: '', amount: '', qty: '', category_id })

export const toDrafts = (items: TxItem[] | null | undefined): ItemDraft[] =>
  (items ?? []).map((i) => ({
    key: crypto.randomUUID(),
    name: i.name,
    amount: i.amount == null ? '' : String(i.amount),
    qty: i.qty ? String(i.qty) : '',
    category_id: i.category_id,
    ...(i.picture && { picture: i.picture }),
  }))

/** A quantity as typed: a whole number from 1 to 999, else none. */
export function parseQty(s: string): number | null {
  const n = Number(s.trim())
  return s.trim() && Number.isInteger(n) && n >= 1 && n <= 999 ? n : null
}

/**
 * The lines worth keeping: ones with a name or an amount. A line with an amount but no name is just "Item"; a line
 * with a name but no amount is kept without a price. A picked picture rides along.
 */
export function cleanItems(drafts: ItemDraft[]): TxItem[] {
  const out: TxItem[] = []
  for (const d of drafts) {
    const name = d.name.trim().slice(0, 80)
    const price = parseAmount(d.amount)
    const amount = price && price > 0 ? price : null
    if (!name && amount == null) continue
    const qty = parseQty(d.qty)
    out.push({ name: name || 'Item', amount, ...(qty && { qty }), category_id: d.category_id, ...(d.picture && { picture: d.picture }) })
  }
  return out
}

/** What the priced items add up to (items without a price add nothing). */
export const itemsSum = (items: TxItem[]) => Math.round(items.reduce((s, i) => s + (i.amount ?? 0), 0) * 100) / 100

/** An item as shown: its name, and its quantity when more than one. */
export const itemLabel = (i: TxItem) => (i.qty && i.qty > 1 ? `${i.name} ×${i.qty}` : i.name)
