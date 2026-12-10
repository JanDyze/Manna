import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { canTake, offers, progress, rewardFor, thisWeek, weekOf } from '../lib/challenges'
import { cardState, itemPhrase, lastKindBefore, planSettles } from '../lib/challengeCard'
import { today } from '../lib/dates'
import { peso } from '../lib/money'
import { Bar } from './Bits'
import { useToast } from './Toast'

const SKIP_KEY = 'manna.challenge.skip'

/** "Not this week" is remembered on this device: the week start it was said for. */
export function useChallengeSkip(): [string | null, (week: string) => void] {
  const [skipped, setSkipped] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SKIP_KEY)
    } catch {
      return null
    }
  })
  const skip = (week: string) => {
    try {
      localStorage.setItem(SKIP_KEY, week)
    } catch {
      /* private mode: only for this visit */
    }
    setSkipped(week)
  }
  return [skipped, skip]
}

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

/** Today's "This week" card: the three offers, the one taken, or how it ended. `extra` is a spot under a win for one more line. */
export function ChallengeCard({ skipped, onSkip, extra, hideAll }: { skipped: string | null; onSkip: (week: string) => void; extra?: ReactNode; hideAll?: boolean }) {
  const store = useStore()
  const { data } = store
  const toast = useToast()
  const nav = useNavigate()
  const on = today()
  const week = weekOf(on)
  const state = cardState(data, on, skipped)
  const mine = thisWeek(data.challenges, on)
  const list = useMemo(() => (state === 'offers' ? offers(data, week, lastKindBefore(data.challenges, week)) : []), [state, data, week])
  const [pick, setPick] = useState(0)
  const [taking, setTaking] = useState(false)
  const [choosing, setChoosing] = useState(false)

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
      toast('Couldn’t save that. Check your connection and try again.', 'worry')
    } finally {
      setTaking(false)
    }
  }

  const head = (
    <div className="card-head" style={{ margin: '0 0 8px' }}>
      <p className="eyebrow">{state === 'offers' ? 'This week’s challenge' : 'This week'}</p>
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

  if (state === 'won') {
    const r = mine.reward ? rewardFor(mine.reward) : null
    const kept = mine.saved ?? 0
    const goals = data.goals.filter((g) => !g.closed_at)
    const toGoal = (id: string) => nav(`/plan/goals?add=${id}&amount=${kept}`)
    return (
      <section className="card challenge-card">
        {head}
        <p style={{ fontWeight: 600 }}>{mine.title}</p>
        <p className="small good" style={{ marginTop: 2 }}>Won{r ? ` · ${itemPhrase(r.kind === 'palm' ? 'palm' : r.name)} for the camp` : ''}</p>
        {kept > 0 && <p className="num" style={{ marginTop: 8 }}>You kept <strong>{peso(kept)}</strong></p>}
        {extra}
        <div className="row" style={{ gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
          {kept > 0 && goals.length > 0 && (
            <button className="btn soft" onClick={() => (goals.length === 1 ? toGoal(goals[0].id) : setChoosing((v) => !v))} aria-expanded={goals.length > 1 ? choosing : undefined}>
              Put it in a goal
            </button>
          )}
        </div>
        {choosing && goals.length > 1 && (
          <ul className="stack" style={{ gap: 2, listStyle: 'none', padding: 0, margin: '8px 0 0' }}>
            {goals.map((g) => (
              <li key={g.id}>
                <button type="button" className="link" style={{ textAlign: 'left', overflowWrap: 'anywhere' }} onClick={() => toGoal(g.id)}>{g.name}</button>
              </li>
            ))}
          </ul>
        )}
        <div style={{ marginTop: 10 }}>{camp}</div>
      </section>
    )
  }

  return (
    <section className="card challenge-card">
      {head}
      <p style={{ fontWeight: 600 }}>{mine.title}</p>
      <p className="small muted" style={{ marginTop: 2 }}>Not this time. New ones on Monday.</p>
    </section>
  )
}
