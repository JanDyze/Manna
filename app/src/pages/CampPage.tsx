import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type WheelEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { goalSaved, monthPlan, monthTotals } from '../lib/money'
import { daysBetween, thisMonth, today } from '../lib/dates'
import { demoHour } from '../lib/mock'
import { campCount } from '../lib/challenges'
import { campLabel } from '../lib/challengePage'
import { goBack } from '../lib/back'
import { Scene, phaseFor } from '../components/Scene'
import { campSpot } from '../components/CampItems'
import { Mascot } from '../components/Mascot'
import { Glyph } from '../components/Glyph'
import { useChallengeSettle } from '../components/ChallengeCard'
import { DressKatySheet } from '../components/DressKaty'

/** Where KATY's feet touch the sand, in the scene's viewBox units. */
const KATY_FEET = { x: 163, y: 290 }
/** The top of the far hills (viewBox y): from here down is what fills the lower part of the screen. */
const GROUND_TOP = 140
/** The camp opens centred here (viewBox x): KATY and the items beside her. */
const OPEN_ON = 202

/**
 * The camp, full screen: only the scene (the same one Today folds away), every item won and the palms past them,
 * KATY standing among them. Tap an item to see the challenge that earned it.
 */
export function CampPage() {
  const { data } = useStore()
  const nav = useNavigate()
  useChallengeSettle()

  // the sky follows the clock, minute by minute, as on Today
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  const hour = demoHour ?? now.getHours() + now.getMinutes() / 60

  // the rest of the scene as Today draws it: manna left, clouds for pace, the jar for goals, quail after payday
  const t = today()
  const plan = monthPlan(data.budgets, monthTotals(data.transactions, thisMonth()), t)
  const over = plan.total > 0 && plan.left < 0
  const manna = plan.total > 0 ? Math.max(0, plan.left) / plan.total : null
  const dayOfMonth = Number(t.slice(8, 10))
  const expected = plan.total * (dayOfMonth / (dayOfMonth + plan.days - 1))
  const pace = plan.total > 0 ? Math.max(0, Math.min(1, (plan.spent - expected) / Math.max(plan.total * 0.25, 1))) : 0
  const goals = data.goals.filter((g) => !g.closed_at)
  const goalTarget = goals.reduce((s, g) => s + g.target, 0)
  const goalSum = goals.reduce((s, g) => s + Math.min(g.target, goalSaved(g, data.goal_entries)), 0)
  const quail = data.transactions.some((x) => x.kind === 'income' && !x.is_adjustment && daysBetween(x.occurred_on, t) <= 3 && daysBetween(x.occurred_on, t) >= 0)
  const wins = campCount(data.challenges)

  // the framing: zoomed in so the hills, the tents and the camp fill the lower ~56% of the screen (the top of the
  // sky is cut), wider than the screen, panned sideways; never narrower than the screen
  const [screen, setScreen] = useState(() => ({ w: document.documentElement.clientWidth || window.innerWidth, h: window.innerHeight }))
  useEffect(() => {
    const on = () => setScreen({ w: document.documentElement.clientWidth || window.innerWidth, h: window.innerHeight })
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  const s = Math.max((0.56 * screen.h) / (300 - GROUND_TOP), screen.w / 400)
  const pan = useRef<HTMLDivElement>(null)
  // open on KATY and the items around her
  useLayoutEffect(() => {
    if (pan.current) pan.current.scrollLeft = OPEN_ON * s - screen.w / 2
  }, [s, screen.w])

  // the label over a tapped item, placed from the item's spot in the drawing; it moves with the camp when panned
  const world = useRef<HTMLDivElement>(null)
  const tip = useRef<HTMLDivElement>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [at, setAt] = useState<{ x: number; y: number; left: number } | null>(null)
  useLayoutEffect(() => {
    const svg = world.current?.querySelector<SVGSVGElement>('svg.scene-art')
    const spot = picked === null ? null : campSpot(picked)
    const m = svg?.getScreenCTM()
    if (!world.current || !pan.current || !spot || !m) return setAt(null)
    const box = world.current.getBoundingClientRect()
    const view = pan.current.getBoundingClientRect()
    const p = new DOMPoint(spot.x, spot.y).matrixTransform(m)
    const w = tip.current?.offsetWidth ?? 0
    // kept 8px inside the screen; the little point still sits over the item
    const left = Math.max(view.left + 8, Math.min(view.right - 8 - w, p.x - w / 2))
    setAt({ x: p.x - box.left, y: p.y - box.top, left: left - box.left })
  }, [picked, s, wins])

  function tapScene(e: MouseEvent) {
    if (!(e.target as Element).closest('.sc-item, .camp-katy, .camp-btn')) setPicked(null)
  }
  // a mouse wheel pans too
  function wheel(e: WheelEvent) {
    if (pan.current && Math.abs(e.deltaY) > Math.abs(e.deltaX)) pan.current.scrollLeft += e.deltaY
  }

  // she waves hello, and is happy when tapped; she stands at the front, below the clearing the manna leaves for
  // her (Scene FLAKES), with the tents behind her in view. Her drawing's feet are 60% across and 96% down it.
  const [pats, setPats] = useState(0)
  const katy = Math.max(96, Math.min(190, Math.round(38 * s)))
  const katyAt = { left: KATY_FEET.x * s - 0.6 * katy, bottom: (300 - KATY_FEET.y) * s - 0.04 * katy }

  const [dress, setDress] = useState(false)
  const dark = phaseFor(hour) !== 'day'

  return (
    <>
      <div className={`camp-view${dark ? ' is-dark' : ''}`} onClick={tapScene}>
        <div className="camp-pan" ref={pan} onWheel={wheel}>
          <div className="camp-world" ref={world} style={{ width: Math.round(400 * s) }}>
            <Scene hour={hour} manna={manna} dry={over} pace={pace} jar={goals.length ? goalSum / Math.max(goalTarget, 1) : null} quail={quail} festive={t.slice(5, 7) === '12'} camp={wins} onItem={(n) => setPicked((p) => (p === n ? null : n))} full>
              <button className="mascot-talk camp-katy" aria-label="KATY" style={katyAt} onClick={() => setPats((n) => n + 1)}>
                <Mascot key={pats} action={pats ? 'happy' : 'wave'} size={katy} />
              </button>
              {picked !== null && (
                <div
                  ref={tip}
                  className="camp-tip"
                  role="status"
                  style={at ? { left: at.left, bottom: `calc(100% - ${at.y - 6}px)`, ['--point' as string]: `${at.x - at.left}px` } : { visibility: 'hidden', left: 8 }}
                >
                  {campLabel(picked, data.challenges).replace('kept ', 'kept\u00a0')}
                </div>
              )}
            </Scene>
          </div>
        </div>

        <button className="icon-btn on-scene camp-btn camp-close" aria-label="Close" onClick={() => goBack(nav, '/')}>
          <Glyph name="close" size={22} />
        </button>
        <button className="icon-btn on-scene camp-btn camp-dress" aria-label="Dress KATY" onClick={() => setDress(true)}>
          <Glyph name="shirt" size={22} />
        </button>
        <p className="camp-hint">{wins === 0 ? 'Win a challenge and the camp grows.' : 'Tap anything to see what earned it.'}</p>
        <Link to="/challenges" className="camp-btn camp-link">Challenges</Link>
      </div>
      {dress && <DressKatySheet onClose={() => setDress(false)} />}
    </>
  )
}
