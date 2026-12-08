import { useMemo, useRef, useState } from 'react'
import { useStore, useLookups } from '../lib/store'
import type { Tx } from '../lib/types'
import { peso } from '../lib/money'
import { fromISODate, shiftMonth, thisMonth } from '../lib/dates'
import { entryTitle } from '../lib/entry'
import { isIn, isOut, isSpend, partyIds, shareOf, partyList, partyStats, partyTable, topItems, type PartyKind, type PartyStat } from '../lib/parties'
import { autoPicture } from '../lib/picture'
import { Glyph } from '../components/Glyph'
import { PartyAvatar } from '../components/Party'
import { Picture } from '../components/Picture'
import { PicturePicker } from '../components/PicturePicker'
import { TxAmount } from '../components/Bits'
import { Sheet, type SheetHandle } from '../components/Sheet'
import { useGone } from '../components/Ticket'
import { useToast } from '../components/Toast'
import { inAccount } from '../components/AccountFilter'

type Period = 'month' | '3m' | 'year' | 'all'
const PERIODS: { key: Period; label: string }[] = [
  { key: 'month', label: 'This month' },
  { key: '3m', label: '3 months' },
  { key: 'year', label: 'This year' },
  { key: 'all', label: 'All time' },
]

const shortDay = (s: string) => fromISODate(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`)

function inPeriod(t: Tx, p: Period) {
  const m = thisMonth()
  if (p === 'month') return t.occurred_on.slice(0, 7) === m
  if (p === '3m') return t.occurred_on.slice(0, 7) >= shiftMonth(m, -2)
  if (p === 'year') return t.occurred_on.slice(0, 4) === m.slice(0, 4)
  return true
}

/**
 * Insights: where the money goes most, who it goes to, and who it comes from. Built from the place and person
 * on each entry, and from broken-down items.
 */
export function InsightsView({ onOpenEntry, accountId = null }: { onOpenEntry: (id: string) => void; accountId?: string | null }) {
  const { data } = useStore()
  const [period, setPeriod] = useState<Period>('month')
  const [open, setOpen] = useState<{ kind: PartyKind; id: string } | null>(null)

  const txs = useMemo(() => data.transactions.filter((t) => inPeriod(t, period) && inAccount(accountId)(t)), [data.transactions, period, accountId])
  const places = useMemo(() => partyStats(txs, 'place', isSpend, data.debts), [txs, data.debts])
  const sentTo = useMemo(() => partyStats(txs, 'person', isOut, data.debts), [txs, data.debts])
  const gotFrom = useMemo(() => partyStats(txs, 'person', isIn, data.debts), [txs, data.debts])
  const items = useMemo(() => topItems(txs).slice(0, 8), [txs])

  const spent = txs.filter(isSpend)
  const outTotal = spent.reduce((s, t) => s + t.amount, 0)
  const tagged = spent.filter((t) => t.place_id).reduce((s, t) => s + t.amount, 0)

  return (
    <div className="insights">
      <div className="chips scroll" role="group" aria-label="Period">
        {PERIODS.map((p) => (
          <button key={p.key} type="button" className="chip" aria-pressed={period === p.key} onClick={() => setPeriod(p.key)}>
            {p.label}
          </button>
        ))}
      </div>

      {outTotal > 0 && (
        <p className="small muted insights-cover">
          {tagged > 0 ? (
            <>
              <strong className="num" style={{ color: 'var(--ink)' }}>{Math.round((tagged / outTotal) * 100)}%</strong> of your spending has a place on it. Add where you spent when you record, and this fills in.
            </>
          ) : (
            'When you add an entry, fill in “Where did you spend it?” and your top places show up here.'
          )}
        </p>
      )}

      <Ranking
        title="Where you spend the most"
        kind="place"
        stats={places}
        empty="No places yet for this period."
        onOpen={(id) => setOpen({ kind: 'place', id })}
      />
      <Ranking
        title="Spent on or sent to"
        kind="person"
        stats={sentTo}
        empty="No one yet. Add a name under “For or with someone?” or “Given to”."
        onOpen={(id) => setOpen({ kind: 'person', id })}
      />
      <Ranking
        title="Received from"
        kind="person"
        stats={gotFrom}
        tone="in"
        empty="No one yet. Add “Who sent it?” on money that comes in."
        onOpen={(id) => setOpen({ kind: 'person', id })}
      />

      {items.length > 0 && (
        <section className="card">
          <div className="card-head">
            <h2 className="eyebrow" style={{ margin: 0 }}>What you buy most</h2>
          </div>
          <ul className="list">
            {items.map((i) => (
              <li key={i.name} className="item" style={{ minHeight: 48 }}>
                <Picture value={i.picture} auto={autoPicture('item', i.name)} name={i.name} size={36} fallbackIcon="tag" />
                <span className="grow">
                  <span className="item-title">{i.name}</span>
                  <span className="item-sub" style={{ display: 'block' }}>{times(i.count)}</span>
                </span>
                {i.total > 0 && <span className="amount">{peso(i.total)}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {open && <PartySheet kind={open.kind} id={open.id} accountId={accountId} onOpenEntry={onOpenEntry} onClose={() => setOpen(null)} />}
    </div>
  )
}

function Ranking({ title, kind, stats, empty, tone, onOpen }: { title: string; kind: PartyKind; stats: PartyStat[]; empty: string; tone?: 'in'; onOpen: (id: string) => void }) {
  const look = useLookups()
  const [all, setAll] = useState(false)
  const map = kind === 'place' ? look.place : look.person
  const shown = all ? stats : stats.slice(0, 5)
  const top = stats[0]?.total ?? 0
  return (
    <section className="card">
      <div className="card-head">
        <h2 className="eyebrow" style={{ margin: 0 }}>{title}</h2>
        {stats.length > 0 && <span className="small muted">{stats.length}</span>}
      </div>
      {stats.length === 0 ? (
        <p className="small muted" style={{ margin: 0 }}>{empty}</p>
      ) : (
        <ul className="list">
          {shown.map((s, n) => {
            const p = map.get(s.id)
            if (!p) return null
            return (
              <li key={s.id}>
                <button type="button" className="item rank-row" onClick={() => onOpen(s.id)}>
                  <span className="rank-n" aria-hidden="true">{n + 1}</span>
                  <PartyAvatar kind={kind} name={p.name} picture={p.picture} path={p.photo_path} size={40} />
                  <span className="grow">
                    <span className="item-title">{p.name}</span>
                    <span className="item-sub" style={{ display: 'block' }}>
                      {times(s.count)} · last {shortDay(s.last)}
                    </span>
                    <span className={`rank-bar${tone === 'in' ? ' in' : ''}`} aria-hidden="true">
                      <i style={{ width: `${top ? Math.max(4, (s.total / top) * 100) : 0}%` }} />
                    </span>
                  </span>
                  <span className={`amount${tone === 'in' ? ' in' : ''}`}>{peso(s.total)}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {stats.length > 5 && (
        <button type="button" className="link" style={{ marginTop: 6 }} onClick={() => setAll(!all)}>
          {all ? 'Show top 5' : `Show all ${stats.length}`}
        </button>
      )}
    </section>
  )
}

/** One person or place: their picture, name, how much and how often, and their recent entries. */
function PartySheet({ kind, id, accountId, onOpenEntry, onClose }: { kind: PartyKind; id: string; accountId: string | null; onOpenEntry: (id: string) => void; onClose: () => void }) {
  const store = useStore()
  const { data } = store
  const look = useLookups()
  const toast = useToast()
  const sheet = useRef<SheetHandle>(null)
  const p = partyList(data, kind).find((x) => x.id === id)
  const [name, setName] = useState(p?.name ?? '')
  const [busy, setBusy] = useState(false)
  const [choosing, setChoosing] = useState(false)
  const [editing, setEditing] = useState(false)
  useGone(!p, onClose)
  if (!p) return null

  // with one account picked in Activity, only that account's entries here too
  const mine = data.transactions.filter((t) => partyIds(t, kind).includes(id) && inAccount(accountId)(t)).sort((a, b) => (a.occurred_on < b.occurred_on ? 1 : -1))
  const accountName = accountId ? data.accounts.find((a) => a.id === accountId)?.name : undefined
  const outs = mine.filter(isOut)
  const ins = mine.filter(isIn)
  const outSum = outs.reduce((s, t) => s + shareOf(t, kind, id, data.debts), 0)
  const inSum = ins.reduce((s, t) => s + shareOf(t, kind, id, data.debts), 0)
  const table = partyTable(kind)

  async function pick(v: string | null) {
    if (!p) return
    // "No picture" also lets go of an older photo, so the initials show
    const clearOld = v === null && !!p.photo_path
    if (v === (p.picture ?? null) && !clearOld) return
    setBusy(true)
    try {
      await store.update(table, p.id, { picture: v, ...(clearOld && { photo_path: null }) })
      toast(v ? 'Picture saved' : 'Picture removed', 'happy')
    } catch (e) {
      toast((e as Error).message, 'worry')
    } finally {
      setBusy(false)
    }
  }

  /** Same rename as before. True when there is nothing left to save (so editing can end). */
  async function rename(): Promise<boolean> {
    const n = name.trim()
    if (!p || !n || n === p.name) return true
    if (partyList(data, kind).some((x) => x.id !== p.id && x.name.trim().toLowerCase() === n.toLowerCase())) {
      toast(`There’s already a ${kind} called ${n}.`, 'worry')
      return false
    }
    setBusy(true)
    try {
      await store.update(table, p.id, { name: n })
      toast('Renamed', 'nod')
      return true
    } catch (e) {
      toast((e as Error).message, 'worry')
      return false
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (await rename()) setEditing(false)
  }

  function cancel() {
    setName(p?.name ?? '')
    setChoosing(false)
    setEditing(false)
  }

  const hasPic = !!(p.picture || p.photo_path)
  const actions = (
    <div className="entry-actions">
      {editing ? (
        <>
          <button type="button" className="btn soft" onClick={cancel} disabled={busy}>Cancel</button>
          <button type="button" className="btn grow-btn" onClick={() => void save()} disabled={busy}>Save</button>
        </>
      ) : (
        <button type="button" className="btn grow-btn" onClick={() => setEditing(true)}>
          <Glyph name="pen" size={18} /> Edit
        </button>
      )}
    </div>
  )

  return (
    <Sheet ref={sheet} label={`${p.name} details`} className="party-sheet" focus="sheet" onClose={onClose} foot={actions}>
      <div className="party-hero">
        {editing ? (
          <button type="button" className="party-hero-photo" aria-label={hasPic ? 'Change the picture' : 'Add a picture'} onClick={() => setChoosing(true)} disabled={busy}>
            <PartyAvatar kind={kind} name={p.name} picture={p.picture} path={p.photo_path} size={96} />
            <span className="party-cam big">
              <Glyph name="camera" size={16} stroke={2.2} />
            </span>
          </button>
        ) : (
          <span className="party-hero-photo">
            <PartyAvatar kind={kind} name={p.name} picture={p.picture} path={p.photo_path} size={96} />
          </span>
        )}
        <div className="party-name-row">
          {editing ? (
            <input className="input party-name" autoFocus value={name} aria-label="Name" maxLength={kind === 'place' ? 80 : 60} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} disabled={busy} />
          ) : (
            <h2 className="party-name">{p.name}</h2>
          )}
        </div>
        <p className="small muted">{kind === 'place' ? 'Place' : 'Person'}{editing && <> · tap the picture to {hasPic ? 'change' : 'choose'} it</>}</p>
        {editing && <p className="tiny muted">Pictures save as you pick them</p>}
        {accountName && <p className="small muted">Showing {accountName} only</p>}
      </div>
      {editing && choosing &&<PicturePicker kind={kind} name={p.name} value={p.picture ?? null} onPick={(v) => void pick(v)} onClose={() => setChoosing(false)} />}

      <dl className="party-stats">
        {outSum > 0 && (
          <div>
            <dt>{kind === 'place' ? 'Spent or given here' : 'Spent on or sent'}</dt>
            <dd className="num">{peso(outSum)}</dd>
            <dd className="tiny muted">{times(outs.length)} · about {peso(outSum / outs.length)} each</dd>
          </div>
        )}
        {inSum > 0 && (
          <div>
            <dt>Received</dt>
            <dd className="num good">{peso(inSum)}</dd>
            <dd className="tiny muted">{times(ins.length)}</dd>
          </div>
        )}
        {mine.length === 0 && <p className="small muted">No entries yet.</p>}
      </dl>

      {mine.length > 0 && (
        <section>
          <p className="label" style={{ margin: '4px 0 4px' }}>Recent</p>
          <ul className="list">
            {mine.slice(0, 12).map((t) => (
              <li key={t.id}>
                <button type="button" className="item" onClick={() => onOpenEntry(t.id)}>
                  <span className="grow">
                    <span className="item-title">{entryTitle(t, look)}</span>
                    <span className="item-sub" style={{ display: 'block' }}>{shortDay(t.occurred_on)}</span>
                  </span>
                  <TxAmount tx={t} />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </Sheet>
  )
}
