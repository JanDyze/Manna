import { useEffect, useId, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'
import raw from '../assets/manna-mascot.svg?raw'
import { useMaybeStore } from '../lib/store'
import { campCount } from '../lib/challenges'
import { dressSvg, effectiveLook, type KatyLook } from '../lib/katyLook'
import { sharedLook } from '../lib/sharedLook'

export type MascotAction = 'idle' | 'wave' | 'happy' | 'cheer' | 'give' | 'alert' | 'think' | 'worry' | 'nod' | 'sleep'

/**
 * Gestures play once and then the mascot settles back into idle; how long one take lasts, in ms.
 * States (idle, think, worry, sleep) are calm enough to keep going.
 */
const GESTURE_MS: Partial<Record<MascotAction, number>> = {
  wave: 2400,
  happy: 1800,
  cheer: 2200,
  give: 2200,
  alert: 2400,
  nod: 1600,
}

type Props = {
  action?: MascotAction
  size?: number
  label?: string
  className?: string
  /** replay a gesture now and then, roughly every this many ms (with some randomness); off by default */
  repeatEvery?: number
  /** what she wears; without it, the look saved in settings (the shared look where no store is mounted) */
  look?: KatyLook
}

/**
 * The saved look, as far as the wins allow. With no store mounted (toasts and confirms sit above it, and the sign-in
 * page has none), the look the store last shared, which is her own look when nobody is signed in.
 */
export function useSavedLook(): KatyLook {
  const store = useMaybeStore()
  const shared = useSyncExternalStore(sharedLook.subscribe, sharedLook.get)
  const saved = store?.data.settings.katy_look
  const challenges = store?.data.challenges
  return useMemo(() => (challenges ? effectiveLook(saved, campCount(challenges)) : shared), [saved, challenges, shared])
}

/** Inside the store: keeps the shared look current, and back to her own when the store goes (signing out). */
export function LookSync() {
  const look = useSavedLook()
  const worn = JSON.stringify(look)
  // before paint, so a toast right after a save already wears the new look
  useLayoutEffect(() => {
    sharedLook.set(JSON.parse(worn) as KatyLook)
  }, [worn])
  useEffect(() => () => sharedLook.set({}), [])
  return null
}

/**
 * The mascot, inlined so `action` can switch what it does (the SVG's own CSS does the animating).
 * Each instance gets its own clip-path ids so several can share a page. She wears the saved look unless given one.
 */
export function Mascot({ action = 'idle', size = 120, label = 'KATY', className, repeatEvery, look }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const ref = useRef<HTMLSpanElement>(null)
  const saved = useSavedLook()
  const worn = JSON.stringify(look ?? saved)
  const html = useMemo(
    () =>
      dressSvg(raw, JSON.parse(worn) as KatyLook)
        .replace(/<!--[\s\S]*?-->/g, '')
        .replace(/id="mm-/g, `id="m${uid}-`)
        .replace(/url\(#mm-/g, `url(#m${uid}-`)
        .replace(/width="230" height="230"/, `width="${size}" height="${size}"`)
        .replace(/aria-label="Manna mascot"/, `aria-label="${label}"`),
    [uid, size, label, worn],
  )

  useEffect(() => {
    const svg = ref.current?.querySelector('svg')
    if (!svg) return
    const take = GESTURE_MS[action]
    if (!take) {
      svg.setAttribute('data-action', action)
      return
    }
    let timer = 0
    const play = () => {
      svg.setAttribute('data-action', action)
      timer = window.setTimeout(() => {
        svg.setAttribute('data-action', 'idle')
        if (repeatEvery) timer = window.setTimeout(play, repeatEvery * (0.75 + Math.random() * 0.5))
      }, take)
    }
    play()
    return () => window.clearTimeout(timer)
  }, [action, html, repeatEvery])

  return <span ref={ref} className={`mascot ${className ?? ''}`} style={{ width: size, height: size }} dangerouslySetInnerHTML={{ __html: html }} />
}
