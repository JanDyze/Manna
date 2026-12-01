// A picture on a place, person, entry or breakdown item: one of Manna's icons, a starter brand tile, or an
// image from the person's own gallery. Stored as one short text value.
import { brandFor } from './brands'
import { iconFromNote } from './entryIcon'

export type Picture = { kind: 'icon'; name: string } | { kind: 'brand'; key: string } | { kind: 'gallery'; id: string }

const NAME = /^[a-z0-9-]{1,40}$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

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

/**
 * The picture to draw: `value` if this version can draw it, else `auto` if it can, else none (initials).
 * `canDraw` says whether an icon, brand or gallery image is known (a deleted gallery image isn't).
 */
export function shownPicture(value: string | null | undefined, auto: string | null | undefined, canDraw: (p: Picture) => boolean): Picture | null {
  for (const v of [value, auto]) {
    const p = parsePicture(v)
    if (p && canDraw(p)) return p
  }
  return null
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
