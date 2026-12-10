import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../../lib/store'
import type { Goal } from '../../lib/types'
import { balances, goalSaved, parseAmount, peso } from '../../lib/money'
import { moveForGoal, savingsAccounts } from '../../lib/actions'
import { usualAccounts } from '../../lib/katy'
import { addMonths, daysBetween, endOfMonth, shortDate, today } from '../../lib/dates'
import { DateField } from '../../components/DateField'
import { Bar, Tile } from '../../components/Bits'
import { Glyph } from '../../components/Glyph'
import { IconPicker } from '../../components/IconPicker'
import { Mascot } from '../../components/Mascot'
import { Sheet, type SheetHandle } from '../../components/Sheet'
import { DeleteButton, GoneClose, TicketSheet, useGone } from '../../components/Ticket'
import { goalMoves } from '../../lib/views'
import { AccountChips, MoneyField } from '../../components/Pickers'
import { useToast } from '../../components/Toast'

/** Savings goals: provision laid up wisely (Proverbs 21:20), like the golden pot of manna kept before the LORD (Exodus 16:33; Hebrews 9:4). */
export function GoalsTab() {
  const store = useStore()
  const { data } = store
  const [open, setOpen] = useState<{ goal: Goal; mode: 'view' | 'edit' } | 'new' | null>(null)
  const [adding, setAdding] = useState<Goal | null>(null)
  const goals = data.goals.filter((g) => !g.closed_at)
  // /plan/goals?add=<goalId>&amount=420 opens Add money for that goal with the amount filled (from a won challenge)
  const [params, setParams] = useSearchParams()
  const [startAmount, setStartAmount] = useState('')
  const addId = params.get('add')
  useEffect(() => {
    if (!addId || store.loading) return // a deep link can arrive before the goals have loaded
    const g = data.goals.find((x) => x.id === addId && !x.closed_at)
    if (g) {
      setStartAmount(params.get('amount') ?? '')
      setAdding(g)
    }
    setParams({}, { replace: true })
  }, [addId, store.loading])
  const done = data.goals.filter((g) => g.closed_at)
  function closeAdding() {
    setAdding(null)
    setStartAmount('')
  }
  const total = goals.reduce((s, g) => s + goalSaved(g, data.goal_entries), 0)

  return (
    <>
      {goals.length ? (
        <section className="row" style={{ alignItems: 'flex-end', gap: 4 }}>
          <Mascot action="idle" size={84} />
          <p className="card hand" style={{ fontSize: 21, lineHeight: 1.15, borderRadius: '18px 18px 18px 6px', padding: '10px 14px', marginBottom: 24 }}>
            Little by little: {peso(total)} kept so far.
          </p>
        </section>
      ) : (
        <div className="empty">
          <Mascot action="think" size={100} />
          <p>What are you saving for? An emergency fund, tuition, a trip. Each goal fills the golden jar on Today.</p>
        </div>
      )}

      <ul className="stack list" style={{ gap: 10 }}>
        {goals.map((g) => {
          const saved = goalSaved(g, data.goal_entries)
          const pct = (saved / g.target) * 100
          const left = Math.max(0, g.target - saved)
          let pace = ''
          if (g.target_on && left > 0) {
            const days = daysBetween(today(), g.target_on)
            pace = days > 0 ? ` · ${peso(Math.ceil(left / Math.max(1, days / 30.4)))} a month to make it` : ' · target date passed'
          }
          return (
            <li key={g.id} className="card">
              <button className="row" style={{ width: '100%', background: 'none', border: 0, padding: 0, textAlign: 'left' }} onClick={() => setOpen({ goal: g, mode: 'view' })} aria-label={`${g.name} details`}>
                <Tile icon={g.icon} tone="gold" />
                <div className="grow">
                  <p className="item-title" style={{ fontWeight: 600 }}>{g.name}</p>
                  <p className="item-sub">{g.target_on ? `By ${shortDate(g.target_on)}` : 'No date set'}{pace}</p>
                </div>
                <span className={`pill${pct >= 100 ? ' good' : ' gold'}`}>{Math.min(100, Math.round(pct))}%</span>
              </button>
              <div style={{ margin: '12px 0 10px' }}>
                <Bar pct={pct} thick tone={pct >= 100 ? 'good' : 'gold'} label={`${g.name} progress`} />
              </div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <p className="num">
                  <strong>{peso(saved)}</strong> <span className="muted">of {peso(g.target)}</span>
                </p>
                <button className="chip" onClick={() => setAdding(g)}>
                  <Glyph name="plus" size={16} />
                  Add money
                </button>
              </div>
            </li>
          )
        })}
      </ul>

      {done.length > 0 && (
        <p className="small muted" style={{ padding: '0 4px' }}>
          Reached:{' '}
          {done.map((g, i) => (
            <span key={g.id}>
              {i > 0 && ', '}
              <button type="button" className="link" style={{ background: 'none', border: 0, padding: 0, margin: 0, font: 'inherit' }} onClick={() => setOpen({ goal: g, mode: 'view' })}>{g.name}</button>
            </span>
          ))}
        </p>
      )}

      <button className="btn soft block" onClick={() => setOpen('new')}>
        <Glyph name="plus" size={18} />
        New goal
      </button>

      {open === 'new' && <GoalSheet goal={null} onClose={() => setOpen(null)} />}
      {open && open !== 'new' && open.mode === 'edit' && (() => {
        const live = data.goals.find((g) => g.id === open.goal.id)
        return live ? <GoalSheet goal={live} onClose={() => setOpen({ goal: live, mode: 'view' })} /> : <GoneClose onClose={() => setOpen(null)} />
      })()}
      {open && open !== 'new' && open.mode === 'view' && (
        <GoalView id={open.goal.id} onEdit={() => setOpen({ goal: open.goal, mode: 'edit' })} onAdd={setAdding} onClose={() => setOpen(null)} />
      )}
      {adding && <AddMoneySheet goal={adding} initial={startAmount} onClose={closeAdding} />}
    </>
  )
}

/** One goal, read-only, as a ticket. Add money stays the main action while it is open; Edit opens the form. */
function GoalView({ id, onEdit, onAdd, onClose }: { id: string; onEdit: () => void; onAdd: (g: Goal) => void; onClose: () => void }) {
  const store = useStore()
  const { data } = store
  const toast = useToast()
  const sheet = useRef<SheetHandle>(null)
  const [working, setWorking] = useState(false)
  const goal = data.goals.find((g) => g.id === id)
  useGone(!goal, onClose)
  if (!goal) return null
  const closed = !!goal.closed_at
  const saved = goalSaved(goal, data.goal_entries)
  const pct = (saved / goal.target) * 100
  const left = goal.target - saved
  const moves = goalMoves(goal.id, data.goal_entries).slice(0, 12)

  async function markDone() {
    if (!goal) return
    setWorking(true)
    try {
      await store.update('goals', goal.id, { closed_at: new Date().toISOString() })
      toast(`${goal.name} marked done`, 'cheer')
    } catch (e) {
      toast((e as Error).message, 'worry')
    } finally {
      setWorking(false)
    }
  }
  async function del() {
    if (!goal) return
    // slide away first (its onClose clears the page state), then remove; a failure still toasts
    sheet.current?.close()
    try {
      await store.remove('goals', goal.id)
      toast('Goal deleted', 'nod')
    } catch (e) {
      toast((e as Error).message, 'worry')
    }
  }
  async function reopen() {
    if (!goal) return
    setWorking(true)
    try {
      await store.update('goals', goal.id, { closed_at: null })
      toast(`${goal.name} is open again`, 'nod')
    } catch (e) {
      toast((e as Error).message, 'worry')
    } finally {
      setWorking(false)
    }
  }

  const actions = (
    <div className="entry-actions">
      <DeleteButton onDelete={del} busy={working} />
      <button type="button" className={`btn ${closed ? 'grow-btn' : 'soft'}`} onClick={onEdit} disabled={working}>
        <Glyph name="pen" size={18} /> Edit
      </button>
      {!closed && (
        <button type="button" className="btn grow-btn" onClick={() => onAdd(goal)} disabled={working}>
          <Glyph name="plus" size={18} /> Add money
        </button>
      )}
    </div>
  )

  return (
    <TicketSheet
      sheetRef={sheet}
      label={`${goal.name} details`}
      ticketClass="ticket-expense"
      mark={
        <span className="tile ticket-tile gold">
          <Glyph name={goal.icon} size={26} />
        </span>
      }
      pills={closed ? <span className="pill">Done</span> : undefined}
      title={goal.name}
      amount={`${peso(saved)} of ${peso(goal.target)}`}
      sub={goal.target_on ? `By ${shortDate(goal.target_on)}` : undefined}
      actions={actions}
      onClose={onClose}
      after={
        <section className="ticket-list">
          <p className="label" style={{ margin: '4px 0 4px' }}>Money in and out</p>
          {moves.length === 0 ? (
            <p className="small muted">Nothing put in yet</p>
          ) : (
            <ul className="list">
              {moves.map((m) => (
                <li key={m.id} className="item">
                  <span className="grow">
                    <span className="item-title ellipsis">{shortDate(m.occurred_on)}</span>
                    {m.note && <span className="item-sub ellipsis">{m.note}</span>}
                  </span>
                  <span className={`amount${m.amount > 0 ? ' in' : ''} num`}>{m.amount > 0 ? '+' : '−'}{peso(Math.abs(m.amount))}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      }
    >
      <div>
        <dt>Progress</dt>
        <dd>
          {Math.min(100, Math.round(pct))}%
          <Bar pct={pct} thick tone={pct >= 100 ? 'good' : 'gold'} label={`${goal.name} progress`} />
          <button type="button" className="ticket-link" onClick={closed ? reopen : markDone} disabled={working}>
            {closed ? 'Reopen' : 'Mark done'}
          </button>
        </dd>
      </div>
      {left > 0 && (
        <div>
          <dt>Still to go</dt>
          <dd>{peso(left)}</dd>
        </div>
      )}
    </TicketSheet>
  )
}

function GoalSheet({ goal, onClose }: { goal: Goal | null; onClose: () => void }) {
  const store = useStore()
  const toast = useToast()
  const [name, setName] = useState(goal?.name ?? '')
  const [target, setTarget] = useState(goal ? String(goal.target) : '')
  const [targetOn, setTargetOn] = useState(goal?.target_on ?? '')
  const [icon, setIcon] = useState(goal?.icon ?? 'jar')
  const [error, setError] = useState<string | null>(null)

  async function save(e: FormEvent) {
    e.preventDefault()
    const v = parseAmount(target)
    if (!name.trim()) return setError('Name the goal.')
    if (!v) return setError('Enter the amount you’re aiming for.')
    const row = { name: name.trim(), target: v, target_on: targetOn || null, icon }
    try {
      if (goal) await store.update('goals', goal.id, row)
      else await store.insert('goals', { ...row, closed_at: null })
      toast(goal ? 'Goal updated' : `${row.name}: let’s begin`, 'nod')
      onClose()
    } catch (err) {
      setError((err as Error).message)
    }
  }
  return (
    <Sheet title={goal ? goal.name : 'New goal'} onClose={onClose}>
      <form onSubmit={save}>
        <div className="field">
          <label htmlFor="g-name">Saving for</label>
          <input id="g-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Emergency fund, tuition, a trip…" maxLength={60} required />
        </div>
        <MoneyField id="g-target" label="Target" value={target} onChange={setTarget} required />
        <DateField
          label="Reach it by"
          optional
          value={targetOn}
          onChange={setTargetOn}
          min={today()}
          presets={[
            { label: 'In 3 months', value: endOfMonth(addMonths(today(), 3)) },
            { label: 'In 6 months', value: endOfMonth(addMonths(today(), 6)) },
            { label: 'Year end', value: `${today().slice(0, 4)}-12-31` },
          ]}
        />
        <div>
          <p className="label" style={{ marginBottom: 8 }}>Icon</p>
          <IconPicker value={icon} onChange={setIcon} />
        </div>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn block">Save</button>
      </form>
    </Sheet>
  )
}

/**
 * Putting money into a goal (or taking it out). With a savings account, it also moves the money there, e.g. GCash →
 * Maribank, so what's kept for the goal stops looking like money to spend; taking out can move it back.
 */
function AddMoneySheet({ goal, initial = '', onClose }: { goal: Goal; initial?: string; onClose: () => void }) {
  const store = useStore()
  const { data } = store
  const toast = useToast()
  const nav = useNavigate()
  const [amount, setAmount] = useState(initial)
  const [takeOut, setTakeOut] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saved = goalSaved(goal, data.goal_entries)
  const bal = balances(data.accounts, data.transactions)

  // where goal money is kept, and where spending money is
  const savings = savingsAccounts(data.accounts)
  const spending = data.accounts.filter((a) => !a.archived && a.kind !== 'savings' && a.kind !== 'card').sort((a, b) => a.sort - b.sort)
  const usual = usualAccounts(data).expense
  const [spendId, setSpendId] = useState(() => (spending.some((a) => a.id === usual) ? usual : spending[0]?.id) ?? null)
  const [savingsId, setSavingsId] = useState(savings[0]?.id ?? null)
  // putting in moves the money by default; taking out leaves it where it is unless asked
  const [moveIn, setMoveIn] = useState(true)
  const [moveOut, setMoveOut] = useState(false)
  const canMove = savings.length > 0 && spending.length > 0
  const moving = canMove && (takeOut ? moveOut : moveIn) && !!spendId && !!savingsId

  async function save(e: FormEvent) {
    e.preventDefault()
    const v = parseAmount(amount)
    if (!v) return setError('Enter an amount.')
    if (takeOut && v > saved) return setError(`There’s only ${peso(saved)} in this goal.`)
    const move = moving ? (takeOut ? { from: savingsId!, to: spendId! } : { from: spendId!, to: savingsId! }) : null
    try {
      await moveForGoal(store, goal, takeOut ? -v : v, { move })
      const now = saved + (takeOut ? -v : v)
      const where = move ? ` · moved ${data.accounts.find((a) => a.id === move.from)?.name} → ${data.accounts.find((a) => a.id === move.to)?.name}` : ''
      if (!takeOut && saved < goal.target && now >= goal.target) toast(`${goal.name} reached! Praise God!${where}`, 'cheer')
      else toast(takeOut ? `Took out ${peso(v)}${where}` : `Kept ${peso(v)} for ${goal.name}${where}`, takeOut ? 'nod' : 'happy')
      onClose()
    } catch (err) {
      setError((err as Error).message)
    }
  }

  const chips = (list: typeof spending, value: string | null, set: (id: string) => void, label: string) => (
    <AccountChips accounts={list} value={value} onChange={set} balances={bal} label={label} />
  )

  return (
    <Sheet title={goal.name} onClose={onClose}>
      <form onSubmit={save}>
        <div className="seg" role="group" aria-label="Direction">
          <button type="button" aria-pressed={!takeOut} onClick={() => (setTakeOut(false), setError(null))}>Put in</button>
          <button type="button" aria-pressed={takeOut} onClick={() => (setTakeOut(true), setError(null))}>Take out</button>
        </div>
        <MoneyField id="ge-amt" label="Amount" value={amount} onChange={setAmount} required hint={`${peso(saved)} saved of ${peso(goal.target)}.`} />

        {canMove ? (
          <>
            <label className="switch">
              <input type="checkbox" checked={takeOut ? moveOut : moveIn} onChange={(e) => (takeOut ? setMoveOut : setMoveIn)(e.target.checked)} />
              <span className="grow">
                {takeOut ? 'Move it back too' : 'Move the money too'}
                <span className="hint" style={{ display: 'block' }}>
                  {takeOut ? 'Records a transfer from savings, so it’s ready to spend again.' : 'Records a transfer into savings, so it stops looking like money to spend.'}
                </span>
              </span>
            </label>
            {moving && (
              <>
                <section>
                  <p className="label" style={{ marginBottom: 8 }}>From</p>
                  {takeOut ? chips(savings, savingsId, setSavingsId, 'From savings') : chips(spending, spendId, setSpendId, 'From account')}
                </section>
                <section>
                  <p className="label" style={{ marginBottom: 8 }}>{takeOut ? 'Back to' : 'Into'}</p>
                  {takeOut ? chips(spending, spendId, setSpendId, 'Back to account') : chips(savings, savingsId, setSavingsId, 'Into savings')}
                </section>
              </>
            )}
          </>
        ) : (
          <p className="hint">
            This only counts it for the goal. To keep goal money apart from what you spend, add a <strong>Savings</strong> account (
            <button type="button" className="link" onClick={() => nav('/settings#accounts')}>
              Settings → Accounts
            </button>
            ); then putting money in moves it there.
          </p>
        )}

        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn block">{takeOut ? 'Take out' : 'Put in'}</button>
      </form>
    </Sheet>
  )
}
