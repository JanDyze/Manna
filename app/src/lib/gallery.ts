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
  const clean = label?.trim() ? label.trim().slice(0, 80) : null
  if (existing) return existing.label || !clean ? existing : store.update('gallery', existing.id, { label: clean })
  return store.insert('gallery', { path, label: clean })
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

/** "1 place, 2 people and 3 entries": what still shows an image (see galleryUses), or '' when nothing does. */
export function usesLine(u: ReturnType<typeof galleryUses>): string {
  const n = (k: number, one: string, many: string) => (k ? `${k} ${k === 1 ? one : many}` : '')
  const parts = [n(u.places, 'place', 'places'), n(u.people, 'person', 'people'), n(u.entries, 'entry', 'entries'), n(u.items, 'entry’s breakdown', 'entries’ breakdowns')].filter(Boolean)
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : (parts[0] ?? '')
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
