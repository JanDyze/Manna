// KATY's look: a cape colour and up to three accessories that challenge wins unlock, and how they are drawn into her SVG. Pure.
import type { Challenge } from './types'

export type Slot = 'head' | 'face' | 'neck'
/** What is saved in settings.katy_look. Missing keys mean her own look. */
export type KatyLook = { cape?: string; head?: string; face?: string; neck?: string }

export type Cape = { key: string; name: string; colour: string; /** its outline and folds */ edge: string; free?: true; wins?: number }
export type Accessory = { key: string; name: string; /** for "And KATY can wear …" */ phrase: string; slot: Slot; wins: number }

/** Navy is her own; the drawing's cape is #2A457E with #1E2C4D for its outline and folds. */
const NAVY = { colour: '#2A457E', edge: '#1E2C4D' }

export const CAPES: Cape[] = [
  { key: 'navy', name: 'Navy', ...NAVY, free: true },
  { key: 'olive', name: 'Olive', colour: '#6E7B3A', edge: '#454E22', free: true },
  { key: 'clay', name: 'Clay', colour: '#B4623F', edge: '#773D26', free: true },
  { key: 'teal', name: 'Teal', colour: '#2D7C77', edge: '#1A4F4C', wins: 2 },
  { key: 'rose', name: 'Rose', colour: '#C76A7D', edge: '#874254', wins: 4 },
  { key: 'gold', name: 'Gold', colour: '#D99A2B', edge: '#8C6115', wins: 8 },
  { key: 'night', name: 'Night-sky', colour: '#1C2452', edge: '#0E1331', wins: 15 },
]

export const ACCESSORIES: Accessory[] = [
  { key: 'flower', name: 'Sampaguita', phrase: 'a sampaguita flower', slot: 'head', wins: 1 },
  { key: 'salakot', name: 'Salakot', phrase: 'a salakot', slot: 'head', wins: 3 },
  { key: 'glasses', name: 'Round glasses', phrase: 'round glasses', slot: 'face', wins: 6 },
  { key: 'headband', name: 'Woven headband', phrase: 'a woven headband', slot: 'head', wins: 10 },
  { key: 'starpin', name: 'Star pin', phrase: 'a star pin', slot: 'neck', wins: 12 },
  { key: 'crown', name: 'Olive crown', phrase: 'a crown of olive leaves', slot: 'head', wins: 20 },
]

export const SLOTS: { slot: Slot; name: string }[] = [
  { slot: 'head', name: 'Head' },
  { slot: 'face', name: 'Face' },
  { slot: 'neck', name: 'Neck' },
]

const capeOpen = (c: Cape, wins: number) => c.free === true || (c.wins ?? Infinity) <= wins

/** The keys of the capes and accessories `wins` challenge wins have opened, in table order. */
export function unlocked(wins: number): { capes: string[]; accessories: string[] } {
  return {
    capes: CAPES.filter((c) => capeOpen(c, wins)).map((c) => c.key),
    accessories: ACCESSORIES.filter((a) => a.wins <= wins).map((a) => a.key),
  }
}

/** The look as drawn: unknown keys, accessories in the wrong slot and anything still locked are left out. */
export function effectiveLook(look: KatyLook | null | undefined, wins: number): KatyLook {
  const out: KatyLook = {}
  if (!look || typeof look !== 'object' || Array.isArray(look)) return out
  const cape = CAPES.find((c) => c.key === look.cape)
  if (cape && capeOpen(cape, wins)) out.cape = cape.key
  for (const { slot } of SLOTS) {
    const a = ACCESSORIES.find((x) => x.key === look[slot])
    if (a && a.slot === slot && a.wins <= wins) out[slot] = a.key
  }
  return out
}

/** The line for a win card when going from `winsBefore` to `winsAfter` wins opened something new; null if it didn't. */
export function newUnlock(winsBefore: number, winsAfter: number): string | null {
  const reached = (n?: number) => n != null && n > winsBefore && n <= winsAfter
  const a = ACCESSORIES.filter((x) => reached(x.wins)).at(-1)
  const c = CAPES.filter((x) => !x.free && reached(x.wins)).at(-1)
  // at most one thing per win count in the table; if several wins came at once, say the latest
  if (a && (!c || a.wins >= (c.wins ?? 0))) return `And KATY can wear ${a.phrase} now.`
  if (c) return `And KATY has a ${c.name} cape now.`
  return null
}

/** What a won challenge unlocked (the one on the card: this week's, or last week's shown on Monday), for the win card's extra line. */
export function winUnlock(challenges: Challenge[], mine: Challenge | undefined): string | null {
  if (!mine || mine.status !== 'won') return null
  // without a reward number, it was the latest win of its week or before
  const after = mine.reward ?? challenges.filter((c) => c.status === 'won' && c.week_start <= mine.week_start).length
  return newUnlock(after - 1, after)
}

export const lockedLine = (wins: number) => `Win ${wins} ${wins === 1 ? 'challenge' : 'challenges'}`

/** "Olive cape · Salakot", or her own look. */
export function lookLine(look: KatyLook): string {
  const cape = CAPES.find((c) => c.key === (look.cape ?? 'navy'))!
  const worn = SLOTS.map(({ slot }) => ACCESSORIES.find((a) => a.key === look[slot])?.name).filter(Boolean)
  if (cape.key === 'navy' && worn.length === 0) return 'Her own navy cape'
  return [`${cape.name} cape`, ...worn].join(' · ')
}

// ---- drawing ----

const INK = '#3F2C1B'

/** A four-point sparkle centred on 0,0. */
const sparkle = (r: number) => `M0 ${-r} Q${r * 0.18} ${-r * 0.18} ${r} 0 Q${r * 0.18} ${r * 0.18} 0 ${r} Q${-r * 0.18} ${r * 0.18} ${-r} 0 Q${-r * 0.18} ${-r * 0.18} 0 ${-r} Z`

/** The night-sky cape's stars: drawn into both clipped copies of the cape, so each part shows its own. */
const STARS = `<g class="mm-stars">${(
  [
    [72, 146, 3.6], [86, 132, 2.4], [84, 160, 2.8], [100, 152, 2.2],
    [114, 122, 3.2], [132, 136, 2.2], [146, 126, 2.6], [203, 124, 3.4], [219, 116, 2.2], [214, 134, 2.4], [232, 142, 3],
  ] as const
)
  .map(([x, y, r]) => `<path d="${sparkle(r)}" transform="translate(${x} ${y})" fill="#FCE9A8"/>`)
  .join('')}<circle cx="96" cy="140" r="1.2" fill="#FFFFFF"/><circle cx="122" cy="140" r="1.2" fill="#FFFFFF"/><circle cx="226" cy="124" r="1.2" fill="#FFFFFF"/><circle cx="158" cy="130" r="1" fill="#FFFFFF"/></g>`

/** Points along a quadratic curve, with the direction of travel in degrees. */
function along(p0: [number, number], c: [number, number], p2: [number, number], t: number): { x: number; y: number; deg: number } {
  const u = 1 - t
  const x = u * u * p0[0] + 2 * u * t * c[0] + t * t * p2[0]
  const y = u * u * p0[1] + 2 * u * t * c[1] + t * t * p2[1]
  const dx = 2 * u * (c[0] - p0[0]) + 2 * t * (p2[0] - c[0])
  const dy = 2 * u * (c[1] - p0[1]) + 2 * t * (p2[1] - c[1])
  return { x: +x.toFixed(1), y: +y.toFixed(1), deg: +((Math.atan2(dy, dx) * 180) / Math.PI).toFixed(1) }
}

const f = (n: number) => +n.toFixed(1)

function flower(): string {
  const petals = (r: number) =>
    [0, 72, 144, 216, 288].map((d) => `<ellipse cx="0" cy="${-r}" rx="${f(r * 0.62)}" ry="${r}" transform="rotate(${d})" fill="#FFFFFF" stroke="${INK}" stroke-width="2"/>`).join('')
  return (
    `<path d="M-3 3 Q-16 6 -21 -3 Q-10 -8 -3 3 Z" fill="#7C9A3E" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>` +
    `<path d="M-6 1 Q-13 0 -18 -2" fill="none" stroke="#5B7A2A" stroke-width="1.4" stroke-linecap="round"/>` +
    `<g transform="translate(11 4) rotate(20)">${petals(3.6)}<circle r="1.9" fill="#FAC151"/></g>` +
    `<g>${petals(5.2)}<circle r="2.6" fill="#FAC151" stroke="${INK}" stroke-width="1.4"/></g>`
  )
}

function salakot(): string {
  // a wide, shallow woven cone with a small knob on top
  const ribs = [-30, -15, 0, 15, 30].map((x) => `M0 -27 L${x} ${f(7 - Math.abs(x) * 0.12)}`).join(' ')
  return (
    `<path d="M-50 6 C-32 -4 -16 -24 0 -28 C16 -24 32 -4 50 6 Q0 18 -50 6 Z" fill="#D9A85B" stroke="${INK}" stroke-width="3.6" stroke-linejoin="round"/>` +
    `<path d="${ribs}" fill="none" stroke="#A8742F" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M-34 -4 Q0 6 34 -4 M-20 -16 Q0 -10 20 -16" fill="none" stroke="#A8742F" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="M-50 6 Q0 18 50 6" fill="none" stroke="${INK}" stroke-width="3.6" stroke-linecap="round"/>` +
    `<path d="M0 -29 L0 -36" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>` +
    `<circle cx="0" cy="-30" r="4" fill="#8A5A2B" stroke="${INK}" stroke-width="2.4"/>`
  )
}

function glasses(): string {
  // round frames on her eyes (153.6,88.4 and 192.4,82.4), the bridge and the arms
  return (
    `<circle cx="153.6" cy="88.4" r="15" fill="#FFFFFF" fill-opacity=".22" stroke="${INK}" stroke-width="3.2"/>` +
    `<circle cx="192.4" cy="82.4" r="15" fill="#FFFFFF" fill-opacity=".22" stroke="${INK}" stroke-width="3.2"/>` +
    `<path d="M168.4 85.6 Q173 80.6 177.6 82.0 M138.7 87.2 L127 84.4 M207.3 79.8 L218.5 75.6" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>` +
    `<path d="M144 81 Q147 77 151.5 76.5 M183 75 Q186 71 190.5 70.5" fill="none" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" opacity=".8"/>`
  )
}

function headband(): string {
  // a woven band across her forehead, between the top of her head and her brows, tied at the side
  const top: [[number, number], [number, number], [number, number]] = [[117, 61], [166, 40], [217, 55]]
  const mid: [[number, number], [number, number], [number, number]] = [[118.5, 65.5], [166, 45], [218.5, 59.5]]
  const diamonds = [0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82]
    .map((t) => {
      const p = along(...mid, t)
      return `<path d="M-3.4 0 L0 -2.6 L3.4 0 L0 2.6 Z" transform="translate(${p.x} ${p.y}) rotate(${p.deg})" fill="#FAC151"/>`
    })
    .join('')
  return (
    `<path d="M${top[0].join(' ')} Q${top[1].join(' ')} ${top[2].join(' ')} L220 64 Q166 50 120 70 Z" fill="#C8553D" stroke="${INK}" stroke-width="3" stroke-linejoin="round"/>` +
    diamonds +
    `<path d="M213 61 Q221 69 215 78 M217 61 Q228 66 227 75" fill="none" stroke="${INK}" stroke-width="5.4" stroke-linecap="round"/>` +
    `<path d="M213 61 Q221 69 215 78 M217 61 Q228 66 227 75" fill="none" stroke="#C8553D" stroke-width="2.6" stroke-linecap="round"/>` +
    `<circle cx="215" cy="60" r="4.2" fill="#C8553D" stroke="${INK}" stroke-width="2.4"/>`
  )
}

function crown(): string {
  // olive leaves along a branch over the top of her head, meeting at the front
  const p0: [number, number] = [124, 57]
  const c: [number, number] = [167, 26]
  const p2: [number, number] = [214, 50]
  const leaf = 'M0 0 Q7 -5.4 16 0 Q7 5.4 0 0 Z'
  const leaves = [0.04, 0.13, 0.22, 0.31, 0.4, 0.6, 0.69, 0.78, 0.87, 0.96]
    .flatMap((t, i) => {
      const p = along(p0, c, p2, t)
      // the left branch leans towards the middle, the right one too
      const toward = t < 0.5 ? p.deg : p.deg + 180
      return [-38, 38].map(
        (off, j) =>
          `<path d="${leaf}" transform="translate(${p.x} ${p.y}) rotate(${f(toward + off)})" fill="${(i + j) % 2 ? '#8A9B48' : '#6F7F36'}" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>`,
      )
    })
    .join('')
  const front = along(p0, c, p2, 0.5)
  return (
    `<path d="M${p0.join(' ')} Q${c.join(' ')} ${p2.join(' ')}" fill="none" stroke="#5A4630" stroke-width="2.6" stroke-linecap="round"/>` +
    leaves +
    `<circle cx="${front.x - 4}" cy="${front.y + 1}" r="3" fill="#4D3D5E" stroke="${INK}" stroke-width="1.6"/>` +
    `<circle cx="${front.x + 4}" cy="${front.y + 2}" r="3" fill="#5C4A6E" stroke="${INK}" stroke-width="1.6"/>`
  )
}

/** The logo's morning star, pinned on her clasp. */
function starpin(): string {
  const star = 'M81.71 19.29 Q85.48 40.91 104.31 51.73 Q75.50 51.04 67.56 69.29 Q58.45 60.25 41.06 57.15 Q75.32 50.88 81.71 19.29 Z'
  return `<g transform="translate(175.8 128.4) scale(.58) translate(-73.5 -48)"><path d="${star}" fill="#FFF3C4" stroke="${INK}" stroke-width="4.4" stroke-linejoin="round"/></g>`
}

/** Each accessory's markup in the drawing's own units, and a box around it for a small preview. */
export const WEAR: Record<string, { svg: () => string; at?: string; box: string }> = {
  flower: { svg: flower, at: 'translate(195 47) rotate(14) scale(1.3)', box: '162 24 54 44' },
  salakot: { svg: salakot, at: 'translate(170 40) rotate(-7)', box: '116 -4 108 66' },
  glasses: { svg: glasses, box: '122 62 102 46' },
  headband: { svg: headband, box: '112 32 120 48' },
  starpin: { svg: starpin, box: '150 104 52 46' },
  crown: { svg: crown, box: '112 20 114 52' },
}

/** One accessory, as it sits on her. */
export function wearMarkup(key: string): string {
  const w = Object.hasOwn(WEAR, key) ? WEAR[key] : undefined
  if (!w) return ''
  return w.at ? `<g transform="${w.at}">${w.svg()}</g>` : w.svg()
}

const CLASP = /<circle cx="175\.8" cy="127\.1" r="13\.5"[^>]*\/>/
const CAPE_PATH = new RegExp(`<path [^>]*fill="${NAVY.colour}"[^>]*/>`, 'g')

/**
 * Draws a look into the mascot's raw SVG: the cape's colours swapped, the night sky's stars, and the accessories
 * added inside her last `.mm-upper` group, after the clasp, so they move with her in every action.
 * It draws what it is given; `effectiveLook` decides what she may wear.
 */
export function dressSvg(raw: string, look: KatyLook): string {
  let out = raw
  const cape = CAPES.find((c) => c.key === look.cape)
  if (cape?.key === 'night') out = out.replace(CAPE_PATH, (m) => m + STARS)
  if (cape && cape.key !== 'navy') out = out.replaceAll(NAVY.colour, cape.colour).replaceAll(NAVY.edge, cape.edge)
  const wear = (['neck', 'face', 'head'] as const)
    .map((slot) => look[slot])
    .filter((k): k is string => !!k && Object.hasOwn(WEAR, k))
    .map((k) => `\n        <g class="mm-wear mm-wear-${k}">${wearMarkup(k)}</g><!--/wear-->`)
    .join('')
  if (wear) out = out.replace(CLASP, (m) => m + wear)
  return out
}
