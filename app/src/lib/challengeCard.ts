// What Today's "This week" card shows, and what KATY says about it. Pure.
import type { Data } from './store'
import type { Challenge, ChallengeKind } from './types'
import type { MoodInput } from './words'
import { addDays } from './dates'
import { canTake, progress, rewardFor, thisWeek, weekOf } from './challenges'

export type CardState = 'offers' | 'active' | 'won' | 'missed' | 'hidden'

/** `skippedWeek` is the week start the person said "Not this week" to on this device. */
export function cardState(data: Pick<Data, 'challenges'>, on: string, skippedWeek: string | null): CardState {
  const c = thisWeek(data.challenges, on)
  if (c) return c.status === 'won' ? 'won' : c.status === 'missed' ? 'missed' : 'active'
  const week = weekOf(on)
  return canTake(week, on) && skippedWeek !== week ? 'offers' : 'hidden'
}

/** The kind of last week's challenge, so the same one is not offered twice running. */
export function lastKindBefore(challenges: Challenge[], weekStart: string): ChallengeKind | null {
  return challenges.find((c) => c.week_start === addDays(weekStart, -7))?.kind ?? null
}

/** Wins other than this one: what `settle` needs to pick the reward. */
export const winsExcluding = (challenges: Challenge[], id: string): number => challenges.filter((c) => c.status === 'won' && c.id !== id).length

/** The `challenge` input for `mood()`. */
export function moodChallenge(data: Data, on: string, skippedWeek: string | null, offersWaiting: boolean): MoodInput['challenge'] {
  const state = cardState(data, on, skippedWeek)
  if (state === 'offers') return offersWaiting ? { state: 'offers' } : undefined
  const c = thisWeek(data.challenges, on)
  if (!c) return undefined
  if (state === 'won') {
    const r = c.reward ? rewardFor(c.reward) : null
    return { state: 'won', item: r ? (r.kind === 'palm' ? 'palm' : r.name) : 'camp item' }
  }
  if (state === 'active') {
    const p = progress(c, data, on)
    if (p.state !== 'on') return undefined
    const near = p.target != null && p.target > 0 && p.value / p.target >= 0.8
    if (near || p.daysLeft <= 1) return { state: 'close', line: p.line }
  }
  return undefined
}
