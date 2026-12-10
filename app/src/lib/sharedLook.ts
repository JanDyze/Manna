// KATY's look as worn right now, for the places that sit outside the app's store (toasts, confirms).
// The store side keeps it current (components/Mascot.tsx, LookSync); Mascot falls back to it with no store mounted.
import type { KatyLook } from './katyLook'

let current: KatyLook = {}
const listeners = new Set<() => void>()

export const sharedLook = {
  get: (): KatyLook => current,
  /** Replace the look; nothing changes (same object, no calls) when it is the same look. */
  set(look: KatyLook) {
    if (JSON.stringify(look) === JSON.stringify(current)) return
    current = look
    for (const l of listeners) l()
  },
  subscribe(listener: () => void): () => void {
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}
