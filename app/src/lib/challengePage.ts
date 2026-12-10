// What the Challenges page lists: the twelve camp items (earned or not) and the weeks gone by. Pure.
import type { Challenge } from './types'
import { toISODate } from './dates'
import { CAMP_ITEMS, PALMS, campCount } from './challenges'

export type CampRow = { n: number; key: string; name: string; earned?: { date: string; title: string; saved: number } }

/** The day a finished challenge ended on (its stamp's local day), else its week's Monday. */
const endedOn = (c: Challenge): string => (c.finished_at ? (c.finished_at.length === 10 ? c.finished_at : toISODate(new Date(c.finished_at))) : c.week_start)

/** The twelve camp items in order; item n is earned by the win whose reward is n (or, lacking one, the nth win by week). */
export function campList(challenges: Challenge[]): CampRow[] {
  const won = challenges.filter((c) => c.status === 'won').sort((a, b) => a.week_start.localeCompare(b.week_start))
  return CAMP_ITEMS.map((it) => {
    const c = won.find((w) => w.reward === it.n) ?? (won.every((w) => w.reward == null) ? won[it.n - 1] : undefined)
    return c ? { ...it, earned: { date: endedOn(c), title: c.title, saved: c.saved ?? 0 } } : { ...it }
  })
}

/** Wins past the twelve items become palms: how many, out of seventy. */
export const palmCount = (challenges: Challenge[]): number => Math.max(0, Math.min(PALMS, campCount(challenges) - CAMP_ITEMS.length))

export type PastWeek = { id: string; weekStart: string; title: string; won: boolean; saved: number }

/** Finished weeks, newest first (the running one is left out). */
export function pastWeeks(challenges: Challenge[]): PastWeek[] {
  return challenges
    .filter((c) => c.status !== 'active')
    .sort((a, b) => b.week_start.localeCompare(a.week_start))
    .map((c) => ({ id: c.id, weekStart: c.week_start, title: c.title, won: c.status === 'won', saved: c.saved ?? 0 }))
}
