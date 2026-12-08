import { useMemo, useState } from 'react'
import type { Category, Person, Place } from '../lib/types'
import { usePhotoUrl } from '../lib/photos'
import { findByName, itemsSum, cleanItems, keepOnRename, newItem, type ItemDraft, type PartyDraft, type PartyKind } from '../lib/parties'
import { peso } from '../lib/money'
import { autoPicture } from '../lib/picture'
import { Glyph } from './Glyph'
import { Picture } from './Picture'
import { PicturePicker } from './PicturePicker'

/**
 * A person's or place's picture: the one picked for them, a place's brand tile, an older photo (photo_path), or
 * their initials. Round for people, a rounded square for places. `src` shows a photo that isn't saved yet.
 */
export function PartyAvatar({ kind, name, picture, path, src, size = 40 }: { kind: PartyKind; name: string; picture?: string | null; path?: string | null; src?: string | null; size?: number }) {
  const legacy = usePhotoUrl(src || picture ? null : path)
  const url = src ?? legacy
  if (url)
    return (
      <span className={`pic pic-img${kind === 'person' ? ' round' : ''}`} style={{ width: size, height: size }} aria-hidden="true">
        <img src={url} alt="" />
      </span>
    )
  return <Picture value={picture} auto={kind === 'place' ? autoPicture('place', name) : null} name={name} size={size} round={kind === 'person'} fallbackIcon={kind === 'place' ? 'cart' : 'user'} />
}

/**
 * "Where?" or "Who?": type a name or tap one used before. A name that isn't on the list yet is added when the
 * entry is saved. The round picture beside the box chooses a picture: an icon, a logo, the gallery or a photo.
 */
export function PartyField({
  kind,
  id,
  label,
  placeholder,
  value,
  onChange,
  options,
}: {
  kind: PartyKind
  id: string
  label: string
  placeholder: string
  value: PartyDraft
  onChange: (d: PartyDraft) => void
  /** people or places, most used first */
  options: (Person | Place)[]
}) {
  const picked = value.id ? options.find((o) => o.id === value.id) : findByName(options, value.name)
  const q = value.name.trim().toLowerCase()
  const shown = useMemo(() => {
    const list = q ? options.filter((o) => o.name.toLowerCase().includes(q) && o.id !== picked?.id) : options
    return list.slice(0, 8)
  }, [options, q, picked?.id])
  const isNew = !!q && !picked
  const noun = kind === 'place' ? 'place' : 'person'
  const [choosing, setChoosing] = useState(false)
  const onType = (name: string) => onChange({ id: null, name, photo: value.photo, picture: keepOnRename(value.picture, options, picked?.id, name) })
  // a picture picked here wins; otherwise the one the chosen person or place already has
  const picture = value.picture !== undefined ? value.picture : (picked?.picture ?? null)
  // "No picture" chosen here: the older photo isn't shown either (saving clears it)
  const legacyPath = value.picture === undefined ? picked?.photo_path : null
  const hasPicture = !!(value.photo || picture || legacyPath)

  return (
    <div className="field party-field">
      <label htmlFor={id}>
        {label} <span className="faint">(optional)</span>
      </label>
      <div className="party-input">
        <button type="button" className="party-photo" aria-label={hasPicture ? `Change the picture of this ${noun}` : `Add a picture of this ${noun}`} onClick={() => setChoosing(true)}>
          <PartyAvatar kind={kind} name={value.name} picture={picture} src={value.photo?.url} path={legacyPath} size={44} />
          <span className="party-cam">
            <Glyph name="camera" size={12} stroke={2.4} />
          </span>
        </button>
        <input id={id} value={value.name} placeholder={placeholder} autoComplete="off" maxLength={kind === 'place' ? 80 : 60} onChange={(e) => onType(e.target.value)} />
        {value.name && (
          <button type="button" className="icon-btn" aria-label={`Clear the ${noun}`} onClick={() => onChange({ id: null, name: '', photo: null })}>
            <Glyph name="close" size={18} />
          </button>
        )}
      </div>
      {choosing && (
        <PicturePicker
          kind={kind}
          name={value.name}
          value={picture}
          onPick={(v) => onChange({ ...value, photo: null, picture: v })}
          onClose={() => setChoosing(false)}
        />
      )}
      {isNew && <p className="hint">New {noun}: “{value.name.trim()}” is added when you save.</p>}
      {shown.length > 0 && (
        <div className="chips scroll party-chips" role="group" aria-label={kind === 'place' ? 'Places used before' : 'People used before'}>
          {shown.map((o) => (
            <button key={o.id} type="button" className="chip party-chip" aria-pressed={picked?.id === o.id} onClick={() => onChange({ id: o.id, name: o.name, photo: null })}>
              <PartyAvatar kind={kind} name={o.name} picture={o.picture} path={o.photo_path} size={26} />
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
  const [choosing, setChoosing] = useState<string | null>(null)
  const chosen = choosing ? items.find((i) => i.key === choosing) : undefined

  return (
    <div className="items-editor">
      {items.length > 0 && (
        <ul className="items-list">
          {items.map((it, n) => (
            <li key={it.key} className="item-line">
              <div className="item-line-top">
                <button type="button" className="item-pic" aria-label={it.picture ? `Change the picture of item ${n + 1}` : `Choose a picture for item ${n + 1}`} onClick={() => setChoosing(it.key)}>
                  <Picture value={it.picture} auto={autoPicture('item', it.name)} name={it.name} size={36} fallbackIcon="tag" />
                </button>
                <input className="input" aria-label={`Item ${n + 1} name`} placeholder="Item, e.g. Rice" value={it.name} maxLength={80} onChange={(e) => set(it.key, { name: e.target.value })} />
                <span className="item-amt">
                  <span className="cur">₱</span>
                  <input className="input" aria-label={`Item ${n + 1} amount`} inputMode="decimal" placeholder="No price" value={it.amount} onChange={(e) => set(it.key, { amount: e.target.value.replace(/[^\d.,]/g, '') })} />
                </span>
              </div>
              <div className="item-line-bottom">
                <input className="input item-qty" aria-label={`Item ${n + 1} quantity`} inputMode="numeric" placeholder="×1" value={it.qty} onChange={(e) => set(it.key, { qty: e.target.value.replace(/[^\d]/g, '').slice(0, 3) })} />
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
      {chosen && (
        <PicturePicker kind="item" name={chosen.name} value={chosen.picture ?? null} onPick={(v) => set(chosen.key, { picture: v })} onClose={() => setChoosing(null)} />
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
