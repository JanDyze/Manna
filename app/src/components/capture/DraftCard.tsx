import type { KatyEntry } from '../../lib/katy'
import { useEntryWords } from './SavedCard'

const MISSING_WORD: Record<NonNullable<KatyEntry['missing']>, string> = {
  amount: 'How much?',
  what: 'What for?',
  account: 'Which account?',
  to_account: 'To which account?',
  grouping: 'Which photos go together?',
  duplicate: 'Already saved?',
  date: 'When?',
}

/** An entry KATY couldn't save yet: what's missing, her question, and chips to answer. */
export function DraftCard({ entry, offline, busy, error, onChoose, onSave, onSkip }: { entry: KatyEntry; offline: boolean; busy: boolean; error?: string; onChoose: (value: string, label: string) => void; onSave: () => void; onSkip: () => void }) {
  const words = useEntryWords()(entry)
  const askOnly = !!entry.missing
  return (
    <article className="kcard draft" aria-label={`Needs a check: ${words.title}`}>
      <div className="kcard-top">
        <span className="kcard-ic" aria-hidden="true">?</span>
        <div className="grow">
          <p className={`kcard-title${entry.missing === 'what' ? ' is-missing' : ''}`}>{words.title}</p>
          {words.line && <p className={`kcard-sub${entry.missing === 'account' || entry.missing === 'to_account' ? ' is-missing' : ''}`}>{words.line}</p>}
        </div>
        <span className={`kcard-amt num${entry.missing === 'amount' ? ' is-missing' : ''}`}>{words.amount}</span>
      </div>
      {entry.missing && <p className="kcard-missing">{MISSING_WORD[entry.missing]}</p>}
      {entry.question && <p className="kcard-q">{entry.question}</p>}
      {error && (
        <p className="kcard-err" role="alert">
          Couldn’t save: {error}
        </p>
      )}
      {!!entry.choices?.length && (
        <div className="chips kcard-choices">
          {entry.choices.map((c) => (
            <button key={c.value} type="button" className="chip" disabled={busy} onClick={() => onChoose(c.value, c.label)}>
              {c.label}
            </button>
          ))}
        </div>
      )}
      {(!askOnly || error) && (
        <div className="kcard-actions">
          <button type="button" className="chip" onClick={onSkip} disabled={busy}>
            Skip
          </button>
          <button type="button" className="chip on" onClick={onSave} disabled={busy || entry.status !== 'ready'}>
            {error ? 'Try again' : offline ? 'Save' : 'Save it'}
          </button>
        </div>
      )}
    </article>
  )
}
