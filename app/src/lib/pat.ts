// Patting KATY (in the camp): seven taps on her within three seconds earns the secret pat_pat badge. The day it
// happened is kept on this device (localStorage), per person, so the shelf has it even on an older database and a
// second account on the same device doesn't get it; useBadges saves it to settings.
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { mock } from './mock'
import { today } from './dates'

export const PAT_KEY = 'manna.badges.pat'
export const PATS = 7
export const PAT_MS = 3000

/** Where one person's pat is kept on this device. */
export const patKey = (user: string) => `${PAT_KEY}.${user}`

// the sample data (?mock) keeps its pat in memory, so it never reaches the real app on this device; so does a
// browser that won't keep anything (private mode), for this visit
const memory = new Map<string, string>()
const listeners = new Set<() => void>()

/** The day this person patted KATY on this device, or null (always null before anyone is known). */
export function patDay(user: string): string | null {
  if (!user) return null
  if (mock) return memory.get(user) ?? null
  try {
    return localStorage.getItem(patKey(user)) ?? memory.get(user) ?? null
  } catch {
    return memory.get(user) ?? null
  }
}

/** Keeps the first day they patted her (later pats change nothing). */
export function recordPat(user: string, day: string) {
  if (!user || patDay(user)) return
  memory.set(user, day)
  if (!mock)
    try {
      localStorage.setItem(patKey(user), day)
    } catch {
      /* private mode: only for this visit */
    }
  for (const l of listeners) l()
}

/** Once pat_pat is saved in their settings, this device needn't keep it any more. */
export function forgetPat(user: string) {
  if (!patDay(user)) return
  memory.delete(user)
  if (!mock)
    try {
      localStorage.removeItem(patKey(user))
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

/** The day this person patted KATY on this device, kept current. */
export function usePatDay(user: string): string | null {
  const read = useCallback(() => patDay(user), [user])
  return useSyncExternalStore(subscribe, read)
}

/**
 * One more tap at `at` (ms): the taps still inside the last three seconds, and whether this one makes seven.
 * After seven the count starts again. Pure.
 */
export function patTap(taps: number[], at: number): { taps: number[]; done: boolean } {
  const recent = [...taps.filter((t) => at - t < PAT_MS), at]
  return recent.length >= PATS ? { taps: [], done: true } : { taps: recent, done: false }
}

/**
 * Counts taps on KATY in the camp. `tap()` says whether this tap was the seventh (and records the pat for `user`);
 * `wiggle` is true for a moment after it, for her happy wiggle.
 */
export function usePatPat(user: string): { tap: () => boolean; wiggle: boolean } {
  const taps = useRef<number[]>([])
  const [wiggle, setWiggle] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const tap = useCallback(() => {
    const next = patTap(taps.current, Date.now())
    taps.current = next.taps
    if (!next.done) return false
    recordPat(user, today())
    window.clearTimeout(timer.current)
    setWiggle(true)
    timer.current = window.setTimeout(() => setWiggle(false), 900)
    return true
  }, [user])
  return { tap, wiggle }
}
