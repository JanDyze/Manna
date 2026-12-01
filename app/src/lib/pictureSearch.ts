// Search for the picture picker: which icons and brand tiles match what was typed.
import type { BrandTile } from './brands'

/** a few everyday words for icons whose names don't say what they are */
export const ICON_WORDS: Record<string, string[]> = {
  cart: ['shopping', 'grocery', 'groceries', 'market'],
  user: ['person', 'people', 'me'],
  camera: ['photo', 'picture'],
}

/** readable names for icons whose key runs words together or is a short code (for buttons' labels) */
export const ICON_NAMES: Record<string, string> = {
  hotcoffee: 'Hot coffee', icedcoffee: 'Iced coffee', milktea: 'Milk tea', icecream: 'Ice cream',
  ricesack: 'Rice sack', coffeepack: 'Coffee pack', noodlepack: 'Noodle pack', softdrink: 'Soft drink', waterjug: 'Water jug',
  veggies: 'Vegetables', eggtray: 'Egg tray', formula: 'Baby formula', petfood: 'Pet food',
  motor: 'Motorcycle', fuel: 'Fuel', pin: 'Place', beepcard: 'Beep card', toll: 'Toll',
  bolt: 'Electricity', flame: 'Gas', plug: 'Plug', date: 'Calendar', repeat: 'Repeat', tool: 'Tools', trashbag: 'Trash bag',
  aircon: 'Aircon', lpg: 'LPG tank', ricecooker: 'Rice cooker', simcard: 'SIM card', wifi: 'Wi-Fi', tv: 'TV',
  tag: 'Price tag', gem: 'Jewelry', firstaid: 'First aid', paw: 'Pet', snap: 'Photo',
  wheat: 'Tithe', hands: 'Giving hands', padala: 'Padala', atm: 'ATM', calc: 'Calculator', growth: 'Growth', piggy: 'Piggy bank',
  spark: 'Spark', thumbs: 'Thumbs up', dot: 'Dot',
}

/** A button's label for an icon: its readable name, or the key with spaces. */
export function iconLabel(name: string): string {
  const n = ICON_NAMES[name] ?? name.replace(/[-_]+/g, ' ')
  return n.charAt(0).toUpperCase() + n.slice(1)
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

export function iconMatches(name: string, q: string): boolean {
  const n = norm(q)
  if (!n) return true
  return norm(name).includes(n) || norm(iconLabel(name)).includes(n) || (ICON_WORDS[name] ?? []).some((w) => norm(w).includes(n))
}

export function brandMatches(b: BrandTile, q: string): boolean {
  const n = norm(q)
  if (!n) return true
  return [b.name, b.label, ...b.words].some((w) => norm(w).includes(n))
}
