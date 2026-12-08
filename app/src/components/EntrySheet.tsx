import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLookups, useStore } from '../lib/store'
import type { Tx } from '../lib/types'
import { debtLeft, monthTotals, peso } from '../lib/money'
import { fromISODate, monthLabel, monthOf, today } from '../lib/dates'
import { accountVerb, canCopy, copyOf, entryTitle, kindLabel, type Look } from '../lib/entry'
import { removePhoto } from '../lib/photos'
import { Glyph } from './Glyph'
import { Mascot, type MascotAction } from './Mascot'
import { Thumb } from './Photo'
import { AccountMark, TxAmount, txIcon, txTile } from './Bits'
import { useToast } from './Toast'
import { PartyAvatar } from './Party'
import { Picture } from './Picture'
import { autoPicture } from '../lib/picture'
import { entryPeople, itemLabel, itemsSum } from '../lib/parties'
import type { SheetHandle } from './Sheet'
import { DeleteButton, TicketSheet } from './Ticket'
import { deleteSplit, iouState, iousOf, splitTotal } from '../lib/split'

const longDate = (s: string) => fromISODate(s).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })

/**
 * One entry, read-only, as a little paper receipt in a bottom sheet. Editing is a deliberate tap on Edit.
 * Drag the top down, tap outside, or press Escape to put it away.
 */
export function EntrySheet({ id, onClose }: { id: string; onClose: () => void }) {
  const store = useStore()
  const { data } = store
  const look = useLookups()
  const nav = useNavigate()
  const toast = useToast()
  const t = data.transactions.find((x) => x.id === id)
  const [busy, setBusy] = useState(false)
  const sheet = useRef<SheetHandle>(null)

  /** slide away, then let the page forget it */
  const close = () => sheet.current?.close()

  if (!t) return null

  async function again() {
    if (!t) return
    setBusy(true)
    try {
      await store.insert('transactions', copyOf(t, today()))
      toast(`Added again for today · ${peso(t.amount)}`, 'happy')
      close()
    } catch (e) {
      toast((e as Error).message, 'worry')
      setBusy(false)
    }
  }

  async function del() {
    if (!t) return
    setBusy(true)
    try {
      if (iousOf(t.id, store.current().debts).length) await deleteSplit(store, t)
      else await store.remove('transactions', t.id)
      void removePhoto(t.receipt_path)
      toast('Deleted', 'nod')
      close()
    } catch (e) {
      toast((e as Error).message, 'worry')
      setBusy(false)
    }
  }

  const cat = t.category_id ? look.category.get(t.category_id) : undefined
  const acc = look.account.get(t.account_id)
  const to = t.to_account_id ? look.account.get(t.to_account_id) : undefined
  const debt = t.debt_id ? look.debt.get(t.debt_id) : undefined
  const person = debt ? look.person.get(debt.person_id) : undefined
  const place = t.place_id ? look.place.get(t.place_id) : undefined
  const people = entryPeople(t).map((id) => look.person.get(id)).filter((p): p is NonNullable<typeof p> => !!p)
  const items = t.items ?? []
  const itemized = itemsSum(items)
  const bill = t.recurring_id ? data.recurring.find((r) => r.id === t.recurring_id) : undefined
  const history = t.affects_balance === false
  const ious = iousOf(t.id, data.debts)
  const owedIous = ious.filter((d) => d.direction === 'owed_to_me')
  const iOweIou = ious.find((d) => d.direction === 'i_owe')
  const payer = iOweIou ? look.person.get(iOweIou.person_id) : undefined
  const note = insight(t, data, look)

  const actions = (
    <div className="entry-actions">
      <DeleteButton onDelete={del} busy={busy} />
      {canCopy(t) && ious.length === 0 && (
        <button type="button" className="btn soft" onClick={again} disabled={busy}>
          <Glyph name="repeat" size={18} /> Again today
        </button>
      )}
      <button type="button" className="btn grow-btn" onClick={() => nav(`/add/${t.id}`)} disabled={busy}>
        <Glyph name="pen" size={18} /> Edit
      </button>
    </div>
  )

  return (
    <TicketSheet
      sheetRef={sheet}
      label={`${entryTitle(t, look)} details`}
      ticketClass={`ticket-${t.kind}`}
      mark={
        t.picture ? (
          <Picture value={t.picture} auto={`icon:${txIcon(t, cat)}`} size={54} />
        ) : (
          <span className={`${txTile(t)} ticket-tile`}>
            <Glyph name={txIcon(t, cat)} size={26} />
          </span>
        )
      }
      pills={
        <>
          <span className={`pill ${t.kind === 'income' || t.kind === 'debt_in' ? 'good' : t.kind === 'giving' ? 'gold' : ''}`}>{kindLabel(t, look)}</span>
          {history && <span className="pill">History only</span>}
          {t.is_adjustment && <span className="pill">Balance fix</span>}
        </>
      }
      title={entryTitle(t, look)}
      amount={<TxAmount tx={owedIous.length ? { ...t, amount: splitTotal(t, data.debts) } : t} />}
      sub={longDate(t.occurred_on)}
      details={t.details || undefined}
      after={
        note && (
          <div className="ticket-katy">
            <Mascot action={note.mood} size={40} label="" />
            <p className="hand">{note.text}</p>
          </div>
        )
      }
      actions={actions}
      onClose={onClose}
    >
        {cat && (
          <div>
            <dt>Category</dt>
            <dd>
              <Glyph name={cat.icon} size={16} /> {cat.name}
            </dd>
          </div>
        )}
        {place && (
          <div>
            <dt>{t.kind === 'income' ? 'From' : 'Where'}</dt>
            <dd>
              <PartyAvatar kind="place" name={place.name} picture={place.picture} path={place.photo_path} size={22} /> {place.name}
            </dd>
          </div>
        )}
        {owedIous.length > 0 && (
          <div>
            <dt>Yours</dt>
            <dd className="num">{peso(t.amount)}</dd>
          </div>
        )}
        {owedIous.map((d) => {
          const who = look.person.get(d.person_id)
          return (
            <div key={d.id}>
              <dt>{who?.name ?? 'Someone'}</dt>
              <dd>
                <Link to={`/owed/${d.id}`} className="ticket-link" style={{ flexWrap: 'wrap' }}>
                  {who && <PartyAvatar kind="person" name={who.name} picture={who.picture} path={who.photo_path} size={22} />}
                  <span className="num">{peso(d.principal)}</span>
                  <span className="faint"> · {iouState(d, data.transactions)}</span>
                  <Glyph name="fwd" size={14} />
                </Link>
              </dd>
            </div>
          )
        })}
        {iOweIou && (
          <>
            <div>
              <dt>Paid by</dt>
              <dd>
                {payer && <PartyAvatar kind="person" name={payer.name} picture={payer.picture} path={payer.photo_path} size={22} />} {payer?.name ?? 'Someone'}
              </dd>
            </div>
            <div>
              <dt>You owe</dt>
              <dd>
                <Link to={`/owed/${iOweIou.id}`} className="ticket-link" style={{ flexWrap: 'wrap' }}>
                  <span className="num">{peso(iOweIou.principal)}</span>
                  <span className="faint"> · {iouState(iOweIou, data.transactions)}</span>
                  <Glyph name="fwd" size={14} />
                </Link>
              </dd>
            </div>
          </>
        )}
        {people.length > 0 && ious.length === 0 && (
          <div>
            <dt>{t.kind === 'income' ? 'Sent by' : t.kind === 'giving' ? 'Given to' : people.length > 1 ? 'With' : 'For'}</dt>
            <dd className="ticket-people">
              {people.map((p, i) => (
                <span key={p.id} className="ticket-person">
                  {i > 0 && ', '}
                  <PartyAvatar kind="person" name={p.name} picture={p.picture} path={p.photo_path} size={22} /> {p.name}
                </span>
              ))}
            </dd>
          </div>
        )}
        {acc && (
          <div>
            <dt>{accountVerb(t)}</dt>
            <dd>
              <AccountMark name={acc.name} kind={acc.kind} size={18} /> {acc.name}
            </dd>
          </div>
        )}
        {to && (
          <div>
            <dt>To</dt>
            <dd>
              <AccountMark name={to.name} kind={to.kind} size={18} /> {to.name}
            </dd>
          </div>
        )}
        {debt && (
          <div>
            <dt>Loan</dt>
            <dd>
              <Link to={`/owed/${debt.id}`} className="ticket-link">
                {debt.title}
                {person && <span className="faint"> · {person.name}</span>}
                <Glyph name="fwd" size={14} />
              </Link>
            </dd>
          </div>
        )}
        {bill && (
          <div>
            <dt>Bill</dt>
            <dd>
              <Link to="/plan/bills" className="ticket-link">
                <Glyph name="repeat" size={14} /> {bill.title}
                <Glyph name="fwd" size={14} />
              </Link>
            </dd>
          </div>
        )}
        {items.length > 0 && (
          <div className="ticket-items">
            <dt>Breakdown</dt>
            <dd>
              <ul>
                {items.map((i, n) => (
                  <li key={n}>
                    <Picture value={i.picture} auto={autoPicture('item', i.name)} name={i.name} size={22} fallbackIcon="tag" />
                    <span className="grow">
                      {itemLabel(i)}
                      {i.category_id && i.category_id !== t.category_id && <span className="faint"> · {look.category.get(i.category_id)?.name}</span>}
                    </span>
                    <span className="num">{i.amount != null ? peso(i.amount) : ''}</span>
                  </li>
                ))}
                {t.amount - itemized > 0.004 && (
                  <li className="faint">
                    <span className="ticket-item-gap" aria-hidden="true" />
                    <span className="grow">Not itemized</span>
                    <span className="num">{peso(t.amount - itemized)}</span>
                  </li>
                )}
              </ul>
            </dd>
          </div>
        )}
        {history && (
          <div>
            <dt>Balances</dt>
            <dd className="muted">Counted in totals, not in balances</dd>
          </div>
        )}
        {t.receipt_path && (
          <div className="ticket-receipt">
            <dt>Receipt</dt>
            <dd>
              <Thumb path={t.receipt_path} size={64} />
            </dd>
          </div>
        )}
    </TicketSheet>
  )
}

/** A line from KATY that puts the entry in context: the budget it came out of, the tithe on it, a loan's progress. */
function insight(t: Tx, data: ReturnType<typeof useStore>['data'], look: Look): { text: string; mood: MascotAction } | null {
  const month = monthOf(t.occurred_on)
  const mName = monthLabel(month, false)
  if (t.is_adjustment)
    return { text: `A balance fix from a month-end check: it brings the account to what you counted, and isn’t counted as ${t.kind === 'income' ? 'income' : 'spending'}.`, mood: 'nod' }
  if (t.kind === 'expense' && t.category_id) {
    const cat = look.category.get(t.category_id)
    const spent = monthTotals(data.transactions, month).byCategory.get(t.category_id) ?? 0
    const b = data.budgets.find((x) => x.category_id === t.category_id)
    if (b && cat) {
      const left = b.amount - spent
      return left >= 0
        ? { text: `${cat.name}: ${peso(left)} left of ${peso(b.amount)} for ${mName}.`, mood: left / b.amount < 0.15 ? 'alert' : 'nod' }
        : { text: `${cat.name} went ${peso(-left)} over its ${peso(b.amount)} for ${mName}.`, mood: 'worry' }
    }
    const n = data.transactions.filter((x) => x.kind === 'expense' && x.category_id === t.category_id && monthOf(x.occurred_on) === month).length
    if (cat && n > 1) return { text: `${n} ${cat.name} entries in ${mName}, ${peso(spent)} in all.`, mood: 'think' }
    return null
  }
  // a fixed tithe doesn't follow each income, so there's no share of this one to show
  if (t.kind === 'income' && data.settings.tithe_amount == null && data.settings.tithe_percent > 0)
    return { text: `The ${data.settings.tithe_percent}% tithe on this is ${peso((t.amount * data.settings.tithe_percent) / 100)}.`, mood: 'give' }
  if (t.kind === 'giving') return { text: `${peso(monthTotals(data.transactions, month).given)} given in ${mName}. God loves a cheerful giver.`, mood: 'happy' }
  if (t.debt_id) {
    const d = look.debt.get(t.debt_id)
    if (!d) return null
    const left = debtLeft(d, data.transactions)
    return left > 0 ? { text: `${peso(left)} still to go on this loan.`, mood: 'think' } : { text: 'This loan is all settled.', mood: 'cheer' }
  }
  return null
}
