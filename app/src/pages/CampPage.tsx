import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { goalSaved } from '../lib/money'
import { demoHour } from '../lib/mock'
import { campCount } from '../lib/challenges'
import { campLabel } from '../lib/challengePage'
import { goBack } from '../lib/back'
import { CampWorld, KATY_SPOT, campDark, campSlotTop } from '../components/CampWorld'
import { Mascot } from '../components/Mascot'
import { Glyph } from '../components/Glyph'
import { Brand } from '../components/Logo'
import { useChallengeSettle } from '../components/ChallengeCard'
import { DressKatySheet } from '../components/DressKaty'
import { useBadges } from '../lib/useBadges'
import { usePatPat } from '../lib/pat'
import './CampPage.css'

/**
 * The camp, full screen: one picture of the whole camp (CampWorld), every item won in its place and the palms past
 * them, KATY at the front. Tap an item to see the challenge that earned it.
 */
export function CampPage() {
  const { data } = useStore()
  const nav = useNavigate()
  useChallengeSettle()
  useBadges()

  // the sky follows the clock, minute by minute, as on Today
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  const hour = demoHour ?? now.getHours() + now.getMinutes() / 60
  const dark = campDark(hour) > 0.5

  // the golden pot fills with the savings goals, as the jar on Today does
  const goals = data.goals.filter((g) => !g.closed_at)
  const goalTarget = goals.reduce((s, g) => s + g.target, 0)
  const goalSum = goals.reduce((s, g) => s + Math.min(g.target, goalSaved(g, data.goal_entries)), 0)
  const jar = goals.length ? goalSum / Math.max(goalTarget, 1) : null
  const wins = campCount(data.challenges)

  const [picked, setPicked] = useState<number | null>(null)
  const [pats, setPats] = useState(0)
  const pat = usePatPat(data.settings.user_id)
  const [dress, setDress] = useState(false)

  function tapScene(e: MouseEvent) {
    if (!(e.target as Element).closest('.cw-item, .cp-katy, .cp-round, .cp-pill, .cp-tip')) setPicked(null)
  }

  return (
    <>
      <div className={`cp${dark ? ' is-dark' : ''}`} onClick={tapScene}>
        <div className="cp-col">
          <CampWorld hour={hour} wins={wins} jar={jar} picked={picked} onItem={(n) => setPicked((p) => (p === n ? null : n))}>
            {({ at, s, w }) => {
              // she waves hello, and is happy when tapped (seven quick taps are a pat, with a wiggle); her drawing's feet are 60% across and 96% down it
              const size = Math.round(KATY_SPOT.size * s)
              const feet = at(KATY_SPOT.x, KATY_SPOT.y)
              const top = picked === null ? null : campSlotTop(picked)
              return (
                <>
                  <button className={`mascot-talk cp-katy${pat.wiggle ? ' is-wiggle' : ''}`} aria-label="KATY" style={{ left: feet.left - 0.6 * size, top: feet.top - 0.96 * size }} onClick={() => {
                      setPats((n) => n + 1)
                      pat.tap()
                    }}
                  >
                    <Mascot key={pats} action={pats ? 'happy' : 'wave'} size={size} />
                  </button>
                  {picked !== null && top && <CampTip point={at(top.x, top.y)} width={w} text={campLabel(picked, data.challenges)} />}
                </>
              )
            }}
          </CampWorld>

          <header className="cp-head">
            <button className="cp-round" aria-label="Close" onClick={() => goBack(nav, '/')}>
              <Glyph name="close" size={22} stroke={2.2} />
            </button>
            <div className="cp-title">
              <Brand size={28} />
              <p className="cp-hint">{wins === 0 ? 'Win a challenge and the camp grows.' : 'Tap anything to see what earned it.'}</p>
            </div>
            <button className="cp-round" aria-label="Dress KATY" onClick={() => setDress(true)}>
              <Glyph name="shirt" size={22} />
            </button>
          </header>

          <Link to="/challenges" className="cp-pill">
            <Glyph name="book-open" size={24} stroke={1.8} />
            Challenges
          </Link>
        </div>
      </div>
      {dress && <DressKatySheet onClose={() => setDress(false)} />}
    </>
  )
}

/** The label over a tapped item: kept 8px inside the screen, its little point still over the item. */
function CampTip({ point, width, text }: { point: { left: number; top: number }; width: number; text: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [left, setLeft] = useState<number | null>(null)
  useLayoutEffect(() => {
    const w = ref.current?.offsetWidth ?? 0
    setLeft(Math.max(8, Math.min(width - 8 - w, point.left - w / 2)))
  }, [point.left, width, text])
  return (
    <div
      ref={ref}
      className="cp-tip"
      role="status"
      style={left === null ? { visibility: 'hidden', left: 8, top: point.top } : { left, top: point.top, ['--point' as string]: `${point.left - left}px` }}
    >
      {text.replace('kept ', 'kept ')}
    </div>
  )
}
