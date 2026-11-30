// Search for the picture picker: which icons and brand tiles match what was typed.
import type { BrandTile } from './brands'

/** a few everyday words for icons whose names don't say what they are */
export const ICON_WORDS: Record<string, string[]> = {
  cart: ['shopping', 'grocery', 'groceries', 'market'],
  user: ['person', 'people', 'me'],
  camera: ['photo', 'picture'],
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export function iconMatches(name: string, q: string): boolean {
  const n = norm(q)
  if (!n) return true
  return norm(name).includes(n) || (ICON_WORDS[name] ?? []).some((w) => norm(w).includes(n))
}

export function brandMatches(b: BrandTile, q: string): boolean {
  const n = norm(q)
  if (!n) return true
  return [b.name, b.label, ...b.words].some((w) => norm(w).includes(n))
}
