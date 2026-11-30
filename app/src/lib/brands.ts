// Starter brand tiles: common Philippine stores and services, each drawn by the app as a tile in the brand's
// colours with a short label (no official artwork), plus the bank and e-wallet logos from banks.ts. Names and
// colours only label the person's own spending; Manna isn't affiliated with these companies (see
// assets/brands/NOTES.md).
import { BRANDS as BANKS } from './banks'

export type BrandGroup = 'Fast food' | 'Coffee & milk tea' | 'Groceries & convenience' | 'Malls & pharmacy' | 'Getting around' | 'Bills & telco' | 'Online & subscriptions' | 'Banks & e-wallets'
export const BRAND_GROUPS: BrandGroup[] = ['Fast food', 'Coffee & milk tea', 'Groceries & convenience', 'Malls & pharmacy', 'Getting around', 'Bills & telco', 'Online & subscriptions', 'Banks & e-wallets']
export type BrandTile = { key: string; name: string; group: BrandGroup; bg: string; fg: string; label: string; words: string[]; logo?: string; /** only counts when the name starts with it */ start?: boolean }

const t = (group: BrandGroup, key: string, name: string, bg: string, fg: string, label: string, words: string[] = []): BrandTile => ({ key, name, group, bg, fg, label, words: [name, ...words] })

const TILES: BrandTile[] = [
  t('Fast food', 'jollibee', 'Jollibee', '#e21b22', '#ffc81f', 'JB', ['jolibee', 'chickenjoy']),
  t('Fast food', 'mcdonalds', "McDonald's", '#da291c', '#ffc72c', 'M', ['mcdonalds', 'mcdo', 'mcdonald']),
  t('Fast food', 'kfc', 'KFC', '#a3080c', '#ffffff', 'KFC'),
  t('Fast food', 'chowking', 'Chowking', '#e31837', '#ffd100', 'CK'),
  t('Fast food', 'mang-inasal', 'Mang Inasal', '#006a3a', '#ffd100', 'MI'),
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
  t('Groceries & convenience', 'familymart', 'FamilyMart', '#0072b2', '#ffffff', 'FM', ['family mart']),
  t('Groceries & convenience', 'alfamart', 'Alfamart', '#e31e24', '#ffffff', 'A'),
  t('Groceries & convenience', 'dali', 'Dali', '#e30613', '#ffffff', 'D', ['dali everyday']),
  t('Malls & pharmacy', 'sm', 'SM', '#0055a5', '#ffffff', 'SM', ['sm mall', 'sm city', 'sm megamall', 'sm north', 'sm moa', 'mall of asia']),
  t('Malls & pharmacy', 'ayala-malls', 'Ayala Malls', '#00573f', '#ffffff', 'A', ['ayala', 'trinoma', 'glorietta', 'greenbelt', 'up town center']),
  t('Malls & pharmacy', 'robinsons', 'Robinsons', '#e21e26', '#ffffff', 'R', ['robinsons mall', 'robinsons place', 'robinsons galleria']),
  t('Malls & pharmacy', 'mercury-drug', 'Mercury Drug', '#e31b23', '#ffffff', 'MD'),
  t('Malls & pharmacy', 'watsons', 'Watsons', '#00a0af', '#ffffff', 'W'),
  t('Malls & pharmacy', 'rose-pharmacy', 'Rose Pharmacy', '#e4007c', '#ffffff', 'R'),
  t('Malls & pharmacy', 'generika', 'Generika', '#ed1c24', '#ffe600', 'G'),
  t('Malls & pharmacy', 'southstar-drug', 'Southstar Drug', '#0072bc', '#ffffff', 'SS', ['southstar']),
  t('Getting around', 'grab', 'Grab', '#00873c', '#ffffff', 'G', ['grabcar', 'grab car', 'grabtaxi']),
  t('Getting around', 'angkas', 'Angkas', '#0077a8', '#ffffff', 'A'),
  t('Getting around', 'joyride', 'JoyRide', '#3d2b83', '#ffffff', 'JR', ['joy ride']),
  t('Getting around', 'beep', 'beep', '#f15a22', '#ffffff', 'b', ['beep card', 'beep load']),
  t('Getting around', 'petron', 'Petron', '#003da5', '#ffffff', 'P'),
  t('Getting around', 'shell', 'Shell', '#fbce07', '#dd1d21', 'S'),
  t('Getting around', 'caltex', 'Caltex', '#0057b8', '#ffffff', 'C'),
  t('Getting around', 'seaoil', 'Seaoil', '#e31b23', '#ffffff', 'SO', ['sea oil']),
  t('Getting around', 'cebu-pacific', 'Cebu Pacific', '#ffd200', '#0e5a9c', '5J', ['cebupac', 'cebu pac']),
  t('Getting around', 'pal', 'Philippine Airlines', '#00205b', '#ffffff', 'PAL', ['philippine airlines']),
  t('Getting around', 'airasia', 'AirAsia', '#e60000', '#ffffff', 'AA', ['air asia']),
  t('Bills & telco', 'meralco', 'Meralco', '#cc5500', '#ffffff', 'M'),
  t('Bills & telco', 'maynilad', 'Maynilad', '#0072bc', '#ffffff', 'My'),
  t('Bills & telco', 'manila-water', 'Manila Water', '#0083b3', '#ffffff', 'MW'),
  t('Bills & telco', 'pldt', 'PLDT', '#e31b23', '#ffffff', 'PLDT', ['pldt fiber', 'pldt home']),
  t('Bills & telco', 'globe', 'Globe', '#0057b8', '#ffffff', 'G', ['globe at home', 'gomo']),
  t('Bills & telco', 'smart', 'Smart', '#00843d', '#ffffff', 'S', ['smart load', 'tnt']),
  t('Bills & telco', 'converge', 'Converge', '#d94a14', '#ffffff', 'C', ['converge ict', 'bida fiber']),
  t('Bills & telco', 'dito', 'DITO', '#e30613', '#ffffff', 'D'),
  t('Bills & telco', 'cignal', 'Cignal', '#e31b23', '#ffffff', 'C'),
  t('Online & subscriptions', 'shopee', 'Shopee', '#ee4d2d', '#ffffff', 'S'),
  t('Online & subscriptions', 'lazada', 'Lazada', '#0f146d', '#ffffff', 'L'),
  t('Online & subscriptions', 'tiktok-shop', 'TikTok Shop', '#000000', '#25f4ee', 'TT', ['tiktok']),
  t('Online & subscriptions', 'foodpanda', 'foodpanda', '#d70f64', '#ffffff', 'fp', ['food panda']),
  t('Online & subscriptions', 'grabfood', 'GrabFood', '#00873c', '#ffffff', 'GF', ['grab food']),
  t('Online & subscriptions', 'netflix', 'Netflix', '#000000', '#e50914', 'N'),
  t('Online & subscriptions', 'spotify', 'Spotify', '#1db954', '#000000', 'S'),
  t('Online & subscriptions', 'youtube', 'YouTube', '#ff0000', '#ffffff', 'YT', ['youtube premium']),
  t('Online & subscriptions', 'apple', 'Apple', '#1d1d1f', '#ffffff', 'A', ['icloud', 'app store', 'apple music']),
  t('Online & subscriptions', 'google', 'Google', '#ffffff', '#1a73e8', 'G', ['google one', 'google play']),
]

// Names so common that they only count at the start of a place ("Aling Maya" is not Maya, "Maya" is).
const START = new Set(['smart', 'globe', 'apple', 'grab', 'beep', 'dali', 'google', 'shell', 'caltex', 'petron', 'landers', 'savemore', 'generika', 'angkas', 'joyride', 'dito'])
// Malls: a store inside one ("Starbucks SM Megamall") is the store, so malls lose to any other brand.
const MALLS = new Set(['sm', 'ayala-malls', 'robinsons'])

const kebab = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40)
const initials = (name: string) => name.split(/[\s-]+/).filter(Boolean).map((w) => w[0]).join('').toUpperCase().slice(0, 4)

export const BRANDS: BrandTile[] = [
  ...TILES.map((b) => (START.has(b.key) ? { ...b, start: true } : b)),
  ...BANKS.map((b): BrandTile => ({ key: kebab(b.key), name: b.name, group: 'Banks & e-wallets', bg: '#ffffff', fg: '#1e2b45', label: initials(b.name), words: [b.name], logo: b.logo, start: true })),
]

export function brandByKey(key: string): BrandTile | undefined {
  return BRANDS.find((b) => b.key === key)
}

// Apostrophes are ignored on both sides; spaces and hyphens in a word match any run of spaces/hyphens.
const plain = (s: string) => s.toLowerCase().replace(/['’`]/g, '')
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const MATCHERS = BRANDS.flatMap((brand) =>
  brand.words.map((w) => {
    const word = plain(w).trim()
    const rx = new RegExp(`(?<![a-z0-9])${word.split(/[\s-]+/).map(escape).join('[\\s-]*')}(?![a-z0-9])`, 'i')
    return { brand, rx, len: word.length }
  }),
)

/**
 * The brand a place is named after, if any ("Jollibee SM North" → Jollibee). Whole words only. Brands that are not
 * malls beat malls; then the longest matched word wins ("SM Hypermarket" beats "SM"); then the earliest in the name.
 */
export function brandFor(name: string): BrandTile | undefined {
  const text = plain(name).trim()
  let best: { brand: BrandTile; mall: boolean; len: number; at: number } | undefined
  for (const m of MATCHERS) {
    const hit = m.rx.exec(text)
    if (!hit || (m.brand.start && hit.index !== 0)) continue
    const c = { brand: m.brand, mall: MALLS.has(m.brand.key), len: m.len, at: hit.index }
    if (!best || c.mall < best.mall || (c.mall === best.mall && (c.len > best.len || (c.len === best.len && c.at < best.at)))) best = c
  }
  return best?.brand
}
