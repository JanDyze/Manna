import { useId, type ReactNode } from 'react'
import type { BadgeGroup, BadgeKey, BadgeState } from '../lib/badges'
import { BADGES } from '../lib/badges'

// The badges' medallions, drawn the way the camp is drawn: the warm outline (#3F2C1B), three tones to a shape
// (base, shade, light), soft gradients, hand-tuned curves. One frame for all of them: a ribbon in the group's colour
// behind, a gold rim with a ring of beads, a cream face (a night-blue one for the secret ones) and a glyph per badge.
// Not yet earned: the rim goes grey and the glyph a ghost. A secret not found: a plain rim and a hand-drawn "?".
//
// The drawing is 100 units across, the face's middle at (0 -4), 30 units round; each glyph is drawn about (0 0) and
// stays within ~24 units of it, so it reads at 64px on the shelf and fills out at 140px in the sheet.

const INK = '#3F2C1B'
type Tone = [base: string, shade: string, light: string]

/** The warm outline, w units wide, round at the joins. */
const ink = (w = 2) => ({ stroke: INK, strokeWidth: w, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const })

/** A stroke with the outline round it: a line drawn twice, the ink a little wider underneath. */
function Inked({ d, w, c, edge = 2.2 }: { d: string; w: number; c: string; edge?: number }) {
  return (
    <>
      <path d={d} fill="none" stroke={INK} strokeWidth={w + edge * 2} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
    </>
  )
}

/** A four-pointed glint, r units to a point. */
const glint = (x: number, y: number, r: number) =>
  `M${x} ${y - r} C${x + r * 0.16} ${y - r * 0.16} ${x + r * 0.16} ${y - r * 0.16} ${x + r} ${y} C${x + r * 0.16} ${y + r * 0.16} ${x + r * 0.16} ${y + r * 0.16} ${x} ${y + r} C${x - r * 0.16} ${y + r * 0.16} ${x - r * 0.16} ${y + r * 0.16} ${x - r} ${y} C${x - r * 0.16} ${y - r * 0.16} ${x - r * 0.16} ${y - r * 0.16} ${x} ${y - r} Z`

// ---------- the frame ----------

const GOLD: Tone = ['#E9B24C', '#B8792A', '#FADD8E']
const GREY: Tone = ['#D6CDBF', '#ADA291', '#ECE6DC']
const PLAIN: Tone = ['#CFC3B2', '#A49681', '#E6DCCB']

const RIBBON: Record<BadgeGroup, Tone> = {
  giving: ['#B8404A', '#8A2733', '#D3666B'],
  goals: ['#2F7F86', '#1F5C63', '#52A3A8'],
  debts: ['#6E8F55', '#4F6B3B', '#94B077'],
  habits: ['#3A5A96', '#26406F', '#5E7DB6'],
  budget: ['#B9733A', '#8A4E24', '#D69559'],
  challenges: ['#7E4E7C', '#5A3359', '#A1709E'],
  secret: ['#4B4F8A', '#31346A', '#7075B0'],
}
const RIBBON_GREY: Tone = ['#C9C0B2', '#A89D8B', '#DDD6CA']

/** The two tails of the ribbon, hanging from behind the medallion, each cut in a V. */
function Ribbon({ tone, faded }: { tone: Tone; faded: boolean }) {
  const [base, shade, light] = tone
  const tail = (s: 1 | -1) => (
    <g transform={`scale(${s} 1)`}>
      <path d="M-17 14 L-27.4 44 L-21 40.2 L-16.6 46.6 L-5.2 20 Z" fill={base} {...ink(faded ? 1.6 : 2)} stroke={faded ? '#9C907E' : INK} />
      <path d="M-10.4 18 L-19.6 42.4 L-16.6 46.6 L-5.2 20 Z" fill={shade} opacity=".75" />
      <path d="M-18.2 22 L-24.2 38.6" stroke={light} strokeWidth="1.6" strokeLinecap="round" opacity=".9" />
    </g>
  )
  return (
    <g>
      {tail(1)}
      {tail(-1)}
    </g>
  )
}

/** The beads round the rim: n small bumps of light, each with a dark side, like a milled edge. */
function Beads({ tone, n = 28 }: { tone: Tone; n?: number }) {
  const [, shade, light] = tone
  return (
    <g>
      {Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2
        const [x, y] = [Math.cos(a) * 34.4, -4 + Math.sin(a) * 34.4]
        return (
          <g key={i}>
            <circle cx={(x + 0.35).toFixed(2)} cy={(y + 0.45).toFixed(2)} r="1.3" fill={shade} opacity=".5" />
            <circle cx={x.toFixed(2)} cy={y.toFixed(2)} r="1.2" fill={light} />
          </g>
        )
      })}
    </g>
  )
}

type Kit = { id: (s: string) => string; url: (s: string) => string }

/** The rim and the face. `night`: the deep blue face of the secret ones. */
function Frame({ tone, kit, night, beads, faded, children }: { tone: Tone; kit: Kit; night: boolean; beads: boolean; faded: boolean; children: ReactNode }) {
  const [base, shade, light] = tone
  const { id, url } = kit
  const face = night ? (faded ? ['#4A5068', '#353A50'] : ['#3E4C7A', '#222B4A']) : faded ? ['#F6F1E8', '#E7DFD1'] : ['#FFFAEC', '#F4DFB4']
  const edge = faded ? '#9C907E' : INK
  return (
    <g>
      <defs>
        <linearGradient id={id('rim')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={light} />
          <stop offset=".45" stopColor={base} />
          <stop offset="1" stopColor={shade} />
        </linearGradient>
        <linearGradient id={id('lip')} x1="1" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor={light} />
          <stop offset=".5" stopColor={base} />
          <stop offset="1" stopColor={shade} />
        </linearGradient>
        <radialGradient id={id('face')} cx=".38" cy=".3" r=".8">
          <stop offset="0" stopColor={face[0]} />
          <stop offset="1" stopColor={face[1]} />
        </radialGradient>
        <clipPath id={id('clip')}>
          <circle cx="0" cy="-4" r="29.6" />
        </clipPath>
      </defs>
      {/* the rim, lit from the top left */}
      <circle cx="0" cy="-4" r="38.4" fill={url('rim')} stroke={edge} strokeWidth="2.2" />
      {beads && <Beads tone={tone} />}
      <path d="M-30.6 -25 C-25 -33.6 -15 -39.6 -3 -40.2" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity={faded ? 0.35 : 0.6} />
      {/* the inner lip, lit the other way, so the face sits down in it */}
      <circle cx="0" cy="-4" r="31.2" fill={url('lip')} stroke={edge} strokeWidth="1.4" />
      <circle cx="0" cy="-4" r="29.6" fill={url('face')} />
      <g clipPath={url('clip')}>
        {night && (
          <g fill="#F6E7C1" opacity={faded ? 0.35 : 0.7}>
            <circle cx="-17" cy="-20" r=".9" />
            <circle cx="19" cy="-17" r=".7" />
            <circle cx="-21" cy="6" r=".6" />
            <circle cx="21" cy="9" r=".8" />
            <circle cx="6" cy="-28" r=".6" />
          </g>
        )}
        {/* a soft shade along the bottom of the face, under the lip */}
        <path d="M-32 6 C-24 22 24 22 32 6 L32 30 L-32 30 Z" fill={night ? '#10162B' : '#C9A26A'} opacity={night ? 0.35 : 0.16} />
        <g transform="translate(0 -4)">{children}</g>
      </g>
      <circle cx="0" cy="-4" r="29.6" fill="none" stroke={edge} strokeWidth="1.6" />
    </g>
  )
}

// ---------- the glyphs: each about (0 0), within ~24 units ----------

const WOOD: Tone = ['#9A6238', '#6E4024', '#C08556']
const WHEAT: Tone = ['#E8B54B', '#BC862C', '#F9DF91']
const RED: Tone = ['#C8463F', '#93303A', '#E27365']
const LEAF: Tone = ['#7C9C52', '#57743A', '#A6C47A']
const BRASS: Tone = ['#DDA640', '#A8752A', '#F5D68C']
const NAVY = '#34548F'
const CREAM = '#FFF8E6'

/** First fruits: a sheaf of wheat, bound with a red band. */
function Sheaf() {
  const [base, shade, light] = WHEAT
  const ear = (deg: number, k: number, key: string) => (
    <g key={key} transform={`rotate(${deg} 0 3) translate(0 3) scale(${k}) translate(0 -3)`}>
      <path d="M0 3 L0 -6" stroke={shade} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M0 -5.4 C-4 -7.6 -4.6 -14.8 0 -22.6 C4.6 -14.8 4 -7.6 0 -5.4 Z" fill={base} {...ink(1.7)} />
      <path d="M0.4 -7 C2.8 -9 3.2 -14 0.6 -19.6" fill="none" stroke={shade} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M-2.3 -10.6 L0 -8.9 L2.3 -10.6 M-2.6 -14.2 L0 -12.4 L2.6 -14.2 M-2 -17.6 L0 -16 L2 -17.6" fill="none" stroke={shade} strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M-1.6 -9 C-2.4 -12 -2 -15.6 -0.6 -18.4" fill="none" stroke={light} strokeWidth="1.2" strokeLinecap="round" />
      <path d="M0 -22.4 L0 -26" stroke={shade} strokeWidth="1" strokeLinecap="round" />
    </g>
  )
  return (
    <g transform="translate(0 1)">
      {ear(-38, 0.84, 'a')}
      {ear(38, 0.84, 'b')}
      {/* the stalks, gathered and splayed at the foot */}
      <path d="M-4.6 1 C-5.6 8 -8.6 14 -12 19.6 C-4.2 21.8 4.2 21.8 12 19.6 C8.6 14 5.6 8 4.6 1 Z" fill={base} {...ink(1.8)} />
      <path d="M-1.8 5 L-6.4 19.6 M0 5 L0 20.8 M1.8 5 L6.4 19.6" fill="none" stroke={shade} strokeWidth="1.1" strokeLinecap="round" />
      <path d="M-3.4 6 C-4.4 11 -6.4 15 -8.6 18.4" fill="none" stroke={light} strokeWidth="1.3" strokeLinecap="round" />
      {ear(-18, 0.94, 'c')}
      {ear(18, 0.94, 'd')}
      {ear(0, 1, 'e')}
      {/* the band */}
      <path d="M-6.2 -0.2 C-2 1.4 2 1.4 6.2 -0.2 L6.6 4.4 C2.2 6 -2.2 6 -6.6 4.4 Z" fill={RED[0]} {...ink(1.7)} />
      <path d="M-5.4 1.6 C-2 2.8 2 2.8 5.4 1.6" fill="none" stroke={RED[2]} strokeWidth="1" strokeLinecap="round" />
    </g>
  )
}

const HEART = 'M1 5 C-6 0.4 -12.4 -4 -12.4 -10.6 C-12.4 -15.2 -9 -17.8 -5.4 -17.4 C-2.8 -17.1 -0.6 -15.2 1 -12.6 C2.6 -15.2 4.8 -17.1 7.4 -17.4 C11 -17.8 14.4 -15.2 14.4 -10.6 C14.4 -4 8 0.4 1 5 Z'

/** Cheerful giver: a heart held out in an open hand. */
function HeartHand({ kit }: { kit: Kit }) {
  const [skin, skinShade, skinLight] = ['#F1C29A', '#D69A6B', '#FBDCBE']
  return (
    <g transform="translate(-0.6 1)">
      <defs>
        <clipPath id={kit.id('heart')}>
          <path d={HEART} />
        </clipPath>
      </defs>
      {/* the heart */}
      <path d={HEART} fill={RED[0]} />
      <g clipPath={kit.url('heart')}>
        <path d="M6 -20 C12 -12 11 -2 2 6 L20 6 L20 -20 Z" fill={RED[1]} opacity=".7" />
      </g>
      <path d={HEART} fill="none" {...ink(2)} />
      <path d="M-9.4 -12.4 C-8.8 -14.4 -7.2 -15.4 -5.4 -15.2" fill="none" stroke={RED[2]} strokeWidth="2" strokeLinecap="round" />
      <circle cx="-9.6" cy="-9.2" r=".9" fill="#FFE3DA" />
      {/* the sleeve */}
      <path d="M-25 5 L-19.6 4.8 L-19.4 17.4 L-25 17.6 Z" fill={NAVY} {...ink(1.7)} />
      {/* the hand, palm up, fingers to the right; the thumb up against the heart */}
      <path
        d="M-19.6 5.4 C-15.4 4.6 -11.6 4.6 -8.6 5.4 C-9.6 2 -8.4 -0.8 -6 -0.8 C-4 -0.8 -3.2 1.4 -3.4 5.4 L8.4 5 C11.4 4.9 14 4.2 16.8 2.8 C18.8 1.9 21 2.8 20.8 4.8 C20.6 6.4 19 7.4 17 8.6 C13 11.4 9.4 14.4 4.4 15.6 C-1.6 17 -10 16.8 -19.4 16.6 Z"
        fill={skin}
        {...ink(1.9)}
      />
      <path d="M-18.6 13.6 C-10 14.6 -2 14.6 4 13.4 C9 12.2 13 9.6 16.6 7.2" fill="none" stroke={skinShade} strokeWidth="1.6" strokeLinecap="round" />
      <path d="M7.6 8.6 C11 8.2 14 7 16.8 5.2 M5.4 11.4 C9 10.8 12 9.4 14.4 7.8" fill="none" stroke={INK} strokeWidth="1.2" strokeLinecap="round" />
      <path d="M-6.6 1.6 C-6.4 0.6 -5.8 0.2 -5.2 0.2" fill="none" stroke={skinLight} strokeWidth="1.2" strokeLinecap="round" />
      <path d="M-15 7.2 C-10 6.8 -2 6.8 6 6.8" fill="none" stroke={skinLight} strokeWidth="1.4" strokeLinecap="round" />
    </g>
  )
}

/** A flame in three layers, standing on (0 0), h tall. */
function Flame({ h }: { h: number }) {
  const k = h / 20
  return (
    <g transform={`scale(${k})`}>
      <path d="M0.4 -20 C3 -15 7.6 -11.6 7.6 -6.2 C7.6 -2.2 4.4 0.4 0 0.4 C-4.4 0.4 -7.4 -2.4 -7.4 -6 C-7.4 -9.4 -5 -11 -4 -14 C-2.6 -11.6 -1.4 -11 -0.8 -11.6 C-1 -14.6 -0.6 -17.6 0.4 -20 Z" fill="#F2862E" stroke="#C8571F" strokeWidth={1.2 / k} strokeLinejoin="round" />
      <path d="M0.6 -13.6 C2.6 -10.6 4.6 -8.6 4.6 -5.4 C4.6 -2.4 2.6 -0.6 0 -0.6 C-2.6 -0.6 -4.4 -2.4 -4.4 -4.8 C-4.4 -7 -3 -8.4 -2.4 -10 C-1.4 -8.6 -0.6 -8.4 -0.2 -8.8 C-0.4 -10.6 0 -12.2 0.6 -13.6 Z" fill="#FFB63E" />
      <ellipse cx="0.1" cy="-3.6" rx="2.2" ry="3" fill="#FFF3C8" />
    </g>
  )
}

/** Faithful: the clay lamp, kept burning. */
function Lamp({ kit }: { kit: Kit }) {
  const [clay, shade, light] = ['#C67647', '#9C5332', '#E39A69']
  const BOWL = 'M-17 0 C-17 7.4 -10 11 0 11 C10 11 17 7.4 17 0 Z'
  return (
    <g transform="translate(-1.6 3)">
      <defs>
        <radialGradient id={kit.id('glow')}>
          <stop offset="0" stopColor="#FFD889" stopOpacity=".85" />
          <stop offset=".5" stopColor="#FFC160" stopOpacity=".3" />
          <stop offset="1" stopColor="#FFB04A" stopOpacity="0" />
        </radialGradient>
        <clipPath id={kit.id('bowl')}>
          <path d={BOWL} />
        </clipPath>
      </defs>
      <circle cx="0" cy="-12" r="15" fill={kit.url('glow')} />
      {/* the foot */}
      <path d="M-7.6 16 C-8 13.4 -6 11.8 -4.4 10.4 L4.4 10.4 C6 11.8 8 13.4 7.6 16 C3.6 17.2 -3.6 17.2 -7.6 16 Z" fill={shade} {...ink(1.8)} />
      {/* the lug */}
      <path d="M14.6 2 C18 -0.6 22.6 -0.8 23.8 2 C25 4.6 22.4 7.2 19.2 6.6 C17.2 6.2 15.4 5.2 13.6 4.2 Z" fill={clay} {...ink(1.8)} />
      <ellipse cx="19.8" cy="3" rx="1.6" ry="1.3" fill={shade} stroke={INK} strokeWidth="1.1" />
      {/* the bowl */}
      <path d={BOWL} fill={clay} />
      <g clipPath={kit.url('bowl')}>
        <path d="M5 -1 C11 1 12.6 6 7 11 L18 11 L18 -1 Z" fill={shade} />
        <path d="M-13.6 3 C-12 6 -8.6 8 -4.4 8.6" fill="none" stroke={light} strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <path d={BOWL} fill="none" {...ink(2)} />
      {/* the mouth and the oil */}
      <ellipse cx="0" cy="0" rx="17" ry="4.2" fill={light} {...ink(1.9)} />
      <ellipse cx="0" cy="0.3" rx="12.6" ry="2.6" fill="#C9791F" />
      <ellipse cx="-0.6" cy="0" rx="8" ry="1.3" fill="#F7C150" />
      <path d="M0 0 L0.4 -3.4" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
      <g transform="translate(0.4 -2.8)">
        <Flame h={17} />
      </g>
    </g>
  )
}

const STAR = 'M0 -23 C1.6 -10 3.6 -6 16 -3.6 C3.6 -1.2 1.6 2.8 0 21 C-1.6 2.8 -3.6 -1.2 -16 -3.6 C-3.6 -6 -1.6 -10 0 -23 Z'

/** Christmas giver: the star over Bethlehem, long below. */
function Star({ kit }: { kit: Kit }) {
  const [base, shade, light] = ['#F2BF4C', '#CE8E28', '#FFE8A2']
  return (
    <g transform="translate(0 1.4)">
      <defs>
        <radialGradient id={kit.id('shine')}>
          <stop offset="0" stopColor="#FFE9A8" stopOpacity=".9" />
          <stop offset="1" stopColor="#FFE9A8" stopOpacity="0" />
        </radialGradient>
        <clipPath id={kit.id('star')}>
          <path d={STAR} />
        </clipPath>
      </defs>
      <circle cx="0" cy="-3.6" r="17" fill={kit.url('shine')} />
      {/* the short rays between the points */}
      <g transform="translate(0 -3.6) rotate(45) scale(.5) translate(0 3.6)">
        <path d={STAR} fill={light} {...ink(3)} />
      </g>
      <path d={STAR} fill={base} />
      <g clipPath={kit.url('star')}>
        <path d="M0 -24 L0 22 L18 22 L18 -24 Z" fill={shade} opacity=".55" />
        <path d="M-16 -3.6 L16 -3.6 L16 22 L-16 22 Z" fill={shade} opacity=".25" />
        <path d="M-1.4 -15 C-1.8 -10 -2.6 -7.4 -5.4 -5.6" fill="none" stroke={light} strokeWidth="1.6" strokeLinecap="round" />
      </g>
      <path d={STAR} fill="none" {...ink(1.9)} />
      <path d={glint(-13, -17, 3.6)} fill={light} {...ink(1)} />
      <path d={glint(12.6, 11, 2.8)} fill={light} {...ink(1)} />
    </g>
  )
}

/** A hill for flags to stand on, from x0 to x1, its top at y. */
function Hill({ x0, x1, y, foot }: { x0: number; x1: number; y: number; foot: number }) {
  const [base, shade, light] = ['#8FAE6A', '#6E8F55', '#B5CC8C']
  const mid = (x0 + x1) / 2
  return (
    <g>
      <path d={`M${x0} ${foot} C${x0 + 6} ${y + 3} ${mid - 8} ${y} ${mid} ${y} C${mid + 8} ${y} ${x1 - 6} ${y + 3} ${x1} ${foot} Z`} fill={base} {...ink(1.8)} />
      <path d={`M${mid + 4} ${y + 2} C${x1 - 8} ${y + 4} ${x1 - 4} ${y + 8} ${x1 - 2} ${foot - 1}`} fill="none" stroke={shade} strokeWidth="2" strokeLinecap="round" />
      <path d={`M${x0 + 6} ${foot - 3} C${x0 + 9} ${y + 5} ${mid - 8} ${y + 1.6} ${mid - 2} ${y + 1.4}`} fill="none" stroke={light} strokeWidth="1.4" strokeLinecap="round" />
    </g>
  )
}

/** A pole with a waving pennant, its foot at (x y), h tall, the cloth w wide. */
function Pennant({ x, y, h, w, tone }: { x: number; y: number; h: number; w: number; tone: Tone }) {
  const [base, shade, light] = tone
  const top = y - h
  const d = `M${x + 0.6} ${top + 1} C${x + w * 0.3} ${top - 1} ${x + w * 0.6} ${top + 3} ${x + w} ${top + 1} L${x + w * 0.86} ${top + 6.6} L${x + w * 1.02} ${top + 12.4} C${x + w * 0.62} ${top + 14.4} ${x + w * 0.32} ${top + 10.4} ${x + 0.6} ${top + 12.2} Z`
  return (
    <g>
      <path d={`M${x} ${y} L${x} ${top - 1}`} stroke={INK} strokeWidth="4.4" strokeLinecap="round" />
      <path d={`M${x} ${y} L${x} ${top - 1}`} stroke={WOOD[2]} strokeWidth="1.8" strokeLinecap="round" />
      <path d={d} fill={base} {...ink(1.7)} />
      <path d={`M${x + w * 0.55} ${top + 2.6} C${x + w * 0.7} ${top + 6} ${x + w * 0.66} ${top + 9} ${x + w * 0.56} ${top + 11.6}`} fill="none" stroke={shade} strokeWidth="2" strokeLinecap="round" />
      <path d={`M${x + 2.6} ${top + 3.4} C${x + w * 0.3} ${top + 2.4} ${x + w * 0.42} ${top + 3.4} ${x + w * 0.5} ${top + 4}`} fill="none" stroke={light} strokeWidth="1.2" strokeLinecap="round" />
      <circle cx={x} cy={top - 2.2} r="1.9" fill={BRASS[0]} {...ink(1.2)} />
    </g>
  )
}

/** A place to aim: one flag on a hill. */
function Flag() {
  return (
    <g transform="translate(0 0)">
      <Pennant x={-5} y={12} h={32} w={22} tone={RED} />
      <Hill x0={-23} x1={21} y={10} foot={21} />
    </g>
  )
}

/** Three for three: three flags on one hill. */
function Flags() {
  return (
    <g>
      <Pennant x={-15} y={12} h={22} w={12} tone={['#2F7F86', '#1F5C63', '#52A3A8']} />
      <Pennant x={11} y={12} h={22} w={12} tone={BRASS} />
      <Pennant x={-2} y={8} h={30} w={14} tone={RED} />
      <Hill x0={-24} x1={24} y={7} foot={21} />
    </g>
  )
}

/** Reached it: an arrow in the middle of the target. */
function Target({ kit }: { kit: Kit }) {
  const [red, redShade] = RED
  const c = { x: -3, y: 3 }
  return (
    <g>
      <defs>
        <clipPath id={kit.id('target')}>
          <circle cx={c.x} cy={c.y} r="19" />
        </clipPath>
      </defs>
      <circle cx={c.x} cy={c.y} r="19" fill={red} />
      <circle cx={c.x} cy={c.y} r="14" fill={CREAM} />
      <circle cx={c.x} cy={c.y} r="9.2" fill={red} />
      <circle cx={c.x} cy={c.y} r="4.6" fill={CREAM} />
      <g clipPath={kit.url('target')}>
        <path d="M-24 10 C-14 24 10 26 18 8 L22 30 L-24 30 Z" fill={redShade} opacity=".35" />
      </g>
      <circle cx={c.x} cy={c.y} r="19" fill="none" {...ink(2)} />
      <circle cx={c.x} cy={c.y} r="14" fill="none" stroke={INK} strokeWidth="1" opacity=".5" />
      <circle cx={c.x} cy={c.y} r="9.2" fill="none" stroke={INK} strokeWidth="1" opacity=".5" />
      <path d="M-17.6 -6.6 C-16 -10.4 -13 -13.4 -9.4 -15" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".55" />
      {/* the arrow, in up to its head */}
      <Inked d={`M${c.x + 0.6} ${c.y - 0.6} L17 -17`} w={2} c={WOOD[2]} edge={1.6} />
      <g transform="translate(17 -17) rotate(-45)">
        <path d="M0 0 C3 -1 6 -3.4 9 -4.4 L7.4 -0.2 L9 4.4 C6 3.4 3 1 0 0 Z" fill="#2F7F86" {...ink(1.4)} />
        <path d="M-2.4 0 L6.4 0" stroke="#1F5C63" strokeWidth="1" />
      </g>
      <circle cx={c.x} cy={c.y} r="1.6" fill={INK} />
    </g>
  )
}

/** Ahead of time: an hourglass, most of the sand already down. */
function Hourglass({ kit }: { kit: Kit }) {
  const [wood, woodShade, woodLight] = WOOD
  const [sand, sandShade] = ['#EDB95C', '#C98E36']
  const GLASS = 'M-10 -17 C-10 -8 -2.2 -4 -2.2 0 C-2.2 4 -10 8 -10 17 L10 17 C10 8 2.2 4 2.2 0 C2.2 -4 10 -8 10 -17 Z'
  return (
    <g transform="translate(0 0.4)">
      <defs>
        <clipPath id={kit.id('glass')}>
          <path d={GLASS} />
        </clipPath>
      </defs>
      {/* the back posts */}
      <path d="M-12.4 -17 V17 M12.4 -17 V17" stroke={INK} strokeWidth="4.2" strokeLinecap="round" />
      <path d="M-12.4 -17 V17 M12.4 -17 V17" stroke={woodShade} strokeWidth="1.8" strokeLinecap="round" />
      {/* the glass and the sand */}
      <path d={GLASS} fill="#E8F3F3" opacity=".9" />
      <g clipPath={kit.url('glass')}>
        <path d="M-6 -7 C-3 -6 3 -6 6 -7 C4 -4.6 2 -2.6 1.2 0 L-1.2 0 C-2 -2.6 -4 -4.6 -6 -7 Z" fill={sand} />
        <path d="M0 0 L0 10" stroke={sand} strokeWidth="1" />
        <path d="M-11 17 C-10 11.6 -4.6 8.4 0 8 C4.6 8.4 10 11.6 11 17 Z" fill={sand} />
        <path d="M2 9.6 C6 10.6 8.6 13 9.6 17 L12 17 L12 8 Z" fill={sandShade} opacity=".7" />
        <path d="M-7.6 -13.6 C-7 -9.6 -5 -7.4 -3.6 -5.6" fill="none" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" opacity=".9" />
        <path d="M-6.4 13.4 C-6 12 -5 11 -4 10.4" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" opacity=".7" />
      </g>
      <path d={GLASS} fill="none" {...ink(1.8)} />
      {/* the caps */}
      {[-19.4, 19.4].map((y) => (
        <g key={y}>
          <path d={`M-15.6 ${y - 2.6} H15.6 Q17.4 ${y - 2.6} 17.4 ${y} Q17.4 ${y + 2.6} 15.6 ${y + 2.6} H-15.6 Q-17.4 ${y + 2.6} -17.4 ${y} Q-17.4 ${y - 2.6} -15.6 ${y - 2.6} Z`} fill={wood} {...ink(1.8)} />
          <path d={`M-14 ${y - 1} H13`} stroke={woodLight} strokeWidth="1.2" strokeLinecap="round" />
        </g>
      ))}
    </g>
  )
}

/** Clean slate: a chain, snapped open in the middle. */
function Chain() {
  const [steel, , light] = ['#A9B2BA', '#727C86', '#E1E6EA']
  // a link opening to the right: a C, 15 long and 10 high, its ends flared a little where it broke
  const open = 'M3.4 -5 H-5 A5 5 0 0 0 -5 5 H3.4'
  const whole = 'M-5 -5 H5 A5 5 0 0 1 5 5 H-5 A5 5 0 0 1 -5 -5 Z'
  return (
    <g transform="rotate(-28) translate(0 1)">
      <g transform="translate(-23 0)">
        <Inked d={whole} w={3.4} c={steel} edge={1.8} />
        <path d="M-5 -5 H3" stroke={light} strokeWidth="1.1" strokeLinecap="round" />
      </g>
      <g transform="translate(-9 0)">
        <Inked d={open} w={3.4} c={steel} edge={1.8} />
        <path d="M-5 -5 H1.6" stroke={light} strokeWidth="1.1" strokeLinecap="round" />
      </g>
      <g transform="translate(9 0) scale(-1 1)">
        <Inked d={open} w={3.4} c={steel} edge={1.8} />
        <path d="M-5 5 H1.6" stroke={light} strokeWidth="1.1" strokeLinecap="round" />
      </g>
      <g transform="translate(23 0)">
        <Inked d={whole} w={3.4} c={steel} edge={1.8} />
        <path d="M-5 -5 H3" stroke={light} strokeWidth="1.1" strokeLinecap="round" />
      </g>
      {/* the snap */}
      <g stroke={BRASS[0]} strokeWidth="1.6" strokeLinecap="round">
        <path d="M0 -8.6 L0 -12.6 M-2.6 -7.6 L-4.6 -10.6 M2.6 -7.6 L4.6 -10.6" />
        <path d="M0 8.6 L0 12.6 M-2.6 7.6 L-4.6 10.6 M2.6 7.6 L4.6 10.6" />
      </g>
    </g>
  )
}

/** All square: the scales, level. */
function Scales() {
  const [base, shade, light] = BRASS
  const pan = (x: number) => (
    <g key={x}>
      <path d={`M${x} -13 L${x - 7.4} 2.4 M${x} -13 L${x + 7.4} 2.4`} stroke={INK} strokeWidth="1" opacity=".8" />
      <path d={`M${x - 9} 2 C${x - 8} 7.4 ${x + 8} 7.4 ${x + 9} 2 Z`} fill={base} {...ink(1.8)} />
      <path d={`M${x + 2} 5.4 C${x + 5} 5 ${x + 7} 4 ${x + 8} 2.6`} fill="none" stroke={shade} strokeWidth="1.4" strokeLinecap="round" />
      <path d={`M${x - 6.6} 3.6 C${x - 5} 4.6 ${x - 3} 5 ${x - 1} 5.1`} fill="none" stroke={light} strokeWidth="1.1" strokeLinecap="round" />
    </g>
  )
  return (
    <g transform="translate(0 1)">
      {/* the post and the foot */}
      <Inked d="M0 -15 V15" w={2.6} c={shade} edge={1.7} />
      <path d="M-11 20 C-11 16.4 -6.4 14.8 0 14.8 C6.4 14.8 11 16.4 11 20 Z" fill={base} {...ink(1.8)} />
      <path d="M2 16.4 C5.4 16.6 8.4 17.6 9.2 19.4" fill="none" stroke={shade} strokeWidth="1.4" strokeLinecap="round" />
      {/* the beam, level */}
      <Inked d="M-17.4 -13.2 H17.4" w={2.8} c={base} edge={1.7} />
      <path d="M-15 -13.8 H-4" stroke={light} strokeWidth="1" strokeLinecap="round" />
      {pan(-17)}
      {pan(17)}
      <circle cx="0" cy="-17.6" r="3" fill={base} {...ink(1.6)} />
      <circle cx="-0.8" cy="-18.4" r=".9" fill={light} />
    </g>
  )
}

/** A wall calendar with its rings, a red top, and what's written on it. */
function Calendar({ children }: { children: ReactNode }) {
  const [red, redShade, redLight] = RED
  return (
    <g>
      <path d="M-16.6 -14.6 Q-16.6 -17 -14.2 -17 H14.2 Q16.6 -17 16.6 -14.6 V17.4 Q16.6 19.8 14.2 19.8 H-14.2 Q-16.6 19.8 -16.6 17.4 Z" fill={CREAM} {...ink(1.9)} />
      <path d="M-15.6 18.8 H15 Q15.6 18.8 15.6 17.6" fill="none" stroke="#E8D9B8" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M-16.6 -8 V-14.6 Q-16.6 -17 -14.2 -17 H14.2 Q16.6 -17 16.6 -14.6 V-8 Z" fill={red} {...ink(1.9)} />
      <path d="M-14 -12.4 H6" stroke={redLight} strokeWidth="1.3" strokeLinecap="round" />
      <path d="M-16 -8.6 H16" stroke={redShade} strokeWidth="1.2" />
      {[-8, 8].map((x) => (
        <g key={x}>
          <Inked d={`M${x} -20.6 V-14`} w={1.8} c="#B9C0C6" edge={1.3} />
        </g>
      ))}
      {children}
    </g>
  )
}

/** A week of it: a calendar with a big 7. */
function Week() {
  return (
    <Calendar>
      <path d="M-6.6 -1.6 C-2 -2.2 2.6 -2 6.8 -2.4 C3 2.6 0.4 8.4 -1 15" fill="none" stroke={NAVY} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
    </Calendar>
  )
}

/** A month of it: a calendar with 30 on it. */
function Month() {
  return (
    <Calendar>
      <g fill="none" stroke={NAVY} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M-12 0.4 C-10.6 -2 -4.4 -2.6 -4.4 1.4 C-4.4 4 -6.6 5.4 -8.8 5.6 C-5.8 5.6 -3.8 7.4 -3.8 10.4 C-3.8 15.2 -10.4 15.6 -12.6 12.6" />
        <path d="M5.6 -1.4 C10.4 -1.4 11.4 4 11.4 7 C11.4 10.6 9.8 15.2 5.4 15.2 C1.2 15.2 0 10.6 0 7 C0 3.4 1.4 -1.4 5.6 -1.4 Z" />
      </g>
    </Calendar>
  )
}

/** A coin lying flat: its edge, its face, a ring pressed in it. */
function FlatCoin({ x, y, rx = 11, ry = 4, th = 3.6 }: { x: number; y: number; rx?: number; ry?: number; th?: number }) {
  const [base, shade, light] = BRASS
  return (
    <g>
      <path d={`M${x - rx} ${y} V${y + th} A${rx} ${ry} 0 0 0 ${x + rx} ${y + th} V${y} Z`} fill={shade} {...ink(1.6)} />
      <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={base} {...ink(1.6)} />
      <ellipse cx={x} cy={y} rx={rx * 0.64} ry={ry * 0.56} fill="none" stroke={shade} strokeWidth="1" />
      <path d={`M${x - rx * 0.7} ${y - ry * 0.3} C${x - rx * 0.5} ${y - ry * 0.8} ${x - rx * 0.1} ${y - ry * 0.85} ${x + rx * 0.2} ${y - ry * 0.8}`} fill="none" stroke={light} strokeWidth="1.1" strokeLinecap="round" />
    </g>
  )
}

/** A peso sign, about 11 units tall, in the coin's dark gold. */
const Peso = ({ x, y, k = 1 }: { x: number; y: number; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`} fill="none" stroke="#8A5A12" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d="M-2.4 5.4 V-5.2 H0.8 C4.6 -5.2 4.6 1 0.8 1 H-2.4" />
    <path d="M-5 -2.8 H5.2 M-5 -0.6 H5.2" strokeWidth="1.2" />
  </g>
)

/** A coin standing up, face on: r round. */
function StandingCoin({ x, y, r, peso = false }: { x: number; y: number; r: number; peso?: boolean }) {
  const [base, shade, light] = BRASS
  return (
    <g>
      <circle cx={x + 1.2} cy={y} r={r} fill={shade} {...ink(1.7)} />
      <circle cx={x} cy={y} r={r} fill={base} {...ink(1.7)} />
      <circle cx={x} cy={y} r={r * 0.74} fill="none" stroke={shade} strokeWidth="1" />
      <path d={`M${x - r * 0.62} ${y - r * 0.36} C${x - r * 0.46} ${y - r * 0.7} ${x - r * 0.16} ${y - r * 0.82} ${x + r * 0.14} ${y - r * 0.82}`} fill="none" stroke={light} strokeWidth="1.3" strokeLinecap="round" />
      {peso && <Peso x={x} y={y} k={r / 9.4} />}
    </g>
  )
}

/** Counted: a stack of coins and one stood up beside it. */
function Coins() {
  return (
    <g transform="translate(0 1)">
      <FlatCoin x={-7} y={15} />
      <FlatCoin x={-6} y={10.6} />
      <FlatCoin x={-7.4} y={6.2} />
      <FlatCoin x={-6.4} y={1.8} />
      <FlatCoin x={-7} y={-2.6} />
      <StandingCoin x={11} y={7} r={9.6} peso />
      <path d={glint(-15, -12, 3.4)} fill={BRASS[2]} {...ink(1)} />
    </g>
  )
}

/** To the peso: a coin on the scale, the needle straight up. */
function Weigh() {
  const [teal, tealShade, tealLight] = ['#2F7F86', '#1F5C63', '#52A3A8']
  return (
    <g transform="translate(0 1)">
      {/* the body */}
      <path d="M-15.4 19.4 L-12.8 -0.6 C-12.6 -2.2 -11.4 -3 -10 -3 L10 -3 C11.4 -3 12.6 -2.2 12.8 -0.6 L15.4 19.4 Z" fill={teal} {...ink(1.9)} />
      <path d="M8.6 -1.6 C10 -1.4 10.8 -0.6 11 0.6 L13.2 18.4 L9.4 18.4 Z" fill={tealShade} opacity=".8" />
      <path d="M-10.6 0.4 L-12.4 16" stroke={tealLight} strokeWidth="1.4" strokeLinecap="round" />
      {/* the dial, the needle at the top */}
      <circle cx="0" cy="8.4" r="7.4" fill={CREAM} {...ink(1.7)} />
      <path d="M-5 3.6 L-4 4.6 M0 1.8 V3.2 M5 3.6 L4 4.6 M-6.6 8.4 H-5.2 M6.6 8.4 H5.2" stroke={INK} strokeWidth="1" strokeLinecap="round" />
      <path d="M0 8.4 L0 2.8" stroke={RED[0]} strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="0" cy="8.4" r="1.3" fill={INK} />
      {/* the pan */}
      <path d="M-2.2 -3 V-6 H2.2 V-3" fill={tealShade} {...ink(1.4)} />
      <path d="M-14 -6.6 C-14 -8.8 14 -8.8 14 -6.6 C14 -4.8 -14 -4.8 -14 -6.6 Z" fill="#B9C0C6" {...ink(1.7)} />
      {/* the coin on it */}
      <StandingCoin x={-0.6} y={-15.6} r={8.6} peso />
    </g>
  )
}

/** Kept within: a picket fence. */
function Fence() {
  const [wood, shade, light] = ['#C48A52', '#9C6433', '#E3B27A']
  const pickets = [-15.6, -5.2, 5.2, 15.6]
  return (
    <g transform="translate(0 0)">
      {/* the rails behind */}
      {[-5.6, 7].map((y) => (
        <g key={y}>
          <path d={`M-23 ${y - 2} H23 V${y + 2} H-23 Z`} fill={shade} {...ink(1.6)} />
        </g>
      ))}
      {pickets.map((x, i) => {
        const top = -16 + (i % 2 ? 1.2 : 0)
        return (
          <g key={x}>
            <path d={`M${x - 3.6} 16 V${top + 4.4} L${x} ${top} L${x + 3.6} ${top + 4.4} V16 Z`} fill={wood} {...ink(1.7)} />
            <path d={`M${x + 1.4} ${top + 4} V14.6`} stroke={shade} strokeWidth="1.4" strokeLinecap="round" />
            <path d={`M${x - 1.8} ${top + 4.4} V12`} stroke={light} strokeWidth="1.1" strokeLinecap="round" />
            <circle cx={x} cy="-5.6" r=".7" fill={INK} />
            <circle cx={x} cy="7" r=".7" fill={INK} />
          </g>
        )
      })}
      {/* grass along the foot */}
      <path d="M-24 18.4 C-12 15.6 12 15.6 24 18.4" fill="none" stroke={INK} strokeWidth="5.4" strokeLinecap="round" />
      <path d="M-24 18.4 C-12 15.6 12 15.6 24 18.4" fill="none" stroke={LEAF[0]} strokeWidth="2.4" strokeLinecap="round" />
      <path d="M-19 16.6 l-1 -3 M-10 16 l.6 -3.2 M-1 15.8 l-.8 -3 M9.6 16 l1 -3 M19.4 16.6 l-.6 -3" stroke={LEAF[1]} strokeWidth="1.3" strokeLinecap="round" />
    </g>
  )
}

/** A leaf, pointing along +x from (0 0), len long. */
const LEAF_D = (len: number) => `M0 0 C${len * 0.26} ${-len * 0.3} ${len * 0.72} ${-len * 0.32} ${len} 0 C${len * 0.72} ${len * 0.32} ${len * 0.26} ${len * 0.3} 0 0 Z`

/** One side of a wreath: leaves in pairs up an arc of radius r about (cx cy), from angle a0 to a1 (degrees). */
function Branch({ cx, cy, r, a0, a1, n, len }: { cx: number; cy: number; r: number; a0: number; a1: number; n: number; len: number }) {
  const [base, shade, light] = LEAF
  const out: ReactNode[] = []
  for (let i = 0; i < n; i++) {
    const a = a0 + ((a1 - a0) * i) / (n - 1)
    const rad = (a * Math.PI) / 180
    const [x, y] = [cx + Math.cos(rad) * r, cy + Math.sin(rad) * r]
    const along = a + 90 // the way the branch grows
    const leaf = (deg: number, fill: string, k: number, key: string) => (
      <g key={key} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${deg.toFixed(1)}) scale(${k})`}>
        <path d={LEAF_D(len)} fill={fill} {...ink(1.3 / k)} />
        <path d={`M${len * 0.2} 0 L${len * 0.75} 0`} stroke={fill === base ? light : base} strokeWidth={0.9 / k} strokeLinecap="round" />
      </g>
    )
    if (i === n - 1) out.push(leaf(along, base, 1, `t${i}`))
    else {
      out.push(leaf(along + 42, shade, 0.9, `i${i}`))
      out.push(leaf(along - 44, base, 1, `o${i}`))
    }
  }
  return (
    <g>
      <path
        d={`M${cx + Math.cos((a0 * Math.PI) / 180) * r} ${cy + Math.sin((a0 * Math.PI) / 180) * r} A${r} ${r} 0 0 1 ${cx + Math.cos((a1 * Math.PI) / 180) * r} ${cy + Math.sin((a1 * Math.PI) / 180) * r}`}
        fill="none"
        stroke={INK}
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      <path
        d={`M${cx + Math.cos((a0 * Math.PI) / 180) * r} ${cy + Math.sin((a0 * Math.PI) / 180) * r} A${r} ${r} 0 0 1 ${cx + Math.cos((a1 * Math.PI) / 180) * r} ${cy + Math.sin((a1 * Math.PI) / 180) * r}`}
        fill="none"
        stroke={shade}
        strokeWidth="1"
        strokeLinecap="round"
      />
      {out}
    </g>
  )
}

/** A small bow where a wreath's two branches meet. */
const Bow = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <path d="M0 0 L-4.6 7 L-2 6.4 L-1.4 8.8 L1 1.6 Z M0 0 L4.6 7 L2 6.4 L1.4 8.8 L-1 1.6 Z" fill={RED[1]} {...ink(1.2)} />
    <path d="M0 0 C-3 -3.6 -7.4 -2.6 -6.6 0.4 C-6 2.6 -2.6 1.6 0 0 Z M0 0 C3 -3.6 7.4 -2.6 6.6 0.4 C6 2.6 2.6 1.6 0 0 Z" fill={RED[0]} {...ink(1.3)} />
    <circle cx="0" cy="0" r="1.8" fill={RED[0]} {...ink(1.2)} />
  </g>
)

/** First win: a laurel wreath, open at the top. */
function Laurel() {
  return (
    <g transform="translate(0 0.6)">
      <Branch cx={0} cy={-1} r={17} a0={100} a1={238} n={7} len={8.6} />
      <g transform="scale(-1 1)">
        <Branch cx={0} cy={-1} r={17} a0={100} a1={238} n={7} len={8.6} />
      </g>
      <Bow x={0} y={15.4} />
    </g>
  )
}

/** One straight laurel sprig from (0 0) out along +y, len long, leaves in pairs. */
function Sprig({ len }: { len: number }) {
  const [base, shade, light] = LEAF
  const n = 3
  const leaf = (x: number, y: number, deg: number, fill: string, key: string) => (
    <g key={key} transform={`translate(${x} ${y}) rotate(${deg})`}>
      <path d={LEAF_D(6.4)} fill={fill} {...ink(1.2)} />
      <path d="M1.2 0 L4.8 0" stroke={fill === base ? light : base} strokeWidth=".8" strokeLinecap="round" />
    </g>
  )
  const leaves: ReactNode[] = []
  for (let i = 0; i < n; i++) {
    const y = 3 + (i * (len - 7)) / n
    leaves.push(leaf(0, y, 90 + 52, i % 2 ? shade : base, `l${i}`), leaf(0, y, 90 - 52, i % 2 ? base : shade, `r${i}`))
  }
  leaves.push(leaf(0, len - 6.4, 90, base, 'tip'))
  return (
    <g>
      <path d={`M0 0 L0 ${len - 4}`} stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      <path d={`M0 0 L0 ${len - 4}`} stroke={shade} strokeWidth="1" strokeLinecap="round" />
      {leaves}
    </g>
  )
}

/** Four wins: four laurel sprigs about a gold boss. */
function Laurels() {
  return (
    <g>
      {[45, 135, 225, 315].map((a) => (
        <g key={a} transform={`rotate(${a - 90}) translate(0 5)`}>
          <Sprig len={20} />
        </g>
      ))}
      <circle cx="0" cy="0" r="6.4" fill={BRASS[0]} {...ink(1.7)} />
      <circle cx="0" cy="0" r="4" fill="none" stroke={BRASS[1]} strokeWidth="1" />
      <path d="M-3.6 -2.2 C-2.8 -3.8 -1.2 -4.6 0.4 -4.6" fill="none" stroke={BRASS[2]} strokeWidth="1.2" strokeLinecap="round" />
    </g>
  )
}

/** The whole camp: a goat-hair tent, its flap tied back, a pennant on the pole. */
function Tent({ kit }: { kit: Kit }) {
  const [cloth, shade, light] = ['#8A6248', '#654230', '#AE8364']
  const TENT = 'M-23 17 C-19 8 -14 -2 -8 -9 C-5 -12.4 -2.4 -14.6 0 -15.6 C2.4 -14.6 5 -12.4 8 -9 C14 -2 19 8 23 17 Z'
  return (
    <g transform="translate(0 1)">
      <defs>
        <clipPath id={kit.id('tent')}>
          <path d={TENT} />
        </clipPath>
      </defs>
      {/* the pole and its pennant */}
      <path d="M0 -15 L0 -24" stroke={INK} strokeWidth="3.6" strokeLinecap="round" />
      <path d="M0 -15 L0 -24" stroke={WOOD[2]} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M0.6 -24 C3 -25 5.6 -23.4 8.6 -24 L7.2 -21.6 L8.6 -19 C5.6 -18.4 3 -20 0.6 -19.4 Z" fill={RED[0]} {...ink(1.3)} />
      <path d={TENT} fill={cloth} />
      <g clipPath={kit.url('tent')}>
        {/* the woven bands of goat hair, and the shade on the right */}
        <path d="M-30 -2 C-10 -4 10 -4 30 -2 M-30 7 C-10 5 10 5 30 7" fill="none" stroke={light} strokeWidth="1.6" opacity=".55" />
        <path d="M0 -16 C6 -8 12 2 16 18 L30 18 L30 -16 Z" fill={shade} opacity=".6" />
        <path d="M-14 -1 C-11 -6.6 -7 -11 -2.6 -14" fill="none" stroke={light} strokeWidth="2" strokeLinecap="round" />
      </g>
      <path d={TENT} fill="none" {...ink(2)} />
      {/* the door, with its flap tied back */}
      <path d="M-6.6 17 C-5.4 9 -2.4 2 0 -1 C2.4 2 5.4 9 6.6 17 Z" fill="#3B2619" {...ink(1.6)} />
      <path d="M-6.6 17 C-5.4 9 -2.4 2 0 -1 C-4 4 -9 8 -10.4 17 Z" fill={light} {...ink(1.5)} />
      <circle cx="0" cy="12" r="2.2" fill="#F6B84F" opacity=".75" />
      {/* the ground and the pegs */}
      <path d="M-25 18 H25" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <path d="M-23 17 L-26.4 19.6 M23 17 L26.4 19.6" stroke={INK} strokeWidth="1.4" strokeLinecap="round" />
    </g>
  )
}

// ----- the secret ones, drawn bright on the night-blue face -----

/** Seven sevens: 777 in gold. */
function Sevens() {
  const seven = 'M-4.6 -6.6 C-1.6 -7 1.8 -6.8 4.8 -7.2 C2 -2.6 0 2.6 -1 8.4'
  return (
    <g transform="translate(0 0.6)">
      {[
        { x: -11.6, y: 1.4, r: -6 },
        { x: 0, y: -1.2, r: 0 },
        { x: 11.6, y: 1.4, r: 6 },
      ].map((p) => (
        <g key={p.x} transform={`translate(${p.x} ${p.y}) rotate(${p.r})`}>
          <Inked d={seven} w={3.6} c="#F5C451" edge={1.6} />
          <path d="M-3.6 -6.4 C-1.6 -6.7 0.6 -6.6 2.4 -6.8" fill="none" stroke="#FFE7A0" strokeWidth="1.1" strokeLinecap="round" />
        </g>
      ))}
      <path d={glint(-14, -14, 3.6)} fill="#FFE7A0" {...ink(1)} />
      <path d={glint(15, 14, 3)} fill="#FFE7A0" {...ink(1)} />
      <path d={glint(2, 15.6, 2.2)} fill="#FFE7A0" />
    </g>
  )
}

/** Midnight manna: an owl on a branch, the moon behind. */
function Owl() {
  const [feather, shade, light] = ['#A97A50', '#7D5534', '#D8B587']
  const BODY = 'M0 -12 C7.4 -12 10.4 -6 10.4 1 C10.4 8.6 6 13.6 0 13.6 C-6 13.6 -10.4 8.6 -10.4 1 C-10.4 -6 -7.4 -12 0 -12 Z'
  return (
    <g transform="translate(-1 0)">
      {/* the moon */}
      <path d="M13.4 -22 C6.4 -21.6 2 -15.6 3 -9 C4 -2.6 10.4 1.6 17 0 C12 -2.4 9.6 -7.6 10.4 -12.6 C11 -16.6 12 -19.4 13.4 -22 Z" fill="#F7E3A1" {...ink(1.6)} />
      {/* the branch */}
      <path d="M-22 16 C-10 13.6 8 13.8 23 15.6" fill="none" stroke={INK} strokeWidth="5" strokeLinecap="round" />
      <path d="M-22 16 C-10 13.6 8 13.8 23 15.6" fill="none" stroke={WOOD[0]} strokeWidth="2" strokeLinecap="round" />
      <path d="M14 14.8 C16 12 18.6 11 20.6 11.4" fill="none" stroke={INK} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M14 14.8 C16 12 18.6 11 20.6 11.4" fill="none" stroke={WOOD[0]} strokeWidth="1.2" strokeLinecap="round" />
      <path d="M20.4 11.4 C22 9.6 24 9.8 24.4 11.4 C22.8 12.6 21.6 12.4 20.4 11.4 Z" fill={LEAF[0]} {...ink(1)} />
      {/* the owl */}
      <path d="M-7.6 -9.6 L-9.6 -16 L-3.6 -11.6 Z M7.6 -9.6 L9.6 -16 L3.6 -11.6 Z" fill={shade} {...ink(1.5)} />
      <path d={BODY} fill={feather} {...ink(1.9)} />
      <path d="M0 -1 C5 -1 7 3 7 6.4 C7 10 4 12.6 0 12.6 C-4 12.6 -7 10 -7 6.4 C-7 3 -5 -1 0 -1 Z" fill={light} />
      <path d="M-3.6 3.6 l1.2 1.2 l1.2 -1.2 M1.2 3.6 l1.2 1.2 l1.2 -1.2 M-1.2 7.4 l1.2 1.2 l1.2 -1.2 M-4.4 8 l1 1 l1 -1 M2.4 8 l1 1 l1 -1" fill="none" stroke={shade} strokeWidth=".9" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M-10 -2 C-11.6 2 -11 7 -8.4 10.6 C-7 6.6 -7.4 2 -10 -2 Z M10 -2 C11.6 2 11 7 8.4 10.6 C7 6.6 7.4 2 10 -2 Z" fill={shade} {...ink(1.4)} />
      {/* the eyes, wide awake */}
      {[-4, 4].map((x) => (
        <g key={x}>
          <circle cx={x} cy="-5.4" r="4" fill={CREAM} {...ink(1.4)} />
          <circle cx={x + (x < 0 ? 0.6 : -0.6)} cy="-5" r="2" fill="#2B1D12" />
          <circle cx={x + (x < 0 ? 1.2 : 0)} cy="-5.8" r=".7" fill="#fff" />
        </g>
      ))}
      <path d="M-1.4 -2.4 L1.4 -2.4 L0 0.4 Z" fill="#F2A33A" {...ink(1)} />
      {/* the feet on the branch */}
      <path d="M-4 13.2 v1.6 M-2.6 13.4 v1.6 M2.6 13.4 v1.6 M4 13.2 v1.6" stroke="#F2A33A" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  )
}

/** Sabbath rest: a mat rolled out, a pillow, and a doze. */
function Mat() {
  const [red, redShade] = ['#C0564A', '#93303A']
  return (
    <g transform="translate(1 -1) scale(1.14)">
      {/* the mat, lying flat */}
      <path d="M-22 13 L-15 2 L22 2 L16 13 Z" fill={red} {...ink(1.8)} />
      <path d="M-18.4 10.8 L-13.6 3.8 L18.8 3.8 L14.4 10.8 Z" fill="none" stroke="#E6B84F" strokeWidth="1.4" />
      <path d="M-14.6 7.4 L16.6 7.4" stroke="#2F6F78" strokeWidth="1.6" />
      <path d="M-22 13 L-15 2" stroke={redShade} strokeWidth="1" />
      <path d="M-22 13 l-1.4 1.2 M-19.6 13 l-1 1.6 M16 13 l1.2 1.4 M13.6 13 l.8 1.6" stroke="#FBF0CF" strokeWidth="1" strokeLinecap="round" />
      {/* the pillow */}
      <path d="M-16.4 3.6 C-17.4 -0.6 -12.4 -3 -6.6 -2.4 C-2.4 -2 -1.2 1 -3 3.6 C-7 5.2 -12.6 5.2 -16.4 3.6 Z" fill={CREAM} {...ink(1.6)} />
      <path d="M-14 1.4 C-11.6 0 -8.6 -0.4 -6 0" fill="none" stroke="#E4D2AE" strokeWidth="1.2" strokeLinecap="round" />
      {/* zz */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <Inked d="M1 -10 H7.4 L1 -3.6 H7.4" w={1.8} c={CREAM} edge={1.2} />
        <Inked d="M11 -19.4 H15.6 L11 -14.8 H15.6" w={1.5} c={CREAM} edge={1.1} />
      </g>
    </g>
  )
}

/** Loaves and fishes: a round loaf and a fish. */
function Loaf({ kit }: { kit: Kit }) {
  const [crust, crustShade, crustLight] = ['#CC8A42', '#9C6029', '#EBB46E']
  const [fish, fishShade, fishLight] = ['#93B6C6', '#62899B', '#D2E5EC']
  const LOAF = 'M-21 4 C-21 -7 -13 -15 -3 -15 C7 -15 14 -8 14 2 C14 5.6 10 6.6 -3.4 6.6 C-15 6.6 -21 6.4 -21 4 Z'
  const FISH = 'M-8 13 C-4 6.6 6 5.4 13 10.4 L20.6 5.6 C19.4 9.4 19.4 12.6 20.6 16.6 L13 12.8 C6 18 -4 18.6 -8 13 Z'
  return (
    <g transform="translate(0 -3)">
      <defs>
        <clipPath id={kit.id('loaf')}>
          <path d={LOAF} />
        </clipPath>
        <clipPath id={kit.id('fish')}>
          <path d={FISH} />
        </clipPath>
      </defs>
      <path d={LOAF} fill={crust} />
      <g clipPath={kit.url('loaf')}>
        <path d="M4 -16 C12 -10 12 0 6 8 L16 8 L16 -16 Z" fill={crustShade} opacity=".6" />
        <path d="M-17 -2 C-15 -7 -11 -11 -6.4 -12.4" fill="none" stroke={crustLight} strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <path d={LOAF} fill="none" {...ink(1.9)} />
      <path d="M-13 -3.4 C-11.4 -6.4 -9 -8 -6.4 -8.4 M-5.4 -6 C-3.8 -9 -1.4 -10.6 1.2 -11 M2.4 -3.4 C4 -6.4 6.4 -8 9 -8.4" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
      <path d="M-12.4 -2.4 C-10.8 -5.2 -8.6 -6.6 -6.2 -7 M-4.8 -5 C-3.2 -7.8 -1 -9.2 1.2 -9.6" fill="none" stroke="#F6D49A" strokeWidth="1" strokeLinecap="round" />
      {/* the fish, in front */}
      <g transform="translate(6 12) scale(1.22) translate(-6 -12)">
      <path d={FISH} fill={fish} />
      <g clipPath={kit.url('fish')}>
        <path d="M-10 13.6 C-2 17 8 16 22 12 L22 20 L-10 20 Z" fill={fishShade} opacity=".7" />
        <path d="M-3.4 10 C0 8.4 4 8 7.6 8.8" fill="none" stroke={fishLight} strokeWidth="1.4" strokeLinecap="round" />
      </g>
      <path d={FISH} fill="none" {...ink(1.7)} />
      <path d="M-1.4 9 C-0.4 11 -0.4 13.6 -1.6 15.6" fill="none" stroke={fishShade} strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="-4.4" cy="11.6" r="1.2" fill="#2B1D12" />
      <circle cx="-4.1" cy="11.2" r=".4" fill="#fff" />
      </g>
    </g>
  )
}

/** Pat pat: a small open hand, raised for a gentle pat, a heart over it and two little pat marks. */
function PatHand({ kit }: { kit: Kit }) {
  const [skin, skinShade, skinLight] = ['#F1C29A', '#D69A6B', '#FBDCBE']
  // palm to the front, fingers up, the thumb out to the left; the cuff closes it at the wrist
  const HAND =
    'M-6 19 L-6.4 13 C-8.6 11.6 -10 9.6 -10.6 7.4 C-12.4 5.2 -14.4 2.4 -15.6 -0.4 C-16.4 -2.4 -14.6 -3.8 -13 -2.6 C-11.6 -1.4 -10.4 0.6 -8.8 2.2 ' +
    'L-8.6 -7.8 C-8.6 -11.2 -3.6 -11.2 -3.6 -8 L-3.5 -10.2 C-3.5 -13.8 1.3 -13.8 1.3 -10.2 L1.4 -9 C1.4 -12.3 6.2 -12.3 6.2 -9 ' +
    'L6.3 -5.4 C6.4 -8.4 10.4 -8.4 10.4 -5.2 L10.6 4 C10.6 8.6 9 11.2 7 12.8 L7 19 Z'
  return (
    <g transform="translate(0.4 2) rotate(-8 0 6)">
      <defs>
        <clipPath id={kit.id('hand')}>
          <path d={HAND} />
        </clipPath>
      </defs>
      <path d={HAND} fill={skin} />
      <g clipPath={kit.url('hand')}>
        {/* the shade down the little-finger side and across the heel of the hand */}
        <path d="M7.4 -10 C9 -2 9.4 5 6.6 10.6 C4 14.4 -2 15.2 -8 14 L-8 22 L14 22 L14 -10 Z" fill={skinShade} opacity=".75" />
      </g>
      <path d={HAND} fill="none" {...ink(1.9)} />
      {/* between the fingers, and the palm's crease */}
      <path d="M-3.55 -8 L-3.5 -1.4 M1.35 -9 L1.4 -0.8 M6.25 -5.4 L6.2 0.4" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" />
      <path d="M-7.6 5.6 C-3.6 3.8 2.4 4 7.6 2.6" fill="none" stroke={skinShade} strokeWidth="1.4" strokeLinecap="round" />
      <path d="M-11.2 4.4 C-9.6 6.4 -8.2 9 -7.6 11.4" fill="none" stroke={skinShade} strokeWidth="1.2" strokeLinecap="round" />
      {/* light on the fingertips */}
      <path d="M-7.2 -8.2 C-6.9 -9.4 -6.2 -9.8 -5.4 -9.8 M-2.2 -10.6 C-1.9 -11.8 -1.2 -12.2 -0.4 -12.2 M2.7 -9.4 C3 -10.6 3.7 -11 4.5 -11" fill="none" stroke={skinLight} strokeWidth="1.2" strokeLinecap="round" />
      <path d="M-14.4 -1.4 C-14 -2.2 -13.6 -2.4 -13 -2.2" fill="none" stroke={skinLight} strokeWidth="1.1" strokeLinecap="round" />
      {/* the cuff */}
      <path d="M-6.8 14.4 C-2 15.2 3 15.2 7.4 14.4 L7.6 19.8 C3 20.6 -2 20.6 -7 19.8 Z" fill={RED[0]} {...ink(1.7)} />
      <path d="M-5.4 16.4 C-1.6 17 2.4 17 6 16.4" fill="none" stroke={RED[2]} strokeWidth="1.2" strokeLinecap="round" />
      {/* the heart over it */}
      <g transform="translate(1.8 -17.6) scale(.38)">
        <path d={HEART} fill={RED[0]} {...ink(4.6)} />
        <path d="M-9 -12.4 C-8.4 -14.6 -6.8 -15.6 -5 -15.4" fill="none" stroke={RED[2]} strokeWidth="3.6" strokeLinecap="round" />
      </g>
      {/* pat pat */}
      <g fill="none" stroke={CREAM} strokeWidth="1.6" strokeLinecap="round">
        <path d="M-11.6 -13.6 C-13.2 -15 -13.8 -16.8 -13.2 -18.8 M-17.6 -10.8 C-19.4 -11.6 -20.4 -13.2 -20.4 -15.2" />
        <path d="M13.8 -11.4 C15.4 -12.6 16.2 -14.4 16 -16.4 M18.6 -6.4 C20.4 -7 21.6 -8.4 22 -10.4" />
      </g>
    </g>
  )
}

/** Content: an empty wooden bowl. */
function Bowl({ kit }: { kit: Kit }) {
  const [wood, shade, light] = ['#B97C46', '#8A5430', '#DAA068']
  const BODY = 'M-19 -1 C-19 9 -10 15 0 15 C10 15 19 9 19 -1 Z'
  return (
    <g transform="translate(0 1)">
      <defs>
        <clipPath id={kit.id('bowl')}>
          <path d={BODY} />
        </clipPath>
      </defs>
      <path d="M-7 18.6 C-7 16 -5 14.4 -3 14 L3 14 C5 14.4 7 16 7 18.6 C3 19.6 -3 19.6 -7 18.6 Z" fill={shade} {...ink(1.6)} />
      <path d={BODY} fill={wood} />
      <g clipPath={kit.url('bowl')}>
        <path d="M6 -2 C13 1 14 9 6 16 L22 16 L22 -2 Z" fill={shade} opacity=".75" />
        <path d="M-15.6 3 C-14 7.6 -10 11 -5 12.4" fill="none" stroke={light} strokeWidth="2.2" strokeLinecap="round" />
        <path d="M-20 5 C-8 8.6 8 8.6 20 5" fill="none" stroke={shade} strokeWidth="1" opacity=".6" />
      </g>
      <path d={BODY} fill="none" {...ink(2)} />
      {/* the rim, and the empty inside */}
      <ellipse cx="0" cy="-1" rx="19" ry="5.6" fill={light} {...ink(1.9)} />
      <ellipse cx="0" cy="-0.6" rx="15.6" ry="4" fill="#5A3A24" />
      <path d="M-12 0.6 C-6 3 6 3 12 0.6 C8 2.6 -8 2.6 -12 0.6 Z" fill="#7A5236" />
      {/* content all the same */}
      <path d={glint(0, -13, 4.4)} fill="#FFE7A0" {...ink(1.1)} />
      <path d={glint(-12, -17, 2.4)} fill="#FFE7A0" />
      <path d={glint(12.6, -16, 2.8)} fill="#FFE7A0" />
    </g>
  )
}

/** The "?" of a secret not found: drawn in one go, a little uneven, with its dot. */
function Question() {
  return (
    <g transform="translate(0 -1)">
      <Inked d="M-7.6 -8.6 C-7.6 -15.6 -2.8 -18.6 1.2 -18.6 C6.6 -18.6 9.8 -15 9.6 -10.6 C9.4 -6 5.8 -4.6 3.4 -2.4 C1.4 -0.6 0.8 1.6 1 5.6" w={4.6} c={CREAM} edge={2} />
      <path d="M-5.4 -11.6 C-4.6 -14.6 -2.4 -16.2 0.4 -16.4" fill="none" stroke="#fff" strokeWidth="1.2" strokeLinecap="round" />
      <circle cx="1.2" cy="13" r="3.6" fill={CREAM} {...ink(2)} />
    </g>
  )
}

const GLYPHS: Record<BadgeKey, (k: Kit) => ReactNode> = {
  first_gift: () => <Sheaf />,
  cheerful_giver: (k) => <HeartHand kit={k} />,
  faithful: (k) => <Lamp kit={k} />,
  christmas_giver: (k) => <Star kit={k} />,
  first_goal: () => <Flag />,
  goal_reached: (k) => <Target kit={k} />,
  three_goals: () => <Flags />,
  ahead_of_time: (k) => <Hourglass kit={k} />,
  clean_slate: () => <Chain />,
  all_square: () => <Scales />,
  week_logged: () => <Week />,
  month_logged: () => <Month />,
  first_check: () => <Coins />,
  to_the_peso: () => <Weigh />,
  under_budget: () => <Fence />,
  first_win: () => <Laurel />,
  four_wins: () => <Laurels />,
  camp_complete: (k) => <Tent kit={k} />,
  sevens: () => <Sevens />,
  night_owl: () => <Owl />,
  sabbath: () => <Mat />,
  loaves: (k) => <Loaf kit={k} />,
  pat_pat: (k) => <PatHand kit={k} />,
  zero: (k) => <Bowl kit={k} />,
}

const GROUP = new Map(BADGES.map((b) => [b.key, b.group]))

/**
 * One badge's medallion, `size` px square. earned: in colour, the gold rim; locked: a grey rim and a ghost of the
 * glyph; secret: a secret not found yet, a plain rim and a "?" (nothing that gives it away).
 */
export function Badge({ badgeKey, state, size = 64 }: { badgeKey: BadgeKey; state: BadgeState; size?: number }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const kit: Kit = { id: (s) => `bd${uid}-${s}`, url: (s) => `url(#bd${uid}-${s})` }
  const group = GROUP.get(badgeKey) ?? 'secret'
  const faded = state === 'locked'
  // a secret not found has no ribbon: nothing about it shows yet
  const ribbon = state === 'secret' ? null : faded ? RIBBON_GREY : RIBBON[group]
  return (
    <svg viewBox="-50 -50 100 100" width={size} height={size} aria-hidden="true" className={`badge-art is-${state}`}>
      <defs>
        <filter id={kit.id('ghost')} colorInterpolationFilters="sRGB">
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>
      {/* a soft shadow under it */}
      <ellipse cx="0" cy="36" rx="24" ry="3.4" fill={INK} opacity={faded ? 0.06 : 0.12} />
      {ribbon && <Ribbon tone={ribbon} faded={faded} />}
      {state === 'secret' ? (
        <Frame tone={PLAIN} kit={kit} night beads={false} faded={false}>
          <Question />
        </Frame>
      ) : (
        <Frame tone={faded ? GREY : GOLD} kit={kit} night={group === 'secret'} beads faded={faded}>
          {faded ? (
            <g filter={kit.url('ghost')} opacity=".34">
              {GLYPHS[badgeKey](kit)}
            </g>
          ) : (
            GLYPHS[badgeKey](kit)
          )}
        </Frame>
      )}
      {state === 'earned' && <path d={glint(-24.6, -29.4, 3.8)} fill="#fff" opacity=".95" />}
    </svg>
  )
}
