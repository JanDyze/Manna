import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { Mascot, type MascotAction } from './Mascot'

/** A button on the toast, like "See it" on a new badge. */
export type ToastAct = { label: string; onClick: () => void }
type Toast = { text: string; action: MascotAction; act?: ToastAct }
type Show = (text: string, action?: MascotAction, act?: ToastAct) => void
const ToastContext = createContext<Show>(() => {})

/** A short note at the bottom with the mascot reacting: "Saved", "Paid", "Goal reached!"; with a button, it stays longer. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<number>(0)
  const show = useCallback<Show>((text, action = 'happy', act) => {
    window.clearTimeout(timer.current)
    setToast({ text, action, act })
    timer.current = window.setTimeout(() => setToast(null), act ? 5200 : 2600)
  }, [])
  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className={`toast${toast.act ? ' has-act' : ''}`} role="status">
          <Mascot action={toast.action} size={44} label="" />
          <span>{toast.text}</span>
          {toast.act && (
            <button
              type="button"
              className="toast-act"
              onClick={() => {
                window.clearTimeout(timer.current)
                setToast(null)
                toast.act!.onClick()
              }}
            >
              {toast.act.label}
            </button>
          )}
        </div>
      )}
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
