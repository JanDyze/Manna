import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { NOT_READY, notMigrated, useStore } from '../lib/store'
import { canTake, offers, progress, rewardFor, weekOf } from '../lib/challenges'
import { cardChallenge, cardState, itemPhrase, lastKindBefore, planSettles } from '../lib/challengeCard'
import { today } from '../lib/dates'
import { peso } from '../lib/money'
import type { Challenge } from '../lib/types'
import { Bar } from './Bits'
import { CampItemIcon } from './CampItems'
import { Glyph } from './Glyph'
import { useToast } from './Toast'

const SKIP_KEY = 'manna.challenge.skip'
const SEEN_KEY = 'manna.challenge.seen'

/** A value remembered on this device (in localStorage), with a setter that keeps it. */
function useDeviceValue(key: string): [string | null, (value: string) => void] {
  const [value, setValue] = useState<string | null>(() => {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  })
  const keep = (v: string) => {
    try {
      localStorage.setItem(key, v)
    } catch {
      /* private mode: only for this visit */
    }
    setValue(v)
  }
  return [value, keep]
}

/** "Not this week" is remembered on this device: the week start it was said for. */
export const useChallengeSkip = (): [string | null, (week: string) => void] => useDeviceValue(SKIP_KEY)

/** The last finished challenge whose result was seen on this device (its id); seeing a newer one counts for older ones. */
export const useChallengeSeen = (): [string | null, (id: string) => void] => useDeviceValue(SEEN_KEY)

/** Settles any active challenge that has ended (won, or missed), once per challenge, whenever the data changes. */
export function useChallengeSettle() {
  const store = useStore()
  const { data } = store
  const settling = useRef(new Set<string>())
  useEffect(() => {
    if (store.loading) return
    // oldest week first, one write at a time, so the rewards count up (3, then 4) and never repeat
    const plan = planSettles(data, today()).filter((p) => !settling.current.has(p.id))
    if (!plan.length) return
    for (const p of plan) settling.current.add(p.id)
    void (async () => {
      for (const p of plan) {
        // another tab or device may have settled it since: only write if it is still active here
        if (store.current().challenges.find((c) => c.id === p.id)?.status !== 'active') continue
        try {
          await store.update('challenges', p.id, p.patch)
        } catch {
          // try again on the next change, from this one on (later rewards depend on this one)
          for (const q of plan.slice(plan.indexOf(p))) settling.current.delete(q.id)
          return
        }
      }
    })()
  }, [data, store])
}

type CardProps = {
  skipped: string | null
  onSkip: (week: string) => void
  /** the last result seen on this device, and how to mark one seen (useChallengeSeen) */
  seen: string | null
  onSeen: (id: string) => void
  /** a spot under a win for one more line, about that win */
  extra?: (won: Challenge) => ReactNode
  hideAll?: boolean
}

/** The prize a win added to the camp, drawn on the win card, with a small sparkle beside it. */
function Prize({ k }: { k: string }) {
  return (
    <span className="win-art" aria-hidden="true">
      {k === 'palm' ? <PalmIcon /> : <CampItemIcon k={k} size={92} />}
      <svg className="win-spark" viewBox="0 0 24 24">
        <path d="M12 1Q13.3 10.7 23 12Q13.3 13.3 12 23Q10.7 13.3 1 12Q10.7 10.7 12 1Z" />
        <path className="win-spark-sm" d="M21 -3Q21.5 .5 25 1Q21.5 1.5 21 5Q20.5 1.5 17 1Q20.5 .5 21 -3Z" />
      </svg>
    </span>
  )
}

/** A palm (the wins past the twelve camp items), in the camp items' box and colours. */
function PalmIcon() {
  return (
    <svg viewBox="-13 -20 26 24" width={92} height={92 * (24 / 26)}>
      <ellipse cx="0" cy="0" rx="5" ry=".9" fill="#000" opacity=".15" />
      <path d="M0 0 C .4 -5 -.4 -10 1.4 -15" fill="none" stroke="#8a6a45" strokeWidth="1.2" strokeLinecap="round" />
      <g fill="#6f8a4a" transform="translate(1.4 -15)">
        <path d="M0 0 C -2.6 -2.6 -6 -2.6 -8.6 -.4 C -5.6 -1.3 -3 -.9 0 0 Z" />
        <path d="M0 0 C 2.6 -3 6 -3 8.6 -.9 C 5.6 -1.7 3 -1.3 0 0 Z" />
        <path d="M0 0 C -1.7 -3.9 -3.9 -5.6 -6 -5.2 C -3.4 -4.3 -1.7 -2.6 0 0 Z" />
        <path d="M0 0 C 1.7 -3.9 3.9 -5.6 6 -5.2 C 3.4 -4.3 1.7 -2.6 0 0 Z" />
        <path d="M0 0 C -3.4 .4 -6 2.6 -6.9 4.7 C -4.7 2.6 -2.6 1.3 0 0 Z" />
        <path d="M0 0 C 3.4 .4 6 2.6 6.9 4.7 C 4.7 2.6 2.6 1.3 0 0 Z" />
      </g>
    </svg>
  )
}

/**
 * Today's "This week" card: last week's result if it hasn't been seen here yet (most wins settle on Monday), then
 * this week's three offers, the one taken, or how it ended.
 */
export function ChallengeCard({ skipped, onSkip, seen, onSeen, extra, hideAll }: CardProps) {
  const store = useStore()
  const { data } = store
  const toast = useToast()
  const nav = useNavigate()
  const on = today()
  const week = weekOf(on)
  const state = cardState(data, on, skipped, seen)
  const mine = cardChallenge(data, on, seen)
  const list = useMemo(() => (state === 'offers' ? offers(data, week, lastKindBefore(data.challenges, week)) : []), [state, data, week])
  const [pick, setPick] = useState(0)
  const [taking, setTaking] = useState(false)
  const [choosing, setChoosing] = useState(false)

  // this week's result, shown here, counts as seen: it won't come back as "last week" on Monday
  const shownId = (state === 'won' || state === 'missed') && mine ? mine.id : null
  useEffect(() => {
    if (shownId && shownId !== seen) onSeen(shownId)
  }, [shownId, seen, onSeen])

  if (state === 'hidden' || (state === 'offers' && (list.length === 0 || !canTake(week, on)))) return null

  async function take() {
    const o = list[Math.min(pick, list.length - 1)]
    if (!o || taking) return
    setTaking(true)
    try {
      await store.insert('challenges', { week_start: week, kind: o.kind, params: o.params, title: o.title, target: o.target, usual: o.usual, status: 'active' })
      toast('Taken. I’ll keep count.', 'cheer')
    } catch (e) {
      if (/duplicate|unique/i.test((e as Error).message)) {
        // already taken (on another device): load again to show that one
        window.location.reload()
        return
      }
      toast(notMigrated(e as Error) ? NOT_READY : 'Couldn’t save that. Check your connection and try again.', 'worry')
    } finally {
      setTaking(false)
    }
  }

  const head = (
    <div className="card-head" style={{ margin: '0 0 8px' }}>
      <p className="eyebrow">{state === 'offers' ? 'This week’s challenge' : state === 'result' ? 'Last week' : 'This week'}</p>
      {!hideAll && <Link to="/challenges" className="link">All</Link>}
    </div>
  )
  const camp = <Link to="/camp" className="link small" style={{ alignSelf: 'flex-start' }}>See the camp</Link>

  if (state === 'offers') {
    const sel = Math.min(pick, list.length - 1)
    return (
      <section className="card challenge-card">
        {head}
        <ul className="stack" style={{ gap: 8, listStyle: 'none', padding: 0, margin: 0 }}>
          {list.map((o, i) => (
            <li key={o.kind + i}>
              <button
                type="button"
                aria-pressed={i === sel}
                onClick={() => setPick(i)}
                style={{ width: '100%', textAlign: 'left', padding: '10px 12px', borderRadius: 14, border: `1.5px solid ${i === sel ? 'var(--gold)' : 'var(--line)'}`, background: i === sel ? 'var(--gold-soft)' : 'transparent', color: 'inherit', font: 'inherit' }}
              >
                <span style={{ display: 'block', fontWeight: 600 }}>{o.title}</span>
                <span className="small muted" style={{ display: 'block' }}>{o.why}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <button className="btn grow" onClick={take} disabled={taking}>Take it</button>
          <button className="btn soft" onClick={() => onSkip(week)}>Not this week</button>
        </div>
        <div style={{ marginTop: 10 }}>{camp}</div>
      </section>
    )
  }

  if (!mine) return null

  if (state === 'active') {
    const p = progress(mine, data, on)
    return (
      <section className="card challenge-card">
        {head}
        <p style={{ fontWeight: 600 }}>{mine.title}</p>
        {p.target != null && p.target > 0 && (
          <div style={{ margin: '10px 0 6px' }}>
            <Bar pct={(p.value / p.target) * 100} thick tone={p.state === 'lost' ? 'bad' : p.state === 'won' ? 'good' : 'gold'} label={`${mine.title} progress`} />
          </div>
        )}
        <p className="small muted" style={{ marginTop: 6 }}>{p.line}</p>
        <div style={{ marginTop: 10 }}>{camp}</div>
      </section>
    )
  }

  // last week's result: a button to say it's been seen, and then this week's card shows
  const done = state === 'result' && (
    <button className="btn" onClick={() => onSeen(mine.id)}>{mine.status === 'won' ? 'Nice' : 'OK'}</button>
  )

  if (mine.status === 'won') {
    const r = mine.reward ? rewardFor(mine.reward) : null
    const kept = mine.saved ?? 0
    const goals = data.goals.filter((g) => !g.closed_at)
    const toGoal = (id: string) => nav(`/plan/goals?add=${id}&amount=${kept}`)
    // a goal push's "kept" is money already put into a goal: don't offer to put it in again
    const offerGoal = kept > 0 && mine.kind !== 'goal_push' && goals.length > 0
    const prize = r ? `${itemPhrase(r.kind === 'palm' ? 'palm' : r.name)} for the camp` : ''
    return (
      <section className="card challenge-card is-won">
        {head}
        {/* what was won, with the thing it added to the camp drawn on the right */}
        <div className="win-body">
          <div className="win-text">
            <p className="win-title">
              {mine.title}
              <span className="pill good win-pill"><Glyph name="check" size={13} stroke={3} />Won</span>
            </p>
            {kept > 0 && <p className="win-kept num">You kept {peso(kept)}</p>}
            {prize && <p className="win-prize">{prize[0].toUpperCase() + prize.slice(1)}</p>}
          </div>
          {r && <Prize k={r.kind === 'palm' ? 'palm' : r.key} />}
        </div>
        {extra?.(mine)}
        <div className="win-actions">
          {offerGoal && (
            <button className="btn gold" onClick={() => (goals.length === 1 ? toGoal(goals[0].id) : setChoosing((v) => !v))} aria-expanded={goals.length > 1 ? choosing : undefined}>
              Put it in a goal
            </button>
          )}
          <Link to="/camp" className="btn soft">See the camp</Link>
          {state === 'result' && (
            <button className="win-nice" onClick={() => onSeen(mine.id)}>Nice</button>
          )}
        </div>
        {choosing && offerGoal && goals.length > 1 && (
          <ul className="stack" style={{ gap: 2, listStyle: 'none', padding: 0, margin: '8px 0 0' }}>
            {goals.map((g) => (
              <li key={g.id}>
                <button type="button" className="link" style={{ textAlign: 'left', overflowWrap: 'anywhere' }} onClick={() => toGoal(g.id)}>{g.name}</button>
              </li>
            ))}
          </ul>
        )}
      </section>
    )
  }

  // missed: this week's (until Sunday), or last week's when it's the result being shown
  const next = state === 'result' && canTake(week, on) ? 'Not this time. It’s a fresh start this week.' : 'Not this time. New ones on Monday.'
  return (
    <section className="card challenge-card">
      {head}
      <p style={{ fontWeight: 600 }}>{mine.title}</p>
      <p className="small muted" style={{ marginTop: 2 }}>{next}</p>
      {done && <div className="row" style={{ gap: 8, marginTop: 12 }}>{done}</div>}
      <div style={{ marginTop: 10 }}>{camp}</div>
    </section>
  )
}
