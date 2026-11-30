import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { Photo } from '../../lib/photos'
import { CaptureSheet } from './CaptureSheet'

type Capture = { open: (photos?: Photo[]) => void }
const Ctx = createContext<Capture | null>(null)

/** Lets any screen open KATY's capture sheet (the + button, Today's "Tell KATY"). */
export function CaptureProvider({ children }: { children: ReactNode }) {
  const [shown, setShown] = useState<{ photos: Photo[] } | null>(null)
  const open = useCallback((photos: Photo[] = []) => setShown({ photos }), [])
  const value = useMemo(() => ({ open }), [open])
  return (
    <Ctx.Provider value={value}>
      {children}
      {shown && <CaptureSheet initialPhotos={shown.photos} onClose={() => setShown(null)} />}
    </Ctx.Provider>
  )
}

export function useCapture(): Capture {
  const c = useContext(Ctx)
  if (!c) throw new Error('useCapture must be used inside CaptureProvider')
  return c
}
