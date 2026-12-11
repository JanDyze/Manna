import { useId, useMemo } from 'react'
import { blendKeys } from './Scene'
import { Bush, PalmTree, Stone, Tuft, campDark, campHem, campLump, campRng, campTones, type CampPalm, type CampTones } from './CampWorld'
import { CAMP_ART, type CampLook } from './CampItems'
import { CAMP_ITEMS } from '../lib/challenges'

/*
 * Today's banner: the camp at this hour, drawn in the same hand as the full-screen camp (CampWorld), cut down to a
 * strip under the greeting. A warm sky over pink-sand mountains, Elim's palms, a dark goat-hair tent at each edge,
 * dunes and sand with manna on it. KATY and what she says are laid over it by the page.
 *
 * The canvas is 390 units wide with its foot at y 280; the svg slices it from the bottom, so a taller box (a phone
 * with a notch) shows more sky above and a wider one scales it up a little. Everything is drawn past both edges.
 */

const f = (n: number) => (Math.round(n * 10) / 10).toString()
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))

// the banner's own sky, warmer than the camp's: cream over peach and gold at sunrise (as in the reference picture),
// pale blue at midday, gold again late in the afternoon, then dusk and night as the camp has them.
// top, middle, horizon, the sun's wash
const SKY: [number, string[]][] = [
  [0, ['#121a43', '#1f2b68', '#38468a', '#38468a']],
  [4.7, ['#121a43', '#1f2b68', '#38468a', '#38468a']],
  [5.8, ['#3e4a86', '#b98a9a', '#f2b48c', '#f7b98a']],
  [6.9, ['#f9ead2', '#fad6a4', '#f7bd7f', '#ffc979']],
  [9, ['#f7eedd', '#f9e2b9', '#f5cf98', '#ffe2a6']],
  [12, ['#cfe6f1', '#e8efe2', '#f6e6c6', '#fff1c8']],
  [15.6, ['#e5eadf', '#f6e5c4', '#f5d3a0', '#ffe2a6']],
  [17.4, ['#f6dcbc', '#f4bf8f', '#ee9f6c', '#ffb878']],
  [18.6, ['#56649d', '#d99590', '#f3b388', '#f6a878']],
  [19.7, ['#121a43', '#1f2b68', '#38468a', '#38468a']],
  [24, ['#121a43', '#1f2b68', '#38468a', '#38468a']],
]

/** The banner's sky at this hour: top, middle, horizon and the sun's wash (rgb() strings). */
export const bannerSky = (hour: number) => blendKeys(SKY, hour)

const rng = campRng

// the palms: big ones at the edges behind the tents, small ones far off on the dunes
const PALMS: CampPalm[] = [
  { x: 14, y: 204, h: 60, lean: 9, seed: 21 },
  { x: 94, y: 190, h: 34, lean: -3, seed: 3 },
  { x: 136, y: 186, h: 18, lean: 2, seed: 15 },
  { x: 252, y: 186, h: 17, lean: -2, seed: 9 },
  { x: 300, y: 192, h: 32, lean: 4, seed: 7 },
  { x: 374, y: 206, h: 66, lean: -9, seed: 23 },
]

// manna on the sand, the same every time; shown as many as the month's budget has left
const FLAKES = (() => {
  const r = rng(29)
  const out: { d: string; sh: string }[] = []
  while (out.length < 34) {
    const y = 236 + Math.pow(r(), 0.8) * 42
    const x = -8 + r() * 406
    // not on the tents' walls: only on the sand in front of them
    if ((x < 108 && y < 258) || (x > 292 && y < 266)) continue
    const rad = 1.4 + (y - 236) / 16 + r() * 0.8
    out.push({ d: campLump(r, x, y, rad, 0.6, 6), sh: campLump(r, x + rad * 0.15, y + rad * 0.3, rad * 1.02, 0.6, 6) })
  }
  return out
})()

const STARS = (() => {
  const r = rng(41)
  return Array.from({ length: 46 }, () => ({ x: r() * 390, y: -60 + r() * 200, s: 0.4 + r() * 0.8, d: r() * 6 }))
})()

/** A soft lit (or shaded) face down one flank of a peak at (px, py): dir 1 to the right, -1 to the left. */
function facet(px: number, py: number, dir: number, w: number, h: number) {
  const x = (k: number) => f(px + dir * w * k)
  const y = (k: number) => f(py + h * k)
  return `M${px} ${py}C${x(0.34)} ${y(0.1)} ${x(0.74)} ${y(0.36)} ${x(1)} ${y(0.6)}C${x(0.82)} ${y(0.74)} ${x(0.4)} ${y(0.8)} ${x(0.18)} ${y(1)}C${x(0.1)} ${y(0.7)} ${x(0.12)} ${y(0.3)} ${px} ${py}Z`
}

const FAR = 'M-40 186 C-14 178 10 160 34 156 C52 153 66 162 80 168 C104 154 130 138 156 140 C176 142 190 156 204 162 C226 150 248 142 268 146 C288 150 304 160 320 166 C342 156 370 148 396 150 C410 151 422 156 430 160 V230 H-40 Z'
const FAR_PEAKS: [number, number, number, number][] = [
  [34, 156, 30, 30],
  [156, 140, 40, 40],
  [268, 146, 36, 34],
  [396, 150, 30, 32],
]
const NEAR = 'M-40 198 C-8 190 22 178 52 178 C74 178 90 188 106 192 C134 182 160 174 188 176 C212 178 228 188 244 192 C268 184 296 176 322 178 C348 180 370 190 430 196 V236 H-40 Z'
const NEAR_PEAKS: [number, number, number, number][] = [
  [52, 178, 34, 20],
  [188, 176, 34, 22],
  [322, 178, 34, 22],
]

/**
 * A goat-hair tent, its peak at (0 0), open on its right side: a sloping roof with soft folds from the peak, a hem
 * scalloped between the ties, the wall hanging to the sand on the left, and the dark (or lamplit) inside under the
 * open side, with a drape at the corner and a pole. Mirrored for the right edge.
 */
function Tent({ c, glow, gid }: { c: CampTones; glow: boolean; gid: string }) {
  const ink = { stroke: c.ink, strokeWidth: 1.8, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }
  const thin = { ...ink, strokeWidth: 1.3 }
  const door = glow ? `url(#${gid}-door)` : c.inside
  return (
    <g>
      <ellipse cx="-12" cy="84" rx="100" ry="8" fill={`url(#${gid}-contact)`} />
      {/* the roof, lit from above, with two soft folds running down from the peak */}
      <path d="M0 0 C-16 8 -46 22 -88 36 L-88 64 C-46 54 4 40 58 30 C42 20 20 10 0 0 Z" fill={`url(#${gid}-roof)`} {...ink} />
      <path d="M0 2 C-6 18 -16 34 -30 51 L-21 48 C-10 32 -3 18 0 2 Z" fill={c.tentShade} opacity=".42" />
      <path d="M0 2 C-14 18 -38 34 -68 50 L-57 48 C-30 32 -11 18 0 2 Z" fill={c.tentShade} opacity=".34" />
      <path d="M2 2 C12 10 28 19 46 27" fill="none" stroke={c.tentLit} strokeWidth="1.6" strokeLinecap="round" opacity=".75" />
      {/* the wall on the far side, hanging to the sand */}
      <path d="M-88 62 C-52 54 -18 47 14 42 L14 84 C-18 86 -56 86 -88 86 Z" fill={c.tent} {...ink} />
      <path d="M-58 57 C-60 66 -60 76 -58 86 M-26 51 C-28 62 -28 74 -26 85" fill="none" stroke={c.tentShade} strokeWidth="1.4" strokeLinecap="round" opacity=".75" />
      {/* the open side: the dark inside (lamplit at night) and the sand floor in front of it */}
      <path d="M14 42 C30 38 46 34 58 31 C59 46 59 62 57 77 C42 78 28 80 14 83 Z" fill={door} {...thin} className={glow ? 'cw-flicker' : undefined} />
      <path d="M14 83 C28 80 42 78 57 77 L59 85 C44 87 28 89 14 91 Z" fill={glow ? '#e7b178' : c.tentShade} opacity={glow ? 0.4 : 0.2} />
      <path d="M36 37 L36 80" stroke={c.woodShade} strokeWidth="2" strokeLinecap="round" opacity=".85" />
      <path d={campHem([-88, 60], [60, 29], 6, 4, 5)} fill={c.tentEdge} {...thin} />
      {/* a drape hanging at the corner */}
      <path d="M58 30 C61 46 63 62 69 77 C63 79 57 78 53 77 C56 61 57 46 58 30 Z" fill={c.tentLit} {...thin} />
      <path d="M59.5 37 C61 52 63 64 66 74" fill="none" stroke={c.tentShade} strokeWidth="1" opacity=".6" />
      {/* the front pole and the knob on the peak */}
      <path d="M14 45 L14 86" stroke={c.ink} strokeWidth="4.6" strokeLinecap="round" />
      <path d="M14 45 L14 86" stroke={c.wood} strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="0" cy="-2" r="3.2" fill={c.wood} {...thin} />
    </g>
  )
}

/** The sun on a smaller scale than the camp's: a warm disc with soft rays, and a wide glow washing the sky. */
function Sun({ x, y, hot, low, wash, gid }: { x: number; y: number; hot: boolean; low: number; wash: string; gid: string }) {
  return (
    <g transform={`translate(${f(x)} ${f(y)})`}>
      <circle r={110} fill={wash} opacity={0.32 + low * 0.3} />
      <circle r={hot ? 60 : 50} fill={`url(#${gid}-sunglow)`} className={hot ? 'cb-heat' : undefined} />
      <g className="cw-rays">
        {Array.from({ length: 12 }, (_, i) => {
          const r0 = 22
          const r1 = i % 2 === 0 ? 31 : 27.5
          return (
            <path
              key={i}
              transform={`rotate(${i * 30 + 15})`}
              d={`M-1.8 ${-r0}C-2 ${-(r0 + r1) / 2} -1.2 ${-r1} 0 ${-r1}C1.2 ${-r1} 2 ${-(r0 + r1) / 2} 1.8 ${-r0}C1.1 ${-r0 + 1} -1.1 ${-r0 + 1} -1.8 ${-r0}Z`}
              fill={`url(#${gid}-ray)`}
              opacity={0.85 - low * 0.35}
            />
          )
        })}
      </g>
      <circle r="17" fill={`url(#${gid}-sun)`} />
      <path d="M-10 -7.5 C-7.4 -12 -2 -14 2.6 -13.4 C-2.6 -11.4 -6.6 -8.8 -8.6 -4 Z" fill="#fffbe0" opacity=".6" />
    </g>
  )
}

const CLOUD = 'M-52 0 C-60 -1 -61 -12 -50 -15 C-52 -28 -35 -35 -24 -26 C-20 -43 6 -47 13 -30 C21 -39 40 -35 40 -21 C52 -24 61 -10 51 -1 C49 1 46 1.5 43 1.5 L-46 1.5 C-49 1.5 -51 1 -52 0 Z'

export type CampBannerProps = {
  hour: number
  /** share of the month's budget still unspent, 0–1, for the manna on the sand; null shows a little */
  manna: number | null
  /** past the budget: no manna on the sand, and the sun burns */
  dry: boolean
  /** how far spending runs ahead of plan, 0–1: clouds come in */
  pace: number
  /** challenges won: the two latest things won stand small on the sand */
  camp: number
}

export function CampBanner({ hour, manna, dry, pace, camp }: CampBannerProps) {
  const gid = `cb${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const c = useMemo(() => campTones(hour), [hour])
  const [sky0, sky1, sky2, wash] = useMemo(() => bannerSky(hour), [hour])
  const dark = campDark(hour)
  const glow = dark > 0.35
  const h = ((hour % 24) + 24) % 24

  // the sun comes up on the left and goes down on the right, as on the camp screen; the moon follows it at night
  const sunT = (h - 6) / 12
  const sun = sunT > -0.06 && sunT < 1.06 && dark < 0.85 ? { x: 78 + sunT * 240, y: 150 - Math.sin(Math.PI * clamp(sunT)) * 54 } : null
  const low = sun ? 1 - Math.sin(Math.PI * clamp(sunT)) : 0
  const moonH = h >= 18.5 ? h - 18.5 : h + 5.5
  const moonT = moonH / 11
  const moon = (h >= 18.5 || h < 5.5) && dark > 0.4 ? { x: 72 + moonT * 250, y: 150 - Math.sin(Math.PI * moonT) * 46 } : null
  // which flanks catch the light: the left ones in the morning, the right ones after noon
  const east = clamp((13 - h) / 2)

  const flakes = dry ? 0 : Math.round(FLAKES.length * (manna === null ? 0.5 : clamp(manna)))
  const clouds = dark > 0.7 ? 0 : dry || pace > 0.5 ? 2 : pace > 0.15 ? 1 : 0
  const look: CampLook = { night: dark > 0.6, wood: dark > 0.6 ? '#4a4f63' : '#6b4630', cloth: dark > 0.6 ? '#cdbf9b' : '#fbf0cf', fur: dark > 0.6 ? '#2a2f45' : '#5a4636' }
  // the two latest things won, small on the sand between KATY and the right tent
  const won = CAMP_ITEMS.filter((it) => it.n <= camp).slice(-2).reverse()
  const spots = [
    { x: 214, y: 272, w: 30, h: 26 },
    { x: 262, y: 266, w: 26, h: 22 },
  ]

  return (
    <svg className="camp-banner" viewBox="0 -320 390 600" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
      <defs>
        <linearGradient id={`${gid}-sky`} x1="0" y1="-10" x2="0" y2="196" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={sky0} />
          <stop offset=".58" stopColor={sky1} />
          <stop offset="1" stopColor={sky2} />
        </linearGradient>
        <radialGradient id={`${gid}-wash`}>
          <stop offset="0" stopColor={wash} stopOpacity=".9" />
          <stop offset=".5" stopColor={wash} stopOpacity=".3" />
          <stop offset="1" stopColor={wash} stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${gid}-sunglow`}>
          <stop offset="0" stopColor={dry ? '#ffb15e' : '#fff6cc'} stopOpacity=".95" />
          <stop offset=".45" stopColor={dry ? '#ffa04a' : '#ffe9a6'} stopOpacity={dry ? 0.5 : 0.35} />
          <stop offset="1" stopColor="#ffe9a6" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${gid}-sun`} cx=".4" cy=".38" r=".7">
          <stop offset="0" stopColor="#fff3a8" />
          <stop offset=".55" stopColor={dry ? '#ffb347' : '#ffd24f'} />
          <stop offset="1" stopColor={dry ? '#f08a35' : '#f7b52d'} />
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
        <linearGradient id={`${gid}-haze`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky2} stopOpacity="0" />
          <stop offset="1" stopColor={sky2} stopOpacity=".55" />
        </linearGradient>
        <linearGradient id={`${gid}-dune`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={c.dune1} />
          <stop offset="1" stopColor={c.dune2} />
        </linearGradient>
        <linearGradient id={`${gid}-sand`} x1="0" y1="212" x2="0" y2="282" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor={c.sand0} />
          <stop offset=".6" stopColor={c.sand1} />
          <stop offset="1" stopColor={c.sand2} />
        </linearGradient>
        <radialGradient id={`${gid}-light`}>
          <stop offset="0" stopColor={c.ripple} stopOpacity=".6" />
          <stop offset="1" stopColor={c.ripple} stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${gid}-roof`} x1="0" y1="0" x2=".3" y2="1">
          <stop offset="0" stopColor={c.tentLit} />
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
        <radialGradient id={`${gid}-contact`}>
          <stop offset="0" stopColor={c.shadow} stopOpacity=".4" />
          <stop offset=".6" stopColor={c.shadow} stopOpacity=".16" />
          <stop offset="1" stopColor={c.shadow} stopOpacity="0" />
        </radialGradient>
        <clipPath id={`${gid}-far`}>
          <path d={FAR} />
        </clipPath>
        <clipPath id={`${gid}-near`}>
          <path d={NEAR} />
        </clipPath>
      </defs>

      {/* the sky, and the stars once the light has gone */}
      <rect x="-60" y="-330" width="510" height="560" fill={`url(#${gid}-sky)`} />
      {dark > 0.35 && (
        <g opacity={clamp((dark - 0.35) / 0.5)}>
          {STARS.map((s, i) => (
            <circle key={i} className="cw-twinkle" cx={f(s.x)} cy={f(s.y)} r={f(s.s)} fill="#fbf3dc" style={{ animationDelay: `${f(s.d)}s` }} />
          ))}
        </g>
      )}
      {sun && <Sun x={sun.x} y={sun.y} hot={dry} low={low} wash={`url(#${gid}-wash)`} gid={gid} />}
      {moon && (
        <g transform={`translate(${f(moon.x)} ${f(moon.y)}) scale(.78)`} opacity={clamp((dark - 0.4) / 0.4)}>
          <circle r="54" fill={`url(#${gid}-glow)`} opacity=".4" />
          <path d="M5 -19.4 C-7 -21 -19.6 -12 -19.6 1 C-19.6 13 -9.6 21 2 20.2 C10 19.6 16.6 15 19.2 8.6 C14 12.4 6 13 0 9 C-7 4.4 -8.4 -6 -3 -13 C-0.8 -16 2 -18.2 5 -19.4 Z" fill={`url(#${gid}-moon)`} />
          <path d="M-14 4 C-13 11 -7 15.6 0 16 C-6 13.6 -10.4 9.6 -12 3 Z" fill="#e8c873" opacity=".6" />
        </g>
      )}
      {clouds > 0 && (
        <g opacity={0.85 - dark * 1.2}>
          {([[70, 128, 0.34], [214, 112, 0.28]] as const).slice(0, clouds).map(([x, y, k], i) => (
            <g key={i} transform={`translate(${x} ${y}) scale(${k})`}>
              <path d={CLOUD} fill={`url(#${gid}-cloud)`} />
            </g>
          ))}
        </g>
      )}

      {/* the far range, softest, its faces lit from the sun's side; then the pinker hills in front */}
      <path d={FAR} fill={c.mtFar} />
      <g clipPath={`url(#${gid}-far)`}>
        {FAR_PEAKS.map(([x, y, w, hh], i) => (
          <g key={i}>
            <path d={facet(x, y, -1, w, hh)} fill={c.mtFarLit} opacity={0.14 + east * 0.5} />
            <path d={facet(x, y, 1, w, hh)} fill={c.mtFarLit} opacity={0.14 + (1 - east) * 0.5} />
            <path d={facet(x, y, east > 0.5 ? 1 : -1, w * 0.7, hh * 0.8)} fill={c.mtFarShade} opacity=".22" />
          </g>
        ))}
      </g>
      <rect x="-40" y="150" width="470" height="50" fill={`url(#${gid}-haze)`} />
      <path d={NEAR} fill={c.mtNear} />
      <g clipPath={`url(#${gid}-near)`}>
        {NEAR_PEAKS.map(([x, y, w, hh], i) => (
          <path key={i} d={facet(x, y, east > 0.5 ? -1 : 1, w, hh)} fill={c.mtNearLit} opacity=".6" />
        ))}
      </g>

      {/* shrubs and palms on the far dunes */}
      <Bush x={160} y={192} s={7} seed={1} c={c} />
      <Bush x={232} y={194} s={6} seed={2} c={c} />
      {PALMS.filter((p) => p.h < 40).map((p, i) => (
        <PalmTree key={i} p={p} c={c} sway={i * 1.3} />
      ))}

      {/* the dunes */}
      <path d="M-40 206 C10 196 60 192 100 196 C140 200 160 206 196 206 C236 206 270 194 310 194 C350 194 390 202 430 204 V240 H-40 Z" fill={c.dune0} />
      <path d="M-40 206 C10 196 60 192 100 196 C120 198 134 201 148 204 M226 202 C254 197 282 194 310 194 C336 194 360 198 384 201" fill="none" stroke={c.duneLit} strokeWidth="1.3" strokeLinecap="round" opacity=".8" />
      <path d="M-40 216 C20 208 80 206 130 210 C170 213 200 216 240 214 C290 211 330 206 430 210 V244 H-40 Z" fill={`url(#${gid}-dune)`} />
      <path d="M240 214 C290 211 330 206 400 208" fill="none" stroke={c.duneLit} strokeWidth="1.1" strokeLinecap="round" opacity=".7" />
      <Bush x={182} y={214} s={8} seed={4} c={c} />
      <Bush x={-2} y={212} s={10} seed={3} c={c} />

      {/* the big palms at the edges, outlined like the near things */}
      {PALMS.filter((p) => p.h >= 40).map((p, i) => (
        <PalmTree key={i} p={p} c={c} ink sway={i * 2.1 + 0.5} />
      ))}

      {/* the sand the camp stands on, with wind ripples and its light */}
      <path d="M-40 226 C40 218 120 216 200 220 C280 224 340 218 430 216 V300 H-40 Z" fill={`url(#${gid}-sand)`} />
      <ellipse cx="210" cy="250" rx="150" ry="22" fill={`url(#${gid}-light)`} />
      <g fill="none" stroke={c.ripple} strokeWidth="1.6" strokeLinecap="round" opacity=".55">
        <path d="M150 236 C186 231 222 232 250 236" />
        <path d="M284 252 C316 247 348 248 372 252" />
        <path d="M-10 266 C20 261 52 262 76 266" />
      </g>

      {/* a tent at each edge: the left one opens toward the middle, the right one is the same tent turned round */}
      <g transform="translate(40 172) scale(.92)">
        <Tent c={c} glow={glow} gid={gid} />
      </g>
      <g transform="translate(352 186) scale(-.88 .88)">
        <Tent c={c} glow={glow} gid={gid} />
      </g>
      {glow && (
        <g opacity={(dark - 0.35) / 0.65} className="cw-flicker">
          <ellipse cx="80" cy="254" rx="36" ry="9" fill={`url(#${gid}-pool)`} />
          <ellipse cx="330" cy="262" rx="32" ry="8" fill={`url(#${gid}-pool)`} />
        </g>
      )}

      {/* manna on the ground: what's left of the month's budget */}
      <g>
        {FLAKES.slice(0, flakes).map((fl, i) => (
          <g key={i}>
            <path d={fl.sh} fill={c.flakeShade} />
            <path d={fl.d} fill={c.flake} />
          </g>
        ))}
      </g>
      {/* the latest things won, small on the sand */}
      {won.map((it, i) => {
        const art = CAMP_ART[it.key]
        const s = spots[i]
        if (!art) return null
        const k = Math.min(s.w / art.w, s.h / art.h)
        return (
          <g key={it.key}>
            <ellipse cx={s.x} cy={s.y + 0.6} rx={s.w * 0.46} ry={Math.max(2, s.w * 0.07)} fill={`url(#${gid}-contact)`} />
            <g transform={`translate(${f(s.x - art.cx * k)} ${s.y}) scale(${f(k)})`}>{art.draw(look)}</g>
          </g>
        )
      })}

      <Stone x={176} y={276} s={4} seed={61} c={c} />
      <Tuft x={150} y={268} s={11} seed={22} c={c} />
      <Tuft x={300} y={278} s={13} seed={24} c={c} ink />
      <Tuft x={384} y={279} s={15} seed={26} c={c} ink />
      <Tuft x={4} y={279} s={14} seed={28} c={c} ink />
    </svg>
  )
}
