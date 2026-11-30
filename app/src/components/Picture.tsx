import { parsePicture } from '../lib/picture'
import { brandByKey } from '../lib/brands'
import { usePhotoUrl } from '../lib/photos'
import { useStore } from '../lib/store'
import { initials } from './Bits'
import { Glyph } from './Glyph'

/**
 * Draws a picture value (`icon:...`, `brand:...`, `gallery:...`), or `auto` when there is none, or the name's
 * initials when neither draws. Round for people, a rounded square for everything else. Callers label what it sits on.
 */
export function Picture({ value, auto, name, size = 40, round = false, fallbackIcon }: { value?: string | null; auto?: string | null; name?: string; size?: number; round?: boolean; fallbackIcon?: string }) {
  const { data } = useStore()
  const pic = parsePicture(value) ?? parsePicture(auto)
  const brand = pic?.kind === 'brand' ? brandByKey(pic.key) : undefined
  const path = pic?.kind === 'gallery' ? data.gallery.find((g) => g.id === pic.id)?.path : null
  const url = usePhotoUrl(path)
  const cls = `pic${round ? ' round' : ''}`
  const box = { width: size, height: size }

  if (pic?.kind === 'icon') {
    return (
      <span className={`${cls} pic-icon`} style={box} aria-hidden="true">
        <Glyph name={pic.name} size={Math.round(size * 0.55)} />
      </span>
    )
  }
  if (brand) {
    const light = brand.bg.toLowerCase() === '#ffffff'
    return (
      <span className={`${cls} pic-brand${light ? ' bordered' : ''}`} style={{ ...box, background: brand.bg, color: brand.fg, fontSize: Math.round(size * (brand.label.length > 2 ? 0.28 : 0.38)) }} aria-hidden="true">
        {brand.logo ? <img src={brand.logo} alt="" /> : brand.label}
      </span>
    )
  }
  if (url) {
    return (
      <span className={`${cls} pic-img`} style={box} aria-hidden="true">
        <img src={url} alt="" />
      </span>
    )
  }
  return (
    <span className={`${cls} pic-initials`} style={{ ...box, fontSize: Math.round(size * 0.36) }} aria-hidden="true">
      {name?.trim() ? initials(name) : fallbackIcon ? <Glyph name={fallbackIcon} size={Math.round(size * 0.45)} /> : null}
    </span>
  )
}
