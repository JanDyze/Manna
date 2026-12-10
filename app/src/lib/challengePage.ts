// What the Challenges page lists: the twelve camp items (earned or not) and the weeks gone by. Pure.
import type { Challenge } from './types'
import { fromISODate, toISODate } from './dates'
import { peso } from './money'
import { CAMP_ITEMS, PALMS, campCount, rewardFor, weekEnd } from './challenges'

export type CampRow = { n: number; key: string; name: string; earned?: { date: string; title: string; saved: number } }

/**
 * The day a finished challenge ended on (its stamp's local day), else its week's Monday. Never past its week's
 * Sunday: an end-of-week win is settled on the next open (often Monday, or weeks later), but it belongs to its week.
 */
function endedOn(c: Challenge): string {
  const day = c.finished_at ? (c.finished_at.length === 10 ? c.finished_at : toISODate(new Date(c.finished_at))) : c.week_start
  const sunday = weekEnd(c.week_start)
  return day < sunday ? day : sunday
}

const wins = (challenges: Challenge[]) => challenges.filter((c) => c.status === 'won').sort((a, b) => a.week_start.localeCompare(b.week_start))

/** The win that earned reward n: the one whose reward is n (or, when no win has a reward number, the nth win by week). */
const winFor = (won: Challenge[], n: number): Challenge | undefined =>
  won.find((w) => w.reward === n) ?? (won.every((w) => w.reward == null) ? won[n - 1] : undefined)

/** The twelve camp items in order; item n is earned by the win whose reward is n (or, lacking one, the nth win by week). */
export function campList(challenges: Challenge[]): CampRow[] {
  const won = wins(challenges)
  return CAMP_ITEMS.map((it) => {
    const c = winFor(won, it.n)
    return c ? { ...it, earned: { date: endedOn(c), title: c.title, saved: c.saved ?? 0 } } : { ...it }
  })
}

/**
 * What the Camp view says when reward n is tapped: "Goat · Dec 14 · No Jollibee · kept ₱420", or for a palm
 * "Palm 3 of 70 · Dec 14 · …". Just the name when no win can be matched to it.
 */
export function campLabel(n: number, challenges: Challenge[]): string {
  const r = rewardFor(n)
  const name = r.kind === 'palm' ? `${r.name} of ${PALMS}` : r.name.charAt(0).toUpperCase() + r.name.slice(1)
  const c = winFor(wins(challenges), n)
  if (!c) return name
  const day = fromISODate(endedOn(c)).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const saved = c.saved ?? 0
  return [name, day, c.title, saved > 0 ? `kept ${peso(saved)}` : ''].filter(Boolean).join(' · ')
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
