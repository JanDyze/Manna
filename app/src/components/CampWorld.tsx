import { useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { blendKeys } from './Scene'
import { CAMP_ART, type CampLook } from './CampItems'
import { CAMP_ITEMS, PALMS } from '../lib/challenges'
import './CampWorld.css'

/*
 * The camp, full screen (CampPage): one portrait picture of the whole camp, drawn for a phone. The drawing is laid
 * out on a 390 × 844 canvas (an iPhone's screen in points) with its foot on the bottom edge: a taller screen shows
 * more sky above it, a wider one a little more sand and dune at the sides (everything is drawn past both edges).
 *
 * Top to bottom: the sky (sun and clouds by day, the moon and stars at night, following the clock like the Scene on
 * Today); pink-sand mountains and dunes; Elim's palms along the horizon; two big goat-hair tents left and right, a
 * small one between them; then the sand, with manna everywhere, the things won in challenges each in its own spot
 * (CAMP_SLOTS), and the golden pot of manna at the front. KATY stands at the bottom left (placed by the page).
 */

// ---------- the canvas and how it fits a screen ----------

const CAMP_W = 390
const CAMP_H = 844

/** What part of the canvas a box of w × h pixels shows: from (x0, top), W × H units, s pixels per unit. */
export type CampFrame = { x0: number; top: number; W: number; H: number; s: number }

function campFrame(w: number, h: number): CampFrame {
  if (!w || !h) return { x0: 0, top: 0, W: CAMP_W, H: CAMP_H, s: 1 }
  // full width at least; never shorter than 760 units (wider screens show more of the sides instead)
  const H = Math.max(760, (CAMP_W * h) / w)
  const W = (H * w) / h
  // a tall screen shows more sky; a short one first loses a little sand under the pot, then some sky
  const top = H >= CAMP_H ? CAMP_H - H : Math.max(0, 800 - H)
  return { x0: CAMP_W / 2 - W / 2, top, W, H, s: w / W }
}

/**
 * Where each thing won stands, in canvas units: x across the middle of it, y where it touches the sand, w how wide
 * it is drawn and h about how tall (the label points at its top). Laid out as in the reference picture: by the left
 * tent the lamp, the jar and the goat; the sheep, the banner and the donkey on the right; the basket, the fire and
 * the tambourine in the middle and left; the rug, the spring and the lambs further forward. They fill the sand
 * between the tents and KATY as in the picture: most are drawn at 1.0 to 1.2 times their art's own units, so the
 * 2-unit outline lands at 2 to 2.4px on a phone.
 */
export const CAMP_SLOTS: Record<string, { x: number; y: number; w: number; h: number }> = {
  lamp: { x: 30, y: 396, w: 53, h: 44 },
  jar: { x: 90, y: 408, w: 50, h: 64 },
  goat: { x: 157, y: 411, w: 83, h: 62 },
  omer: { x: 58, y: 468, w: 86, h: 62 },
  fire: { x: 168, y: 477, w: 90, h: 68 },
  banner: { x: 306, y: 384, w: 50, h: 132 },
  sheep: { x: 251, y: 450, w: 127, h: 66 },
  tambourine: { x: 46, y: 531, w: 79, h: 62 },
  donkey: { x: 353, y: 458, w: 86, h: 95 },
  rug: { x: 154, y: 542, w: 143, h: 50 },
  spring: { x: 320, y: 538, w: 190, h: 58 },
  lambs: { x: 333, y: 581, w: 119, h: 72 },
}

type Box = { x: number; y: number; w: number; h: number }

/** The invisible patch that takes a tap on a thing: its slot, at least 48 × 52 units (a finger), from just below its feet. */
function hitBox(key: string): Box {
  const s = CAMP_SLOTS[key]
  const w = Math.max(s.w, 48)
  const h = Math.max(s.h, 40) + 12
  return { x: s.x - w / 2, y: s.y - h + 6, w, h }
}

/** What's left of box a outside box b: up to four bands round it (all of a when they don't meet). */
function boxMinus(a: Box, b: Box): Box[] {
  const [l, r, t, btm] = [Math.max(a.x, b.x), Math.min(a.x + a.w, b.x + b.w), Math.max(a.y, b.y), Math.min(a.y + a.h, b.y + b.h)]
  if (l >= r || t >= btm) return [a]
  return [
    { x: a.x, y: a.y, w: a.w, h: t - a.y },
    { x: a.x, y: btm, w: a.w, h: a.y + a.h - btm },
    { x: a.x, y: t, w: l - a.x, h: btm - t },
    { x: r, y: t, w: a.x + a.w - r, h: btm - t },
  ].filter((p) => p.w > 0 && p.h > 0)
}

/**
 * Where a tap on a thing lands, as boxes in canvas units. The lambs stand in front of the spring, so once they are
 * there the spring keeps only the part of its patch round theirs: a tap never has two things under it.
 */
export function campHit(key: string, shown: (k: string) => boolean): Box[] {
  const box = hitBox(key)
  return key === 'spring' && shown('lambs') ? boxMinus(box, hitBox('lambs')) : [box]
}

/** KATY's feet, and how big her drawing's box is, in canvas units (the page places her over the picture). */
export const KATY_SPOT = { x: 114, y: 740, size: 236 }
/** The golden pot of manna: its foot, in canvas units. */
const POT = { x: 306, y: 719 }

// ---------- colour over the day ----------

// each keyframe: the same list of colours, in the order of NAMES
const NAMES = [
  'sky0', 'sky1', 'sky2', 'haze',
  'mtFar', 'mtFarLit', 'mtFarShade', 'mtNear', 'mtNearLit', 'mtNearShade',
  'dune0', 'dune1', 'dune2', 'duneLit',
  'sand0', 'sand1', 'sand2', 'speck', 'ripple',
  'tent', 'tentLit', 'tentShade', 'tentEdge', 'inside', 'wood', 'woodShade',
  'palm', 'palmLit', 'palmShade', 'trunk', 'trunkLit', 'trunkShade', 'nut',
  'grass', 'grassLit', 'grassShade', 'stone', 'stoneLit', 'stoneShade',
  'flake', 'flakeShade', 'cloud', 'cloudShade', 'ink', 'shadow',
] as const
type Tones = Record<(typeof NAMES)[number], string>

// by day: a pale warm sky, pink-sand mountains, orange-tan sand (as in the reference picture)
const DAY = [
  '#86c1ea', '#bfe0f1', '#f6ead0', '#f7e6cc',
  '#d9b9c1', '#e8cfcd', '#c8a1ad', '#e4b5a2', '#f0cdb7', '#cf9c93',
  '#f2d6a6', '#edc68e', '#e8bb7d', '#f9e6c2',
  '#f6cf92', '#efb874', '#e4a25d', '#cf8c50', '#fbe2b2',
  '#4f3631', '#6e4c42', '#382521', '#8a6450', '#2c1d19', '#c48d56', '#8f6036',
  '#6a803c', '#8fa452', '#4a6130', '#9b7149', '#bf9363', '#6c4b2f', '#7a5130',
  '#7f9b45', '#a9c063', '#5a7531', '#bba491', '#d8c6b1', '#8d7767',
  '#fdf3dc', '#e3bd86', '#ffffff', '#d5e7f3', '#3f2c1b', '#8c5a2b',
]
// dawn and dusk: the same land, warmer, under a pink sky
const DUSK = [
  '#56649d', '#dd9a8f', '#f8c48b', '#f3c6a0',
  '#9e7a93', '#b8919e', '#87667f', '#c38c88', '#dba595', '#9d6c76',
  '#e2b08a', '#d9a27e', '#cf9570', '#f4cfa6',
  '#eabd8c', '#e0a979', '#d09469', '#b87d57', '#f4d1a6',
  '#45302d', '#62443b', '#2e201d', '#7b5646', '#271a17', '#a87649', '#74502f',
  '#5a6d3c', '#7e924e', '#3e4f2c', '#836141', '#a27b52', '#5a412b', '#694830',
  '#6f8042', '#90a256', '#506032', '#a89089', '#c5aa9d', '#7d6765',
  '#fbeed8', '#d9ad8a', '#ffe3d2', '#e6aa9c', '#3f2c1b', '#6e3f2a',
]
const DAWN_SKY = ['#6a7cb4', '#e9b2a6', '#fbd9aa', '#f7d4ae']
// night: deep navy sky, periwinkle hills, warm mauve sand going bluer toward the front; the camp in cool tones
const NIGHT = [
  '#121a43', '#1f2b68', '#38468a', '#2f3b78',
  '#3c4379', '#4a5289', '#30366a', '#4a4f81', '#585e8f', '#3a3e6d',
  '#5c5b84', '#65628a', '#6b668c', '#7a7699',
  '#94768a', '#8f7287', '#84729a', '#6a5070', '#a68da6',
  '#2f2a34', '#46404c', '#1f1b24', '#5a5060', '#1d1820', '#6e5848', '#4a3a31',
  '#22314b', '#30445f', '#18233a', '#2c3149', '#3c425d', '#1d2136', '#262a3e',
  '#3e5b52', '#567467', '#2b4140', '#6d6681', '#878099', '#524b66',
  '#e2d3da', '#7d6680', '#3c4773', '#2b355f', '#2a1f1a', '#1a1530',
]
const withSky = (land: string[], sky: string[]) => [...sky, ...land.slice(sky.length)]
const KEYS: [number, string[]][] = [
  [0, NIGHT],
  [4.7, NIGHT],
  [6, withSky(DUSK, DAWN_SKY)],
  [7.6, DAY],
  [16.4, DAY],
  [18, DUSK],
  [19.7, NIGHT],
  [24, NIGHT],
]
function tones(hour: number): Tones {
  const c = blendKeys(KEYS, hour)
  return Object.fromEntries(NAMES.map((n, i) => [n, c[i]])) as Tones
}

/** How dark it is: 0 by day, 1 at night, in between at dawn and dusk. */
export function campDark(hour: number) {
  const h = ((hour % 24) + 24) % 24
  if (h >= 7.4 && h <= 16.6) return 0
  if (h >= 19.6 || h <= 4.8) return 1
  if (h < 12) return (7.4 - h) / 2.6
  return (h - 16.6) / 3
}

// ---------- drawing helpers ----------

type P = [number, number]
const f = (n: number) => (Math.round(n * 10) / 10).toString()

/** A smooth curve through the points (Catmull-Rom, as cubic Béziers): the hand-drawn shapes are built from this. */
function smooth(pts: P[], closed = false): string {
  const n = pts.length
  const at = (i: number) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))])
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)]
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`
  }
  return closed ? `${d}Z` : d
}

/** a mixed toward b by t (0–1); each colour #rrggbb or rgb(r g b), as the tones come. */
function mix(a: string, b: string, t: number): string {
  const rgb = (c: string) => {
    if (c[0] === '#') {
      const n = parseInt(c.slice(1), 16)
      return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
    }
    return (c.match(/[\d.]+/g) ?? ['0', '0', '0']).slice(0, 3).map(Number)
  }
  const [x, y] = [rgb(a), rgb(b)]
  return `rgb(${x.map((v, i) => Math.round(v * (1 - t) + y[i] * t)).join(' ')})`
}

function rng(seed: number) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

/** A small irregular lump (a flake, a pebble, a stone), about r across, flattened by `flat`. */
function lump(r: () => number, cx: number, cy: number, rad: number, flat = 0.62, bumps = 6): string {
  const pts: P[] = []
  const turn = r() * Math.PI
  for (let i = 0; i < bumps; i++) {
    const a = turn + (i / bumps) * Math.PI * 2
    const k = 0.78 + r() * 0.36
    pts.push([cx + Math.cos(a) * rad * k, cy + Math.sin(a) * rad * k * flat])
  }
  return smooth(pts, true)
}

// ---------- palms ----------

type Palm = { x: number; y: number; h: number; lean: number; flip?: boolean; seed: number }

/**
 * A date palm: a tapering trunk with its rings, curving a little, and a crown of soft arching fronds (each frond a
 * midrib with leaflets hanging from it), a few dates under the crown.
 */
function palmArt(p: Palm) {
  const r = rng(p.seed)
  const { x, y, h, lean } = p
  const top: P = [x + lean, y - h]
  const bend = (r() - 0.5) * h * 0.16
  const centre = (t: number): P => {
    // a gentle S: the trunk leaves the ground upright and leans into its crown
    const u = 1 - t
    const c1: P = [x + bend * 0.2, y - h * 0.35]
    const c2: P = [x + lean * 0.7 + bend, y - h * 0.72]
    return [
      u * u * u * x + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * top[0],
      u * u * u * y + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * top[1],
    ]
  }
  const wb = Math.max(1.6, h * 0.065)
  const wt = Math.max(1.1, h * 0.04)
  const left: P[] = []
  const right: P[] = []
  const mid: P[] = []
  const N = 8
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const a = centre(t)
    const b = centre(Math.min(1, t + 0.01))
    const c = centre(Math.max(0, t - 0.01))
    const dx = b[0] - c[0]
    const dy = b[1] - c[1]
    const len = Math.hypot(dx, dy) || 1
    // a little flare at the foot
    const w = (wb + (wt - wb) * t) * (t < 0.12 ? 1 + (0.12 - t) * 3 : 1)
    left.push([a[0] + (dy / len) * w, a[1] - (dx / len) * w])
    right.push([a[0] - (dy / len) * w, a[1] + (dx / len) * w])
    mid.push(a)
  }
  const trunk = smooth([...left, ...right.slice().reverse()], true)
  const shade = smooth([...mid.map((m, i): P => [m[0] * 0.35 + right[i][0] * 0.65, m[1] * 0.35 + right[i][1] * 0.65]), ...right.slice().reverse()], true)
  const lit = smooth([...left, ...mid.map((m, i): P => [m[0] * 0.55 + left[i][0] * 0.45, m[1] * 0.55 + left[i][1] * 0.45]).reverse()], true)
  // rings: shallow chevrons across the trunk
  const rings: string[] = []
  if (h > 34) {
    const n = Math.round(h / 7)
    for (let i = 1; i < n; i++) {
      const t = i / n
      const a = centre(t)
      const w = wb + (wt - wb) * t
      rings.push(`M${f(a[0] - w * 0.9)} ${f(a[1] - w * 0.25)}Q${f(a[0])} ${f(a[1] + w * 0.55)} ${f(a[0] + w * 0.9)} ${f(a[1] - w * 0.25)}`)
    }
  }

  // the crown: fronds all round, the ones behind darker, the ones in front lit on top
  const L = h * 0.5
  const fronds: { d: string; lit: string; rib: string; back: boolean }[] = []
  const spec: [number, number, number, boolean][] = [
    // angle (deg, 90 = up), length, droop, behind
    [118, 0.78, 0.5, true],
    [64, 0.8, 0.52, true],
    [92, 0.62, 0.35, true],
    [160, 1, 0.95, false],
    [22, 1, 0.95, false],
    [196, 0.84, 1.25, false],
    [-14, 0.86, 1.25, false],
    [138, 0.92, 0.72, false],
    [44, 0.94, 0.72, false],
  ]
  for (const [deg, k, droop, back] of spec) {
    const a = ((deg + (r() - 0.5) * 12) * Math.PI) / 180
    const len = L * k * (0.92 + r() * 0.16)
    const dir: P = [Math.cos(a), -Math.sin(a)]
    const sag = droop * (0.9 + r() * 0.2)
    const pt = (t: number): P => [top[0] + len * t * dir[0], top[1] + len * t * dir[1] + sag * len * t * t * 0.9]
    const width = len * 0.22
    const up: P[] = []
    const down: P[] = []
    const rib: P[] = []
    const M = 10
    for (let i = 0; i <= M; i++) {
      const t = i / M
      const p0 = pt(t)
      const p1 = pt(Math.min(1, t + 0.02))
      const p2 = pt(Math.max(0, t - 0.02))
      let nx = -(p1[1] - p2[1])
      let ny = p1[0] - p2[0]
      const nl = Math.hypot(nx, ny) || 1
      nx /= nl
      ny /= nl
      if (ny > 0) {
        nx = -nx
        ny = -ny
      }
      const w = width * Math.pow(Math.sin(Math.PI * Math.min(1, 0.06 + t * 0.94)), 0.75) * (1 - 0.25 * t)
      // leaflets: the lower edge hangs in a few soft lobes swept toward the tip; the upper edge is smooth
      const tooth = i % 2 === 1 && i < M - 1
      up.push([p0[0] + nx * w * 0.5, p0[1] + ny * w * 0.5])
      const lobe = tooth ? 1.08 : 0.66
      down.push([p0[0] - nx * w * lobe + dir[0] * w * (tooth ? 0.45 : 0), p0[1] - ny * w * lobe + w * (tooth ? 0.3 : 0)])
      rib.push(p0)
    }
    const d = smooth([...up, ...down.slice(1).reverse()], true)
    const litD = smooth([...up, ...rib.slice(1, -1).reverse()], true)
    fronds.push({ d, lit: litD, rib: smooth(rib.slice(0, -1)), back })
  }
  const nuts: string[] = []
  for (let i = 0; i < 3; i++) nuts.push(lump(r, top[0] + (i - 1) * h * 0.035, top[1] + h * 0.035 + (i === 1 ? h * 0.02 : 0), h * 0.032, 0.9, 5))
  return { trunk, shade, lit, rings, fronds, nuts, top }
}

function PalmTree({ p, c, ink, sway = 0 }: { p: Palm; c: Tones; ink?: boolean; sway?: number }) {
  const a = useMemo(() => palmArt(p), [p])
  const line = ink ? { stroke: c.ink, strokeWidth: Math.max(0.7, p.h * 0.014), strokeLinejoin: 'round' as const, strokeOpacity: 0.75 } : {}
  return (
    <g className="cw-palm" style={{ animationDelay: `${-sway}s`, transformOrigin: `${f(p.x)}px ${f(p.y)}px` }}>
      <path d={a.trunk} fill={c.trunk} {...line} />
      <path d={a.shade} fill={c.trunkShade} opacity=".85" />
      <path d={a.lit} fill={c.trunkLit} opacity=".55" />
      {a.rings.length > 0 && <path d={a.rings.join('')} fill="none" stroke={c.trunkShade} strokeWidth={Math.max(0.5, p.h * 0.012)} strokeLinecap="round" opacity=".8" />}
      <g className="cw-crown" style={{ transformOrigin: `${f(a.top[0])}px ${f(a.top[1])}px`, animationDelay: `${-sway * 1.3}s` }}>
        {a.fronds.filter((fr) => fr.back).map((fr, i) => (
          <path key={`b${i}`} d={fr.d} fill={c.palmShade} {...line} />
        ))}
        {a.nuts.map((d, i) => (
          <path key={`n${i}`} d={d} fill={c.nut} />
        ))}
        {a.fronds.filter((fr) => !fr.back).map((fr, i) => (
          <g key={`f${i}`}>
            <path d={fr.d} fill={c.palm} {...line} />
            <path d={fr.lit} fill={c.palmLit} opacity=".8" />
            <path d={fr.rib} fill="none" stroke={c.palmShade} strokeWidth={Math.max(0.4, p.h * 0.01)} strokeLinecap="round" opacity=".7" />
          </g>
        ))}
      </g>
    </g>
  )
}

/** A low fan palm or shrub on the dunes: a tuft of broad leaves. */
function bushArt(x: number, y: number, s: number, seed: number) {
  const r = rng(seed)
  const leaves: { d: string; lit: boolean }[] = []
  const n = 7
  for (let i = 0; i < n; i++) {
    const a = ((180 - 14 - (i / (n - 1)) * 152 + (r() - 0.5) * 10) * Math.PI) / 180
    const len = s * (0.75 + Math.sin((i / (n - 1)) * Math.PI) * 0.45 + r() * 0.15)
    const tip: P = [x + Math.cos(a) * len, y - Math.sin(a) * len * 0.9]
    const w = s * 0.16
    const nx = -Math.sin(a)
    const ny = -Math.cos(a)
    const mid: P = [x + Math.cos(a) * len * 0.5, y - Math.sin(a) * len * 0.5]
    leaves.push({
      d: `M${f(x - nx * w * 0.3)} ${f(y)}Q${f(mid[0] + nx * w)} ${f(mid[1] + ny * w)} ${f(tip[0])} ${f(tip[1])}Q${f(mid[0] - nx * w)} ${f(mid[1] - ny * w)} ${f(x + nx * w * 0.3)} ${f(y)}Z`,
      lit: i % 2 === 0,
    })
  }
  return leaves
}

function Bush({ x, y, s, seed, c, dry }: { x: number; y: number; s: number; seed: number; c: Tones; dry?: boolean }) {
  const leaves = useMemo(() => bushArt(x, y, s, seed), [x, y, s, seed])
  return (
    <g>
      {leaves.map((l, i) => (
        <path key={i} d={l.d} fill={dry ? (l.lit ? '#d39a62' : '#b97d4a') : l.lit ? c.grassLit : c.grass} opacity={dry ? 0.85 : 1} />
      ))}
    </g>
  )
}

/** A tuft of grass: a few blades, each a thin curved leaf, in three greens; outlined when it's near. */
function tuftArt(x: number, y: number, s: number, seed: number) {
  const r = rng(seed)
  const blades: { d: string; tone: 0 | 1 | 2 }[] = []
  const n = 6 + Math.floor(r() * 3)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const a = ((150 - t * 120 + (r() - 0.5) * 14) * Math.PI) / 180
    const len = s * (0.55 + Math.sin(t * Math.PI) * 0.55 + r() * 0.2)
    const bx = x + (t - 0.5) * s * 0.35
    const tip: P = [bx + Math.cos(a) * len, y - Math.sin(a) * len]
    const curl = (t - 0.5) * s * 0.35
    const w = s * 0.075
    const c1: P = [bx + Math.cos(a) * len * 0.5 - curl * 0.2, y - Math.sin(a) * len * 0.6]
    blades.push({
      d: `M${f(bx - w)} ${f(y)}Q${f(c1[0] - w)} ${f(c1[1])} ${f(tip[0] + curl * 0.15)} ${f(tip[1])}Q${f(c1[0] + w * 1.4)} ${f(c1[1] + w)} ${f(bx + w)} ${f(y)}Z`,
      tone: (i % 3) as 0 | 1 | 2,
    })
  }
  return blades
}

function Tuft({ x, y, s, seed, c, ink }: { x: number; y: number; s: number; seed: number; c: Tones; ink?: boolean }) {
  const blades = useMemo(() => tuftArt(x, y, s, seed), [x, y, s, seed])
  const fill = [c.grassShade, c.grass, c.grassLit]
  return (
    <g>
      <ellipse cx={x} cy={y + 0.5} rx={s * 0.45} ry={s * 0.09} fill={c.shadow} opacity=".16" />
      {[0, 1, 2].map((tone) =>
        blades
          .filter((b) => b.tone === tone)
          .map((b, i) => <path key={`${tone}-${i}`} d={b.d} fill={fill[tone]} stroke={ink ? c.ink : 'none'} strokeWidth={ink ? 0.7 : 0} strokeOpacity=".5" strokeLinejoin="round" />),
      )}
    </g>
  )
}

/** A stone half sunk in the sand: a lump, lit on top, a darker foot and a soft shadow. */
function Stone({ x, y, s, seed, c }: { x: number; y: number; s: number; seed: number; c: Tones }) {
  const d = useMemo(() => {
    const r = rng(seed)
    const body = lump(r, x, y - s * 0.3, s, 0.6, 7)
    const top = lump(r, x - s * 0.18, y - s * 0.48, s * 0.62, 0.42, 6)
    return { body, top }
  }, [x, y, s, seed])
  return (
    <g>
      <ellipse cx={x + s * 0.15} cy={y + s * 0.12} rx={s * 1.15} ry={s * 0.3} fill={c.shadow} opacity=".2" />
      <path d={d.body} fill={c.stone} stroke={c.ink} strokeWidth="1.1" strokeOpacity=".55" strokeLinejoin="round" />
      <path d={d.top} fill={c.stoneLit} opacity=".9" />
    </g>
  )
}

// ---------- what lies on the sand (the same every time) ----------

const FLAKES = (() => {
  const r = rng(91)
  const out: { d: string; sh: string; y: number }[] = []
  let guard = 0
  // small cream flakes, like thin chips lying on the sand: uneven, flattened, each with a soft shadow under it
  const chip = (cx: number, cy: number, rad: number) => {
    const pts: P[] = []
    const n = 5 + Math.floor(r() * 3)
    const turn = r() * Math.PI
    for (let i = 0; i < n; i++) {
      const a = turn + ((i + (r() - 0.5) * 0.5) / n) * Math.PI * 2
      const k = 0.6 + r() * 0.55
      pts.push([cx + Math.cos(a) * rad * k * 1.25, cy + Math.sin(a) * rad * k * 0.52])
    }
    return smooth(pts, true)
  }
  while (out.length < 300 && guard++ < 5000) {
    const y = 330 + Math.pow(r(), 0.85) * 500
    const x = -40 + r() * 470
    // not inside the pool's water or the pot (they'd only be hidden), nor in the clearing at KATY's feet
    if (x > 250 && x < 395 && y > 506 && y < 560) continue
    if (x > 250 && x < 362 && y > 610 && y < 724) continue
    const depth = (y - 330) / 500
    const rad = 1.5 + depth * 3.2 + r() * 1.1
    const cluster = r() < 0.4 ? 2 + Math.floor(r() * 3) : 1
    for (let k = 0; k < cluster; k++) {
      const cx = x + (k ? (r() - 0.5) * rad * 5 : 0)
      const cy = y + (k ? (r() - 0.5) * rad * 1.8 : 0)
      const rr = rad * (k ? 0.55 + r() * 0.35 : 1)
      out.push({ d: chip(cx, cy, rr), sh: chip(cx + rr * 0.2, cy + rr * 0.42, rr * 1.04), y: cy })
    }
  }
  return out
})()

const SPECKS = (() => {
  const r = rng(57)
  return Array.from({ length: 190 }, () => {
    const y = 312 + Math.pow(r(), 0.9) * 530
    const x = -50 + r() * 490
    const depth = (y - 312) / 530
    const rad = 1.6 + depth * 5.2 + r() * 2.2
    return { d: lump(r, x, y, rad, 0.36, 6), o: 0.4 + r() * 0.35 }
  })
})()

// wind ripples on the sand: long shallow curves, lighter than the sand
const RIPPLES = [
  'M-40 452 C 10 444 60 446 98 452',
  'M210 430 C 250 424 300 426 330 432',
  'M-30 612 C 20 604 70 606 110 614',
  'M180 642 C 230 634 280 636 318 644',
  'M150 780 C 200 772 260 772 300 780',
  'M330 818 C 360 812 400 812 440 818',
  'M-40 838 C 0 830 50 830 90 838',
  'M360 610 C 390 604 420 604 440 610',
]

const STARS = (() => {
  const r = rng(13)
  return Array.from({ length: 130 }, () => ({ x: -60 + r() * 510, y: -260 + r() * 520, s: 0.45 + r() * 0.85, d: r() * 6 }))
})()
// a few brighter ones as four-point sparkles
const SPARKLES: [number, number, number][] = [
  [62, 186, 4.6], [312, 120, 3.6], [150, 236, 3], [356, 214, 3.4], [24, 118, 3], [258, 64, 2.6], [196, 170, 2.4], [-20, 210, 3], [420, 150, 3],
]
const SPARKLE = (s: number) =>
  `M0 ${-s}C${f(s * 0.12)} ${f(-s * 0.22)} ${f(s * 0.22)} ${f(-s * 0.12)} ${s} 0C${f(s * 0.22)} ${f(s * 0.12)} ${f(s * 0.12)} ${f(s * 0.22)} 0 ${s}C${f(-s * 0.12)} ${f(s * 0.22)} ${f(-s * 0.22)} ${f(s * 0.12)} ${-s} 0C${f(-s * 0.22)} ${f(-s * 0.12)} ${f(-s * 0.12)} ${f(-s * 0.22)} 0 ${-s}Z`

// the horizon's own palms, always there: big ones either side behind the tents, smaller ones far off
const PALMS_FIXED: Palm[] = [
  { x: 118, y: 264, h: 52, lean: -4, seed: 3 },
  { x: 84, y: 258, h: 28, lean: 3, seed: 5 },
  { x: 331, y: 264, h: 36, lean: 4, seed: 7 },
  { x: 357, y: 250, h: 22, lean: -2, seed: 9 },
  { x: 196, y: 252, h: 16, lean: 2, seed: 15 },
]
const PALMS_SIDE: Palm[] = [
  { x: 22, y: 296, h: 94, lean: 10, seed: 21 },
  { x: 374, y: 286, h: 98, lean: -10, seed: 23 },
]

/**
 * Wins past the twelve items: a palm each (up to seventy), from a seeded list so each stands in the same place every
 * time: first along the horizon and up both sides, then filling in. All of them stand behind the tents and the
 * things on the sand, so none ever covers an item.
 */
export const GROVE: Palm[] = (() => {
  const r = rng(77)
  const out: Palm[] = []
  const taken = [...PALMS_FIXED, ...PALMS_SIDE]
  for (let tries = 0; out.length < PALMS && tries < 6000; tries++) {
    // the sides first, then the middle; further out as the grove grows
    const side = out.length % 3 !== 2
    const x = side ? (r() < 0.5 ? -30 + r() * 90 : 300 + r() * 120) : 40 + r() * 310
    const y = 246 + r() * (side ? 46 : 30)
    const near = (y - 246) / 46
    const h = 18 + near * 40 + r() * 10
    const crowded = [...taken, ...out].some((p) => Math.abs(p.x - x) < 10 + h * 0.12 && Math.abs(p.y - y) < 14)
    if (crowded && tries < 5000) continue
    out.push({ x, y, h, lean: (r() - 0.5) * 12, seed: 100 + out.length })
  }
  return out
})()

// ---------- the parts of the picture ----------

function Sky({ dark, hour, top, gid }: { dark: number; hour: number; top: number; gid: string }) {
  // the sun's arc from 6:00 to 18:00 and the moon's from 18:30 to 5:30 (as on Today), kept in the sky band
  // between the header and the mountains
  const high = top + 176
  const low = 250
  const sunT = (hour - 6) / 12
  const sun = sunT > -0.06 && sunT < 1.06 ? { x: 44 + sunT * 302, y: low - Math.sin(Math.PI * Math.max(0, Math.min(1, sunT))) * (low - high) } : null
  const moonH = hour >= 18.5 ? hour - 18.5 : hour + 5.5
  const moonT = moonH / 11
  const moon = hour >= 18.5 || hour < 5.5 ? { x: 70 + moonT * 250, y: low - 10 - Math.sin(Math.PI * moonT) * (low - 10 - high) } : null
  const starAlpha = Math.max(0, Math.min(1, (dark - 0.35) / 0.5))
  return (
    <g>
      <rect x="-200" y="-600" width="790" height="900" fill={`url(#${gid}-sky)`} />
      {starAlpha > 0 && (
        <g opacity={starAlpha}>
          {STARS.map((s, i) => (
            <circle key={i} className="cw-twinkle" cx={f(s.x)} cy={f(s.y)} r={f(s.s)} fill="#fbf3dc" style={{ animationDelay: `${f(s.d)}s` }} />
          ))}
          {SPARKLES.map(([x, y, s], i) => (
            <g key={`s${i}`} transform={`translate(${x} ${y + Math.min(0, top) * 0.5})`}>
              <circle r={s * 2.4} fill={`url(#${gid}-glow)`} opacity=".5" />
              <path className="cw-twinkle" d={SPARKLE(s)} fill="#fff8e4" style={{ animationDelay: `${i * 0.7}s`, animationDuration: '4.2s' }} />
            </g>
          ))}
        </g>
      )}
      {sun && dark < 0.85 && (
        <g transform={`translate(${f(sun.x)} ${f(sun.y)})`} opacity={1 - dark * 0.5}>
          <circle r="74" fill={`url(#${gid}-sunglow)`} />
          <g className="cw-rays">
            {Array.from({ length: 12 }, (_, i) => {
              const long = i % 2 === 0
              const r0 = 33
              const r1 = long ? 47 : 42
              return (
                <path
                  key={i}
                  transform={`rotate(${i * 30 + 15})`}
                  d={`M-2.6 ${-r0}C-3 ${-(r0 + r1) / 2} -1.7 ${-r1} 0 ${-r1}C1.7 ${-r1} 3 ${-(r0 + r1) / 2} 2.6 ${-r0}C1.6 ${-r0 + 1.4} -1.6 ${-r0 + 1.4} -2.6 ${-r0}Z`}
                  fill={`url(#${gid}-ray)`}
                />
              )
            })}
          </g>
          <circle r="25.5" fill={`url(#${gid}-sun)`} />
          <path d="M-15 -11 C-11 -18 -3 -21 4 -20 C-4 -17 -10 -13 -13 -6 Z" fill="#fffbe0" opacity=".55" />
        </g>
      )}
      {moon && dark > 0.4 && (
        <g transform={`translate(${f(moon.x)} ${f(moon.y)})`} opacity={Math.min(1, (dark - 0.4) / 0.4)}>
          <circle r="60" fill={`url(#${gid}-glow)`} opacity=".42" />
          <path d="M5 -19.4 C-7 -21 -19.6 -12 -19.6 1 C-19.6 13 -9.6 21 2 20.2 C10 19.6 16.6 15 19.2 8.6 C14 12.4 6 13 0 9 C-7 4.4 -8.4 -6 -3 -13 C-0.8 -16 2 -18.2 5 -19.4 Z" fill={`url(#${gid}-moon)`} />
          <path d="M-14 4 C-13 11 -7 15.6 0 16 C-6 13.6 -10.4 9.6 -12 3 Z" fill="#e8c873" opacity=".6" />
        </g>
      )}
      {dark < 0.7 && (
        <g opacity={1 - dark * 1.2} className="cw-clouds">
          {/* the small ones keep out of the sun's way */}
          {([
            [34, top + 150, 1.05, false],
            [352, top + 156, 0.9, true],
            [100, top + 204, 0.42, false],
            [296, top + 200, 0.5, true],
            [190, top + 214, 0.36, false],
          ] as [number, number, number, boolean][])
            .filter(([x, y, k]) => k > 0.8 || !sun || Math.hypot(x - sun.x, y - sun.y) > 80)
            .slice(0, 4)
            .map(([x, y, k, flip], i) => (
              <Cloud key={i} x={x} y={y} k={k} gid={gid} flip={flip} />
            ))}
        </g>
      )}
    </g>
  )
}

const CLOUD = 'M-52 0 C-60 -1 -61 -12 -50 -15 C-52 -28 -35 -35 -24 -26 C-20 -43 6 -47 13 -30 C21 -39 40 -35 40 -21 C52 -24 61 -10 51 -1 C49 1 46 1.5 43 1.5 L-46 1.5 C-49 1.5 -51 1 -52 0 Z'
function Cloud({ x, y, k, gid, flip }: { x: number; y: number; k: number; gid: string; flip?: boolean }) {
  return (
    <g transform={`translate(${x} ${f(y)}) scale(${flip ? -k : k} ${k})`}>
      <path d={CLOUD} fill={`url(#${gid}-cloud)`} />
      <path d="M-40 -14 C-38 -22 -29 -26 -22 -22 M-14 -30 C-10 -38 2 -40 8 -33" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".8" />
    </g>
  )
}

/** Mountains far off and the dunes in front of them: no outlines, lit on their left (sunward) faces. */
function Hills({ c }: { c: Tones }) {
  return (
    <g>
      {/* the far range, softest */}
      <path d="M-90 262 C-60 254 -34 236 -6 232 C14 229 30 238 46 244 C66 232 92 218 118 220 C138 222 152 236 166 242 C190 228 226 208 258 206 C280 205 300 222 318 232 C338 222 358 214 380 216 C404 218 436 236 480 252 V300 H-90 Z" fill={c.mtFar} />
      <path d="M258 206 C250 216 246 230 250 246 C238 236 224 238 210 250 L166 250 C190 230 226 208 258 206 Z" fill={c.mtFarLit} opacity=".9" />
      <path d="M118 220 C112 230 112 240 118 252 L62 252 C76 238 96 222 118 220 Z" fill={c.mtFarLit} opacity=".8" />
      <path d="M380 216 C374 226 372 238 378 252 L330 252 C342 236 360 218 380 216 Z" fill={c.mtFarLit} opacity=".8" />
      <path d="M258 206 C272 208 290 220 304 232 C294 236 286 244 282 252 C274 238 262 230 250 246 C246 230 250 216 258 206 Z" fill={c.mtFarShade} opacity=".55" />
      {/* the near hills, pinker */}
      <path d="M-90 276 C-50 266 -10 252 26 250 C50 249 64 258 80 262 C110 250 140 240 170 242 C194 244 210 256 226 260 C250 250 276 240 300 242 C330 244 350 256 372 258 C400 256 440 262 480 270 V310 H-90 Z" fill={c.mtNear} />
      <path d="M170 242 C160 248 156 256 160 266 L104 266 C124 254 148 242 170 242 Z" fill={c.mtNearLit} opacity=".85" />
      <path d="M300 242 C292 248 290 256 294 266 L246 266 C262 254 282 242 300 242 Z" fill={c.mtNearLit} opacity=".85" />
      <path d="M26 250 C18 256 16 262 20 270 L-30 270 C-12 260 8 250 26 250 Z" fill={c.mtNearLit} opacity=".85" />
    </g>
  )
}

function Dunes({ c, gid }: { c: Tones; gid: string }) {
  return (
    <g>
      <path d="M-90 284 C-40 270 20 262 70 266 C110 270 130 280 160 280 C200 280 240 262 290 262 C330 262 370 274 480 272 V340 H-90 Z" fill={c.dune0} />
      <path d="M-90 284 C-40 270 20 262 70 266 C90 268 104 272 118 276" fill="none" stroke={c.duneLit} strokeWidth="1.4" strokeLinecap="round" opacity=".8" />
      <path d="M190 276 C230 266 262 262 290 262 C320 262 350 268 380 272" fill="none" stroke={c.duneLit} strokeWidth="1.4" strokeLinecap="round" opacity=".8" />
      <path d="M-90 300 C-40 288 30 282 90 286 C140 290 170 298 220 296 C270 294 300 282 350 282 C400 282 440 292 480 296 V360 H-90 Z" fill={`url(#${gid}-dune)`} />
      <path d="M220 296 C270 294 300 282 350 282" fill="none" stroke={c.duneLit} strokeWidth="1.2" strokeLinecap="round" opacity=".7" />
    </g>
  )
}

/**
 * The two big goat-hair tents, left and right, and a small one between them further back. Drawn in dark cloth
 * with a warm outline, a lighter hem, soft folds from the peak, wooden poles; their doors glow at night.
 */
/** A tent's hem: a band from a to b, its top edge straight, its foot sagging in n soft scallops between the ties. */
function hem(a: P, b: P, n: number, sag: number, thick: number): string {
  let d = `M${f(a[0])} ${f(a[1] - thick)}L${f(b[0])} ${f(b[1] - thick)}L${f(b[0])} ${f(b[1])}`
  for (let k = n; k > 0; k--) {
    const p: P = [a[0] + ((b[0] - a[0]) * (k - 1)) / n, a[1] + ((b[1] - a[1]) * (k - 1)) / n]
    const q: P = [a[0] + ((b[0] - a[0]) * (k - 0.5)) / n, a[1] + ((b[1] - a[1]) * (k - 0.5)) / n + sag]
    d += `Q${f(q[0])} ${f(q[1])} ${f(p[0])} ${f(p[1])}`
  }
  return `${d}Z`
}

function Tents({ c, dark, gid }: { c: Tones; dark: number; gid: string }) {
  const ink = { stroke: c.ink, strokeWidth: 2.2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
  const inkThin = { ...ink, strokeWidth: 1.6 }
  const glow = dark > 0.35
  const door = glow ? `url(#${gid}-door)` : c.inside
  return (
    <g>
      {/* the small tent far back, between the big ones */}
      <g>
        <ellipse cx="238" cy="339" rx="46" ry="5" fill={c.shadow} opacity=".22" />
        <path d="M196 338 C200 326 206 316 212 308 C220 300 230 294 238 290 C248 296 262 306 272 316 C277 322 280 330 282 338 Z" fill={c.tent} {...inkThin} />
        <path d="M238 290 C232 300 224 314 216 330 M238 290 C244 302 254 316 266 330" fill="none" stroke={c.tentShade} strokeWidth="1.2" opacity=".6" />
        <path d="M238 291 C246 298 258 308 268 318 C272 322 276 328 278 334 L262 336 C258 326 250 314 238 302 Z" fill={c.tentShade} opacity=".55" />
        <path d="M232 338 C233 328 235 318 238 308 C241 318 243 328 244 338 Z" fill={door} {...inkThin} strokeWidth={1.2} className={glow ? 'cw-flicker' : undefined} />
        <circle cx="238" cy="289" r="2.2" fill={c.wood} {...inkThin} strokeWidth={1} />
      </g>

      {/* the left tent: a back peak, and the big front one, its side open between the poles */}
      <g>
        <ellipse cx="66" cy="380" rx="120" ry="10" fill={`url(#${gid}-contact)`} />
        {/* back tent */}
        <path d="M84 300 C90 282 96 266 104 250 C122 260 148 276 170 290 C176 294 182 300 186 306 L183 352 L96 354 Z" fill={c.tent} {...ink} />
        <path d="M104 253 C122 265 150 283 176 300 C166 301 156 299 148 297 C132 283 116 267 104 253 Z" fill={c.tentLit} opacity=".5" />
        <path d={hem([112, 300], [187, 309], 3, 4, 6)} fill={c.tentEdge} {...inkThin} />
        <path d="M128 318 C127 330 127 342 128 353 M170 316 C171 328 171 340 170 352" fill="none" stroke={c.tentShade} strokeWidth="1.4" strokeLinecap="round" opacity=".8" />
        <path d="M139 353 C141 340 145 328 151 317 C156 328 160 340 162 353 Z" fill={door} {...inkThin} className={glow ? 'cw-flicker' : undefined} />
        <path d="M151 317 C157 326 162 338 165 353 L172 353 C168 338 161 326 151 317 Z" fill={c.tentLit} {...inkThin} strokeWidth={1.2} />
        <circle cx="104" cy="248" r="3" fill={c.wood} {...inkThin} />
        {/* front tent: the roof, with soft folds from the peak */}
        <path d="M60 256 C40 266 6 284 -40 304 L-40 352 C10 336 62 316 114 300 C98 288 78 272 60 256 Z" fill={`url(#${gid}-roof)`} {...ink} />
        <path d="M60 259 C52 282 38 306 20 336 L34 331 C46 304 55 282 60 259 Z" fill={c.tentShade} opacity=".42" />
        <path d="M60 259 C42 282 16 304 -18 330 L-6 326 C24 302 46 282 60 259 Z" fill={c.tentShade} opacity=".35" />
        <path d="M60 259 C66 274 80 288 98 300" fill="none" stroke={c.tentLit} strokeWidth="1.8" strokeLinecap="round" opacity=".7" />
        {/* the wall on the left, hanging to the sand */}
        <path d="M-40 350 C0 338 24 330 46 324 L46 384 C14 386 -14 386 -40 385 Z" fill={c.tent} {...ink} />
        <path d="M-12 342 C-14 356 -14 370 -12 385 M18 333 C16 350 16 368 18 385" fill="none" stroke={c.tentShade} strokeWidth="1.6" strokeLinecap="round" opacity=".75" />
        {/* the open side: the dark (or lamplit) inside, the sand floor in front of it */}
        <path d="M46 324 C68 317 92 309 114 302 C115 320 115 338 112 357 C90 358 68 359 46 361 Z" fill={door} {...inkThin} className={glow ? 'cw-flicker' : undefined} />
        <path d="M46 361 C68 359 90 358 112 357 L114 372 C92 376 68 380 46 384 Z" fill={glow ? '#e7b178' : c.tentShade} opacity={glow ? 0.4 : 0.22} />
        <path d="M82 313 L82 358" stroke={c.woodShade} strokeWidth="2.4" strokeLinecap="round" opacity=".9" />
        <path d={hem([-40, 346], [116, 297], 5, 6, 6)} fill={c.tentEdge} {...inkThin} />
        {/* a drape hanging at the corner */}
        <path d="M112 300 C116 322 120 342 127 360 C120 362 113 361 108 359 C111 340 111 320 112 300 Z" fill={c.tentLit} {...inkThin} />
        <path d="M114 308 C116 326 119 342 123 356" fill="none" stroke={c.tentShade} strokeWidth="1.1" opacity=".6" />
        {/* the front pole and the knob on the peak */}
        <path d="M46 328 L46 385" stroke={c.ink} strokeWidth="5.8" strokeLinecap="round" />
        <path d="M46 328 L46 385" stroke={c.wood} strokeWidth="3.2" strokeLinecap="round" />
        <path d="M45 332 L45 380" stroke="#e7b77e" strokeWidth="1" strokeLinecap="round" opacity=".6" />
        <circle cx="60" cy="253" r="3.8" fill={c.wood} {...inkThin} />
      </g>

      {/* the right tent, facing the middle, its door a pointed opening; a smaller one behind it */}
      <g>
        <ellipse cx="344" cy="366" rx="100" ry="9" fill={`url(#${gid}-contact)`} />
        <path d="M256 352 C262 336 272 318 284 304 C288 299 292 294 296 290 C308 297 320 305 332 314 L332 352 Z" fill={c.tent} {...ink} />
        <path d="M296 292 C292 306 288 322 286 340" fill="none" stroke={c.tentShade} strokeWidth="1.3" opacity=".6" />
        <path d="M266 352 C268 341 272 331 278 322 C283 331 286 341 287 352 Z" fill={door} {...inkThin} strokeWidth={1.2} className={glow ? 'cw-flicker' : undefined} />
        <circle cx="296" cy="288" r="2.6" fill={c.wood} {...inkThin} strokeWidth={1.2} />
        {/* the big roof */}
        <path d="M350 270 C338 280 320 296 300 314 C296 318 293 322 294 326 C330 322 372 324 440 332 L440 302 C410 292 380 282 350 270 Z" fill={`url(#${gid}-roofR)`} {...ink} />
        <path d="M350 273 C344 290 336 306 326 322 L336 322 C342 306 347 290 350 273 Z" fill={c.tentShade} opacity=".4" />
        <path d="M350 273 C364 290 382 306 404 326 L414 327 C390 306 368 290 350 273 Z" fill={c.tentShade} opacity=".35" />
        <path d="M350 273 C340 283 326 296 312 308" fill="none" stroke={c.tentLit} strokeWidth="1.8" strokeLinecap="round" opacity=".7" />
        {/* the wall below it, the door with its flap tied back */}
        <path d="M298 328 C332 325 372 327 440 334 L440 368 L300 366 Z" fill={c.tent} {...ink} />
        <path d="M318 334 C317 344 317 356 318 366 M392 336 C391 346 391 356 392 368" fill="none" stroke={c.tentShade} strokeWidth="1.5" strokeLinecap="round" opacity=".75" />
        <path d="M336 366 C338 355 342 344 347 334 C352 344 356 355 358 366 Z" fill={door} {...inkThin} className={glow ? 'cw-flicker' : undefined} />
        <path d="M347 334 C353 342 358 352 361 366 L371 366 C367 351 359 341 347 334 Z" fill={c.tentLit} {...inkThin} strokeWidth={1.3} />
        <path d={hem([294, 324], [440, 330], 5, 5, 6)} fill={c.tentEdge} {...inkThin} />
        <circle cx="350" cy="267" r="3.6" fill={c.wood} {...inkThin} />
        {/* a guy rope to a peg */}
        <path d="M297 330 L278 364" stroke={c.woodShade} strokeWidth="1.1" opacity=".85" />
        <path d="M276 363 l3 3" stroke={c.woodShade} strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* light from the doors on the sand at night */}
      {glow && (
        <g opacity={(dark - 0.35) / 0.65} className="cw-flicker">
          <ellipse cx="78" cy="364" rx="44" ry="12" fill={`url(#${gid}-pool)`} />
          <ellipse cx="348" cy="368" rx="24" ry="7" fill={`url(#${gid}-pool)`} />
          <ellipse cx="238" cy="340" rx="16" ry="4" fill={`url(#${gid}-pool)`} />
        </g>
      )}
    </g>
  )
}

/**
 * The golden pot of manna laid up (Exodus 16:33; Hebrews 9:4): savings. Fuller as the goals fill. As in the picture:
 * a round-bellied pot of golden terracotta on a low foot, a small loop handle on each shoulder, a short neck and a
 * wide rolled rim, heaped with manna. At night it keeps its gold and glows faintly, warm.
 */
const POT_BODY = 'M-33 -80 C-46.4 -74.4 -52.4 -61 -52.4 -45 C-52.4 -25 -42.6 -8.6 -24.4 -2.6 C-12.4 0.8 12.4 0.8 24.4 -2.6 C42.6 -8.6 52.4 -25 52.4 -45 C52.4 -61 46.4 -74.4 33 -80 C11 -77 -11 -77 -33 -80 Z'
const POT_HANDLE = 'M-37.4 -78.4 C-50.6 -81 -57.4 -71 -54.6 -61.4 C-53.2 -56.6 -49.6 -54 -45.6 -54.4'
function Pot({ c, level, gid, dark }: { c: Tones; level: number; gid: string; dark: number }) {
  const lv = Math.max(0, Math.min(1, level))
  // the heap of manna rises out of the mouth as the level goes up: a lumpy dome, over the rim when full
  const RIM = -88.4
  const RO = 40
  const RX = 33.4
  const ry = 13 + lv * 15
  const dome = (u: number, v: number): P => [u * RX, RIM - v * ry]
  const heap = (() => {
    const n = 7
    let d = `M${f(-RX)} ${RIM}`
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [Math.PI + (i / n) * Math.PI, Math.PI + ((i + 1) / n) * Math.PI]
      const am = (a0 + a1) / 2
      const bulge = 1.12 + ((i * 37) % 5) * 0.016
      const p0: P = [Math.cos(a0) * RX, RIM + Math.sin(a0) * ry]
      const p1: P = [Math.cos(a1) * RX, RIM + Math.sin(a1) * ry]
      const top: P = [Math.cos(am) * RX * bulge, RIM + Math.sin(am) * ry * bulge]
      d += `Q${f(2 * top[0] - (p0[0] + p1[0]) / 2)} ${f(2 * top[1] - (p0[1] + p1[1]) / 2)} ${f(p1[0])} ${f(p1[1])}`
    }
    return `${d}Z`
  })()
  const bits: [number, number][] = [[-0.58, 0.36], [-0.2, 0.66], [0.22, 0.62], [0.58, 0.34], [-0.2, 0.2], [0.26, 0.16]]
  const night = Math.max(0, (dark - 0.3) / 0.7)
  // the manna's shading in the pot: by night it stays warm, lit by the gold, not moonlit
  const shade = mix(c.flakeShade, '#c79a66', Math.min(1, night))
  // the handles: an outline, the gold, a light along the top (three strokes, the ends tucked behind the body)
  const handle = (flip: boolean) => (
    <g transform={flip ? 'scale(-1 1)' : undefined}>
      <path d={POT_HANDLE} fill="none" stroke={c.ink} strokeWidth="9.6" strokeLinecap="round" />
      <path d={POT_HANDLE} fill="none" stroke={flip ? '#c27426' : '#dc9436'} strokeWidth="5.2" strokeLinecap="round" />
      <path d="M-41.6 -79.8 C-49.6 -80.4 -54 -74.6 -53.8 -67.4" fill="none" stroke="#f9cf72" strokeWidth="1.8" strokeLinecap="round" opacity={flip ? 0.55 : 0.95} />
    </g>
  )
  return (
    <g transform={`translate(${POT.x} ${POT.y}) scale(1.06)`}>
      {/* by night, a faint warm glow round it and on the sand at its foot */}
      {night > 0 && (
        <g opacity={night} pointerEvents="none">
          <g className="cw-flicker">
            <ellipse cx="0" cy="-56" rx="84" ry="78" fill={`url(#${gid}-potglow)`} />
            <ellipse cx="0" cy="1" rx="86" ry="18" fill={`url(#${gid}-pool)`} />
          </g>
        </g>
      )}
      <ellipse cx="4" cy="1.6" rx="60" ry="10" fill={`url(#${gid}-contact)`} />
      {handle(false)}
      {handle(true)}
      {/* a low foot, then the round belly */}
      <path d="M-22 -3 C-22 1 -20 3.2 -16 3.2 L16 3.2 C20 3.2 22 1 22 -3 Z" fill="#b8682a" stroke={c.ink} strokeWidth="2.2" strokeLinejoin="round" />
      <path d={POT_BODY} fill={`url(#${gid}-pot)`} />
      <g clipPath={`url(#${gid}-potclip)`}>
        <rect x="-60" y="-80" width="120" height="84" fill={`url(#${gid}-potshade)`} />
        <rect x="-60" y="-80" width="120" height="84" fill={`url(#${gid}-potfoot)`} />
        {/* the shoulder band, with a row of small lozenges, and a groove low on the belly */}
        <path d="M-48.4 -61 C-22 -54.4 22 -54.4 48.4 -61" fill="none" stroke="#a85c1c" strokeWidth="1.4" strokeLinecap="round" opacity=".55" />
        <path d="M-51.8 -36 C-22 -29.4 22 -29.4 51.8 -36" fill="none" stroke="#a85c1c" strokeWidth="1.4" strokeLinecap="round" opacity=".5" />
        <path d="M-48.6 -58.6 C-22 -52 22 -52 48.6 -58.6" fill="none" stroke="#ffe39a" strokeWidth="1" strokeLinecap="round" opacity=".55" />
        <g fill="#fbd581" opacity=".8">
          {[-32, -16, 0, 16, 32].map((x) => {
            const y = -45.2 + Math.abs(x) * 0.08
            return <path key={x} d={`M${x} ${f(y - 4.6)} C${x + 1.6} ${f(y - 2.4)} ${x + 3} ${f(y - 1)} ${x + 3.6} ${f(y)} C${x + 3} ${f(y + 1)} ${x + 1.6} ${f(y + 2.4)} ${x} ${f(y + 4.6)} C${x - 1.6} ${f(y + 2.4)} ${x - 3} ${f(y + 1)} ${x - 3.6} ${f(y)} C${x - 3} ${f(y - 1)} ${x - 1.6} ${f(y - 2.4)} ${x} ${f(y - 4.6)} Z`} />
          })}
        </g>
        <path d="M-23 -11.4 C-11.6 -7.6 9.6 -7.6 23 -11.4" fill="none" stroke="#a85c1c" strokeWidth="1.3" strokeLinecap="round" opacity=".4" />
        {/* the light on the left of the belly, and a glint */}
        <path d="M-38.6 -67 C-45.6 -57 -46.6 -40 -40.4 -26 C-38.4 -22.4 -35.8 -23.2 -36.6 -27 C-39.8 -40 -39.2 -54 -34 -63.4 C-35 -66.6 -37.2 -67.8 -38.6 -67 Z" fill="#fff0c2" opacity=".7" />
        <path d="M-27 -71.6 C-23.4 -73.2 -19.2 -73.8 -15.4 -73.4" fill="none" stroke="#fff6d8" strokeWidth="2.6" strokeLinecap="round" opacity=".8" />
      </g>
      <path d={POT_BODY} fill="none" stroke={c.ink} strokeWidth="2.3" strokeLinejoin="round" />
      {/* the neck, and the wide rolled rim: the side of the roll, then its back half */}
      <path d="M-33 -80 C-32 -82.2 -32 -84.4 -32.8 -86.6 L32.8 -86.6 C32 -84.4 32 -82.2 33 -80 C11 -77 -11 -77 -33 -80 Z" fill="#bf7027" stroke={c.ink} strokeWidth="2" strokeLinejoin="round" />
      <path d="M-29.6 -80.6 C-29.2 -82.2 -29.2 -83.6 -29.6 -85" fill="none" stroke="#e3a14a" strokeWidth="1.6" strokeLinecap="round" opacity=".8" />
      <path d={`M${-RO} ${RIM} L${-RO} ${RIM + 3.4} C${-RO} ${RIM + 13.8} ${RO} ${RIM + 13.8} ${RO} ${RIM + 3.4} L${RO} ${RIM} Z`} fill="#c47a2a" stroke={c.ink} strokeWidth="2" strokeLinejoin="round" />
      <path d={`M${-RO} ${RIM} C${-RO} ${RIM - 10.4} ${RO} ${RIM - 10.4} ${RO} ${RIM} C${RO} ${RIM + 10.4} ${-RO} ${RIM + 10.4} ${-RO} ${RIM} Z M${-RX} ${RIM - 0.4} C${-RX} ${RIM + 4.2} ${RX} ${RIM + 4.2} ${RX} ${RIM - 0.4} C${RX} ${RIM - 5} ${-RX} ${RIM - 5} ${-RX} ${RIM - 0.4} Z`} fill="#e6a23d" fillRule="evenodd" stroke={c.ink} strokeWidth="2" strokeLinejoin="round" />
      {lv > 0.05 ? (
        <g>
          <path d={heap} fill={c.flake} stroke={c.ink} strokeWidth="1.8" strokeLinejoin="round" />
          {/* by night the manna in the pot keeps a warm cream, lit by its gold */}
          {night > 0 && <path d={heap} fill="#f6e0b0" opacity={night * 0.8} />}
          {/* shade low on the right, flakes and a few golden crumbs over the heap, a light on the left */}
          <path d={`M${-RX} ${RIM} C-14 ${f(RIM - ry * 0.32)} 12 ${f(RIM - ry * 0.5)} ${RX} ${RIM} Z`} fill={shade} opacity=".45" />
          <path d={`M${f(dome(0.42, 0.9)[0])} ${f(dome(0.42, 0.9)[1])} C${f(dome(0.78, 0.66)[0])} ${f(dome(0.78, 0.66)[1])} ${f(dome(0.95, 0.3)[0])} ${f(dome(0.95, 0.3)[1])} ${RX} ${RIM} L${f(RX * 0.66)} ${RIM} C${f(dome(0.6, 0.3)[0])} ${f(dome(0.6, 0.3)[1])} ${f(dome(0.5, 0.6)[0])} ${f(dome(0.5, 0.6)[1])} ${f(dome(0.42, 0.9)[0])} ${f(dome(0.42, 0.9)[1])} Z`} fill={shade} opacity=".4" />
          <g fill="none" stroke={shade} strokeWidth="1.5" strokeLinecap="round">
            {bits.map(([u, v], i) => {
              const [x, y] = dome(u, v)
              return <path key={i} d={`M${f(x - 4.4)} ${f(y + 1.6)} Q${f(x - 3.4)} ${f(y - 2.2)} ${f(x + 1)} ${f(y - 1.8)}`} />
            })}
          </g>
          <g fill="#e6c27e">
            {bits.slice(0, 5).map(([u, v], i) => {
              const [x, y] = dome(u + 0.14, v - 0.1)
              return <ellipse key={i} cx={f(x)} cy={f(y)} rx="1.4" ry=".9" />
            })}
          </g>
          <path d={`M${f(dome(-0.62, 0.62)[0])} ${f(dome(-0.62, 0.62)[1])} Q${f(dome(-0.36, 0.98)[0])} ${f(dome(-0.36, 0.98)[1])} ${f(dome(-0.04, 0.98)[0])} ${f(dome(-0.04, 0.98)[1])}`} fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </g>
      ) : (
        <path d={`M${-RX + 1} ${RIM - 0.6} C${-RX + 1} ${RIM - 4} ${RX - 1} ${RIM - 4} ${RX - 1} ${RIM - 0.6} C${RX - 1} ${RIM + 3} ${-RX + 1} ${RIM + 3} ${-RX + 1} ${RIM - 0.6} Z`} fill="#5a3814" />
      )}
      {/* the rim's front half, over the foot of the heap */}
      <path d={`M${-RO} ${RIM} C${-RO} ${RIM + 10.4} ${RO} ${RIM + 10.4} ${RO} ${RIM} L${RX} ${RIM - 0.4} C${RX} ${RIM + 4.2} ${-RX} ${RIM + 4.2} ${-RX} ${RIM - 0.4} Z`} fill="#e6a23d" stroke={c.ink} strokeWidth="2" strokeLinejoin="round" />
      <path d={`M-31.6 ${RIM + 4.4} C-16 ${RIM + 6.6} 14 ${RIM + 6.6} 29.6 ${RIM + 4.4}`} fill="none" stroke="#fde49a" strokeWidth="1.6" strokeLinecap="round" />
      <path d={`M25.4 ${RIM + 6.4} C31 ${RIM + 5.6} 35.4 ${RIM + 4.2} 38 ${RIM + 2}`} fill="none" stroke="#a85c1c" strokeWidth="1.4" strokeLinecap="round" opacity=".55" />
    </g>
  )
}

// where the ground gets grass, stones and dry shrubs, clear of the slots (x, y, size)
const TUFTS: [number, number, number][] = [
  [12, 604, 26], [380, 640, 22], [4, 468, 18], [242, 520, 16], [228, 588, 18], [386, 428, 18], [206, 382, 12], [276, 396, 12],
  [372, 796, 30], [-2, 812, 30], [130, 436, 10], [118, 528, 11], [300, 420, 9],
]
const STONES: [number, number, number][] = [
  [214, 610, 6], [196, 434, 4], [282, 610, 5], [16, 528, 5], [376, 702, 6], [118, 616, 4], [250, 402, 3.4],
]
const DRY: [number, number, number][] = [
  [234, 384, 14], [150, 378, 9],
]

export type CampWorldProps = {
  /** the hour of the day, with fractions */
  hour: number
  /** challenges won: an item for each of the first twelve, then a palm each */
  wins: number
  /** savings goals progress, 0–1, for how full the golden pot is; null fills it */
  jar?: number | null
  /** tap an item or a palm: its reward number */
  onItem?: (n: number) => void
  /** the reward whose label is showing, drawn a little lifted */
  picked?: number | null
  /** things laid over the picture (KATY, the label), placed with `at` from canvas units to pixels in the box */
  children?: (place: { at: (x: number, y: number) => { left: number; top: number }; s: number; w: number; h: number }) => ReactNode
}

export function CampWorld({ hour, wins, jar = null, onItem, picked = null, children }: CampWorldProps) {
  const gid = `cw${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const on = () => setSize({ w: el.clientWidth, h: el.clientHeight })
    on()
    const ro = new ResizeObserver(on)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const fr = campFrame(size.w, size.h)
  const c = useMemo(() => tones(hour), [hour])
  const dark = campDark(hour)
  const night = dark > 0.6
  const look: CampLook = { night, wood: night ? '#4a4f63' : '#6b4630', cloth: night ? '#cdbf9b' : '#fbf0cf', fur: night ? '#2a2f45' : '#5a4636' }

  const items = CAMP_ITEMS.filter((it) => it.n <= wins)
  const has = (k: string) => items.some((it) => it.key === k)
  const grove = Math.max(0, Math.min(PALMS, wins - CAMP_ITEMS.length))
  const pal = GROVE.slice(0, grove)
    .map((p, i) => ({ p, n: CAMP_ITEMS.length + i + 1 }))
    .sort((a, b) => a.p.y - b.p.y)
  const flakes = FLAKES

  const at = (x: number, y: number) => ({ left: (x - fr.x0) * fr.s, top: (y - fr.top) * fr.s })

  return (
    <div className="cw" ref={box}>
      <svg className="cw-art" viewBox={`${f(fr.x0)} ${f(fr.top)} ${f(fr.W)} ${f(fr.H)}`} aria-hidden="true">
        <defs>
          <linearGradient id={`${gid}-sky`} x1="0" y1={f(fr.top)} x2="0" y2="290" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor={c.sky0} />
            <stop offset=".55" stopColor={c.sky1} />
            <stop offset="1" stopColor={c.sky2} />
          </linearGradient>
          <radialGradient id={`${gid}-sunglow`}>
            <stop offset="0" stopColor="#fff6cc" stopOpacity=".95" />
            <stop offset=".45" stopColor="#ffe9a6" stopOpacity=".35" />
            <stop offset="1" stopColor="#ffe9a6" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${gid}-sun`} cx=".4" cy=".38" r=".7">
            <stop offset="0" stopColor="#fff3a8" />
            <stop offset=".55" stopColor="#ffd24f" />
            <stop offset="1" stopColor="#f7b52d" />
          </radialGradient>
          <linearGradient id={`${gid}-ray`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#ffc93f" />
            <stop offset="1" stopColor="#ffe08a" />
          </linearGradient>
          <radialGradient id={`${gid}-glow`}>
            <stop offset="0" stopColor="#fff3cf" stopOpacity=".9" />
            <stop offset="1" stopColor="#fff3cf" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${gid}-moon`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#fff8d8" />
            <stop offset="1" stopColor="#f2d283" />
          </linearGradient>
          <linearGradient id={`${gid}-cloud`} x1="0" y1="0" x2="0" y2="1">
            <stop offset=".3" stopColor={c.cloud} />
            <stop offset="1" stopColor={c.cloudShade} />
          </linearGradient>
          <linearGradient id={`${gid}-dune`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c.dune1} />
            <stop offset="1" stopColor={c.dune2} />
          </linearGradient>
          <linearGradient id={`${gid}-sand`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={c.sand0} />
            <stop offset=".45" stopColor={c.sand1} />
            <stop offset="1" stopColor={c.sand2} />
          </linearGradient>
          <radialGradient id={`${gid}-light`}>
            <stop offset="0" stopColor={c.ripple} stopOpacity=".55" />
            <stop offset="1" stopColor={c.ripple} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${gid}-dim`}>
            <stop offset="0" stopColor={c.speck} stopOpacity=".28" />
            <stop offset="1" stopColor={c.speck} stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${gid}-roof`} x1="0" y1="0" x2=".3" y2="1">
            <stop offset="0" stopColor={c.tentLit} />
            <stop offset="1" stopColor={c.tent} />
          </linearGradient>
          <linearGradient id={`${gid}-roofR`} x1="1" y1="0" x2=".6" y2="1">
            <stop offset="0" stopColor={c.tent} />
            <stop offset=".5" stopColor={c.tentLit} />
            <stop offset="1" stopColor={c.tent} />
          </linearGradient>
          <linearGradient id={`${gid}-door`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#ffd77a" />
            <stop offset="1" stopColor="#f39a3c" />
          </linearGradient>
          <radialGradient id={`${gid}-pool`}>
            <stop offset="0" stopColor="#ffc46b" stopOpacity=".55" />
            <stop offset="1" stopColor="#ffc46b" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${gid}-fire`}>
            <stop offset="0" stopColor="#ffd27a" stopOpacity=".7" />
            <stop offset=".3" stopColor="#ffb257" stopOpacity=".38" />
            <stop offset=".65" stopColor="#f39a3c" stopOpacity=".12" />
            <stop offset="1" stopColor="#f39a3c" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${gid}-contact`}>
            <stop offset="0" stopColor={c.shadow} stopOpacity=".42" />
            <stop offset=".6" stopColor={c.shadow} stopOpacity=".18" />
            <stop offset="1" stopColor={c.shadow} stopOpacity="0" />
          </radialGradient>
          {/* the pot: golden terracotta, lit from the upper left */}
          <radialGradient id={`${gid}-pot`} cx=".34" cy=".3" r=".78">
            <stop offset="0" stopColor="#ffd472" />
            <stop offset=".42" stopColor="#efa53c" />
            <stop offset=".8" stopColor="#d4842c" />
            <stop offset="1" stopColor="#b86a26" />
          </radialGradient>
          <linearGradient id={`${gid}-potshade`} x1="0" y1="0" x2="1" y2="0">
            <stop offset=".5" stopColor="#7a3a10" stopOpacity="0" />
            <stop offset="1" stopColor="#7a3a10" stopOpacity=".34" />
          </linearGradient>
          <linearGradient id={`${gid}-potfoot`} x1="0" y1="0" x2="0" y2="1">
            <stop offset=".55" stopColor="#7a3a10" stopOpacity="0" />
            <stop offset="1" stopColor="#7a3a10" stopOpacity=".3" />
          </linearGradient>
          <clipPath id={`${gid}-potclip`}>
            <path d={POT_BODY} />
          </clipPath>
          <radialGradient id={`${gid}-potglow`}>
            <stop offset="0" stopColor="#ffd27a" stopOpacity=".62" />
            <stop offset=".5" stopColor="#ffbd5c" stopOpacity=".28" />
            <stop offset="1" stopColor="#f6a447" stopOpacity="0" />
          </radialGradient>
          {/* the fire's light: a wide warm pool on the sand, a bright heart, and light thrown on the things nearby */}
          <radialGradient id={`${gid}-firepool`}>
            <stop offset="0" stopColor="#ffc460" stopOpacity=".96" />
            <stop offset=".4" stopColor="#ffa34a" stopOpacity=".93" />
            <stop offset=".6" stopColor="#f9963f" stopOpacity=".8" />
            <stop offset=".76" stopColor="#ef8a3e" stopOpacity=".42" />
            <stop offset=".89" stopColor="#e4803c" stopOpacity=".12" />
            <stop offset="1" stopColor="#e4803c" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${gid}-firecore`}>
            <stop offset="0" stopColor="#fff0b8" stopOpacity=".9" />
            <stop offset=".45" stopColor="#ffd884" stopOpacity=".5" />
            <stop offset="1" stopColor="#ffc462" stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`${gid}-firelight`}>
            <stop offset="0" stopColor="#ffc060" stopOpacity="1" />
            <stop offset=".45" stopColor="#f8a24a" stopOpacity=".6" />
            <stop offset=".8" stopColor="#f08c3c" stopOpacity=".16" />
            <stop offset="1" stopColor="#f08c3c" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`${gid}-night`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#141a3c" stopOpacity="0" />
            <stop offset="1" stopColor="#141a3c" stopOpacity=".35" />
          </linearGradient>
        </defs>

        <Sky dark={dark} hour={hour} top={fr.top} gid={gid} />
        <Hills c={c} />

        {/* far palms and shrubs on the dunes, then the grove that grows with the wins */}
        <Bush x={150} y={266} s={9} seed={1} c={c} />
        <Bush x={262} y={268} s={8} seed={2} c={c} />
        <Bush x={-4} y={292} s={12} seed={3} c={c} />
        {PALMS_FIXED.map((p, i) => (
          <PalmTree key={i} p={p} c={c} sway={i * 1.3} />
        ))}
        <Dunes c={c} gid={gid} />
        <Bush x={212} y={290} s={10} seed={4} c={c} />
        <Bush x={300} y={286} s={11} seed={5} c={c} />
        <Bush x={164} y={296} s={9} seed={6} c={c} />
        <Bush x={398} y={300} s={13} seed={8} c={c} />
        <g className="cw-grove">
          {pal.map(({ p, n }) => (
            <g key={n} data-item={`palm-${n - CAMP_ITEMS.length}`} className={onItem ? 'cw-item' : undefined} onClick={onItem ? () => onItem(n) : undefined}>
              {onItem && <rect x={p.x - p.h * 0.4} y={p.y - p.h * 1.15} width={p.h * 0.8} height={p.h * 1.2} fill="transparent" />}
              <PalmTree p={p} c={c} sway={n * 0.37} />
            </g>
          ))}
        </g>
        {PALMS_SIDE.map((p, i) => (
          <PalmTree key={i} p={p} c={c} ink sway={i * 2.1 + 0.5} />
        ))}

        {/* the sand the camp stands on */}
        <path d="M-200 318 C-60 306 60 300 160 304 C260 308 330 300 600 296 V1200 H-200 Z" fill={`url(#${gid}-sand)`} />
        <ellipse cx="170" cy="470" rx="190" ry="70" fill={`url(#${gid}-light)`} />
        <ellipse cx="300" cy="660" rx="170" ry="60" fill={`url(#${gid}-light)`} />
        <ellipse cx="40" cy="700" rx="140" ry="60" fill={`url(#${gid}-dim)`} />
        <ellipse cx="380" cy="520" rx="120" ry="50" fill={`url(#${gid}-dim)`} />
        <g fill="none" stroke={c.ripple} strokeWidth="2" strokeLinecap="round" opacity=".55">
          {RIPPLES.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <g fill={c.speck}>
          {SPECKS.map((s, i) => (
            <path key={i} d={s.d} opacity={f(s.o)} />
          ))}
        </g>
        {dark > 0.3 && <rect x="-200" y="300" width="790" height="600" fill={`url(#${gid}-night)`} opacity={dark} />}

        {/* manna further back goes behind the tents */}
        <g className="cw-manna">
          {flakes.filter((fl) => fl.y < 392).map((fl, i) => (
            <g key={i}>
              <path d={fl.sh} fill={c.flakeShade} />
              <path d={fl.d} fill={c.flake} />
            </g>
          ))}
        </g>
        <Tents c={c} dark={dark} gid={gid} />

        {/* warmth around the fire once it's won: faint by day; at night a wide warm pool of light on the sand,
            about a hundred units across each way, brightest at the logs */}
        {has('fire') && (
          <g className="cw-flicker" pointerEvents="none">
            <ellipse cx={CAMP_SLOTS.fire.x} cy={CAMP_SLOTS.fire.y - 2} rx={112} ry={52} fill={`url(#${gid}-firepool)`} opacity={0.1 + dark * 0.9} />
            {dark > 0.3 && <ellipse cx={CAMP_SLOTS.fire.x} cy={CAMP_SLOTS.fire.y - 6} rx={52} ry={23} fill={`url(#${gid}-firecore)`} opacity={((dark - 0.3) / 0.7) * 0.7} />}
          </g>
        )}
        {has('lamp') && dark > 0.3 && (
          <g opacity={dark * 0.8} pointerEvents="none">
            <ellipse className="cw-flicker" cx={CAMP_SLOTS.lamp.x + 4} cy={CAMP_SLOTS.lamp.y - 6} rx={36} ry={16} fill={`url(#${gid}-fire)`} />
          </g>
        )}

        {/* manna on the ground, in front of the tents */}
        <g className="cw-manna">
          {flakes.filter((fl) => fl.y >= 392).map((fl, i) => (
            <g key={i}>
              <path d={fl.sh} fill={c.flakeShade} />
              <path d={fl.d} fill={c.flake} />
            </g>
          ))}
        </g>

        {DRY.map(([x, y, s], i) => (
          <Bush key={`d${i}`} x={x} y={y} s={s} seed={40 + i} c={c} dry />
        ))}
        {STONES.map(([x, y, s], i) => (
          <Stone key={`s${i}`} x={x} y={y} s={s} seed={60 + i} c={c} />
        ))}
        {TUFTS.filter(([, y]) => y < 700).map(([x, y, s], i) => (
          <Tuft key={`t${i}`} x={x} y={y} s={s} seed={20 + i} c={c} ink={s > 15} />
        ))}

        {/* the things won, each in its slot, nearer ones in front */}
        {items
          .map((it) => ({ it, slot: CAMP_SLOTS[it.key], art: CAMP_ART[it.key] }))
          .filter((x) => x.slot && x.art)
          .sort((a, b) => a.slot.y - b.slot.y)
          .map(({ it, slot, art }) => {
            // as wide as the slot, unless that would make it taller than the slot allows
            const k = Math.min(slot.w / art.w, (slot.h * 1.05) / art.h)
            return (
              <g
                key={it.key}
                data-item={it.key}
                className={`cw-slot${onItem ? ' cw-item' : ''}${picked === it.n ? ' is-picked' : ''}`}
                onClick={onItem ? () => onItem(it.n) : undefined}
              >
                <ellipse cx={slot.x} cy={slot.y + 1} rx={slot.w * 0.46} ry={Math.max(3, slot.w * 0.07)} fill={`url(#${gid}-contact)`} />
                <g transform={`translate(${f(slot.x - art.cx * k)} ${slot.y}) scale(${f(k)})`}>{art.draw(look)}</g>
                {onItem && campHit(it.key, has).map((b, i) => <rect key={i} x={f(b.x)} y={f(b.y)} width={f(b.w)} height={f(b.h)} fill="transparent" />)}
              </g>
            )
          })}

        {/* at night the fire lights the things round it too: the near sides of the basket, the sheep, the rug */}
        {has('fire') && dark > 0.3 && (
          <g opacity={((dark - 0.3) / 0.7) * 0.75} pointerEvents="none" style={{ mixBlendMode: 'soft-light' }}>
            <ellipse className="cw-flicker" cx={CAMP_SLOTS.fire.x} cy={CAMP_SLOTS.fire.y - 18} rx={118} ry={74} fill={`url(#${gid}-firelight)`} />
          </g>
        )}
        <Pot c={c} level={jar ?? 1} gid={gid} dark={dark} />
        {TUFTS.filter(([, y]) => y >= 700).map(([x, y, s], i) => (
          <Tuft key={`tf${i}`} x={x} y={y} s={s} seed={80 + i} c={c} ink />
        ))}
      </svg>
      {children && size.w > 0 && <div className="cw-stage">{children({ at, s: fr.s, w: size.w, h: size.h })}</div>}
    </div>
  )
}

/** Where to point at reward n from above, in canvas units: the top of its item, or of its palm's crown. */
export function campSlotTop(n: number): { x: number; y: number } | null {
  if (n <= CAMP_ITEMS.length) {
    const key = CAMP_ITEMS[n - 1]?.key
    const s = key ? CAMP_SLOTS[key] : undefined
    return s ? { x: s.x, y: s.y - s.h } : null
  }
  const p = GROVE[n - CAMP_ITEMS.length - 1]
  return p ? { x: p.x + p.lean, y: p.y - p.h * 1.1 } : null
}

// ---------- pieces Today's banner (CampBanner) draws with, so the two pictures share one hand ----------
export { tones as campTones, lump as campLump, rng as campRng, hem as campHem, PalmTree, Bush, Tuft, Stone }
export type { Tones as CampTones, Palm as CampPalm }
