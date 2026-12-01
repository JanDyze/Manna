import { useMemo, useRef, useState } from 'react'
import { BRANDS, BRAND_GROUPS, brandByKey, brandFor } from '../lib/brands'
import { addToGallery } from '../lib/gallery'
import { autoPicture, parsePicture } from '../lib/picture'
import { brandMatches, iconLabel, iconMatches } from '../lib/pictureSearch'
import { useStore } from '../lib/store'
import { ICON_GROUPS } from './icons-more'
import { Glyph } from './Glyph'
import { PickPhoto } from './Photo'
import { Picture } from './Picture'
import { Sheet, type SheetHandle } from './Sheet'

type Kind = 'place' | 'person' | 'item' | 'entry'
type Tab = 'icons' | 'logos' | 'gallery' | 'photo'
const TABS: { id: Tab; label: string }[] = [
  { id: 'icons', label: 'Icons' },
  { id: 'logos', label: 'Logos' },
  { id: 'gallery', label: 'My gallery' },
  { id: 'photo', label: 'Photo' },
]

/** Choose a picture: one of Manna's icons, a brand tile, an image from the gallery, or a new photo. */
export function PicturePicker({ value, name, kind, onPick, onClose }: { value?: string | null; name?: string; kind: Kind; onPick: (v: string | null) => void; onClose: () => void }) {
  const store = useStore()
  const { data } = store
  const sheet = useRef<SheetHandle>(null)
  const [tab, setTab] = useState<Tab>(kind === 'person' ? 'gallery' : kind === 'place' ? 'logos' : 'icons')
  const [q, setQ] = useState('')
  const [error, setError] = useState<string | null>(null)
  const current = value ?? null

  function choose(v: string | null) {
    setError(null)
    onPick(v)
    sheet.current?.close()
  }

  const auto = kind === 'person' ? null : autoPicture(kind === 'place' ? 'place' : kind === 'item' ? 'item' : 'entry', name)
  const suggestedIcon = parsePicture(auto)?.kind === 'icon' ? auto : null
  const suggestedBrand = name?.trim() && kind !== 'person' ? brandFor(name) : undefined

  const icons = useMemo(() => ICON_GROUPS.map((g) => ({ title: g.title, icons: g.icons.filter((n) => iconMatches(n, q)) })).filter((g) => g.icons.length), [q])
  const brands = useMemo(() => BRAND_GROUPS.map((g) => ({ title: g, brands: BRANDS.filter((b) => b.group === g && brandMatches(b, q)) })).filter((g) => g.brands.length), [q])
  const gallery = useMemo(() => [...data.gallery].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')), [data.gallery])
  const searching = tab === 'icons' || tab === 'logos'

  const brandBtn = (key: string) => {
    const b = brandByKey(key)
    if (!b) return null
    const v = `brand:${b.key}`
    return (
      <button key={b.key} type="button" className="pic-pick" aria-pressed={current === v} aria-label={b.name} title={b.name} onClick={() => choose(v)}>
        <Picture value={v} size={40} />
        <span className="pic-pick-name">{b.name}</span>
      </button>
    )
  }
  const iconBtn = (n: string) => (
    <button key={n} type="button" className="icon-pick" aria-pressed={current === `icon:${n}`} aria-label={iconLabel(n)} title={iconLabel(n)} onClick={() => choose(`icon:${n}`)}>
      <Glyph name={n} size={24} />
    </button>
  )

  return (
    <Sheet ref={sheet} title="Choose a picture" onClose={onClose}>
      <div className="icon-groups pic-tabs" role="tablist" aria-label="Kinds of picture">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} className="icon-group" onClick={() => {
              setTab(t.id)
              setQ('')
              setError(null)
            }}>
            {t.label}
          </button>
        ))}
      </div>
      {searching && (
        <input className="input pic-search" type="search" aria-label={tab === 'icons' ? 'Search icons' : 'Search logos'} placeholder={tab === 'icons' ? 'Search icons' : 'Search logos'} value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {searching && !q && (tab === 'icons' ? suggestedIcon : suggestedBrand) && (
        <section className="pic-section">
          <h3 className="pic-h">Suggested</h3>
          <div className="icon-grid">{tab === 'icons' && suggestedIcon ? iconBtn(suggestedIcon.slice(5)) : suggestedBrand ? brandBtn(suggestedBrand.key) : null}</div>
        </section>
      )}
      {tab === 'icons' && (
        <>
          {icons.map((g) => (
            <section key={g.title} className="pic-section">
              <h3 className="pic-h">{g.title}</h3>
              <div className="icon-grid">{g.icons.map(iconBtn)}</div>
            </section>
          ))}
          {!icons.length && <p className="hint">No icons match “{q}”.</p>}
        </>
      )}
      {tab === 'logos' && (
        <>
          {brands.map((g) => (
            <section key={g.title} className="pic-section">
              <h3 className="pic-h">{g.title}</h3>
              <div className="icon-grid pic-brands">{g.brands.map((b) => brandBtn(b.key))}</div>
            </section>
          ))}
          {!brands.length && <p className="hint">No logos match “{q}”.</p>}
        </>
      )}
      {(tab === 'gallery' || tab === 'photo') && (
        <section className="pic-section">
          {error && (
            <p className="hint bad" role="alert">
              {error}
            </p>
          )}
          <div className="icon-grid pic-brands">
            <PickPhoto
              className="pic-pick pic-add"
              label="Add a photo to my gallery"
              onError={setError}
              onPick={(p) =>
                void addToGallery(store, p, name)
                  .then((g) => choose(`gallery:${g.id}`))
                  .catch((e: Error) => setError(e.message))
              }
            >
              <span className="pic round pic-initials" style={{ width: 40, height: 40 }} aria-hidden="true">
                <Glyph name="camera" size={20} />
              </span>
              <span className="pic-pick-name">{tab === 'photo' ? 'Take or choose a photo' : 'Add photo'}</span>
            </PickPhoto>
            {tab === 'gallery' &&
              gallery.map((g) => {
                const v = `gallery:${g.id}`
                return (
                  <button key={g.id} type="button" className="pic-pick" aria-pressed={current === v} aria-label={g.label || 'Photo'} title={g.label || 'Photo'} onClick={() => choose(v)}>
                    <Picture value={v} size={40} />
                    <span className="pic-pick-name">{g.label || 'Photo'}</span>
                  </button>
                )
              })}
          </div>
          {tab === 'gallery' && !gallery.length && <p className="hint">Nothing here yet. Add a photo and it stays here to reuse.</p>}
        </section>
      )}
      <button type="button" className="btn soft sm pic-none" aria-pressed={current == null} onClick={() => choose(null)}>
        No picture
      </button>
    </Sheet>
  )
}
