import type { ReactNode } from 'react'
import type { Look } from '../lib/entry'
import type { Tx } from '../lib/types'
import { AccountMark, txIcon } from './Bits'
import { Glyph } from './Glyph'
import { PartyAvatar } from './Party'

/**
 * What an entry looks like in a list, when there's something better than its icon: the store's picture (its logo, a
 * photo, or its initials) or, with no store, the person's; both banks' logos for a transfer; the account's logo for
 * money received. A small badge in the corner keeps what it was (coffee, food, salary…). null: use the entry's icon.
 */
export function entryMark(t: Tx, look: Look): ReactNode | null {
  if (t.picture || t.debt_id) return null
  const icon = txIcon(t, t.category_id ? look.category.get(t.category_id) : undefined)
  const tone = t.kind === 'income' ? ' good' : t.kind === 'giving' ? ' gold' : ''
  const badge = (
    <span className={`mark-badge${tone}`} aria-hidden="true">
      <Glyph name={icon} size={11} stroke={2.2} />
    </span>
  )

  // a transfer: the bank it went to, full size (the line under it says where from), with the transfer badge
  if (t.kind === 'transfer') {
    const to = t.to_account_id ? look.account.get(t.to_account_id) : undefined
    if (!to) return null
    return (
      <span className="mark" aria-hidden="true">
        <AccountMark name={to.name} kind={to.kind} tile />
        {badge}
      </span>
    )
  }

  const place = t.place_id ? look.place.get(t.place_id) : undefined
  if (place)
    return (
      <span className="mark" aria-hidden="true">
        <PartyAvatar kind="place" name={place.name} picture={place.picture} path={place.photo_path} size={42} />
        {badge}
      </span>
    )
  const person = t.person_id ? look.person.get(t.person_id) : undefined
  if (person)
    return (
      <span className="mark" aria-hidden="true">
        <PartyAvatar kind="person" name={person.name} picture={person.picture} path={person.photo_path} size={42} />
        {badge}
      </span>
    )
  if (t.kind === 'income' && !t.is_adjustment) {
    const acc = look.account.get(t.account_id)
    if (!acc) return null
    return (
      <span className="mark" aria-hidden="true">
        <AccountMark name={acc.name} kind={acc.kind} tile />
        {badge}
      </span>
    )
  }
  return null
}
