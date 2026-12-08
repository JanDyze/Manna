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
import { DeleteButton } from '../components/Ticket'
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
  const [editing, setEditing] = useState(false)
  const used = usesLine(galleryUses(store.current(), image.id))

  /** Same save as before. True when it worked or there was nothing to save. */
  async function rename(): Promise<boolean> {
    if (label.trim() === (image.label ?? '')) return true
    try {
      await renameGallery(store, image.id, label)
      toast('Label saved', 'nod')
      return true
    } catch (e) {
      toast((e as Error).message, 'worry')
      return false
    }
  }

  async function save() {
    if (await rename()) setEditing(false)
  }

  function cancel() {
    setLabel(image.label ?? '')
    setEditing(false)
  }

  // a picture in use keeps the warning dialog; an unused one is tap twice
  async function askRemove() {
    const ok = await ask({
      title: 'Delete this photo?',
      body: `It’s the picture of ${used}. They’ll go back to their icon or initials.`,
      yes: 'Delete',
      tone: 'danger',
    })
    if (ok) await remove()
  }

  async function remove() {
    // put the sheet away first so its own cleanup (scroll lock, focus) runs whatever happens next
    sheet.current?.close()
    try {
      await deleteGallery(store, image.id)
      toast('Deleted', 'nod')
    } catch (e) {
      toast((e as Error).message, 'worry')
    }
  }

  const actions = (
    <div className="entry-actions">
      {editing ? (
        <>
          <button type="button" className="btn soft" onClick={cancel}>Cancel</button>
          <button type="button" className="btn grow-btn" onClick={() => void save()}>Save</button>
        </>
      ) : (
        <>
          {used ? (
            <button type="button" className="btn danger" aria-label="Delete" onClick={() => void askRemove()}>
              <Glyph name="trash" size={18} />
            </button>
          ) : (
            <DeleteButton onDelete={remove} />
          )}
          <button type="button" className="btn grow-btn" onClick={() => setEditing(true)}>
            <Glyph name="pen" size={18} /> Edit label
          </button>
        </>
      )}
    </div>
  )

  return (
    <Sheet ref={sheet} label={`${image.label || 'Photo'} details`} focus="sheet" onClose={onClose} foot={actions}>
      <div className="gallery-view">{url ? <img src={url} alt={image.label || 'Photo'} /> : <Glyph name="image" size={40} />}</div>
      {editing ? (
        <div className="field">
          <label htmlFor="gallery-label">Label</label>
          <input
            id="gallery-label"
            autoFocus
            value={label}
            maxLength={80}
            placeholder="e.g. Aling Nena’s store"
            onChange={(e) => setLabel(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void save()}
          />
        </div>
      ) : (
        <div className="field">
          <p className="label">Label</p>
          <p style={{ margin: 0 }} className={image.label ? undefined : 'faint'}>{image.label || 'No label'}</p>
        </div>
      )}
      {!editing && used && (
        <div className="field">
          <p className="label">Used for</p>
          <p style={{ margin: 0 }}>{used}</p>
        </div>
      )}
    </Sheet>
  )
}
