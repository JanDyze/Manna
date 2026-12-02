import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Photo } from '../../lib/photos'
import type { KatyChat } from '../../lib/types'
import { CaptureSheet } from './CaptureSheet'

type Capture = {
  /** open KATY's sheet; with `resume`, carry on that past chat instead of starting a new one */
  open: (photos?: Photo[], resume?: KatyChat) => void
}
const Ctx = createContext<Capture | null>(null)

/** Lets any screen open KATY's capture sheet (the + button, Today's "Tell KATY", a past chat). */
export function CaptureProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<{ photos: Photo[]; resume?: KatyChat; key: number } | null>(null)
  const n = useRef(0)
  // a new key each time, so carrying on another chat starts the sheet afresh (and the one open saves itself first)
  const open = useCallback((photos: Photo[] = [], resume?: KatyChat) => setShown({ photos, resume, key: ++n.current }), [])
  const value = useMemo(() => ({ open }), [open])
  return (
    <Ctx.Provider value={value}>
      {children}
      {shown && <CaptureSheet key={shown.key} initialPhotos={shown.photos} resume={shown.resume} onClose={() => setShown(null)} />}
    </Ctx.Provider>
  )
}

export function useCapture(): Capture {
  const c = useContext(Ctx)
  if (!c) throw new Error('useCapture must be used inside CaptureProvider')
  return c
}
