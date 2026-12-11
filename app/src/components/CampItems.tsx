import { useId, type ReactNode } from 'react'
import { CAMP_ITEMS, PALMS } from '../lib/challenges'

// What each challenge won adds to the camp. First the small drawings Today's Scene places (CampItems): each drawn
// with its feet at (0 0), a few units tall, and placed on the sand between the tents and the manna: clear of KATY
// (left-middle) and the jar (right). The large drawings for the camp itself (CAMP_ART) follow them.
// `uid` keeps one drawing's gradient and clip ids apart from another copy's on the same page.
type Look = { night: boolean; wood: string; cloth: string; fur: string; uid?: string }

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

// ---------- the camp's twelve things, drawn large (CampWorld, CampBanner, CampItemIcon) ----------
//
// Each is drawn about as big as its slot in CampWorld (1 unit ≈ 1 canvas unit), its feet at (0 0), so the 2-unit
// warm outline lands near 2px on a phone. Every colour goes through `t`: by night it turns to the moonlit tone of
// itself (darker, toward mauve and blue, as in the picture), except the flames, which make their own light.

const INK = '#3F2C1B'
const EYE = '#2B1D12'
const BLUSH = '#F08C7A'

/** A day colour under the moon: as in the reference, creams go lilac, browns plum, reds wine. */
function moonlit(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${c(r * 0.66 + 12)}${c(g * 0.62 + 4)}${c(b * 0.62 + 28)}`
}

/** A day colour by firelight at night: a little darker, warmer (the logs and stones round the fire). */
function firelit(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255]
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')
  return `#${c(r * 0.88 + 6)}${c(g * 0.74)}${c(b * 0.7 + 4)}`
}

/** The tone of a colour by day or night, ids for one drawing's gradients and clips, and `url(#…)` for them. */
function kit(l: Look, key: string) {
  const t = l.night ? moonlit : (h: string) => h
  const base = (l.uid ?? 'ca').replace(/[^a-zA-Z0-9]/g, '')
  const id = (s: string) => `${base}-${key}-${s}`
  return { t, id, url: (s: string) => `url(#${id(s)})` }
}

/** The warm outline, w units wide (2 by default), with round joins. */
const ink = (w = 2) => ({ stroke: INK, strokeWidth: w, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const })

/** A small dark eye with a glint. */
const Eye = ({ x, y, r = 1.5 }: { x: number; y: number; r?: number }) => (
  <g>
    <ellipse cx={x} cy={y} rx={r * 0.82} ry={r} fill={EYE} />
    <circle cx={x + r * 0.28} cy={y - r * 0.38} r={r * 0.3} fill="#fff" />
  </g>
)
const Blush = ({ x, y, r = 2.4 }: { x: number; y: number; r?: number }) => <ellipse cx={x} cy={y} rx={r} ry={r * 0.6} fill={BLUSH} opacity=".5" />

/**
 * A scalloped outline round an ellipse (wool, a heap of manna): n bumps, each a single cubic arc bulging out by
 * `amp` of the radius, a little uneven (seeded), meeting in soft dips. One path, not a stack of circles.
 */
function fluff(cx: number, cy: number, rx: number, ry: number, n: number, amp: number, seed: number, from = 0): string {
  let s = seed
  const r = () => (s = (s * 16807) % 2147483647) / 2147483647
  const at = (a: number, k: number): [number, number] => [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]
  const angles = Array.from({ length: n }, (_, i) => from + ((i + (r() - 0.5) * 0.35) / n) * Math.PI * 2)
  const q = (v: number) => (Math.round(v * 10) / 10).toString()
  let d = ''
  for (let i = 0; i < n; i++) {
    const a0 = angles[i]
    const a1 = i + 1 < n ? angles[i + 1] : angles[0] + Math.PI * 2
    const p0 = at(a0, 1)
    const p1 = at(a1, 1)
    const k = 1 + amp * (0.75 + r() * 0.5)
    const top = at((a0 + a1) / 2, k)
    // the quadratic through the bulge, as a cubic
    const ctl: [number, number] = [2 * top[0] - (p0[0] + p1[0]) / 2, 2 * top[1] - (p0[1] + p1[1]) / 2]
    const c1 = [p0[0] + ((ctl[0] - p0[0]) * 2) / 3, p0[1] + ((ctl[1] - p0[1]) * 2) / 3]
    const c2 = [p1[0] + ((ctl[0] - p1[0]) * 2) / 3, p1[1] + ((ctl[1] - p1[1]) * 2) / 3]
    if (!i) d = `M${q(p0[0])} ${q(p0[1])}`
    d += `C${q(c1[0])} ${q(c1[1])} ${q(c2[0])} ${q(c2[1])} ${q(p1[0])} ${q(p1[1])}`
  }
  return `${d}Z`
}

/** A leg from y0 down to the ground, w wide at the top, rounded at the foot; and the hoof, its bottom `hoof` units. */
function leg(x: number, w: number, y0: number, taper = 0.4) {
  const [a, b] = [x + taper, x + w - taper]
  return {
    d: `M${x} ${y0} L${a} -1.6 Q${a} 0 ${a + 1.6} 0 L${b - 1.6} 0 Q${b} 0 ${b} -1.6 L${x + w} ${y0} Z`,
    hoof: (hoof: number) => `M${a - 0.1} ${-hoof} L${b + 0.1} ${-hoof} L${b} -1.6 Q${b} 0 ${b - 1.6} 0 L${a + 1.6} 0 Q${a} 0 ${a} -1.6 Z`,
  }
}

/** A flame in three layers (orange, gold, a pale heart), standing on (0 0), h tall. */
function Flame({ h, lean = 0 }: { h: number; lean?: number }) {
  const k = h / 40
  const L = lean
  return (
    <g transform={`scale(${k})`}>
      <path
        d={`M${L} -40 C${3 + L * 0.6} -33 ${11 + L * 0.2} -28 ${12} -19 C${12.4} -15 ${13.6} -13 ${15} -15 C${16} -9 ${13} -1.5 ${6} 0 C${2} 0.8 ${-2} 0.8 ${-6} 0 C${-13} -1.5 ${-16} -8.5 ${-15} -14 C${-13.6} -12 ${-12.4} -13 ${-12} -16 C${-11.6} -23 ${-6} -26 ${-5} -32 C${-3} -29 ${-2} -27 ${-1.6} -25 C${-1.4} -30 ${-0.6} -35 ${L} -40 Z`}
        fill="#F2862E"
        stroke="#C8571F"
        strokeWidth={1.6 / k}
        strokeLinejoin="round"
      />
      <path
        d={`M${1 + L * 0.5} -30 C${4} -25 ${9} -21 ${9} -13 C${9} -5 ${5} 0 ${0} 0 C${-5} 0 ${-9} -5 ${-9} -10 C${-9} -14 ${-6.5} -16.5 ${-5.5} -20 C${-4} -17.5 ${-2.6} -16.5 ${-1.6} -17 C${-1.6} -22 ${-0.6} -26 ${1 + L * 0.5} -30 Z`}
        fill="#FFB63E"
      />
      <path d={`M${0.6 + L * 0.3} -18 C${3} -14.5 ${5} -11 ${4.6} -7 C${4.3} -3 ${2.4} -1 ${0} -1 C${-2.6} -1 ${-4.6} -3.2 ${-4.6} -6.2 C${-4.6} -10 ${-1.8} -12.8 ${0.6 + L * 0.3} -18 Z`} fill="#FFE07C" />
      <ellipse cx="0" cy="-4.6" rx="2.4" ry="3.2" fill="#FFF6D2" />
    </g>
  )
}

/** A soft round glow (for the flames): warm in the middle, gone at the edge. */
function Glow({ id, op }: { id: string; op: number }) {
  return (
    <radialGradient id={id}>
      <stop offset="0" stopColor="#FFD889" stopOpacity={op} />
      <stop offset=".45" stopColor="#FFC160" stopOpacity={op * 0.4} />
      <stop offset="1" stopColor="#FFB04A" stopOpacity="0" />
    </radialGradient>
  )
}

// ----- the oil lamp: a clay bowl on a little foot, a lug to hold it by, a flame at the wick -----
const LAMP_BOWL = 'M-15 -14.5 C-15 -8 -9 -4.6 0 -4.6 C9 -4.6 15 -8 15 -14.5 Z'
function LampArt(l: Look) {
  const { t, id, url } = kit(l, 'lamp')
  const [clay, shade, lit] = [t('#C67647'), t('#9C5332'), t('#E39A69')]
  return (
    <g>
      <defs>
        <Glow id={id('glow')} op={l.night ? 0.75 : 0.45} />
        <clipPath id={id('bowl')}>
          <path d={LAMP_BOWL} />
        </clipPath>
      </defs>
      <ellipse className="cw-flicker" cx="0" cy="-23" rx="13" ry="13" fill={url('glow')} />
      {/* the foot */}
      <path d="M-7.5 -0.4 C-8 -2.6 -6 -4.2 -4.4 -5.6 L4.4 -5.6 C6 -4.2 8 -2.6 7.5 -0.4 C3.6 0.8 -3.6 0.8 -7.5 -0.4 Z" fill={shade} {...ink()} />
      <path d="M-5 -2.6 C-2 -1.9 2 -1.9 5 -2.6" fill="none" stroke={clay} strokeWidth="1.2" strokeLinecap="round" />
      {/* the lug, with its hole */}
      <path d="M12.6 -12.4 C16 -14.8 20.6 -15.4 22.2 -12.8 C23.6 -10.4 21.4 -7.6 18 -8 C16 -8.2 14 -9 12 -9.8 Z" fill={clay} {...ink()} />
      <ellipse cx="18.8" cy="-11.4" rx="1.7" ry="1.4" fill={shade} stroke={INK} strokeWidth="1.2" />
      {/* the bowl: lit on the left, shaded on the right */}
      <path d={LAMP_BOWL} fill={clay} />
      <g clipPath={url('bowl')}>
        <path d="M5 -15 C11 -13 12.4 -8 7 -4 L18 -4 L18 -15 Z" fill={shade} />
        <path d="M-12.4 -11.6 C-11 -8.6 -8 -6.8 -4 -6.2" fill="none" stroke={lit} strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <path d={LAMP_BOWL} fill="none" {...ink()} />
      {/* the mouth, and the oil catching the light */}
      <ellipse cx="0" cy="-14.5" rx="15" ry="3.8" fill={lit} {...ink()} />
      <ellipse cx="0" cy="-14.2" rx="11.2" ry="2.4" fill="#C9791F" />
      <ellipse cx="-0.4" cy="-14.5" rx="7.6" ry="1.4" fill="#F7C150" />
      <path d="M0 -14.4 L0.4 -17.6" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
      <g transform="translate(0.4 -16.6)">
        <Flame h={15.4} lean={0.6} />
      </g>
    </g>
  )
}

// ----- the water jar: a round terracotta jar, a narrow neck and a rolled lip, a band round its shoulder -----
const JAR_BODY = 'M-8 -42 C-14.5 -38.6 -19.4 -31.4 -19.4 -22 C-19.4 -12.6 -14.4 -5.4 -8.6 -2.2 L-7.6 0 L7.6 0 L8.6 -2.2 C14.4 -5.4 19.4 -12.6 19.4 -22 C19.4 -31.4 14.5 -38.6 8 -42 Z'
function JarArt(l: Look) {
  const { t, id, url } = kit(l, 'jar')
  const [clay, shade, lit, deep] = [t('#C4703F'), t('#9A4E2B'), t('#DE9466'), t('#6E331B')]
  return (
    <g>
      <defs>
        <clipPath id={id('body')}>
          <path d={JAR_BODY} />
        </clipPath>
      </defs>
      {/* the neck */}
      <path d="M-8.4 -41 L-7.4 -47.5 L7.4 -47.5 L8.4 -41 Z" fill={shade} {...ink()} />
      <path d={JAR_BODY} fill={clay} />
      <g clipPath={url('body')}>
        {/* the shade on the right and under the belly, a light down the left */}
        <path d="M6 -43 C14 -37 16.4 -29 16 -21 C15.6 -12 11 -5 4 0 L24 0 L24 -43 Z" fill={shade} />
        <path d="M-22 -10 C-12 -3 12 -3 22 -10 L22 2 L-22 2 Z" fill={shade} opacity=".55" />
        <path d="M-13.6 -31 C-15.4 -26 -15.6 -19 -13.4 -13.6" fill="none" stroke={lit} strokeWidth="3" strokeLinecap="round" />
        <path d="M-10.6 -36.4 C-9.6 -37.4 -8.4 -38.2 -7.2 -38.8" fill="none" stroke={lit} strokeWidth="2" strokeLinecap="round" />
        {/* the band round the shoulder */}
        <path d="M-19.6 -29.6 C-8 -26.2 8 -26.2 19.6 -29.6" fill="none" stroke={shade} strokeWidth="1.6" />
        <path d="M-19.6 -26.8 C-8 -23.4 8 -23.4 19.6 -26.8" fill="none" stroke={lit} strokeWidth="1.2" opacity=".8" />
      </g>
      <path d={JAR_BODY} fill="none" {...ink()} />
      {/* the rolled lip and the dark mouth */}
      <path d="M-10.4 -50.2 C-10.4 -53.6 10.4 -53.6 10.4 -50.2 C10.4 -46.4 -10.4 -46.4 -10.4 -50.2 Z" fill={clay} {...ink()} />
      <path d="M-6.8 -50.8 C-6.8 -52.6 6.8 -52.6 6.8 -50.8 C6.8 -49.6 -6.8 -49.6 -6.8 -50.8 Z" fill={deep} />
      <path d="M-8.6 -48.4 C-4 -47.2 4 -47.2 8.6 -48.4" fill="none" stroke={lit} strokeWidth="1.1" strokeLinecap="round" />
    </g>
  )
}

// ----- the goat: brown, standing side on, facing left, a white blaze and bib, two horns swept back -----
const GOAT_BODY =
  'M-13 -44 C-10 -40.4 -6 -38.8 1 -38.6 C9 -38.6 16 -39.6 21.6 -39.2 C27.2 -38.8 30.2 -34.2 30 -28.6 C29.8 -23 26.2 -19.6 20.6 -19 C12 -18.3 2 -18.3 -6 -19.2 C-11.6 -19.8 -15.6 -23 -16.2 -28 C-16.6 -32 -17.2 -36.6 -18.6 -40.2 Z'
const GOAT_HEAD =
  'M-12.8 -46.4 C-12.4 -51.4 -16.8 -54.8 -21.8 -54.4 C-27.4 -54 -31 -49.4 -31.6 -44.4 C-32.2 -39.8 -31 -35.6 -27.4 -34.2 C-23.8 -32.8 -19.4 -34 -16.8 -36.8 C-14.4 -39.4 -13.2 -42.8 -12.8 -46.4 Z'
function GoatArt(l: Look) {
  const { t, id, url } = kit(l, 'goat')
  const [fur, shade, lit] = [t('#9A5E36'), t('#764326'), t('#BC7F4F')]
  const [white, whiteShade, hoof, horn] = [t('#F8EDDD'), t('#E4CFB2'), t('#45301F'), t('#5C3C26')]
  const legs = [
    { x: -6.6, w: 5.4, far: true },
    { x: 13.6, w: 5.4, far: true },
    { x: -13.2, w: 5.8, far: false },
    { x: 20.2, w: 5.8, far: false },
  ]
  return (
    <g>
      <defs>
        <clipPath id={id('body')}>
          <path d={GOAT_BODY} />
        </clipPath>
        <clipPath id={id('head')}>
          <path d={GOAT_HEAD} />
        </clipPath>
      </defs>
      {legs.map((g, i) => {
        const p = leg(g.x, g.w, -19, 0.5)
        return (
          <g key={i}>
            <path d={p.d} fill={g.far ? shade : fur} />
            <path d={p.hoof(3.6)} fill={hoof} />
            <path d={p.d} fill="none" {...ink()} />
          </g>
        )
      })}
      <g transform="translate(0 5)">
      {/* the tail, flicked up */}
      <path d="M27.4 -36.4 C28.8 -40.6 31.6 -43.4 34.4 -43.8 C34 -40 32.2 -36.6 29.6 -34 Z" fill={shade} {...ink()} />
      <path d={GOAT_BODY} fill={fur} />
      <g clipPath={url('body')}>
        <path d="M-20 -25.6 C-8 -22.6 12 -22.6 34 -26 L34 -14 L-20 -14 Z" fill={shade} />
        <path d="M-20 -40 C-17.6 -34 -15 -28 -10.6 -23.6 C-10.4 -29 -11 -35 -12.6 -40.6 Z" fill={white} />
        <path d="M-4 -36.4 C5 -37 14 -37.6 22.4 -37" fill="none" stroke={lit} strokeWidth="2.6" strokeLinecap="round" />
        {/* a few strokes of coat */}
        <path d="M20 -31 q2.4 1.2 3.4 3.6 M15 -30.2 q2 1 3 3.2 M-2 -30 q1.6 1.4 2 3.4" fill="none" stroke={shade} strokeWidth="1.3" strokeLinecap="round" />
      </g>
      <path d={GOAT_BODY} fill="none" {...ink()} />
      <g transform="translate(-16 -42) scale(1.12) translate(16 42)">
      {/* horns, swept back */}
      <path d="M-18.6 -53.4 C-17.6 -58 -14.2 -60.8 -10 -60 C-12.6 -58.8 -14.6 -56.4 -15.2 -53 Z" fill={horn} {...ink(1.7)} />
      <path d="M-22.8 -53 C-22.4 -58.2 -18.8 -61.8 -14.2 -61.4 C-16.8 -59.8 -18.8 -57.2 -19.2 -53.4 Z" fill={horn} {...ink(1.7)} />
      {/* ears out to the sides */}
      <path d="M-14.6 -48.8 C-11 -50.6 -6.8 -50.2 -5 -47.8 C-7.6 -45.6 -11.4 -45.6 -14.2 -46.2 Z" fill={fur} {...ink(1.8)} />
      <path d="M-28.2 -50.6 C-31.6 -52.8 -35.4 -52.6 -37 -50.4 C-35 -48 -31.2 -47.6 -28.6 -48 Z" fill={fur} {...ink(1.8)} />
      <path d="M-30.4 -50.2 C-32.4 -50.8 -34 -50.6 -35 -50" fill="none" stroke={t('#D9967A')} strokeWidth="1.4" strokeLinecap="round" />
      {/* the head: brown, with a white blaze down to the muzzle */}
      <path d={GOAT_HEAD} fill={fur} />
      <g clipPath={url('head')}>
        <path d="M-24.4 -55 C-25.6 -49.6 -27.8 -44.4 -31.4 -40.6 L-34 -30 L-20.2 -30 C-21.6 -35 -22.2 -40 -22 -45 C-22 -49 -22.6 -52.4 -24.4 -55 Z" fill={white} />
        <path d="M-34 -36.4 C-30 -34.6 -25 -34.2 -20 -35.6 L-20 -30 L-34 -30 Z" fill={whiteShade} />
        <path d="M-15.6 -50.8 C-14.2 -48.6 -13.8 -46 -14.4 -43.4" fill="none" stroke={lit} strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <path d={GOAT_HEAD} fill="none" {...ink()} />
      <Eye x={-20.6} y={-45.2} r={1.6} />
      <Blush x={-18.2} y={-40.6} r={2.2} />
      <ellipse cx="-30.6" cy="-39.8" rx="0.9" ry="0.7" fill={EYE} />
      <path d="M-29.6 -36.8 C-28.6 -35.8 -27 -35.8 -26 -36.8" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
      </g>
      </g>
    </g>
  )
}

// ----- the omer: a round woven basket, heaped with manna -----
const OMER_BODY = 'M-32 -29 C-31 -17.6 -26.4 -4.6 -18 -1.4 C-8 1 8 1 18 -1.4 C26.4 -4.6 31 -17.6 32 -29 Z'
const OMER_HEAP = fluff(0, -32, 27.6, 15.4, 12, 0.15, 7, Math.PI)
function OmerArt(l: Look) {
  const { t, id, url } = kit(l, 'omer')
  const [reed, shade, lit] = [t('#C88B4C'), t('#9C6433'), t('#E6B274')]
  const [manna, mannaShade, crumb] = [t('#FFF8E8'), t('#EFDDBC'), t('#E2BE84')]
  // the weave: slats running down the basket, rows across, every other square lit
  const slats = [-26, -19.5, -13, -6.5, 0, 6.5, 13, 19.5, 26]
  const rows = [-22, -15.4, -8.8]
  return (
    <g>
      <defs>
        <clipPath id={id('body')}>
          <path d={OMER_BODY} />
        </clipPath>
        <clipPath id={id('heap')}>
          <path d={OMER_HEAP} />
        </clipPath>
      </defs>
      {/* the back of the rim, behind the manna */}
      <path d="M-31 -29.4 C-31 -36.8 31 -36.8 31 -29.4" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
      <path d="M-31 -29.4 C-31 -36.8 31 -36.8 31 -29.4" fill="none" stroke={shade} strokeWidth="5" strokeLinecap="round" />
      {/* the heap */}
      <path d={OMER_HEAP} fill={manna} />
      <g clipPath={url('heap')}>
        <path d="M-30 -30 C-18 -36 16 -36 30 -30 L30 -24 L-30 -24 Z" fill={mannaShade} />
        <g fill="none" stroke={mannaShade} strokeWidth="1.4" strokeLinecap="round">
          <path d="M-20 -36 q2.4 -1.6 4.6 0 M-6 -40 q2.4 -1.6 4.6 0 M8 -38 q2.4 -1.6 4.6 0 M17 -34 q2 -1.4 4 0 M-13 -33 q2 -1.4 4 0 M1 -33.6 q2 -1.4 4 0" />
        </g>
        <g fill={crumb}>
          <ellipse cx="-14" cy="-38.6" rx="1.3" ry=".8" />
          <ellipse cx="4" cy="-42" rx="1.2" ry=".8" />
          <ellipse cx="14" cy="-37.6" rx="1.3" ry=".8" />
          <ellipse cx="-4" cy="-35.4" rx="1.1" ry=".7" />
        </g>
        <path d="M-12 -40 C-9 -42.6 -5 -43.4 -2 -42.4" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <path d={OMER_HEAP} fill="none" {...ink(1.8)} />
      {/* the basket */}
      <path d={OMER_BODY} fill={reed} />
      <g clipPath={url('body')}>
        {rows.map((y, j) =>
          slats.slice(0, -1).map((x, i) =>
            (i + j) % 2 ? null : <rect key={`${i}-${j}`} x={x * (1 + (y + 22) / 60)} y={y} width={6.5} height={6.6} fill={lit} opacity=".55" />,
          ),
        )}
        <path d="M6 -30 C18 -26 26 -14 20 0 L36 0 L36 -30 Z" fill={shade} opacity=".7" />
        <path d="M-32 -6 C-12 2 12 2 32 -6 L32 4 L-32 4 Z" fill={shade} opacity=".6" />
        <g fill="none" stroke={shade} strokeWidth="1.3" strokeLinecap="round">
          {slats.map((x) => (
            <path key={x} d={`M${x} -29 C${x * 0.98} -18 ${x * 0.8} -8 ${x * 0.56} 0`} />
          ))}
          {rows.map((y) => (
            <path key={y} d={`M-34 ${y} C-14 ${y + 3.2} 14 ${y + 3.2} 34 ${y}`} />
          ))}
          <path d="M-34 -2.2 C-14 1 14 1 34 -2.2" />
        </g>
      </g>
      <path d={OMER_BODY} fill="none" {...ink()} />
      {/* the front of the rim: a plaited roll */}
      <path d="M-31 -29.4 C-31 -22.6 31 -22.6 31 -29.4" fill="none" stroke={INK} strokeWidth="9" strokeLinecap="round" />
      <path d="M-31 -29.4 C-31 -22.6 31 -22.6 31 -29.4" fill="none" stroke={reed} strokeWidth="5" strokeLinecap="round" />
      <path d="M-31 -29.4 C-31 -22.6 31 -22.6 31 -29.4" fill="none" stroke={shade} strokeWidth="5" strokeDasharray="2.2 2.6" />
      <path d="M-29 -27.6 C-20 -24.8 0 -24 14 -24.6" fill="none" stroke={lit} strokeWidth="1.2" strokeLinecap="round" opacity=".9" />
    </g>
  )
}

// ----- the fire: logs crossed in a star inside a ring of stones, a layered flame, a soft glow round it -----
function FireArt(l: Look) {
  const { id, url } = kit(l, 'fire')
  const t = l.night ? firelit : (h: string) => h
  const [wood, woodShade, woodLit, cut, ring] = [t('#8A5430'), t('#6A3C21'), t('#AE7445'), t('#E0A565'), t('#B3743E')]
  const [stone, stoneShade, stoneLit] = [t('#A3917F'), t('#7D6C5E'), t('#C4B3A0')]
  // each log: from its outer (cut) end in to the middle
  const back: [number, number, number, number][] = [
    [-16, -17.4, -3, -10],
    [16, -17.4, 3, -10],
  ]
  const front: [number, number, number, number][] = [
    [-25, -8.6, -4, -9.4],
    [25, -8.6, 4, -9.4],
    [-12.6, -2.4, -2, -8.6],
    [12.6, -2.4, 2, -8.6],
  ]
  const log = ([x1, y1, x2, y2]: [number, number, number, number], i: number) => (
    <g key={i}>
      <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke={INK} strokeWidth="10" strokeLinecap="round" />
      <path d={`M${x1} ${y1} L${x2} ${y2}`} stroke={wood} strokeWidth="6.4" strokeLinecap="round" />
      <path d={`M${x1 + (x2 - x1) * 0.15} ${y1 - 1.6} L${x2 - (x2 - x1) * 0.2} ${y2 - 1.6}`} stroke={woodLit} strokeWidth="1.5" strokeLinecap="round" />
      <path d={`M${x1 + (x2 - x1) * 0.2} ${y1 + 1.7} L${x2 - (x2 - x1) * 0.25} ${y2 + 1.7}`} stroke={woodShade} strokeWidth="1.4" strokeLinecap="round" />
      <ellipse cx={x1} cy={y1} rx="3.9" ry="3.8" fill={cut} {...ink(1.7)} />
      <path d={`M${x1 - 1.6} ${y1 + 0.4} C${x1 - 1.4} ${y1 - 1.4} ${x1 + 1.2} ${y1 - 1.6} ${x1 + 1.5} ${y1}`} fill="none" stroke={ring} strokeWidth="1" strokeLinecap="round" />
    </g>
  )
  // the stones, round an ellipse: the back half drawn before the logs, the front half after
  const stones = [192, 222, 250, 290, 318, 348, 16, 48, 132, 164].map((deg, i) => {
    const a = (deg * Math.PI) / 180
    const [x, y] = [Math.cos(a) * 31, -8 + Math.sin(a) * 8.4]
    const [rx, ry] = [4.4 + (i % 3) * 0.5, 3.1 + (i % 2) * 0.5]
    return { x, y, rx, ry, front: Math.sin(a) > 0.1 }
  })
  const stoneArt = (s: (typeof stones)[number], i: number) => (
    <g key={i}>
      <path d={`M${s.x - s.rx} ${s.y + s.ry * 0.5} C${s.x - s.rx} ${s.y - s.ry * 0.7} ${s.x - s.rx * 0.4} ${s.y - s.ry * 1.1} ${s.x + s.rx * 0.1} ${s.y - s.ry} C${s.x + s.rx * 0.8} ${s.y - s.ry * 0.9} ${s.x + s.rx} ${s.y - s.ry * 0.2} ${s.x + s.rx} ${s.y + s.ry * 0.5} C${s.x + s.rx * 0.6} ${s.y + s.ry * 0.9} ${s.x - s.rx * 0.6} ${s.y + s.ry * 0.9} ${s.x - s.rx} ${s.y + s.ry * 0.5} Z`} fill={stone} {...ink(1.6)} />
      <path d={`M${s.x - s.rx * 0.55} ${s.y - s.ry * 0.35} C${s.x - s.rx * 0.3} ${s.y - s.ry * 0.75} ${s.x + s.rx * 0.1} ${s.y - s.ry * 0.75} ${s.x + s.rx * 0.3} ${s.y - s.ry * 0.6}`} fill="none" stroke={stoneLit} strokeWidth="1.2" strokeLinecap="round" />
      <path d={`M${s.x + s.rx * 0.2} ${s.y + s.ry * 0.55} C${s.x + s.rx * 0.5} ${s.y + s.ry * 0.5} ${s.x + s.rx * 0.75} ${s.y + s.ry * 0.3} ${s.x + s.rx * 0.8} ${s.y}`} fill="none" stroke={stoneShade} strokeWidth="1.2" strokeLinecap="round" />
    </g>
  )
  return (
    <g>
      <defs>
        <Glow id={id('glow')} op={l.night ? 0.6 : 0.35} />
      </defs>
      <ellipse className="cw-flicker" cx="0" cy="-24" rx="28" ry="25" fill={url('glow')} />
      {stones.filter((s) => !s.front).map(stoneArt)}
      {back.map(log)}
      <g transform="translate(0 -8.6)">
        <Flame h={41} lean={0.8} />
      </g>
      {front.map(log)}
      {stones.filter((s) => s.front).map(stoneArt)}
      {/* a spark or two */}
      <ellipse cx="-9" cy="-46" rx="1.1" ry="1.4" fill="#FFC75A" />
      <ellipse cx="10" cy="-51" rx=".9" ry="1.2" fill="#FFD77A" />
    </g>
  )
}

// ----- the banner: a pole and crossbar, a crimson pennant with a gold border and a sprig of wheat -----
const PENNANT = 'M-16 -104 L16 -104 L16 -62 L0 -51.6 L-16 -62 Z'
function BannerArt(l: Look) {
  const { t, id, url } = kit(l, 'banner')
  const [wood, woodShade, woodLit] = [t('#8E5A35'), t('#6B3F22'), t('#B57D4E')]
  const [red, redShade, redLit, gold] = [t('#A8323A'), t('#82222C'), t('#C24A4E'), t('#ECC46E')]
  const grains = [-67, -74.4, -81.8]
  return (
    <g>
      <defs>
        <clipPath id={id('cloth')}>
          <path d={PENNANT} />
        </clipPath>
      </defs>
      {/* the cords, from the crossbar's ends up to the knob */}
      <path d="M-17 -106 L0 -119 L17 -106" fill="none" stroke={woodShade} strokeWidth="1.5" strokeLinejoin="round" />
      {/* the pole */}
      <path d="M-2.7 -117 L-2.7 -1.6 Q-2.7 0.4 -1 0.4 L1 0.4 Q2.7 0.4 2.7 -1.6 L2.7 -117 Z" fill={wood} />
      <path d="M1 -117 L1 0" stroke={woodShade} strokeWidth="1.8" />
      <path d="M-1.2 -112 L-1.2 -4" stroke={woodLit} strokeWidth="1.1" strokeLinecap="round" />
      <path d="M-2.7 -117 L-2.7 -1.6 Q-2.7 0.4 -1 0.4 L1 0.4 Q2.7 0.4 2.7 -1.6 L2.7 -117 Z" fill="none" {...ink(1.8)} />
      <circle cx="0" cy="-120" r="4.2" fill={wood} {...ink(1.8)} />
      <path d="M-2 -121.6 C-1.4 -122.8 0 -123.2 1 -122.8" fill="none" stroke={woodLit} strokeWidth="1.1" strokeLinecap="round" />
      {/* the pennant */}
      <path d={PENNANT} fill={red} />
      <g clipPath={url('cloth')}>
        <path d="M7 -104 C8 -92 8.4 -76 6.4 -56 L18 -60 L18 -104 Z" fill={redShade} />
        <path d="M-9.6 -102 C-10.6 -90 -10.6 -76 -9.4 -61" fill="none" stroke={redLit} strokeWidth="3.4" strokeLinecap="round" opacity=".7" />
        <path d="M-16 -104 L16 -104 L16 -100.6 L-16 -100.6 Z" fill={redShade} opacity=".6" />
      </g>
      <path d="M-12.6 -99.4 L12.6 -99.4 L12.6 -64 L0 -55.8 L-12.6 -64 Z" fill="none" stroke={gold} strokeWidth="1.8" strokeLinejoin="round" />
      {/* the wheat */}
      <path d="M0 -59.6 C0.2 -70 0 -82 0 -90" fill="none" stroke={gold} strokeWidth="1.7" strokeLinecap="round" />
      <g fill={gold}>
        {grains.map((y) => (
          <g key={y}>
            <path d={`M-0.6 ${y} C-3.6 ${y - 0.4} -6.6 ${y - 3} -7.2 ${y - 6.6} C-4.2 ${y - 6.4} -1.6 ${y - 4.2} -0.6 ${y - 1.4} Z`} />
            <path d={`M0.6 ${y} C3.6 ${y - 0.4} 6.6 ${y - 3} 7.2 ${y - 6.6} C4.2 ${y - 6.4} 1.6 ${y - 4.2} 0.6 ${y - 1.4} Z`} />
          </g>
        ))}
        <path d="M0 -88.6 C-2.4 -91 -2.6 -95 0 -97.8 C2.6 -95 2.4 -91 0 -88.6 Z" />
      </g>
      <path d={PENNANT} fill="none" {...ink()} />
      {/* the crossbar, over the top of the cloth */}
      <path d="M-19 -108.2 L19 -108.2 Q21 -108.2 21 -106 Q21 -103.8 19 -103.8 L-19 -103.8 Q-21 -103.8 -21 -106 Q-21 -108.2 -19 -108.2 Z" fill={wood} {...ink(1.8)} />
      <path d="M-17 -107 L17 -107" stroke={woodLit} strokeWidth="1" strokeLinecap="round" />
      <circle cx="-21.4" cy="-106" r="2.6" fill={wood} {...ink(1.6)} />
      <circle cx="21.4" cy="-106" r="2.6" fill={wood} {...ink(1.6)} />
    </g>
  )
}

// ----- sheep: a fluffy pair, facing left, tan faces in caps of wool, the back one a little smaller -----
const SHEEP_BODY = fluff(6, -30, 24, 19, 14, 0.11, 11)
const SHEEP_CAP = fluff(-14.6, -38.4, 8.6, 4.4, 7, 0.22, 5, Math.PI)
const SHEEP_FACE = 'M-14.6 -39 C-9 -39 -6.2 -34.4 -6.8 -29.6 C-7.4 -24.6 -10.8 -21.2 -14.6 -21.2 C-18.4 -21.2 -21.8 -24.6 -22.4 -29.6 C-23 -34.4 -20.2 -39 -14.6 -39 Z'
function oneSheep(id: (s: string) => string, url: (s: string) => string, t: (h: string) => string, k: string) {
  const [wool, woolShade, woolLit] = [t('#FBF4E6'), t('#E4D3B7'), t('#FFFFFF')]
  const [face, faceShade, legC, hoof, earIn] = [t('#F2D0A6'), t('#DDB081'), t('#C79A6C'), t('#5A3B26'), t('#E5AD8A')]
  const legs = [
    { x: -5.4, w: 5, far: true },
    { x: 14, w: 5, far: true },
    { x: -11.4, w: 5.4, far: false },
    { x: 20, w: 5.4, far: false },
  ]
  return (
    <g>
      <defs>
        <clipPath id={id(`body${k}`)}>
          <path d={SHEEP_BODY} />
        </clipPath>
      </defs>
      {legs.map((g, i) => {
        const p = leg(g.x, g.w, -16, 0.4)
        return (
          <g key={i}>
            <path d={p.d} fill={g.far ? t('#A87D55') : legC} />
            <path d={p.hoof(3.4)} fill={hoof} />
            <path d={p.d} fill="none" {...ink(1.8)} />
          </g>
        )
      })}
      <path d={SHEEP_BODY} fill={wool} />
      <g clipPath={url(`body${k}`)}>
        <path d="M-22 -21 C-8 -15 14 -14.6 34 -23 L34 -6 L-22 -6 Z" fill={woolShade} />
        <g fill="none" stroke={woolShade} strokeWidth="1.4" strokeLinecap="round">
          <path d="M4 -36 c-1.8 -1.4 -.2 -3.6 2 -2.6 M14 -34 c-1.8 -1.4 -.2 -3.6 2 -2.6 M23 -29 c-1.8 -1.4 -.2 -3.6 2 -2.6 M8 -27 c-1.8 -1.4 -.2 -3.6 2 -2.6 M17 -23.6 c-1.8 -1.4 -.2 -3.6 2 -2.6 M-1 -28 c-1.8 -1.4 -.2 -3.6 2 -2.6 M20 -41 c-1.8 -1.4 -.2 -3.6 2 -2.6 M9 -44 c-1.8 -1.4 -.2 -3.6 2 -2.6" />
        </g>
        <path d="M-3 -44.6 C3 -47.6 11 -47.8 19 -45.6" fill="none" stroke={woolLit} strokeWidth="2.4" strokeLinecap="round" />
      </g>
      <path d={SHEEP_BODY} fill="none" {...ink()} />
      <g transform="translate(-15 -33) scale(1.25) translate(14.6 30)">
      {/* ears, the face, and its cap of wool */}
      <path d="M-21.4 -33.2 C-25.4 -34.8 -29.2 -33.8 -30.4 -31.2 C-28.4 -29.2 -24.8 -29.4 -22.2 -30.4 Z" fill={face} {...ink(1.7)} />
      <path d="M-25 -32.4 C-26.6 -32.6 -27.8 -32.2 -28.4 -31.4" fill="none" stroke={earIn} strokeWidth="1.3" strokeLinecap="round" />
      <path d="M-7.8 -33.2 C-3.8 -34.8 0 -33.8 1.2 -31.2 C-0.8 -29.2 -4.4 -29.4 -7 -30.4 Z" fill={face} {...ink(1.7)} />
      <path d={SHEEP_FACE} fill={face} />
      <path d="M-8.2 -33 C-7.4 -28 -9 -23.6 -13 -21.6 C-10 -21.8 -7.6 -24.6 -7 -29 C-6.8 -30.6 -7.2 -32 -8.2 -33 Z" fill={faceShade} />
      <path d={SHEEP_FACE} fill="none" {...ink()} />
      <path d={SHEEP_CAP} fill={wool} {...ink(1.8)} />
      <path d="M-18 -40.6 c1.4 -1.2 3 -1.2 4.2 0 M-12.4 -40.4 c1.2 -1 2.6 -1 3.6 .2" fill="none" stroke={woolShade} strokeWidth="1.2" strokeLinecap="round" />
      <Eye x={-17.6} y={-29.6} r={1.35} />
      <Eye x={-11.6} y={-29.6} r={1.35} />
      <Blush x={-19.4} y={-25.6} r={1.9} />
      <Blush x={-9.8} y={-25.6} r={1.9} />
      <path d="M-16 -25 C-15.2 -24 -14 -24 -13.2 -25" fill="none" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    </g>
  )
}
function SheepArt(l: Look) {
  const { t, id, url } = kit(l, 'sheep')
  return (
    <g>
      <g transform="translate(-26 -5.4) scale(.94)">{oneSheep(id, url, t, 'a')}</g>
      <g transform="translate(26.4 0)">{oneSheep(id, url, t, 'b')}</g>
    </g>
  )
}

// ----- the tambourine: lying tilted on the sand, a wooden hoop, a cream skin, pairs of silver jingles -----
function TambourineArt(l: Look) {
  const { t, id, url } = kit(l, 'tambourine')
  const [hoop, hoopShade, hoopLit] = [t('#D9893E'), t('#AE6528'), t('#F1B461')]
  const [skin, skinShade, metal, metalShade, metalLit] = [t('#F8ECD6'), t('#E6D2B0'), t('#B9BCC8'), t('#868A9B'), t('#F1F2F6')]
  // jingles on the hoop's side: angle round the rim (0 is the right, 90 the front)
  const jingles = [-14, 26, 66, 114, 154, 194]
  const at = (deg: number): [number, number] => {
    const a = (deg * Math.PI) / 180
    return [Math.cos(a) * 28.6, -25.4 + Math.sin(a) * 19.4]
  }
  return (
    <g>
      <defs>
        <clipPath id={id('mouth')}>
          <ellipse cx="0" cy="-28" rx="23.4" ry="15" />
        </clipPath>
      </defs>
      <g transform="rotate(-9 0 -25)">
        {/* the hoop's side, then its top */}
        <path d="M-28.6 -28 A28.6 19.6 0 0 0 28.6 -28 L28.6 -22 A28.6 19.6 0 0 1 -28.6 -22 Z" fill={hoopShade} {...ink()} />
        <path d="M-24 -10.4 C-14 -3.6 14 -3.6 24 -10.4" fill="none" stroke={hoop} strokeWidth="1.6" strokeLinecap="round" opacity=".8" />
        <ellipse cx="0" cy="-28" rx="28.6" ry="19.6" fill={hoop} {...ink()} />
        <path d="M-24.8 -36 C-17 -45 10 -47.6 22 -39.4" fill="none" stroke={hoopLit} strokeWidth="2.2" strokeLinecap="round" />
        {/* the skin, with the far inside of the hoop showing above it */}
        <ellipse cx="0" cy="-28" rx="23.4" ry="15" fill={hoopShade} />
        <g clipPath={url('mouth')}>
          <ellipse cx="0" cy="-25.6" rx="23.4" ry="15" fill={skinShade} />
          <ellipse cx="1.4" cy="-24.4" rx="20.4" ry="12.4" fill={skin} />
          <path d="M-12 -21 C-8 -15.6 4 -14.6 12 -17.4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".7" />
        </g>
        <ellipse cx="0" cy="-28" rx="23.4" ry="15" fill="none" {...ink(1.7)} />
        {jingles.map((deg) => {
          const [x, y] = at(deg)
          return (
            <g key={deg}>
              <rect x={x - 3.6} y={y - 2} width="7.2" height="4" rx="1.4" fill="#5A3A20" />
              <ellipse cx={x} cy={y} rx="4.3" ry="3.7" fill={metal} {...ink(1.6)} />
              <path d={`M${x - 2.6} ${y + 1.2} C${x - 1} ${y + 2.6} ${x + 1.8} ${y + 2.4} ${x + 3} ${y + 0.6}`} fill="none" stroke={metalShade} strokeWidth="1.2" strokeLinecap="round" />
              <ellipse cx={x - 1.2} cy={y - 1.3} rx="1.4" ry=".9" fill={metalLit} />
            </g>
          )
        })}
      </g>
    </g>
  )
}

// ----- the donkey: grey, facing left, long ears, a pale muzzle, a dark mane, a red saddle blanket -----
const DONKEY_BODY =
  'M-10 -56.4 C-2 -59.8 14 -59.8 25 -58.4 C32.6 -57.4 36.6 -51.8 36.2 -44.2 C35.8 -36.6 31.6 -31.6 25 -31.2 C14 -30.4 2 -30.4 -6 -31.4 C-13 -32.2 -17 -37.2 -17 -43.2 C-17 -48.2 -14 -53.2 -10 -56.4 Z'
const DONKEY_HEAD =
  'M-12.2 -74.2 C-10.8 -69 -11.6 -63 -14.2 -59 C-16.2 -53 -21.2 -49.4 -27.2 -49.4 C-33.2 -49.4 -37.8 -53 -37.8 -58 C-37.8 -61.6 -35.8 -64.2 -33.8 -65.6 C-33.8 -71.2 -30.2 -76.2 -24.6 -77.2 C-19 -78.2 -13.6 -77.2 -12.2 -74.2 Z'
function DonkeyArt(l: Look) {
  const { t, id, url } = kit(l, 'donkey')
  const [coat, shade, lit] = [t('#8C8199'), t('#6D6280'), t('#A9A0B6')]
  const [muzzle, muzzleShade, mane, hoof, earIn] = [t('#EBDAD6'), t('#CDB6B4'), t('#4D4257'), t('#3D3344'), t('#5B4F66')]
  const [red, redShade, redLit] = [t('#C8412F'), t('#972D22'), t('#E2654C')]
  const legs = [
    { x: -5.6, w: 6.6, far: true },
    { x: 16.4, w: 6.6, far: true },
    { x: -14.2, w: 7.6, far: false },
    { x: 24.2, w: 7.6, far: false },
  ]
  return (
    <g>
      <defs>
        <clipPath id={id('body')}>
          <path d={DONKEY_BODY} />
        </clipPath>
        <clipPath id={id('head')}>
          <path d={DONKEY_HEAD} />
        </clipPath>
      </defs>
      {legs.map((g, i) => {
        const p = leg(g.x, g.w, -30, 0.6)
        return (
          <g key={i}>
            <path d={p.d} fill={g.far ? shade : coat} />
            <path d={p.hoof(4.2)} fill={hoof} />
            {!g.far && <path d={`M${g.x + 1.6} -24 L${g.x + 1.8} -8`} stroke={lit} strokeWidth="1.1" strokeLinecap="round" opacity=".8" />}
            <path d={p.d} fill="none" {...ink()} />
          </g>
        )
      })}
      <g transform="translate(0 6)">
      {/* the tail, with its dark tuft */}
      <path d="M34.6 -52.6 C38.6 -48.6 39.6 -42 39.2 -36 C39 -33.4 39.6 -31.6 40.4 -30.4" fill="none" stroke={INK} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M34.6 -52.6 C38.6 -48.6 39.6 -42 39.2 -36 C39 -33.4 39.6 -31.6 40.4 -30.4" fill="none" stroke={shade} strokeWidth="2" strokeLinecap="round" />
      <path d="M38.4 -33.4 C36.8 -29.8 37.6 -26.4 39.8 -24.6 C41.8 -26.8 42.4 -30.2 40.8 -33.4 Z" fill={mane} {...ink(1.6)} />
      {/* the neck, then the body over it */}
      <path d="M-15.6 -44 C-19 -51 -21 -58 -22.2 -64.4 L-11 -70.4 C-9.6 -63.4 -7.4 -58.8 -3.6 -55.2 Z" fill={coat} {...ink()} />
      <path d={DONKEY_BODY} fill={coat} />
      <g clipPath={url('body')}>
        <path d="M-20 -38 C-6 -34.6 16 -34.4 40 -39 L40 -28 L-20 -28 Z" fill={shade} />
        <path d="M-12 -52.6 C-6 -56.4 2 -57.4 8 -57.6" fill="none" stroke={lit} strokeWidth="2.4" strokeLinecap="round" />
        <path d="M28 -55.4 C32 -53 34 -49 34.4 -45" fill="none" stroke={lit} strokeWidth="2" strokeLinecap="round" opacity=".8" />
      </g>
      <path d={DONKEY_BODY} fill="none" {...ink()} />
      {/* the saddle blanket */}
      <path d="M-1.4 -58.8 C6 -60.4 17 -60.4 25 -58.8 L26.4 -38.6 C18 -37 6 -37 -1 -38.6 Z" fill={red} {...ink()} />
      <path d="M0.8 -55.6 C7 -56.8 16.6 -56.8 23 -55.6 L24 -41 C17 -39.8 7 -39.8 1.2 -41 Z" fill="none" stroke={redShade} strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M1 -57.6 C8 -58.8 16 -58.8 22 -57.8" fill="none" stroke={redLit} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M2 -40.2 C8 -39 16 -39 24 -40.2 L24.6 -38.4 C17 -37.2 7 -37.2 0 -38.4 Z" fill={redShade} opacity=".7" />
      {/* the mane, in tufts down the neck */}
      <path d="M-12.4 -75.6 C-9.2 -73.6 -7.4 -71 -8.4 -68 C-5.4 -67 -4.2 -64 -5.6 -61.6 C-2.8 -60.6 -1.8 -57.8 -3 -55.6 C-5.4 -57 -8.4 -60.4 -10.4 -64.4 C-11.8 -67.8 -12.8 -71.6 -12.4 -75.6 Z" fill={mane} {...ink(1.7)} />
      {/* ears: the far one behind the head, the near one in front */}
      <path d="M-17.6 -75 C-16.2 -82 -12.8 -89 -8.4 -92.2 C-7.2 -86.2 -9.4 -79 -13.8 -72.8 Z" fill={shade} {...ink(1.8)} />
      <path d="M-10.6 -87.4 C-9.6 -89.4 -8.8 -90.8 -8.4 -92.2 C-7.8 -90 -8 -88 -8.6 -86 Z" fill={mane} />
      <path d={DONKEY_HEAD} fill={coat} />
      <g clipPath={url('head')}>
        <path d="M-38.4 -59 C-36.4 -62.6 -31.2 -63.6 -26.2 -63.2 C-21.2 -62.8 -16.6 -61.2 -15 -57 L-15 -45 L-38.4 -45 Z" fill={muzzle} />
        <path d="M-38.4 -54 C-34 -51 -26 -50.6 -18 -53 L-18 -45 L-38.4 -45 Z" fill={muzzleShade} />
        <path d="M-16.4 -73.4 C-15 -70.4 -15 -67 -16 -64" fill="none" stroke={lit} strokeWidth="1.8" strokeLinecap="round" />
      </g>
      <path d={DONKEY_HEAD} fill="none" {...ink()} />
      <path d="M-30.4 -73.6 C-34.4 -79.6 -35.6 -87.2 -33.2 -93.2 C-29.2 -89.8 -26.2 -82.2 -25.8 -75.6 Z" fill={coat} {...ink(1.8)} />
      <path d="M-30.4 -76.6 C-32.4 -81.4 -32.8 -86.4 -32.2 -89.8 C-30.4 -86.4 -29 -81.6 -28.6 -77.2 Z" fill={earIn} />
      <path d="M-33.4 -91 C-33.6 -91.8 -33.4 -92.6 -33.2 -93.2 C-32.2 -92.4 -31.4 -91.4 -30.8 -90.4 Z" fill={mane} />
      <Eye x={-22.4} y={-67.4} r={1.7} />
      <Blush x={-19.2} y={-62.4} r={2.3} />
      <ellipse cx="-34" cy="-56.4" rx=".9" ry="1.3" fill={t('#8E6E6C')} />
      <ellipse cx="-27.8" cy="-57" rx=".9" ry="1.3" fill={t('#8E6E6C')} />
      <path d="M-32.6 -52.6 C-30.8 -51.4 -28.4 -51.4 -26.8 -52.8" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
      </g>
    </g>
  )
}

// ----- the rug: lying flat on the sand, seen at a slant; red with a gold border, a medallion, fringed ends -----
// The rug is drawn flat in a 100 × 60 box, then laid on the ground with one matrix (a parallelogram: its corners
// are below in CORNERS), so its pattern follows the slant; the outline and the fringe are drawn after, untilted.
const RUG_TILT = 'matrix(.76 .14 -.8 .4333 0 -23)'
const RUG_CORNERS: [number, number][] = [
  [-62, -17], // left
  [-14, -43], // back
  [62, -29], // right
  [14, -3], // front
]
function RugArt(l: Look) {
  const { t } = kit(l, 'rug')
  const [red, field, deep, gold, cream] = [t('#B4402E'), t('#C5503A'), t('#8C2A22'), t('#E6AE57'), t('#F5E6C8')]
  const [L, B, R, F] = RUG_CORNERS
  const edge = `M${L[0]} ${L[1]} L${B[0]} ${B[1]} L${R[0]} ${R[1]} L${F[0]} ${F[1]} Z`
  // tassels along the two short ends (left–back and front–right), pointing out
  const tassels = (a: [number, number], b: [number, number], out: [number, number]) =>
    Array.from({ length: 11 }, (_, i) => {
      const u = (i + 0.5) / 11
      const [x, y] = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]
      return `M${x.toFixed(1)} ${y.toFixed(1)} l${(out[0] * 2.8).toFixed(1)} ${(out[1] * 2.8).toFixed(1)}`
    }).join(' ')
  const fringe = `${tassels(L, B, [-0.476, -0.879])} ${tassels(F, R, [0.476, 0.879])}`
  return (
    <g>
      <path d={fringe} stroke={t('#7A3A22')} strokeWidth="2.6" strokeLinecap="round" />
      <path d={fringe} stroke={t('#F0C68E')} strokeWidth="1.3" strokeLinecap="round" />
      <g transform={RUG_TILT}>
        <rect x="-50" y="-30" width="100" height="60" fill={red} />
        <rect x="-44" y="-24" width="88" height="48" fill="none" stroke={gold} strokeWidth="3.2" />
        <rect x="-40" y="-20" width="80" height="40" fill={field} />
        <rect x="-37" y="-17" width="74" height="34" fill="none" stroke={deep} strokeWidth="1.2" />
        {/* the border's little marks */}
        <g fill={cream} opacity=".85">
          {[-38, -26, -14, -2, 10, 22, 34].map((x) => (
            <g key={x}>
              <rect x={x} y="-28.2" width="4" height="2.2" rx="1" />
              <rect x={x} y="26" width="4" height="2.2" rx="1" />
            </g>
          ))}
          {[-16, -4, 8].map((y) => (
            <g key={y}>
              <rect x="-48.2" y={y} width="2.2" height="4" rx="1" />
              <rect x="46" y={y} width="2.2" height="4" rx="1" />
            </g>
          ))}
        </g>
        {/* the medallion and the motifs either side */}
        <path d="M-24 0 L0 -13 L24 0 L0 13 Z" fill={deep} stroke={gold} strokeWidth="1.6" strokeLinejoin="round" />
        <path d="M-12 0 L0 -6.4 L12 0 L0 6.4 Z" fill={gold} />
        <path d="M-5 0 L0 -2.6 L5 0 L0 2.6 Z" fill={deep} />
        <path d="M-34 0 L-29 -5 L-24 0 L-29 5 Z M24 0 L29 -5 L34 0 L29 5 Z" fill={gold} />
        <path d="M-30 -12 l4 3 l4 -3 l4 3 l4 -3 M10 -12 l4 3 l4 -3 l4 3 l4 -3 M-30 12 l4 -3 l4 3 l4 -3 l4 3 M10 12 l4 -3 l4 3 l4 -3 l4 3" fill="none" stroke={gold} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" opacity=".85" />
        {/* light across the near half */}
        <path d="M-50 30 L50 30 L50 14 C20 18 -20 18 -50 10 Z" fill="#fff" opacity=".07" />
      </g>
      <path d={edge} fill="none" {...ink()} />
    </g>
  )
}

// ----- the spring: a pool of blue water, boulders round its far side, a pale lip of wet sand -----
const POOL = 'M-60 -24 C-54 -33 -36 -36 -14 -35 C8 -36.6 36 -37 58 -33 C70 -30.6 74 -22 68 -15 C61 -8 40 -6.6 18 -7 C-4 -7.6 -26 -6 -44 -8.6 C-58 -10.6 -65 -17 -60 -24 Z'
const rock = (x: number, y: number, rx: number, ry: number) =>
  `M${x - rx} ${y} C${x - rx} ${y - ry * 0.85} ${x - rx * 0.6} ${y - ry * 1.15} ${x - rx * 0.05} ${y - ry * 1.1} C${x + rx * 0.55} ${y - ry * 1.05} ${x + rx} ${y - ry * 0.8} ${x + rx} ${y - ry * 0.1} C${x + rx} ${y + ry * 0.35} ${x + rx * 0.5} ${y + ry * 0.45} ${x} ${y + ry * 0.42} C${x - rx * 0.5} ${y + ry * 0.45} ${x - rx} ${y + ry * 0.35} ${x - rx} ${y} Z`
const SPRING_ROCKS: [number, number, number, number][] = [
  [-34, -34, 12, 7.6],
  [-13, -37, 11, 7],
  [30, -37, 11.4, 7.4],
  [8, -38, 12, 7.8],
  [50, -34.6, 12, 8.4],
  [-52, -27, 11, 8],
  [67, -26, 10, 8],
  [-63, -12.6, 10, 7.6],
  [-47, -5.4, 8.6, 5.6],
  [72, -10, 7.6, 5.8],
]
function SpringArt(l: Look) {
  const { t, id, url } = kit(l, 'spring')
  const [stone, stoneShade, stoneLit] = [t('#A88D7B'), t('#83695A'), t('#C6AE9A')]
  const [deepW, water, light, foam] = [t('#3D7DB8'), t('#5AA4D6'), t('#A9DAF2'), t('#F1F3EC')]
  return (
    <g>
      <defs>
        <linearGradient id={id('water')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={deepW} />
          <stop offset=".55" stopColor={water} />
          <stop offset="1" stopColor={t('#78BCE4')} />
        </linearGradient>
      </defs>
      {/* the pool: an outline, a pale lip, the water */}
      <path d={POOL} fill="none" stroke={INK} strokeWidth="9.4" strokeLinejoin="round" />
      <path d={POOL} fill="none" stroke={foam} strokeWidth="5.4" strokeLinejoin="round" />
      <path d={POOL} fill={url('water')} />
      <ellipse cx="22" cy="-17" rx="6" ry="2" fill={deepW} opacity=".7" />
      <g fill="none" stroke={light} strokeWidth="1.6" strokeLinecap="round">
        <path d="M-38 -21 C-34 -22.4 -29 -22.4 -25 -21 M-6 -14 C-1 -15.6 5 -15.6 10 -14 M30 -26 C34 -27.2 39 -27.2 43 -26 M44 -15 C47 -16 51 -16 54 -15" />
        <path d="M-16 -26 C-13 -27 -10 -27 -7 -26" opacity=".7" />
      </g>
      <path d="M-50 -12.4 C-30 -9.6 10 -9.6 50 -11" fill="none" stroke="#fff" strokeWidth="1.4" strokeLinecap="round" opacity=".45" />
      {/* boulders round the far side and the left */}
      {SPRING_ROCKS.map(([x, y, rx, ry], i) => (
        <g key={i}>
          <path d={rock(x, y, rx, ry)} fill={stoneShade} />
          <path d={rock(x - rx * 0.08, y - ry * 0.18, rx * 0.88, ry * 0.8)} fill={stone} />
          <path d={`M${x - rx * 0.62} ${y - ry * 0.5} C${x - rx * 0.4} ${y - ry * 0.95} ${x} ${y - ry * 1.02} ${x + rx * 0.3} ${y - ry * 0.9}`} fill="none" stroke={stoneLit} strokeWidth="1.6" strokeLinecap="round" />
          <path d={rock(x, y, rx, ry)} fill="none" {...ink()} />
        </g>
      ))}
    </g>
  )
}

// ----- lambs: a small pair, smooth and cream, big heads and floppy ears -----
const LAMB_BODY = 'M-9 -34.6 C-5.4 -38.4 3 -39 10.4 -38.4 C17.4 -37.8 21.6 -33.6 21.2 -27.6 C20.8 -21.8 17 -17.2 11 -17.2 C4.6 -17.2 -1.4 -17.2 -5.6 -18 C-10.6 -19 -12.8 -23.2 -12.4 -27.8 C-12.2 -30.6 -11 -33 -9 -34.6 Z'
const LAMB_HEAD = 'M-11.2 -52.4 C-4.6 -52.4 -0.4 -47.4 -0.8 -41.4 C-1.2 -35.4 -5.8 -31.6 -11.4 -31.6 C-17.4 -31.6 -22 -35.6 -22 -41.6 C-22 -47.6 -17.6 -52.4 -11.2 -52.4 Z'
function oneLamb(id: (s: string) => string, url: (s: string) => string, t: (h: string) => string, k: string) {
  const [fleece, shade, lit] = [t('#FBF0DC'), t('#EAD3B2'), t('#FFFAF0')]
  const [ear, earIn, hoof] = [t('#F4DDBE'), t('#EFB49C'), t('#C9A27E')]
  const legs = [
    { x: -2.4, w: 4.8, far: true },
    { x: 9.4, w: 4.8, far: true },
    { x: -8.6, w: 5.4, far: false },
    { x: 14.6, w: 5.4, far: false },
  ]
  return (
    <g>
      <defs>
        <clipPath id={id(`body${k}`)}>
          <path d={LAMB_BODY} />
        </clipPath>
        <clipPath id={id(`head${k}`)}>
          <path d={LAMB_HEAD} />
        </clipPath>
      </defs>
      {legs.map((g, i) => {
        const p = leg(g.x, g.w, -20, 0.3)
        return (
          <g key={i}>
            <path d={p.d} fill={g.far ? shade : fleece} />
            <path d={p.hoof(2.6)} fill={hoof} />
            <path d={p.d} fill="none" {...ink(1.8)} />
          </g>
        )
      })}
      <path d="M20.4 -32 C23 -33.6 25.2 -32.4 24.6 -29.8 C24.2 -27.8 22 -27.2 20.8 -28.2 Z" fill={fleece} {...ink(1.7)} />
      <path d={LAMB_BODY} fill={fleece} />
      <g clipPath={url(`body${k}`)}>
        <path d="M-16 -25.6 C-4 -22.4 10 -22.4 26 -26.4 L26 -14 L-16 -14 Z" fill={shade} />
        <path d="M-2 -37 C3 -38 9 -38 15 -37" fill="none" stroke={lit} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M3 -30 c-1.4 -1.2 0 -3 1.8 -2.2 M11 -28 c-1.4 -1.2 0 -3 1.8 -2.2" fill="none" stroke={shade} strokeWidth="1.2" strokeLinecap="round" />
      </g>
      <path d={LAMB_BODY} fill="none" {...ink()} />
      <g transform="translate(-10 -45) scale(1.15) translate(11.3 42)">
      {/* floppy ears, the head over them */}
      <path d="M-19.4 -46 C-24 -46.2 -27.8 -43.4 -28 -39.2 C-24.8 -38 -21.4 -39.8 -19.8 -42.6 Z" fill={ear} {...ink(1.7)} />
      <path d="M-22 -43.8 C-24 -43.4 -25.6 -42 -26.2 -40.4" fill="none" stroke={earIn} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M-3 -46.4 C1.6 -46.6 5.4 -43.8 5.6 -39.6 C2.4 -38.4 -1 -40.2 -2.6 -43 Z" fill={ear} {...ink(1.7)} />
      <path d={LAMB_HEAD} fill={fleece} />
      <g clipPath={url(`head${k}`)}>
        <path d="M-3 -46 C-1.6 -40 -3.6 -34.6 -9 -32.2 L0 -30 L0 -48 Z" fill={shade} />
        <path d="M-17.6 -48 C-15.6 -50.4 -12.6 -51.2 -10 -50.6" fill="none" stroke={lit} strokeWidth="2" strokeLinecap="round" />
      </g>
      <path d={LAMB_HEAD} fill="none" {...ink()} />
      <path d="M-14.6 -51.6 c.6 -1.8 2.4 -2.6 4 -1.8 c1.4 -1.2 3.2 -.8 3.8 .6" fill="none" stroke={INK} strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <Eye x={-15} y={-42} r={1.45} />
      <Eye x={-7.4} y={-42} r={1.45} />
      <Blush x={-16.8} y={-37.6} r={2} />
      <Blush x={-5.4} y={-37.6} r={2} />
      <path d="M-12.4 -37.2 C-11.6 -36.2 -10.4 -36.2 -9.6 -37.2" fill="none" stroke={INK} strokeWidth="1.1" strokeLinecap="round" />
      </g>
    </g>
  )
}
function LambsArt(l: Look) {
  const { t, id, url } = kit(l, 'lambs')
  return (
    <g>
      <g transform="translate(-22 -4) scale(.86)">{oneLamb(id, url, t, 'a')}</g>
      <g transform="translate(22 0)">{oneLamb(id, url, t, 'b')}</g>
    </g>
  )
}

/**
 * Each item's drawing for the full-screen camp (CampWorld) and Today's banner, with its size in its own units: `w`
 * wide and `h` tall (its outline included), its feet at (0 0) and `cx` the middle of it across. Each is drawn about
 * its slot's size in CampWorld, so it is scaled by about 1 there.
 */
export const CAMP_ART: Record<string, { draw: (l: Look) => ReactNode; w: number; h: number; cx: number }> = {
  lamp: { draw: LampArt, w: 42, h: 34, cx: 3.4 },
  jar: { draw: JarArt, w: 41, h: 55, cx: 0 },
  goat: { draw: GoatArt, w: 77, h: 60, cx: -2.6 },
  omer: { draw: OmerArt, w: 72, h: 52, cx: 0 },
  fire: { draw: FireArt, w: 72, h: 54, cx: 0 },
  banner: { draw: BannerArt, w: 48, h: 126, cx: 0 },
  sheep: { draw: SheepArt, w: 120, h: 56, cx: 0.4 },
  tambourine: { draw: TambourineArt, w: 68, h: 54, cx: 0 },
  donkey: { draw: DonkeyArt, w: 82, h: 89, cx: 2 },
  rug: { draw: RugArt, w: 128, h: 46, cx: 0 },
  spring: { draw: SpringArt, w: 156, h: 50, cx: 3 },
  lambs: { draw: LambsArt, w: 96, h: 61, cx: -0.2 },
}

/**
 * One item alone, for lists and the win card: the same drawing as the camp's, by day, in a viewBox drawn tight round
 * it (from CAMP_ART's w, h and cx) and fitted into the usual 26 × 24 box, so a small thing like the fire is as big as
 * a long one allows.
 */
export function CampItemIcon({ k, size = 40, faint = false }: { k: string; size?: number; faint?: boolean }) {
  const uid = useId()
  const art = CAMP_ART[k]
  if (!art) return null
  const pad = Math.max(art.w, art.h) * 0.04
  const vb = [art.cx - art.w / 2 - pad, -art.h - pad, art.w + pad * 2, art.h + pad * 2].map((n) => Math.round(n * 10) / 10)
  return (
    <svg viewBox={vb.join(' ')} width={size} height={size * (24 / 26)} aria-hidden="true" style={{ opacity: faint ? 0.25 : 1, filter: faint ? 'grayscale(1)' : undefined }}>
      <ellipse cx={art.cx} cy="0" rx={art.w * 0.4} ry={Math.max(1.5, art.w * 0.045)} fill={INK} opacity=".12" />
      {art.draw({ night: false, wood: '#8a6a45', cloth: '#fbf0cf', fur: '#8f7f6a', uid })}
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
