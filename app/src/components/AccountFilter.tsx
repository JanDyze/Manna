import { useRef, useState } from 'react'
import { useStore } from '../lib/store'
import type { Account, Tx } from '../lib/types'
import { AccountMark, ACCOUNT_KIND_LABEL, Tile } from './Bits'
import { Glyph } from './Glyph'
import { Sheet, type SheetHandle } from './Sheet'

/** Whether an entry touches the account: money leaving or arriving there (a transfer counts on both sides). */
export const inAccount = (id: string | null) => (t: Tx) => !id || t.account_id === id || t.to_account_id === id

/** The account a link names, if it's still one of theirs. */
export function accountFrom(accounts: Account[], id: string | null): Account | undefined {
  return id ? accounts.find((a) => a.id === id) : undefined
}

/**
 * A chip that narrows Activity (entries and insights) to one account, with a sheet to pick it. Hidden accounts are
 * offered too, after the others, since their history is still there.
 */
export function AccountFilter({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const { data } = useStore()
  const [open, setOpen] = useState(false)
  const sheet = useRef<SheetHandle>(null)
  const current = accountFrom(data.accounts, value)
  const list = [...data.accounts].sort((a, b) => Number(a.archived) - Number(b.archived) || a.sort - b.sort)
  const count = (id: string) => data.transactions.filter(inAccount(id)).length

  function pick(id: string | null) {
    onChange(id)
    sheet.current?.close()
  }

  return (
    <>
      <button type="button" className="chip acct-chip" aria-pressed={!!current} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {current ? <AccountMark name={current.name} kind={current.kind} size={16} /> : <Glyph name="wallet" size={16} />}
        <span className="acct-chip-name">{current ? current.name : 'All accounts'}</span>
        <Glyph name="down-chevron" size={14} />
      </button>
      {open && (
        <Sheet ref={sheet} title="Show one account" focus="sheet" onClose={() => setOpen(false)}>
          <ul className="card flush list" role="listbox" aria-label="Account">
            <li>
              <button type="button" className="item" role="option" aria-selected={!current} onClick={() => pick(null)}>
                <Tile icon="wallet" />
                <span className="grow item-title">All accounts</span>
                {!current && <Glyph name="check" size={18} stroke={2.4} className="gold" />}
              </button>
            </li>
            {list.map((a) => (
              <li key={a.id}>
                <button type="button" className="item" role="option" aria-selected={current?.id === a.id} onClick={() => pick(a.id)} style={a.archived ? { opacity: 0.6 } : undefined}>
                  <AccountMark name={a.name} kind={a.kind} tile />
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="item-title ellipsis" style={{ display: 'block' }}>{a.name}</span>
                    <span className="item-sub" style={{ display: 'block' }}>
                      {a.archived ? 'Hidden · ' : `${ACCOUNT_KIND_LABEL[a.kind]} · `}
                      {count(a.id)} {count(a.id) === 1 ? 'entry' : 'entries'}
                    </span>
                  </span>
                  {current?.id === a.id && <Glyph name="check" size={18} stroke={2.4} className="gold" />}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
    </>
  )
}
