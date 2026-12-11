// Patting KATY: seven taps on her within three seconds earns the secret pat_pat badge. The day it happened is kept
// on this device (localStorage), so the shelf has it even on an older database; useBadges saves it to settings.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { mock } from './mock'
import { today } from './dates'

export const PAT_KEY = 'manna.badges.pat'
export const PATS = 7
export const PAT_MS = 3000

// the sample data (?mock) keeps its pat in memory, so it never reaches the real app on this device
let memory: string | null = null
const listeners = new Set<() => void>()

/** The day KATY was patted on this device, or null. */
export function patDay(): string | null {
  if (mock) return memory
  try {
    return localStorage.getItem(PAT_KEY) ?? memory
  } catch {
    return memory
  }
}

/** Keeps the first day she was patted (later pats change nothing). */
export function recordPat(day: string) {
  if (patDay()) return
  memory = day
  if (!mock)
    try {
      localStorage.setItem(PAT_KEY, day)
    } catch {
      /* private mode: only for this visit */
    }
  for (const l of listeners) l()
}

/** Once pat_pat is saved in settings, this device needn't keep it any more. */
export function forgetPat() {
  if (!patDay()) return
  memory = null
  if (!mock)
    try {
      localStorage.removeItem(PAT_KEY)
    } catch {
      /* nothing kept */
    }
  for (const l of listeners) l()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}

/** The day KATY was patted on this device, kept current. */
export const usePatDay = (): string | null => useSyncExternalStore(subscribe, patDay)

/**
 * One more tap at `at` (ms): the taps still inside the last three seconds, and whether this one makes seven.
 * After seven the count starts again. Pure.
 */
export function patTap(taps: number[], at: number): { taps: number[]; done: boolean } {
  const recent = [...taps.filter((t) => at - t < PAT_MS), at]
  return recent.length >= PATS ? { taps: [], done: true } : { taps: recent, done: false }
}

/**
 * Counts taps on KATY. `tap()` says whether this tap was the seventh (and records the pat); `wiggle` is true for a
 * moment after it, for her happy wiggle.
 */
export function usePatPat(): { tap: () => boolean; wiggle: boolean } {
  const taps = useRef<number[]>([])
  const [wiggle, setWiggle] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const tap = useCallback(() => {
    const next = patTap(taps.current, Date.now())
    taps.current = next.taps
    if (!next.done) return false
    recordPat(today())
    window.clearTimeout(timer.current)
    setWiggle(true)
    timer.current = window.setTimeout(() => setWiggle(false), 900)
    return true
  }, [])
  return { tap, wiggle }
}
