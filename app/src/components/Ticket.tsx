import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import type { Tx } from '../lib/types'
import { useLookups } from '../lib/store'
import { entrySub, entryTitle, type Look } from '../lib/entry'
import { entryMark } from './EntryMark'
import { Picture } from './Picture'
import { Glyph } from './Glyph'
import { Sheet, type SheetHandle } from './Sheet'
import { TxAmount, txIcon, txTile } from './Bits'

/**
 * A read-only view as a little paper receipt in a bottom sheet: a mark, pills, a title, an amount, a line under it,
 * then the rows. The actions are pinned at the foot. Drag the top down, tap outside, or press Escape to put it away.
 */
export function TicketSheet({
  label,
  ticketClass,
  mark,
  pills,
  title,
  amount,
  sub,
  details,
  children,
  after,
  actions,
  onClose,
  sheetRef,
}: {
  /** the sheet's accessible name, e.g. "Meralco details" */
  label: string
  ticketClass?: string
  mark: ReactNode
  pills?: ReactNode
  title: ReactNode
  amount?: ReactNode
  sub?: ReactNode
  details?: ReactNode
  children?: ReactNode
  after?: ReactNode
  actions: ReactNode
  onClose: () => void
  /** pass one in to close the sheet from an action, so it slides away */
  sheetRef?: RefObject<SheetHandle | null>
}) {
  const own = useRef<SheetHandle>(null)
  const sheet = sheetRef ?? own
  return (
    <Sheet ref={sheet} label={label} className="entry-sheet" focus="sheet" onClose={onClose} foot={actions}>
      <div className="ticket-wrap">
        <article className={`ticket${ticketClass ? ` ${ticketClass}` : ''}`}>
          <div className="ticket-top">
            {mark}
            <span className="ticket-pills">{pills}</span>
            <button type="button" className="icon-btn ticket-x" aria-label="Close" onClick={() => sheet.current?.close()}>
              <Glyph name="close" size={20} />
            </button>
          </div>

          <h2 className="ticket-title">{title}</h2>
          {amount != null && <p className="ticket-amt num">{amount}</p>}
          {sub != null && <p className="ticket-date">{sub}</p>}
          {details != null && details !== false && <p className="ticket-details selectable">{details}</p>}

          <div className="ticket-tear" aria-hidden="true" />

          <dl className="ticket-rows">{children}</dl>

          {after}
        </article>
      </div>
    </Sheet>
  )
}

/** Calls onClose once the thing a view shows is gone (deleted elsewhere), so the sheet doesn't hang on nothing. */
export function useGone(gone: boolean, onClose: () => void) {
  useEffect(() => {
    if (gone) onClose()
  }, [gone, onClose])
}

/** Closes the page's state as soon as it renders: for an edit form whose item has been deleted. */
export function GoneClose({ onClose }: { onClose: () => void }) {
  useGone(true, onClose)
  return null
}

/** Tap twice to delete: the first tap arms it ("Tap again") for 3.2 s. */
export function DeleteButton({ onDelete, busy, label = 'Delete' }: { onDelete: () => void | Promise<void>; busy?: boolean; label?: string }) {
  const [confirm, setConfirm] = useState(false)

  // "tap again to delete" quietly takes itself back
  useEffect(() => {
    if (!confirm) return
    const tm = window.setTimeout(() => setConfirm(false), 3200)
    return () => window.clearTimeout(tm)
  }, [confirm])

  return (
    <button
      type="button"
      className={`btn danger${confirm ? ' is-armed' : ''}`}
      onClick={() => (confirm ? void onDelete() : setConfirm(true))}
      disabled={busy}
      aria-label={confirm ? 'Tap again to delete' : label}
    >
      <Glyph name="trash" size={18} />
      {confirm && <span>Tap again</span>}
    </button>
  )
}

/** The same mark an entry has in Activity: the store, person or bank picture, else its own picture or icon. */
function EntryTile({ t, look }: { t: Tx; look: Look }) {
  const icon = txIcon(t, t.category_id ? look.category.get(t.category_id) : undefined)
  const mark = entryMark(t, look)
  return (
    <span className={`${txTile(t)} flip-tile`}>
      <span className={`flip-face${mark ? ' has-mark' : ''}`}>
        {mark ?? (t.picture ? <Picture value={t.picture} auto={`icon:${icon}`} size={42} /> : <Glyph name={icon} size={20} />)}
      </span>
    </span>
  )
}

/** A short list of entries, newest first; tapping one calls onOpen(id). Empty → the `empty` text. */
export function EntryList({ txs, onOpen, empty = 'Nothing here yet.', title }: { txs: Tx[]; onOpen: (id: string) => void; empty?: string; title?: string }) {
  const look = useLookups()
  return (
    <section className="ticket-list">
      {title && <p className="label" style={{ margin: '4px 0 4px' }}>{title}</p>}
      {txs.length === 0 ? (
        <p className="small muted">{empty}</p>
      ) : (
        <ul className="list">
          {txs.map((t) => (
            <li key={t.id}>
              <button type="button" className="item" onClick={() => onOpen(t.id)}>
                <EntryTile t={t} look={look} />
                <span className="grow">
                  <span className="item-title ellipsis">{entryTitle(t, look)}</span>
                  <span className="item-sub ellipsis">{entrySub(t, look)}</span>
                </span>
                <span className="row-end">
                  <TxAmount tx={t} />
                  {t.affects_balance === false && <span className="row-tag">history</span>}
                  {t.is_adjustment && <span className="row-tag">balance fix</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
