import type { ReactNode } from 'react'
import { CAMP_ITEMS, PALMS } from '../lib/challenges'

// What each challenge won adds to the camp. Each item is drawn with its feet at (0 0), a few units tall,
// and placed on the sand between the tents and the manna: clear of KATY (left-middle) and the jar (right).
type Look = { night: boolean; wood: string; cloth: string; fur: string }

const Lamp = ({ night }: Look) => (
  <g>
    <ellipse cx="0" cy="0" rx="4" ry=".8" fill="#000" opacity=".15" />
    <path d="M-3.4 0 Q-3.6 -3 -1 -3.6 L2.6 -3.6 Q5 -3 3.4 0 Z" fill={night ? '#6e5a45' : '#a6784f'} />
    <path d="M2.4 -3.2 L5 -4" stroke={night ? '#6e5a45' : '#a6784f'} strokeWidth="1" strokeLinecap="round" />
    <ellipse cx="5.3" cy="-4.4" rx="1" ry="1.5" fill="#f6b84f" className={night ? 'sc-tent-glow' : undefined} opacity={night ? 1 : 0.6} />
  </g>
)

const Jar = ({ night }: Look) => (
  <g>
    <ellipse cx="0" cy="0" rx="4.5" ry=".9" fill="#000" opacity=".15" />
    <path d="M-2 -9 Q-5.5 -7 -4.6 -3 Q-4 0 -1.6 0 H1.6 Q4 0 4.6 -3 Q5.5 -7 2 -9 Z" fill={night ? '#7a5e4a' : '#b9784e'} />
    <rect x="-2.4" y="-10.4" width="4.8" height="1.8" rx=".8" fill={night ? '#5f4838' : '#9a6240'} />
    <path d="M-4.4 -5 H4.4" stroke={night ? '#5f4838' : '#8a5636'} strokeWidth=".6" opacity=".7" />
  </g>
)

// by night the goat would be as dark as the tents it is coloured after, and vanish on the sand: a shade lighter
const Goat = ({ night, fur: tent }: Look) => {
  const fur = night ? '#4d4a5c' : tent
  return (
    <g fill={fur}>
      <ellipse cx="0" cy="0" rx="6" ry=".9" fill="#000" opacity=".15" />
      <path d="M-5 -4 Q-5 -7.4 -1 -7.4 L3 -7.4 Q5 -7.4 5.4 -6 L7.6 -8 L7.4 -5.4 Q6.4 -3.8 5 -4 L5 0 H3.8 L3.8 -3 H-3 L-3 0 H-4.2 L-4.2 -3.4 Z" />
      <path d="M6.8 -7.8 L6.2 -10.4 M7.8 -7.6 L8.4 -10" stroke={fur} strokeWidth=".7" strokeLinecap="round" fill="none" />
      <path d="M-5 -6 Q-7 -6.4 -7.2 -4.6" stroke={fur} strokeWidth=".9" strokeLinecap="round" fill="none" />
      <circle cx="6.5" cy="-6.6" r=".4" fill={night ? '#e8dcc0' : '#f6ead0'} />
    </g>
  )
}

const Omer = ({ night }: Look) => (
  <g>
    <ellipse cx="0" cy="0" rx="5" ry=".9" fill="#000" opacity=".15" />
    <path d="M-4.6 -5 L-3.4 0 H3.4 L4.6 -5 Z" fill={night ? '#6b5a44' : '#b8905a'} />
    <path d="M-4 -2.6 H4 M-4.3 -3.8 H4.3" stroke={night ? '#4f4234' : '#946d3f'} strokeWidth=".5" />
    <path d="M-4.4 -5 Q-3 -7.6 0 -7.4 Q3 -7.6 4.4 -5 Z" fill={night ? '#e3dccb' : '#fffdf5'} />
  </g>
)

const Fire = ({ night }: Look) => (
  <g>
    <ellipse cx="0" cy="0" rx="5.5" ry="1" fill="#000" opacity=".15" />
    {night && <ellipse cx="0" cy="-3" rx="9" ry="6" fill="#ffb357" opacity=".18" className="sc-tent-glow" />}
    <g fill={night ? '#5b6076' : '#8b8479'}>
      <ellipse cx="-4.4" cy="-.7" rx="1.6" ry="1.1" />
      <ellipse cx="0" cy="-.4" rx="1.7" ry="1.1" />
      <ellipse cx="4.4" cy="-.7" rx="1.6" ry="1.1" />
    </g>
    <path d="M-3.4 -.6 L3.4 -2 M3.4 -.6 L-3.4 -2" stroke="#5a3a26" strokeWidth="1.1" strokeLinecap="round" />
    <g className={night ? 'sc-tent-glow' : undefined}>
      <path d="M0 -1.6 C -3 -2 -3.4 -5 -1.6 -7 C -1.4 -5 -.4 -5 0 -9 C 1.4 -6 3.4 -5 2.6 -3 C 2.2 -2 1.4 -1.6 0 -1.6 Z" fill="#e8702f" />
      <path d="M0 -1.8 C -1.4 -2 -1.6 -3.6 -.6 -4.8 C -.4 -3.8 .6 -3.8 .8 -2.8 C 1 -2.2 .6 -1.8 0 -1.8 Z" fill="#f8d36b" />
    </g>
    {/* a thin smoke by day */}
    {!night && <path d="M0 -9.6 Q-2 -12 0 -14 Q2 -16 0 -18" fill="none" stroke="#fff" strokeWidth="1" strokeLinecap="round" opacity=".35" />}
  </g>
)

const Banner = ({ night, wood, cloth }: Look) => (
  <g>
    <path d="M0 0 V-17" stroke={wood} strokeWidth="1" strokeLinecap="round" />
    <path d="M.5 -16.5 H8 L6 -14 L8 -11.4 H.5 Z" fill={night ? '#7a4a58' : '#c0564a'} />
    <path d="M.5 -14.6 H5.4" stroke={cloth} strokeWidth=".7" opacity=".8" />
  </g>
)

const Sheep = ({ night }: Look) => {
  const fleece = night ? '#cfc9bd' : '#f6f0e2'
  const face = night ? '#3a3a48' : '#4b4033'
  const one = (
    <g>
      <ellipse cx="0" cy="0" rx="4.4" ry=".8" fill="#000" opacity=".15" />
      <path d="M-1.4 -1 V0 M1.8 -1 V0" stroke={face} strokeWidth=".8" />
      <ellipse cx="0" cy="-3" rx="3.6" ry="2.4" fill={fleece} />
      <circle cx="-2.2" cy="-4.2" r="1.4" fill={fleece} />
      <circle cx="2" cy="-4.4" r="1.3" fill={fleece} />
      <ellipse cx="4" cy="-3.4" rx="1.3" ry="1.1" fill={face} />
    </g>
  )
  return (
    <g>
      <g transform="translate(-4 .6) scale(.85)">{one}</g>
      <g transform="translate(4.2 -.4) scale(-1 1)">{one}</g>
    </g>
  )
}

const Tambourine = ({ night }: Look) => (
  <g>
    <ellipse cx="0" cy=".2" rx="4.6" ry=".8" fill="#000" opacity=".15" />
    <g transform="rotate(-18 0 -4)">
      <circle cx="0" cy="-4.4" r="4" fill={night ? '#9b7d4e' : '#e6b84f'} />
      <circle cx="0" cy="-4.4" r="2.7" fill={night ? '#cdbf9b' : '#fbf0cf'} />
      <g fill={night ? '#5f7f8a' : '#4e9aa0'}>
        <circle cx="0" cy="-8.4" r=".8" />
        <circle cx="4" cy="-4.4" r=".8" />
        <circle cx="-4" cy="-4.4" r=".8" />
      </g>
    </g>
    <path d="M-1 -9.5 q-1 -2 .6 -3.4 M1 -9.6 q1.4 -1.6 .6 -3.4" stroke={night ? '#7a4a58' : '#c0564a'} strokeWidth=".7" fill="none" strokeLinecap="round" />
  </g>
)

const Donkey = ({ night, fur }: Look) => {
  const c = night ? '#5a5560' : '#8f8070'
  return (
    <g fill={c}>
      <ellipse cx="0" cy="0" rx="7" ry="1" fill="#000" opacity=".15" />
      <path d="M-6 -5.5 Q-6 -9 -1.6 -9 L3 -9 L6 -11.6 L7.6 -10.6 L8.6 -7 Q8.8 -5.6 7.4 -5.4 L5.4 -5.6 L4.6 -5 L4.6 0 H3.4 L3.4 -3.6 H-3.6 V0 H-4.8 V-4 Z" />
      <path d="M5.4 -11.4 L5.6 -14.4 L7.2 -11.6 Z" fill={c} />
      <path d="M-6 -7.4 Q-8 -6.8 -8 -4.4" stroke={c} strokeWidth="1" strokeLinecap="round" fill="none" />
      <path d="M-3 -9 H3" stroke={fur} strokeWidth="2.6" opacity=".0" />
      <path d="M-2.6 -9 L2.6 -9 L2.2 -6.8 H-2.2 Z" fill={night ? '#7a4a58' : '#c0564a'} />
      <circle cx="6.8" cy="-9.2" r=".4" fill={night ? '#e8dcc0' : '#2d231c'} />
    </g>
  )
}

const Rug = ({ night }: Look) => (
  <g>
    <path d="M-10 0 L-8 -3 H8 L10 0 Z" fill={night ? '#6b4b5a' : '#c0564a'} />
    <path d="M-7.4 -.9 L-6.4 -2.2 H6.4 L7.4 -.9 Z" fill={night ? '#9b7d4e' : '#e6b84f'} />
    <path d="M-4 -1.5 H4" stroke={night ? '#4f7480' : '#2f6f78'} strokeWidth=".9" />
    <path d="M-10 0 l-1 .6 M-10 -1.2 l-1.1 .2 M10 0 l1 .6 M10 -1.2 l1.1 .2" stroke={night ? '#cdbf9b' : '#fbf0cf'} strokeWidth=".4" />
  </g>
)

const Spring = ({ night }: Look) => (
  <g>
    <ellipse cx="0" cy="0" rx="10" ry="3.2" fill={night ? '#3a3a48' : '#b99b70'} />
    <ellipse cx="0" cy="-.3" rx="8.4" ry="2.4" fill={night ? '#2f4a73' : '#6fb4d8'} />
    <path d="M-4 -1 Q-2.5 -1.8 -1 -1" stroke={night ? '#8fb0d8' : '#e8f6fb'} strokeWidth=".6" fill="none" strokeLinecap="round" className="sc-tent-glow" />
    <g fill={night ? '#3d4966' : '#6f7f52'}>
      <path d="M8.4 -.6 q-.4 -4 .4 -5 q.6 2.4 .2 5 Z" />
      <path d="M-8 -.4 q-.6 -3.4 .2 -4.4 q.8 2 .4 4.4 Z" />
    </g>
  </g>
)

const Lambs = ({ night }: Look) => {
  const fleece = night ? '#cfc9bd' : '#f6f0e2'
  const face = night ? '#3a3a48' : '#4b4033'
  const one = (
    <g>
      <ellipse cx="0" cy="0" rx="3" ry=".6" fill="#000" opacity=".15" />
      <path d="M-1 -1 V0 M1.2 -1 V0" stroke={face} strokeWidth=".6" />
      <ellipse cx="0" cy="-2.2" rx="2.4" ry="1.7" fill={fleece} />
      <ellipse cx="2.9" cy="-2.6" rx=".95" ry=".8" fill={face} />
    </g>
  )
  return (
    <g>
      <g transform="translate(-3.4 .4)">{one}</g>
      <g transform="translate(3.4 -.2) scale(-1 1)">{one}</g>
    </g>
  )
}

const ITEMS: Record<string, (l: Look) => ReactNode> = {
  lamp: Lamp,
  jar: Jar,
  goat: Goat,
  omer: Omer,
  fire: Fire,
  banner: Banner,
  sheep: Sheep,
  tambourine: Tambourine,
  donkey: Donkey,
  rug: Rug,
  spring: Spring,
  lambs: Lambs,
}

export type CampLook = Look

/**
 * Each item's drawing for the full-screen camp (CampWorld), with its size in its own units: `w` wide and `h` tall,
 * its feet at (0 0) and `cx` the middle of it across. CampWorld scales it so it is CAMP_SLOTS[key].w wide.
 */
export const CAMP_ART: Record<string, { draw: (l: Look) => ReactNode; w: number; h: number; cx: number }> = {
  lamp: { draw: Lamp, w: 10.4, h: 6, cx: 1.1 },
  jar: { draw: Jar, w: 10, h: 10.4, cx: 0 },
  goat: { draw: Goat, w: 15.6, h: 10.4, cx: 0.6 },
  omer: { draw: Omer, w: 10, h: 7.6, cx: 0 },
  fire: { draw: Fire, w: 12, h: 9, cx: 0 },
  banner: { draw: Banner, w: 8.6, h: 17, cx: 3.8 },
  sheep: { draw: Sheep, w: 17, h: 6, cx: 0 },
  tambourine: { draw: Tambourine, w: 9.4, h: 13, cx: 0 },
  donkey: { draw: Donkey, w: 16.6, h: 14.4, cx: 0.3 },
  rug: { draw: Rug, w: 22, h: 3, cx: 0 },
  spring: { draw: Spring, w: 20, h: 6, cx: 0 },
  lambs: { draw: Lambs, w: 13, h: 4.2, cx: 0 },
}

/** One item alone in a tiny drawing, for lists. Day colours; every item fits the same box. */
export function CampItemIcon({ k, size = 40, faint = false }: { k: string; size?: number; faint?: boolean }) {
  const Item = ITEMS[k]
  if (!Item) return null
  return (
    <svg viewBox="-13 -20 26 24" width={size} height={size * (24 / 26)} aria-hidden="true" style={{ opacity: faint ? 0.25 : 1, filter: faint ? 'grayscale(1)' : undefined }}>
      {Item({ night: false, wood: '#8a6a45', cloth: '#fbf0cf', fur: '#8f7f6a' })}
    </svg>
  )
}

// fixed spots on the sand: between the tents and the manna, off KATY (x 40-170) and the jar (x 300-344)
export const CAMP_SPOTS: Record<string, { x: number; y: number; k: number }> = {
  lamp: { x: 180, y: 236, k: 1 },
  jar: { x: 196, y: 236, k: 1 },
  goat: { x: 220, y: 236, k: 1 },
  omer: { x: 254, y: 235, k: 1 },
  fire: { x: 282, y: 234, k: 1 },
  banner: { x: 388, y: 232, k: 1 },
  sheep: { x: 358, y: 236, k: 1 },
  tambourine: { x: 14, y: 236, k: 1 },
  donkey: { x: 238, y: 247, k: 1 },
  rug: { x: 190, y: 247, k: 1 },
  spring: { x: 28, y: 250, k: 1 },
  lambs: { x: 376, y: 238, k: 1 },
}

/** Items 1..min(camp, 12), each in its own place. Drawn inside the near-sand layer, before the manna. */
export function CampItems({ camp, night, wood, cloth, fur, onItem }: { camp: number; night: boolean; wood: string; cloth: string; fur: string; onItem?: (n: number) => void }) {
  const look: Look = { night, wood, cloth, fur }
  return (
    <g className="sc-camp">
      {CAMP_ITEMS.filter((it) => it.n <= camp).map((it) => {
        const Item = ITEMS[it.key]
        const p = CAMP_SPOTS[it.key]
        if (!Item || !p) return null
        return (
          <g
            key={it.key}
            transform={`translate(${p.x} ${p.y}) scale(${p.k})`}
            {...(onItem ? { className: 'sc-item', style: { cursor: 'pointer', pointerEvents: 'auto' as const }, onClick: () => onItem(it.n) } : {})}
          >
            {/* the drawings are only a few units across: a wider, invisible patch to tap */}
            {onItem && <rect x="-8" y="-16" width="16" height="19" fill="transparent" />}
            {Item(look)}
          </g>
        )
      })}
    </g>
  )
}

/** Where to point at reward n (an item, or a palm past the twelfth) from above: the top-middle of its drawing. */
export function campSpot(n: number): { x: number; y: number } | null {
  if (n <= CAMP_ITEMS.length) {
    const key = CAMP_ITEMS[n - 1]?.key
    const p = key ? CAMP_SPOTS[key] : undefined
    return p ? { x: p.x, y: p.y - (key === 'banner' ? 18 : 13) * p.k } : null
  }
  const palm = GROVE[n - CAMP_ITEMS.length - 1]
  if (!palm) return null
  // the top of the crown, (3, -46) in the palm's own drawing, scaled and leaned as it is drawn
  const a = (palm.lean * Math.PI) / 180
  const [dx, dy] = [3 * palm.k, -46 * palm.k]
  return { x: palm.x + dx * Math.cos(a) - dy * Math.sin(a), y: palm.y + dx * Math.sin(a) + dy * Math.cos(a) }
}

// Elim's seventy palms (Exodus 15:27), scattered over the far slopes and the ridge behind the tents, from a seeded
// list so each stands in the same place every time. Lower down is nearer, so bigger; each leans a little its own way.
// The first ones come up near the middle of the camp, the later ones further out, until the whole width is used.
const GROVE = (() => {
  let seed = 31
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const own = [34, 372, 392] // the scene's own three palms
  const out: { x: number; y: number; k: number; lean: number }[] = []
  for (let tries = 0; out.length < PALMS; tries++) {
    const half = Math.min(192, 60 + out.length * 6)
    const x = 200 + (r() * 2 - 1) * half
    // rooted below the far hills' ridge everywhere (it dips lowest at the left edge)
    const y = (x < 24 ? 199 : 189) + r() * 22
    const k = 0.24 + ((y - 189) / 22) * 0.26 + r() * 0.08
    const lean = (r() * 2 - 1) * 9
    const crowded = out.some((p) => Math.abs(p.x - x) < 7 && Math.abs(p.y - y) < 6) || own.some((o) => Math.abs(o - x) < 9)
    if (crowded && tries < 4000) continue
    out.push({ x, y, k, lean })
  }
  return out
})()

/** Wins beyond the twelve items: a palm each (up to seventy), scattered behind the tents (GROVE). */
export function Grove({ camp, colour, onItem }: { camp: number; colour: string; onItem?: (n: number) => void }) {
  const n = Math.max(0, Math.min(PALMS, camp - CAMP_ITEMS.length))
  if (!n) return null
  return (
    <g className="sc-grove">
      {GROVE.slice(0, n)
        .map((p, i) => ({ ...p, n: CAMP_ITEMS.length + i + 1 }))
        .sort((a, b) => a.y - b.y)
        .map((p) => (
          <g
            key={p.n}
            transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.lean.toFixed(1)}) scale(${p.k.toFixed(2)})`}
            {...(onItem ? { className: 'sc-item', style: { cursor: 'pointer', pointerEvents: 'auto' as const }, onClick: () => onItem(p.n) } : {})}
          >
            {onItem && <rect x="-12" y="-50" width="30" height="52" fill="transparent" />}
            <path d="M0 0 C 1 -12 -1 -24 3 -36" fill="none" stroke={colour} strokeWidth="2.6" strokeLinecap="round" />
            <g fill={colour} transform="translate(3 -36)">
              <path d="M0 0 C -6 -6 -14 -6 -20 -1 C -13 -3 -7 -2 0 0 Z" />
              <path d="M0 0 C 6 -7 14 -7 20 -2 C 13 -4 7 -3 0 0 Z" />
              <path d="M0 0 C -4 -9 -9 -13 -14 -12 C -8 -10 -4 -6 0 0 Z" />
              <path d="M0 0 C 4 -9 9 -13 14 -12 C 8 -10 4 -6 0 0 Z" />
              <path d="M0 0 C -8 1 -14 6 -16 11 C -11 6 -6 3 0 0 Z" />
              <path d="M0 0 C 8 1 14 6 16 11 C 11 6 6 3 0 0 Z" />
            </g>
          </g>
        ))}
    </g>
  )
}
