import { useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../lib/store'
import { goBack } from '../lib/back'
import { addToGallery, deleteGallery, galleryUses, renameGallery, usesLine } from '../lib/gallery'
import { usePhotoUrl, type Photo } from '../lib/photos'
import type { GalleryImage } from '../lib/types'
import { Glyph } from '../components/Glyph'
import { PickPhoto } from '../components/Photo'
import { Picture } from '../components/Picture'
import { Sheet, type SheetHandle } from '../components/Sheet'
import { useConfirm } from '../components/Confirm'
import { useToast } from '../components/Toast'

/** My gallery: the person's own images, kept once and reused as the picture of places, people, entries and items. */
export function GalleryPage() {
  const store = useStore()
  const { data } = store
  const nav = useNavigate()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const images = useMemo(() => [...data.gallery].sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? '')), [data.gallery])
  const shown = open ? data.gallery.find((g) => g.id === open) : undefined

  async function add(ps: Photo[]) {
    setBusy(true)
    let added = 0
    try {
      for (const p of ps) {
        await addToGallery(store, p)
        added++
      }
      toast(ps.length === 1 ? 'Added to your gallery' : `${ps.length} photos added`, 'happy')
    } catch (e) {
      toast(added ? `${added} of ${ps.length} added. ${(e as Error).message}` : (e as Error).message, 'worry')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page" style={{ paddingBottom: 'calc(28px + var(--safe-b))' }}>
      <div className="topbar">
        <button className="icon-btn" aria-label="Back" onClick={() => goBack(nav)}>
          <Glyph name="back" size={24} />
        </button>
        <p className="title-center">My gallery</p>
        <span style={{ width: 44 }} />
      </div>

      <p className="small muted" style={{ margin: 0 }}>
        Photos you keep here can be the picture of a place, a person, an entry or an item. Add one once and pick it anywhere.
      </p>

      <div className="gallery-grid">
        <PickPhoto className="gallery-add" label="Add photos to my gallery" multiple onPickMany={(ps) => void add(ps)} onError={(m) => toast(m, 'worry')} disabled={busy}>
          <Glyph name="plus" size={26} />
          <span className="small">{busy ? 'Adding…' : 'Add photo'}</span>
        </PickPhoto>
        {images.map((g) => (
          <button key={g.id} type="button" className="gallery-cell" aria-label={g.label || 'Photo'} onClick={() => setOpen(g.id)}>
            <Picture value={`gallery:${g.id}`} size={96} />
            <span className="gallery-label ellipsis">{g.label || 'No label'}</span>
          </button>
        ))}
      </div>
      {images.length === 0 && <p className="small muted" style={{ textAlign: 'center' }}>Nothing here yet. Photos you add to a place or person land here too.</p>}

      {shown && <ImageSheet key={shown.id} image={shown} onClose={() => setOpen(null)} />}
    </div>
  )
}

/** One image: see it bigger, give it a label, or delete it. */
function ImageSheet({ image, onClose }: { image: GalleryImage; onClose: () => void }) {
  const store = useStore()
  const toast = useToast()
  const ask = useConfirm()
  const sheet = useRef<SheetHandle>(null)
  const url = usePhotoUrl(image.path)
  const [label, setLabel] = useState(image.label ?? '')

  async function rename() {
    if (label.trim() === (image.label ?? '')) return
    try {
      await renameGallery(store, image.id, label)
      toast('Label saved', 'nod')
    } catch (e) {
      toast((e as Error).message, 'worry')
    }
  }

  async function remove() {
    const used = usesLine(galleryUses(store.current(), image.id))
    const ok = await ask({
      title: 'Delete this photo?',
      body: used ? `It’s the picture of ${used}. They’ll go back to their icon or initials.` : 'It isn’t used anywhere.',
      yes: 'Delete',
      tone: 'danger',
    })
    if (!ok) return
    // put the sheet away first so its own cleanup (scroll lock, focus) runs whatever happens next
    sheet.current?.close()
    try {
      await deleteGallery(store, image.id)
      toast('Deleted', 'nod')
    } catch (e) {
      toast((e as Error).message, 'worry')
    }
  }

  return (
    <Sheet ref={sheet} title={image.label || 'Photo'} onClose={onClose}>
      <div className="gallery-view">{url ? <img src={url} alt={image.label || 'Photo'} /> : <Glyph name="image" size={40} />}</div>
      <div className="field">
        <label htmlFor="gallery-label">Label</label>
        <input
          id="gallery-label"
          value={label}
          maxLength={80}
          placeholder="e.g. Aling Nena’s store"
          onChange={(e) => setLabel(e.target.value)}
          onBlur={rename}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </div>
      <button type="button" className="btn danger block" onClick={remove}>
        <Glyph name="trash" size={18} /> Delete
      </button>
    </Sheet>
  )
}
