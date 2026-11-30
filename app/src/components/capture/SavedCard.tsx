import { useLookups } from '../../lib/store'
import { peso } from '../../lib/money'
import type { KatyEntry } from '../../lib/katy'
import { Glyph } from '../Glyph'

const KIND_WORD: Record<KatyEntry['kind'], string> = { expense: 'Spent', income: 'Received', giving: 'Given', transfer: 'Moved', lend: 'Lent', borrow: 'Borrowed', note: 'Note', bill_paid: 'Bill paid' }

/** The words for an entry, shared by saved and draft cards. */
export function useEntryWords() {
  const look = useLookups()
  return (e: KatyEntry) => {
    const cat = e.category_id ? look.category.get(e.category_id)?.name : undefined
    const acc = e.account_id ? look.account.get(e.account_id)?.name : undefined
    const to = e.to_account_id ? look.account.get(e.to_account_id)?.name : undefined
    const title = e.kind === 'note' ? (e.note ?? 'Note') : e.note || e.place || cat || KIND_WORD[e.kind]
    const who = e.person ? `${e.kind === 'income' ? 'from' : e.kind === 'giving' ? 'to' : e.kind === 'lend' ? 'to' : e.kind === 'borrow' ? 'from' : 'for'} ${e.person}` : undefined
    const line = [
      e.kind === 'transfer' ? `${acc ?? '?'} → ${to ?? '?'}` : cat,
      e.kind !== 'transfer' && acc ? `${acc}${e.account_assumed ? ' (usual)' : ''}` : undefined,
      who,
      e.place && e.place !== title ? e.place : undefined,
      e.items?.length ? `${e.items.length} item${e.items.length === 1 ? '' : 's'}` : undefined,
    ]
      .filter(Boolean)
      .join(' · ')
    const sign = e.kind === 'income' || e.kind === 'borrow' ? '+' : e.kind === 'note' || e.kind === 'transfer' ? '' : '−'
    const amount = e.amount ? `${sign}${peso(e.amount)}` : e.kind === 'note' ? '' : '₱—'
    return { title, line, amount }
  }
}

export function SavedCard({ entry, undone, busy, onUndo, onChange }: { entry: KatyEntry; undone: boolean; busy: boolean; onUndo: () => void; onChange?: () => void }) {
  const words = useEntryWords()(entry)
  return (
    <article className={`kcard saved${undone ? ' is-undone' : ''}`} aria-label={`${undone ? 'Undone' : 'Saved'}: ${words.title} ${words.amount}`}>
      <div className="kcard-top">
        <span className="kcard-ic" aria-hidden="true">
          <Glyph name={undone ? 'close' : 'check'} size={16} />
        </span>
        <div className="grow">
          <p className="kcard-title">{words.title}</p>
          {words.line && <p className="kcard-sub">{words.line}</p>}
        </div>
        <span className="kcard-amt num">{words.amount}</span>
      </div>
      {undone ? (
        <p className="kcard-note">Undone</p>
      ) : (
        <div className="kcard-actions">
          <button type="button" className="chip" onClick={onUndo} disabled={busy}>
            Undo
          </button>
          {onChange && (
            <button type="button" className="chip" onClick={onChange} disabled={busy}>
              Change
            </button>
          )}
        </div>
      )}
    </article>
  )
}
