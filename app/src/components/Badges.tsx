import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useStore } from '../lib/store'
import { BADGES, earned, shelf, type BadgeKey, type ShelfBadge } from '../lib/badges'
import { fromISODate, today } from '../lib/dates'
import { Badge } from './Badge'
import { Sheet } from './Sheet'
import './Badges.css'

/** "Nov 3", with the year when it isn't the year of `now` (pass '' for always). */
function onDay(day: string, now: string): string {
  const d = fromISODate(day)
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(day.slice(0, 4) !== now.slice(0, 4) ? { year: 'numeric' } : {}) })
}

/**
 * The shelf as it stands: the saved badges together with what the entries earn now (on an older database, with no
 * badges column, only what they earn). In shelf order.
 */
export function useShelf(): ShelfBadge[] {
  const { data } = useStore()
  const now = today()
  const found = useMemo(
    () =>
      earned(
        {
          txs: data.transactions,
          categories: data.categories,
          goals: data.goals,
          goalEntries: data.goal_entries,
          debts: data.debts,
          balanceChecks: data.balance_checks,
          budgets: data.budgets,
          challenges: data.challenges,
          settings: data.settings,
        },
        now,
      ),
    [data.transactions, data.categories, data.goals, data.goal_entries, data.debts, data.balance_checks, data.budgets, data.challenges, data.settings, now],
  )
  return useMemo(() => shelf(data.settings.badges, found), [data.settings.badges, found])
}

/** The badges card on the Challenges page: every medallion, three across, and a sheet for the one tapped. */
export function BadgeShelf() {
  const items = useShelf()
  const now = today()
  const [open, setOpen] = useState<BadgeKey | null>(null)
  const { hash } = useLocation()
  const box = useRef<HTMLElement>(null)
  const count = items.filter((b) => b.state === 'earned').length
  const shown = open ? items.find((b) => b.def.key === open) : undefined

  // "See it" on a new badge links here as /challenges#badges; the router doesn't scroll to a hash by itself
  useEffect(() => {
    if (hash !== '#badges') return
    const el = box.current
    if (el) requestAnimationFrame(() => el.scrollIntoView({ block: 'start' }))
  }, [hash])

  return (
    <section className="card badge-card" id="badges" ref={box}>
      <div className="card-head" style={{ margin: '0 0 12px' }}>
        <p className="eyebrow">Badges</p>
        <p className="small muted">
          {count} of {BADGES.length}
        </p>
      </div>
      <ul className="badge-shelf">
        {items.map((b) => (
          <li key={b.def.key}>
            <button type="button" className={`badge-tile is-${b.state}`} onClick={() => setOpen(b.def.key)} aria-label={tileLabel(b, now)}>
              <Badge badgeKey={b.def.key} state={b.state} size={64} />
              {b.state === 'secret' ? (
                <>
                  <span className="badge-name">???</span>
                  <span className="badge-riddle">{b.def.riddle}</span>
                </>
              ) : (
                <>
                  <span className="badge-name">{b.def.name}</span>
                  <span className="badge-sub">{b.state === 'earned' ? onDay(b.on!, now) : b.def.how}</span>
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
      {shown && <BadgeSheet badge={shown} onClose={() => setOpen(null)} />}
    </section>
  )
}

function tileLabel(b: ShelfBadge, now: string): string {
  if (b.state === 'secret') return `A secret badge. KATY's riddle: ${b.def.riddle}`
  if (b.state === 'locked') return `${b.def.name}, not yet: ${b.def.how}`
  return `${b.def.name}, earned ${onDay(b.on!, now)}`
}

/** One badge up close: the medallion large, its name, why it was earned and when (or how to, or KATY's riddle). */
export function BadgeSheet({ badge, onClose }: { badge: ShelfBadge; onClose: () => void }) {
  const { def, state } = badge
  const secret = state === 'secret'
  return (
    <Sheet label={secret ? 'A secret badge' : def.name} focus="sheet" onClose={onClose} className="badge-sheet">
      <div className={`badge-sheet-art is-${state}`}>
        <Badge badgeKey={def.key} state={state} size={140} />
      </div>
      <h2 className="badge-sheet-name">{secret ? 'A secret' : def.name}</h2>
      {state === 'earned' && (
        <>
          {badge.why && <p className="badge-sheet-why">{badge.why}</p>}
          <p className="small muted badge-sheet-when">Earned {onDay(badge.on!, '')}</p>
        </>
      )}
      {state === 'locked' && (
        <>
          <p className="badge-sheet-why">{def.how}.</p>
          <p className="small muted badge-sheet-when">Not earned yet</p>
        </>
      )}
      {secret && (
        <>
          <p className="badge-sheet-riddle">“{def.riddle}”</p>
          <p className="small muted badge-sheet-when">KATY's riddle. She won't say more.</p>
        </>
      )}
    </Sheet>
  )
}
