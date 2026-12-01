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

/**
 * Remove an image. The row goes first; the database then clears it wherever it was the picture (places, people,
 * entries and inside breakdown items) and an older photo_path that pointed at the same file. The in-memory copy
 * is patched to match (in demo mode that is the only copy). Safe to call again.
 */
export async function deleteGallery(store: Store, id: string) {
  const v = `gallery:${id}`
  const img = store.current().gallery.find((g) => g.id === id)
  await store.remove('gallery', id)
  const d = store.current()
  const oldPath = (p: string | null | undefined) => !!img && p === img.path
  for (const table of ['places', 'people'] as const)
    for (const p of d[table])
      if (p.picture === v || oldPath(p.photo_path)) store.local(table, p.id, { ...(p.picture === v && { picture: null }), ...(oldPath(p.photo_path) && { photo_path: null }) })
  for (const t of d.transactions) {
    const inItems = (t.items ?? []).some((i) => i.picture === v)
    if (t.picture !== v && !inItems) continue
    store.local('transactions', t.id, {
      ...(t.picture === v && { picture: null }),
      ...(inItems && { items: (t.items ?? []).map((i) => (i.picture === v ? { ...i, picture: null } : i)) }),
    } as Partial<Tx>)
  }
  if (img) void removePhoto(img.path)
}
