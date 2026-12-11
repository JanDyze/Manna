import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { useAuth, firstName } from '../lib/auth'
import { balances, cardStatus, debtLeft, goalSaved, moneyPicture, monthPlan, monthTotals, peso, pesoShort, tithe, upcoming } from '../lib/money'
import { daysBetween, dueLabel, endOfMonth, fmtDate, fromISODate, greeting, monthLabel, monthOf, shortDate, thisMonth, today } from '../lib/dates'
import { demoHour, mock } from '../lib/mock'
import { amountTicks, dayTicks, spendShares, tickLabel, type SpendSlice } from '../lib/spendShares'
import { mood } from '../lib/words'
import { staleIous } from '../lib/split'
import { campCount, offers, weekOf } from '../lib/challenges'
import { cardState, lastKindBefore, moodChallenge } from '../lib/challengeCard'
import { ChallengeCard, useChallengeSeen, useChallengeSettle, useChallengeSkip } from '../components/ChallengeCard'
import { DressKatySheet, UnlockLine } from '../components/DressKaty'
import { paidMessage, payBill } from '../lib/actions'
import { Scene } from '../components/Scene'
import { Mascot } from '../components/Mascot'
import { EyeToggle, Secret } from '../components/Secret'
import { useCapture } from '../components/capture/CaptureProvider'
import { NoteRow, NoteSheet, sortNotes } from './NotesPage'
import { checkDue, closingMonth } from './CheckPage'
import type { Note } from '../lib/types'
import { Glyph } from '../components/Glyph'
import { Brand } from '../components/Logo'
import { AccountMark, Tile } from '../components/Bits'
import type { Account } from '../lib/types'
import { useToast } from '../components/Toast'
import { useBadges } from '../lib/useBadges'
import { usePatPat } from '../lib/pat'

/** How long a tap on KATY waits for the next before opening her chat (quicker taps are patting her). */
const TAP_WAIT = 280

export function TodayPage() {
  const store = useStore()
  const { data } = store
  const { session } = useAuth()
  const nav = useNavigate()
  const toast = useToast()
  const [paying, setPaying] = useState<string | null>(null)

  const t = today()
  const month = thisMonth()
  // the scene follows the clock; it updates every minute
  const capture = useCapture()
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(id)
  }, [])
  const hour = demoHour ?? now.getHours()
  const hourExact = demoHour ?? now.getHours() + now.getMinutes() / 60
  const name = mock ? 'Jan' : firstName(session)

  const bal = useMemo(() => balances(data.accounts, data.transactions), [data.accounts, data.transactions])
  const accounts = data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort)
  const picture = moneyPicture(accounts, bal)
  const available = picture.free
  const totals = useMemo(() => monthTotals(data.transactions, month), [data.transactions, month])
  const shares = useMemo(() => spendShares(data.transactions, data.categories, month), [data.transactions, data.categories, month])
  const plan = monthPlan(data.budgets, totals, t)
  const over = plan.total > 0 && plan.left < 0
  const ti = tithe(data.transactions, data.categories, month, data.settings)
  const bills = upcoming(data.recurring, 14, t).filter((r) => r.kind !== 'income')
  const soon = bills[0] ? { title: bills[0].title, days: daysBetween(t, bills[0].next_due) } : null
  const openDebts = data.debts.filter((d) => !d.closed_at)
  const owedToMe = openDebts.filter((d) => d.direction === 'owed_to_me').reduce((s, d) => s + debtLeft(d, data.transactions), 0)
  const iOwe = openDebts.filter((d) => d.direction === 'i_owe').reduce((s, d) => s + debtLeft(d, data.transactions), 0)
  const goals = data.goals.filter((g) => !g.closed_at)
  const goalTarget = goals.reduce((s, g) => s + g.target, 0)
  const goalSavedSum = goals.reduce((s, g) => s + Math.min(g.target, goalSaved(g, data.goal_entries)), 0)
  const recentIncome = data.transactions.some((x) => x.kind === 'income' && !x.is_adjustment && daysBetween(x.occurred_on, t) <= 3 && daysBetween(x.occurred_on, t) >= 0)
  const incomeToday = data.transactions.some((x) => x.kind === 'income' && !x.is_adjustment && x.occurred_on === t)

  useChallengeSettle()
  useBadges()
  const [skipped, skipChallenge] = useChallengeSkip()
  const [seen, see] = useChallengeSeen()
  const [dress, setDress] = useState(false)
  const offersWaiting = useMemo(
    () => cardState(data, t, skipped, seen) === 'offers' && offers(data, weekOf(t), lastKindBefore(data.challenges, weekOf(t))).length > 0,
    [data, t, skipped, seen],
  )

  const stale = staleIous(data.debts, data.transactions, t)[0]
  const m = mood({
    hour,
    name,
    overBudget: over,
    hasBudget: plan.total > 0,
    billSoon: soon,
    staleIou: stale
      ? { person: data.people.find((p) => p.id === stale.person_id)?.name ?? 'Someone', amount: debtLeft(stale, data.transactions), title: stale.title, toMe: stale.direction === 'owed_to_me' }
      : null,
    titheDone: ti.done,
    titheDue: Math.max(0, ti.due - ti.given),
    incomeToday,
    firstRun: data.transactions.length === 0 && data.budgets.length === 0,
    noteToday: data.notes.find((n) => !n.done_at && n.remind_on && n.remind_on <= t) ?? null,
    checkDue: checkDue(data, t),
    challenge: moodChallenge(data, t, skipped, offersWaiting, seen),
  })
  const openNotes = sortNotes(data.notes.filter((n) => !n.done_at))
  const [noteOpen, setNoteOpen] = useState<Note | null>(null)
    const mannaShare = plan.total > 0 ? Math.max(0, plan.left) / plan.total : null
  // how far spending runs ahead of an even pace through the month (brings clouds to the scene)
  const dayOfMonth = Number(t.slice(8, 10))
  const expected = plan.total * (dayOfMonth / (dayOfMonth + plan.days - 1))
  const pace = plan.total > 0 ? Math.max(0, Math.min(1, (plan.spent - expected) / Math.max(plan.total * 0.25, 1))) : 0
  const tone: Tone = over ? 'bad' : plan.pct > 85 ? 'gold' : 'good'
  // each day's spending this month, for the chart
  const daily = new Array<number>(Number(endOfMonth(t).slice(8, 10))).fill(0)
  for (const x of data.transactions) if (x.kind === 'expense' && !x.is_adjustment && monthOf(x.occurred_on) === month) daily[Number(x.occurred_on.slice(8, 10)) - 1] += x.amount

  // a tap on KATY opens her chat; quick taps in a row are a pat instead (seven within three seconds), so the chat
  // waits a moment after a tap to see whether another follows
  const pat = usePatPat()
  const opening = useRef(0)
  useEffect(() => () => window.clearTimeout(opening.current), [])
  function tapKaty() {
    window.clearTimeout(opening.current)
    if (pat.tap()) return
    opening.current = window.setTimeout(() => capture.open(), TAP_WAIT)
  }

  async function markPaid(id: string) {
    const bill = data.recurring.find((r) => r.id === id)
    if (!bill) return
    setPaying(id)
    try {
      const { left } = await payBill(store, bill)
      toast(paidMessage(bill, bill.amount, left), left === 0 ? 'cheer' : 'happy')
    } catch (e) {
      toast((e as Error).message, 'worry')
    } finally {
      setPaying(null)
    }
  }

  return (
    <>
      <Scene hour={hourExact} manna={mannaShare} dry={over} pace={pace} festive={t.slice(5, 7) === '12'} jar={goals.length ? goalSavedSum / Math.max(goalTarget, 1) : null} quail={recentIncome} camp={campCount(data.challenges)} onJar={() => nav('/plan/goals')} collapsed>
        <div className="scene-top">
          <div className="scene-greet">
            <Brand size={24} />
            <h1>{hour >= 22 || hour < 5 ? 'Good night' : greeting(new Date(new Date().setHours(hour)))}{name ? `, ${name}` : ''}</h1>
            <p>{fromISODate(t).toLocaleDateString('en-US', { weekday: 'long' })} · {fmtDate(t)}</p>
          </div>
          <div className="scene-tools">
            <Link to="/settings" className="icon-btn on-scene settings-btn ic-play" aria-label="Settings">
              <Glyph name="gear" size={22} />
            </Link>
            {/* the camp, full screen: always a way there, even on days the challenge card is hidden */}
            {!store.missing.includes('challenges') && (
              <Link to="/camp" className="icon-btn on-scene settings-btn scene-camp-btn ic-play" aria-label="See the camp" title="See the camp">
                <Glyph name="flame" size={20} />
              </Link>
            )}
          </div>
        </div>
        {/* KATY in the camp, and what she says in a bubble pointing at her; tapping either is how you answer */}
        <button className={`mascot-talk scene-katy${pat.wiggle ? ' is-wiggle' : ''}`} aria-label="Talk to KATY" onClick={tapKaty}>
          <Mascot action={pat.wiggle ? 'happy' : m.action} size={116} repeatEvery={16000} />
        </button>
        <button className="scene-say" onClick={() => capture.open()} aria-label={`KATY says: ${m.line} Tap to talk to her.`}>
          <svg className="scene-say-tail" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M21 4 L15.4 5 C10.6 8.4 6 12.2 1 17 C6.6 16.5 11 15.4 15.4 14.2 L21 13.6 Z" />
            <path d="M15.4 5 C10.6 8.4 6 12.2 1 17 C6.6 16.5 11 15.4 15.4 14.2" />
          </svg>
          <span>{m.line}</span>
        </button>
      </Scene>

      <div className="page" style={{ paddingTop: 0 }}>
        <Wallet available={available} have={picture.have} owed={picture.owed} accounts={accounts} bal={bal} />

        {/* the month's budget: what's left (or how far over), where the money went, and how it added up */}
        <Link to="/plan/budgets" className="card card-link spend-card">
          <div className="spend-head">
            <div className="grow" style={{ minWidth: 0 }}>
              <p className="spend-title">{fromISODate(t).toLocaleDateString('en-US', { month: 'long' })} spending</p>
              {plan.total > 0 ? (
                over ? (
                  <>
                    <p className="spend-line num">
                      <span className="spend-num">{peso(plan.spent)}</span> <span className="muted small">of {peso(plan.total)}</span>
                    </p>
                    <p className="small bad">The ground is bare: {peso(-plan.left)} over budget</p>
                  </>
                ) : (
                  <>
                    <p className="spend-line num">
                      <span className="spend-num">{peso(plan.left)}</span> <span className="muted small">left · {peso(Math.floor(plan.perDay))} a day</span>
                    </p>
                    <p className={`small ${plan.spent > expected ? 'bad' : 'muted'}`}>
                      {peso(plan.spent)} of {peso(plan.total)} spent · {plan.spent > expected ? `${peso(Math.round(plan.spent - expected))} ahead of an even pace` : 'on pace'}
                    </p>
                  </>
                )
              ) : (
                <>
                  <p className="spend-line num"><span className="spend-num">{peso(totals.spent)}</span> <span className="muted small">so far</span></p>
                  <p className="small muted">Set a budget in Plan to see what’s left.</p>
                </>
              )}
            </div>
            <Glyph name="fwd" size={18} className="faint" />
          </div>
          {totals.spent > 0 && (
            <div className="spend-viz">
              <div className="spend-viz-row">
              <div className="spend-split">
                <Donut slices={shares.slices} total={shares.total} pct={plan.total > 0 ? plan.pct : null} tone={tone} />
                <ul className="spend-legend">
                  {shares.slices.map((sl, i) => (
                    <li key={sl.id}>
                      <i className={`sl-${sliceColour(sl, i)}`} />
                      <span className="ellipsis">{sl.name}</span>
                      <span className="num">{peso(Math.round(sl.amount))}</span>
                    </li>
                  ))}
                </ul>
              </div>
              <SpendChart daily={daily} today={dayOfMonth} budget={plan.total} tone={plan.total > 0 ? tone : 'good'} />
              </div>
            </div>
          )}
        </Link>

        <ChallengeCard skipped={skipped} onSkip={skipChallenge} seen={seen} onSeen={see} extra={(won) => <UnlockLine won={won} onDress={() => setDress(true)} />} />

        {checkDue(data, t) && (
          <Link to="/check" className="card card-link check-card row">
            <span className="tile gold"><Glyph name="check" size={20} /></span>
            <div className="grow">
              <p style={{ fontWeight: 600 }}>Close {monthLabel(closingMonth(t), false)}</p>
              <p className="small muted">Count what you really have and see if it matches the record.</p>
            </div>
            <span className="btn sm gold">Start</span>
          </Link>
        )}

        {openNotes.length > 0 && (
          <section className="card flush notes-card">
            <div className="card-head" style={{ margin: '12px 0 0' }}>
              <p className="eyebrow">KATY remembers</p>
              <Link to="/notes" className="link">{openNotes.length > 1 ? `${openNotes.length - 1} more` : 'All notes'}</Link>
            </div>
            <ul className="list">
              {openNotes.slice(0, 1).map((n) => (
                <NoteRow key={n.id} n={n} onOpen={() => setNoteOpen(n)} onDone={() => store.update('notes', n.id, { done_at: new Date().toISOString() }).then(() => toast('Done. I’ll stop bringing it up.', 'nod'))} />
              ))}
            </ul>
          </section>
        )}

        {ti.due > 0 && !ti.done && (
          <section className="card">
            <div className="row">
              <Tile icon="wheat" tone="gold" />
              <div className="grow">
                <p style={{ fontWeight: 600 }}>Tithe to give</p>
                <p className="small muted">
                  {ti.fixed != null ? `A set ${peso(ti.fixed)} each month` : `${data.settings.tithe_percent}% of ${peso(ti.income)} received this month`}
                </p>
              </div>
              <Link to="/add?kind=giving" className="btn sm gold">Give {peso(Math.max(0, ti.due - ti.given))}</Link>
            </div>
            <div className="tithe-progress">
              <div className="bar"><span className="gold" style={{ width: `${Math.min(100, (ti.given / ti.due) * 100)}%` }} /></div>
              <p className="tiny muted num">{peso(ti.given)} of {peso(ti.due)} set apart</p>
            </div>
          </section>
        )}

        <section className="card flush">
          <div className="card-head" style={{ margin: '12px 0 0' }}>
            <p className="eyebrow">Coming up</p>
            <Link to="/plan/bills" className="link">All bills</Link>
          </div>
          {bills.length ? (
            <ul className="list">
              {bills.slice(0, 2).map((b, i) => {
                const days = daysBetween(t, b.next_due)
                return (
                  <li key={b.id} className="item">
                    <Tile icon={b.kind === 'transfer' ? 'card' : data.categories.find((c) => c.id === b.category_id)?.icon ?? 'calendar'} tone={days <= 0 ? 'bad' : undefined} />
                    <div className="grow">
                      <p className="item-title ellipsis">{b.title}</p>
                      <p className={`item-sub${days < 0 ? ' bad' : ''}`}>{shortDate(b.next_due)} · {dueLabel(b.next_due)}</p>
                    </div>
                    <span className="amount">{peso(b.amount)}</span>
                    {i === 0 && days <= 3 && (
                      <button className="chip" onClick={() => markPaid(b.id)} disabled={paying === b.id}>
                        <Glyph name="check" size={16} />
                        Paid
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : (
            <p className="muted small" style={{ padding: '6px 0 14px' }}>No bills in the next two weeks.</p>
          )}
        </section>

        {/* two small cards side by side: what's being saved, and who owes whom */}
        <div className="glance">
          <Link to="/plan/goals" className="card card-link glance-card">
            <span className="glance-head">
              <span className="glance-ic good"><Glyph name="jar" size={18} /></span>
              <span className="eyebrow">Goals</span>
            </span>
            {goals.length ? (
              <>
                <p className="glance-num num">{peso(Math.round(goalSavedSum))}</p>
                <p className="tiny muted num ellipsis">of {peso(goalTarget)}{goals.length > 1 ? ` · ${goals.length} goals` : ''}</p>
                <div className="bar"><span className="good" style={{ width: `${Math.min(100, (goalSavedSum / Math.max(goalTarget, 1)) * 100)}%` }} /></div>
              </>
            ) : (
              <p className="small muted">Name something to save for.</p>
            )}
          </Link>
          <Link to="/owed" className="card card-link glance-card">
            <span className="glance-head">
              <span className="glance-ic"><Glyph name="people" size={18} /></span>
              <span className="eyebrow">Owed</span>
            </span>
            <p className="glance-line"><span className="tiny muted">To you</span><strong className="num good">{peso(owedToMe)}</strong></p>
            <p className="glance-line"><span className="tiny muted">You owe</span><strong className="num bad">{peso(iOwe)}</strong></p>
          </Link>
        </div>
      </div>
      {noteOpen && <NoteSheet note={noteOpen} onClose={() => setNoteOpen(null)} />}
      {dress && <DressKatySheet onClose={() => setDress(false)} />}
    </>
  )
}

/** Amounts can be hidden on this device, for checking the app in public. */
const HIDE_KEY = 'manna.hide-amounts'
function useHidden(): [boolean, () => void] {
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE_KEY) === '1'
    } catch {
      return false
    }
  })
  const toggle = () =>
    setHidden((h) => {
      try {
        localStorage.setItem(HIDE_KEY, h ? '0' : '1')
      } catch {
        /* private mode: only for this visit */
      }
      return !h
    })
  return [hidden, toggle]
}

/** Counts up to a number when it first appears, so the balance feels alive. */
function useCountUp(value: number, ms = 700) {
  const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [shown, setShown] = useState(() => (still() ? value : 0))
  useEffect(() => {
    if (still()) return setShown(value)
    let raf = 0
    const start = performance.now()
    const step = (now: number) => {
      const k = Math.min(1, (now - start) / ms)
      setShown(value * (1 - Math.pow(1 - k, 3)))
      if (k < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [value, ms])
  return shown
}

/**
 * The main card: everything you have right now, and in which accounts. Navy and gold like the logo; kept
 * quiet on purpose (adding is the gold + below, the month's numbers are in the spending card).
 */
function Wallet({ available, have, owed, accounts, bal }: { available: number; have: number; owed: number; accounts: Account[]; bal: Map<string, number> }) {
  const [hidden, toggle] = useHidden()
  const [showAll, setShowAll] = useState(false)
  const shown = useCountUp(available)
  const acc = (a: Account, i: number) => (
    <Link key={a.id} to="/settings#accounts" className="wallet-acc" style={{ '--n': i % 3, '--row': Math.floor(i / 3) - 1 } as CSSProperties}>
      <span className="wallet-acc-name">
        <span className="wallet-mark"><AccountMark name={a.name} kind={a.kind} size={18} /></span>
        <span className="ellipsis">{a.name}</span>
      </span>
      {a.kind === 'card' && (bal.get(a.id) ?? 0) < 0 ? (
        // a card shows what's owed on it, not a minus sign
        <span className="wallet-acc-amt num owed">
          <Secret hidden={hidden} text={peso(cardStatus(a, bal.get(a.id) ?? 0).owed)} flakes={4} delay={180 + Math.min(i, 5) * 70} />
          <span className="wallet-owed"> owed</span>
        </span>
      ) : (
        <span className="wallet-acc-amt num"><Secret hidden={hidden} text={peso(bal.get(a.id) ?? 0)} flakes={4} delay={180 + Math.min(i, 5) * 70} /></span>
      )}
    </Link>
  )
  return (
    <section className="wallet" aria-label="Available now">
      <div className="wallet-hero">
        {/* the amount between two laurel sprigs, like a prize; a hidden copy of the final amount holds the width
            while it counts up, so the sprigs stay put */}
        <div className="wallet-crown">
          <Laurel className="wallet-laurel" />
          <div className="wallet-crown-mid">
            <p className="wallet-label">{owed > 0 ? 'Free to use' : 'Available now'}</p>
            <p className={`wallet-total num${peso(available).length > 9 ? ' is-long' : ''}`}>
              <span className="wallet-ghost" aria-hidden="true">{peso(available)}</span>
              <Secret hidden={hidden} text={peso(Math.round(shown * 100) / 100)} centsClass="wallet-cents" flakes={6} />
            </p>
          </div>
          <Laurel className="wallet-laurel is-right" />
        </div>
        {owed > 0 && (
          <p className="wallet-sub num">
            <Secret hidden={hidden} text={peso(have)} flakes={3} /> in your accounts · <Secret hidden={hidden} text={peso(owed)} flakes={3} /> owed on cards
          </p>
        )}
      </div>
      <EyeToggle className="wallet-eye" hidden={hidden} onToggle={toggle} />
      <div className="wallet-accounts">{accounts.slice(0, 3).map(acc)}</div>
      {accounts.length > 3 && (
        <>
          {/* the rest of the accounts unfold smoothly (grid rows 0fr → 1fr), each one rising in after the last */}
          <div className={`wallet-extra${showAll ? ' is-open' : ''}`} inert={!showAll}>
            <div className="wallet-extra-inner">
              <div className="wallet-accounts is-extra">{accounts.slice(3).map((a, i) => acc(a, i + 3))}</div>
            </div>
          </div>
          <button className="wallet-more" onClick={() => setShowAll((v) => !v)} aria-expanded={showAll}>
            <span className="wallet-more-label" key={showAll ? 'less' : 'all'}>{showAll ? 'Show less' : `All ${accounts.length} accounts`}</span>
            <Glyph name="down-chevron" size={14} stroke={2.4} />
          </button>
        </>
      )}

    </section>
  )
}

/**
 * A laurel sprig, drawn by hand: a stem bowing out and up, leaves alternating along it and getting smaller toward the
 * tip, the outer ones gold and the inner ones olive. The right one is the left one mirrored.
 */
function Laurel({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="2 0 24 88" aria-hidden="true">
      <path className="laurel-stem" d="M27 86C9 74 4 40 20 9" />
      <path
        className="laurel-out"
        d="M22.9 82.7C20.6 78 13.7 77.2 9.3 79.3C12.4 84.3 19.2 85.9 22.9 82.7ZM15.4 72C14.9 67.1 9 63.9 4.4 64.1C5.4 69.7 10.9 73.5 15.4 72ZM11.1 57.1C11.9 52.8 7.6 48.2 3.6 47.1C2.9 52.2 6.7 57.2 11.1 57.1ZM10.6 40.7C12.7 37 10 32.2 6.4 30.5C4.6 34.8 6.7 39.9 10.6 40.7ZM13.9 24C16.1 21.4 14.9 17.1 12.3 15.1C10.1 18.2 10.9 22.7 13.9 24Z"
      />
      <path
        className="laurel-in"
        d="M19.8 79.2C22.8 76 21.7 69.9 17.3 66.9C15.5 70.7 16 76.9 19.8 79.2ZM13.2 66.4C17.3 64.5 18.1 58.5 14.8 54.5C11.9 57.3 10.5 63.2 13.2 66.4ZM10.4 50.4C14.3 49.6 16.4 44.5 14.6 40.2C11.4 42.1 8.7 46.9 10.4 50.4ZM11.6 33.3C15.1 33.4 17.8 29.4 17 25.5C13.8 26.4 10.7 30 11.6 33.3ZM16.2 17.4C19.1 18.1 21.7 15.4 21.5 12.1C18.7 12.2 15.8 14.6 16.2 17.4ZM20 9C23 8.7 24.5 5.2 23.7 2.5C20.6 3.2 18.6 6.4 20 9Z"
      />
    </svg>
  )
}

type Tone = 'good' | 'gold' | 'bad'

/** A slice's colour: terracotta, olive, gold for the biggest three; slate for the rest together. */
const sliceColour = (sl: SpendSlice, i: number) => (sl.id === 'others' ? 3 : Math.min(i, 3))

/**
 * Where the month's money went, as a ring of slices (biggest first, from the top, clockwise) with how much of the
 * budget is used in its middle, in the month's tone; with no budget, the month's total.
 */
function Donut({ slices, total, pct, tone }: { slices: SpendSlice[]; total: number; pct: number | null; tone: Tone }) {
  const r = 34
  const c = 2 * Math.PI * r
  // a hairline of the card between slices, unless there's only one
  const gap = slices.length > 1 ? 1.6 : 0
  let at = 0
  return (
    <span className="donut" role="img" aria-label={`Spending by category: ${slices.map((s) => `${s.name} ${peso(Math.round(s.amount))}`).join(', ')}${pct != null ? `. ${Math.round(pct)}% of the budget used` : ''}`}>
      <svg viewBox="0 0 88 88" aria-hidden="true">
        <g transform="rotate(-90 44 44)">
          {slices.map((sl, i) => {
            const len = total > 0 ? (sl.amount / total) * c : 0
            const seg = (
              <circle
                key={sl.id}
                className={`donut-slice sl-${sliceColour(sl, i)}`}
                cx="44"
                cy="44"
                r={r}
                strokeDasharray={`${Math.max(0.01, len - gap)} ${c}`}
                strokeDashoffset={-at}
              />
            )
            at += len
            return seg
          })}
        </g>
      </svg>
      {pct != null ? (
        <span className={`donut-mid ${tone}`}>
          <strong className="num">{Math.round(pct)}%</strong>
          <span>of budget</span>
        </span>
      ) : (
        <span className="donut-mid">
          <strong className="num">{pesoShort(total)}</strong>
        </span>
      )}
    </span>
  )
}

/**
 * The month so far as a line: spending adding up day by day, on light axes (round amounts up the side, each week's
 * start along the bottom), with the budget dashed across. A dot marks each week's start and today.
 */
function SpendChart({ daily, today: day, budget, tone }: { daily: number[]; today: number; budget: number; tone: Tone }) {
  const W = 200
  const H = 100
  const n = daily.length
  const cum: number[] = []
  for (let d = 0; d < day; d++) cum.push((cum[d - 1] ?? 0) + daily[d])
  const spent = cum[day - 1] ?? 0
  const ticks = amountTicks(Math.max(budget, spent))
  const top = ticks[ticks.length - 1] || 1
  // day d (1..n), at the end of that day
  const px = (d: number) => ((d - 1) / Math.max(1, n - 1)) * 100
  const py = (v: number) => 100 - (v / top) * 100
  const x = (d: number) => (px(d) / 100) * W
  const y = (v: number) => (py(v) / 100) * H
  const line = cum.map((v, i) => `${i ? 'L' : 'M'}${x(i + 1).toFixed(1)} ${y(v).toFixed(1)}`).join(' ')
  const area = `${line} L${x(day).toFixed(1)} ${H} L0 ${H}Z`
  const marks = dayTicks(n)
  return (
    <div className={`spend-chart ${tone}`} role="img" aria-label={`Spent ${peso(spent)} so far this month${budget > 0 ? ` of a ${peso(budget)} budget` : ''}`}>
      <div className="spend-chart-y tiny num" aria-hidden="true">
        {ticks.map((v) => (
          <span key={v} style={{ top: `${py(v)}%` }}>{tickLabel(v)}</span>
        ))}
      </div>
      <div className="spend-chart-plot">
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="spend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="currentColor" stopOpacity=".22" />
              <stop offset="1" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((v) => (
            <line key={v} className={v ? 'spend-chart-grid' : 'spend-chart-base'} x1="0" x2={W} y1={y(v)} y2={y(v)} vectorEffect="non-scaling-stroke" />
          ))}
          {budget > 0 && <line className="spend-chart-budget" x1="0" y1={y(budget)} x2={W} y2={y(budget)} vectorEffect="non-scaling-stroke" />}
          {cum.length > 1 && <path d={area} fill="url(#spend-fill)" />}
          {cum.length > 1 && <path className="spend-chart-line" d={line} vectorEffect="non-scaling-stroke" />}
        </svg>
        {/* the dots are HTML so the stretched SVG doesn't squash them */}
        {marks
          .filter((d) => d < day)
          .map((d) => (
            <span key={d} className="spend-chart-pt" style={{ left: `${px(d)}%`, top: `${py(cum[d - 1])}%` }} />
          ))}
        <span className="spend-chart-dot" style={{ left: `${px(day)}%`, top: `${py(spent)}%` }} />
      </div>
      <div className="spend-chart-x tiny num" aria-hidden="true">
        {marks.map((d) => (
          <span key={d} className={d === day ? 'is-today' : undefined} style={{ left: `${px(d)}%` }}>{d}</span>
        ))}
      </div>
    </div>
  )
}
