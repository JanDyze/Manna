import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { campCount, keptTotal, PALMS, weekEnd } from '../lib/challenges'
import { campList, palmCount, pastWeeks } from '../lib/challengePage'
import { fromISODate } from '../lib/dates'
import { peso } from '../lib/money'
import { goBack } from '../lib/back'
import { Glyph } from '../components/Glyph'
import { ChallengeCard, useChallengeSeen, useChallengeSettle, useChallengeSkip } from '../components/ChallengeCard'
import { CampItemIcon } from '../components/CampItems'
import { DressKatySheet, UnlockLine } from '../components/DressKaty'
import { BadgeShelf } from '../components/Badges'
import { useBadges } from '../lib/useBadges'

const day = (s: string) => fromISODate(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

export function ChallengesPage() {
  const { data } = useStore()
  const nav = useNavigate()
  useChallengeSettle()
  useBadges()
  const [skipped, skip] = useChallengeSkip()
  const [seen, see] = useChallengeSeen()
  const [dress, setDress] = useState(false)

  const wins = campCount(data.challenges)
  const kept = keptTotal(data.challenges)
  const camp = campList(data.challenges)
  const palms = palmCount(data.challenges)
  const past = pastWeeks(data.challenges)

  return (
    <div className="page">
      <header className="topbar">
        <button className="icon-btn" aria-label="Back" onClick={() => goBack(nav, '/')}>
          <Glyph name="back" size={24} />
        </button>
        <p className="title-center">Challenges</p>
        <span className="icon-btn" aria-hidden="true" />
      </header>

      <ChallengeCard skipped={skipped} onSkip={skip} seen={seen} onSeen={see} hideAll extra={(won) => <UnlockLine won={won} onDress={() => setDress(true)} />} />

      <section className="card">
        <p className="eyebrow">Kept so far</p>
        <p className="hero-mid num" style={{ marginTop: 4 }}>{peso(kept)}</p>
        <p className="small muted" style={{ marginTop: 2 }}>
          {wins === 0 ? 'Win a challenge and what you keep shows up here.' : `${wins} ${wins === 1 ? 'challenge' : 'challenges'} won`}
        </p>
      </section>

      <section className="card">
        <div className="card-head" style={{ margin: '0 0 8px' }}>
          <p className="eyebrow">Your camp</p>
          <Link to="/camp" className="link">See the camp</Link>
        </div>
        <ul className="stack" style={{ gap: 10, listStyle: 'none', padding: 0, margin: 0 }}>
          {camp.map((r) => (
            <li key={r.key} className="row" style={{ gap: 12, alignItems: 'center', minWidth: 0 }}>
              <span style={{ flex: '0 0 40px', display: 'flex', justifyContent: 'center' }}>
                <CampItemIcon k={r.key} size={40} faint={!r.earned} />
              </span>
              <div className="grow" style={{ minWidth: 0 }}>
                {r.earned ? (
                  <>
                    <p style={{ fontWeight: 600 }} className="ellipsis">{r.name}</p>
                    <p className="small muted ellipsis">
                      {day(r.earned.date)} · {r.earned.title}
                      {r.earned.saved > 0 ? ` · kept ${peso(r.earned.saved)}` : ''}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="muted ellipsis">{r.name}</p>
                    <p className="small muted">Win a challenge to add it</p>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
        {wins > camp.length && <p className="small" style={{ marginTop: 12 }}>Palms: {palms} of {PALMS}</p>}
        <div className="row" style={{ gap: 8, marginTop: 12 }}>
          <button className="btn soft sm" onClick={() => setDress(true)}>Dress KATY</button>
        </div>
      </section>

      <BadgeShelf />

      <section className="card">
        <p className="eyebrow" style={{ marginBottom: 8 }}>Past weeks</p>
        {past.length === 0 ? (
          <p className="small muted">Nothing yet. Finished weeks will be listed here.</p>
        ) : (
          <ul className="stack" style={{ gap: 10, listStyle: 'none', padding: 0, margin: 0 }}>
            {past.map((w) => (
              <li key={w.id} style={{ minWidth: 0 }}>
                <p style={{ fontWeight: 600 }} className="ellipsis">{w.title}</p>
                <p className={`small ${w.won ? 'good' : 'muted'}`}>
                  {day(w.weekStart)} to {day(weekEnd(w.weekStart))} · {w.won ? (w.saved > 0 ? `Won, kept ${peso(w.saved)}` : 'Won') : 'Missed'}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {dress && <DressKatySheet onClose={() => setDress(false)} />}
    </div>
  )
}
