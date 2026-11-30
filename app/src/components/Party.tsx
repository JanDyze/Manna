import { useMemo } from 'react'
import type { Category, Person, Place } from '../lib/types'
import { usePhotoUrl } from '../lib/photos'
import { findByName, itemsSum, cleanItems, newItem, type ItemDraft, type PartyDraft, type PartyKind } from '../lib/parties'
import { peso } from '../lib/money'
import { initials } from './Bits'
import { Glyph } from './Glyph'
import { PickPhoto } from './Photo'

/** A person's or place's picture: their photo, or their initials on a soft tile (gold for places). */
export function PartyAvatar({ kind, name, path, src, size = 40 }: { kind: PartyKind; name: string; path?: string | null; src?: string | null; size?: number }) {
  const stored = usePhotoUrl(src ? null : path)
  const url = src ?? stored
  return (
    <span className={`party-av ${kind}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }} aria-hidden="true">
      {url ? <img src={url} alt="" /> : name.trim() ? initials(name) : <Glyph name={kind === 'place' ? 'cart' : 'user'} size={Math.round(size * 0.45)} />}
    </span>
  )
}

/**
 * "Where?" or "Who?": type a name or tap one used before. A name that isn't on the list yet is added when the
 * entry is saved. The round picture beside the box takes a photo of the place or person.
 */
export function PartyField({
  kind,
  id,
  label,
  placeholder,
  value,
  onChange,
  options,
  onError,
}: {
  kind: PartyKind
  id: string
  label: string
  placeholder: string
  value: PartyDraft
  onChange: (d: PartyDraft) => void
  /** people or places, most used first */
  options: (Person | Place)[]
  onError?: (msg: string) => void
}) {
  const picked = value.id ? options.find((o) => o.id === value.id) : findByName(options, value.name)
  const q = value.name.trim().toLowerCase()
  const shown = useMemo(() => {
    const list = q ? options.filter((o) => o.name.toLowerCase().includes(q) && o.id !== picked?.id) : options
    return list.slice(0, 8)
  }, [options, q, picked?.id])
  const isNew = !!q && !picked
  const noun = kind === 'place' ? 'place' : 'person'

  return (
    <div className="field party-field">
      <label htmlFor={id}>
        {label} <span className="faint">(optional)</span>
      </label>
      <div className="party-input">
        <PickPhoto className="party-photo" label={value.photo || picked?.photo_path ? `Change the photo of this ${noun}` : `Add a photo of this ${noun}`} onPick={(p) => onChange({ ...value, photo: p })} onError={onError}>
          <PartyAvatar kind={kind} name={value.name} src={value.photo?.url} path={picked?.photo_path} size={44} />
          <span className="party-cam">
            <Glyph name="camera" size={12} stroke={2.4} />
          </span>
        </PickPhoto>
        <input id={id} value={value.name} placeholder={placeholder} autoComplete="off" maxLength={kind === 'place' ? 80 : 60} onChange={(e) => onChange({ id: null, name: e.target.value, photo: value.photo })} />
        {value.name && (
          <button type="button" className="icon-btn" aria-label={`Clear the ${noun}`} onClick={() => onChange({ id: null, name: '', photo: null })}>
            <Glyph name="close" size={18} />
          </button>
        )}
      </div>
      {isNew && <p className="hint">New {noun}: “{value.name.trim()}” is added when you save.</p>}
      {shown.length > 0 && (
        <div className="chips scroll party-chips" role="group" aria-label={kind === 'place' ? 'Places used before' : 'People used before'}>
          {shown.map((o) => (
            <button key={o.id} type="button" className="chip party-chip" aria-pressed={picked?.id === o.id} onClick={() => onChange({ id: o.id, name: o.name, photo: null })}>
              <PartyAvatar kind={kind} name={o.name} path={o.photo_path} size={26} />
              {o.name}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Break a total into items, each with its own category. The items can add up to less than the total (the rest
 * stays under the entry's category) but not more.
 */
export function ItemsEditor({
  items,
  onChange,
  categories,
  fallbackCategory,
  total,
  onUseSum,
}: {
  items: ItemDraft[]
  onChange: (items: ItemDraft[]) => void
  categories: Category[]
  /** the entry's own category: new items start in it */
  fallbackCategory: string | null
  total: number
  /** make the entry's amount the items' sum */
  onUseSum: (sum: number) => void
}) {
  const sum = itemsSum(cleanItems(items))
  const rest = Math.round((total - sum) * 100) / 100
  const set = (key: string, p: Partial<ItemDraft>) => onChange(items.map((i) => (i.key === key ? { ...i, ...p } : i)))
  const catName = fallbackCategory ? categories.find((c) => c.id === fallbackCategory)?.name : undefined

  return (
    <div className="items-editor">
      {items.length > 0 && (
        <ul className="items-list">
          {items.map((it, n) => (
            <li key={it.key} className="item-line">
              <div className="item-line-top">
                <input className="input" aria-label={`Item ${n + 1} name`} placeholder="Item, e.g. Rice" value={it.name} maxLength={80} onChange={(e) => set(it.key, { name: e.target.value })} />
                <span className="item-amt">
                  <span className="cur">₱</span>
                  <input className="input" aria-label={`Item ${n + 1} amount`} inputMode="decimal" placeholder="0" value={it.amount} onChange={(e) => set(it.key, { amount: e.target.value.replace(/[^\d.,]/g, '') })} />
                </span>
              </div>
              <div className="item-line-bottom">
                <select className="input" aria-label={`Item ${n + 1} category`} value={it.category_id ?? ''} onChange={(e) => set(it.key, { category_id: e.target.value || null })}>
                  <option value="">Same as the entry{catName ? ` (${catName})` : ''}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <button type="button" className="icon-btn" aria-label={`Remove item ${n + 1}`} onClick={() => onChange(items.filter((i) => i.key !== it.key))}>
                  <Glyph name="trash" size={18} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <button type="button" className="btn soft sm items-add" onClick={() => onChange([...items, newItem(null)])}>
        <Glyph name="plus" size={16} /> Add an item
      </button>
      {sum > 0 && (
        <p className={`small ${rest < 0 ? 'bad' : 'muted'}`} role="status">
          Items: <strong className="num">{peso(sum)}</strong> of {peso(total)}
          {rest > 0 && <> · {peso(rest)} not itemized{catName ? `, counted as ${catName}` : ''}</>}
          {rest < 0 && <> · {peso(-rest)} more than the total</>}
          {rest !== 0 && (
            <>
              {' '}
              <button type="button" className="link" onClick={() => onUseSum(sum)}>
                Make the total {peso(sum)}
              </button>
            </>
          )}
        </p>
      )}
    </div>
  )
}
