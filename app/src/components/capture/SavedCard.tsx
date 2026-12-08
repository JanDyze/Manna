import { useLookups, useStore } from '../../lib/store'
import { peso } from '../../lib/money'
import { fmtDate } from '../../lib/dates'
import type { KatyEntry } from '../../lib/katy'
import { splitDraftOf } from '../../lib/record'
import { Glyph } from '../Glyph'

const KIND_WORD: Record<KatyEntry['kind'], string> = {
  expense: 'Spent', income: 'Received', giving: 'Given', transfer: 'Moved', lend: 'Lent', borrow: 'Borrowed', note: 'Note', bill_paid: 'Bill paid', bill_skip: 'Skipped',
  goal_new: 'New goal', goal_add: 'Set aside', bill_new: 'New bill', loan_paid: 'Paid back', budget: 'Monthly limit', let_go: 'Let go',
}
const EVERY: Record<string, string> = { weekly: 'Every week', monthly: 'Every month', yearly: 'Every year' }

const join = (n: string[]) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n.at(-1)}` : (n[0] ?? ''))

/** The words for an entry, shared by saved and draft cards. */
export function useEntryWords() {
  const look = useLookups()
  const { data } = useStore()
  return (e: KatyEntry) => {
    const cat = e.category_id ? look.category.get(e.category_id)?.name : undefined
    const acc = e.account_id ? look.account.get(e.account_id)?.name : undefined
    const to = e.to_account_id ? look.account.get(e.to_account_id)?.name : undefined
    const money = e.amount ? peso(e.amount) : '₱—'
    // goals, bills, loan payments and limits read their own way
    if (e.kind === 'goal_new') return { title: e.note || KIND_WORD.goal_new, line: ['Savings goal', e.target_on && `by ${fmtDate(e.target_on)}`].filter(Boolean).join(' · '), amount: money }
    if (e.kind === 'goal_add')
      return {
        title: data.goals.find((g) => g.id === e.goal_id)?.name ?? 'A goal',
        line: acc && to ? `Moved ${acc}${e.account_assumed ? ' (usual)' : ''} → ${to}` : 'Set aside for this goal',
        amount: e.amount ? `+${money}` : money,
      }
    if (e.kind === 'bill_new')
      return { title: e.note || KIND_WORD.bill_new, line: [cat, EVERY[e.frequency ?? 'monthly'], e.next_due && `next ${fmtDate(e.next_due)}`, acc].filter(Boolean).join(' · '), amount: money }
    if (e.kind === 'bill_skip') return { title: e.note || 'A bill', line: 'Skipped this time, nothing paid', amount: '' }
    if (e.kind === 'budget') return { title: cat ?? 'A category', line: 'Monthly limit', amount: money }
    if (e.kind === 'loan_paid') {
      const d = e.debt_id ? look.debt.get(e.debt_id) : undefined
      const who = (d && look.person.get(d.person_id)?.name) ?? e.person
      const toMe = d ? d.direction === 'owed_to_me' : true
      return {
        title: toMe ? `${who ?? 'They'} paid you back` : `Paid back ${who ?? ''}`.trim(),
        line: [d?.title, acc && `${acc}${e.account_assumed ? ' (usual)' : ''}`].filter(Boolean).join(' · '),
        amount: e.amount ? `${toMe ? '+' : '−'}${money}` : money,
      }
    }
    if (e.kind === 'let_go') {
      const d = e.debt_id ? look.debt.get(e.debt_id) : undefined
      const who = (d && look.person.get(d.person_id)?.name) ?? e.person ?? 'them'
      const mine = d?.direction === 'i_owe'
      return { title: mine ? `Let go · ${money} you owed ${who}` : `Let go · ${money} from ${who}`, line: d?.title ?? '', amount: '' }
    }
    const title = e.kind === 'note' ? (e.note ?? 'Note') : e.note || e.place || cat || KIND_WORD[e.kind]
    const everyone = [e.person, ...(e.with_people ?? [])].filter((x): x is string => !!x?.trim())
    const names = everyone.length > 1 ? `${everyone.slice(0, -1).join(', ')} and ${everyone.at(-1)}` : everyone[0]
    const who = names ? `${e.kind === 'income' ? 'from' : e.kind === 'giving' ? 'to' : e.kind === 'lend' ? 'to' : e.kind === 'borrow' ? 'from' : everyone.length > 1 ? 'with' : 'for'} ${names}` : undefined
    // shared with others: what's mine of it, or who paid and what I owe
    let shared: string | undefined
    if (e.kind === 'expense' && e.split) {
      const d = splitDraftOf(e)
      shared = d.paidBy === 'me' ? `Split with ${join(d.shares.map((x) => x.person))} · yours ${peso(d.myShare)}` : `${d.paidBy} paid · you owe ${peso(d.myShare)}`
    }
    const line = [
      e.kind === 'transfer' ? `${acc ?? '?'} → ${to ?? '?'}` : cat,
      e.kind !== 'transfer' && acc ? `${acc}${e.account_assumed ? ' (usual)' : ''}` : undefined,
      shared ? undefined : who,
      shared,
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
