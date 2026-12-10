// What Today's "This week" card shows, and what KATY says about it. Pure.
import type { Data } from './store'
import type { Challenge, ChallengeKind } from './types'
import type { MoodInput } from './words'
import { addDays } from './dates'
import { canTake, progress, rewardFor, settle, thisWeek, weekOf } from './challenges'

export type CardState = 'offers' | 'active' | 'won' | 'missed' | 'result' | 'hidden'

/**
 * Last week's challenge, finished (won or missed) and not yet seen on this device. End-of-week kinds settle on the
 * first open after Sunday, so this is how most wins get shown at all. `seenId` is the last challenge seen here;
 * having seen a newer one counts for the older. Results from two weeks back or more are not shown.
 */
export function lastResult(challenges: Challenge[], on: string, seenId: string | null): Challenge | undefined {
  const c = challenges.find((x) => x.week_start === addDays(weekOf(on), -7))
  if (!c || (c.status !== 'won' && c.status !== 'missed')) return undefined
  const seen = seenId ? challenges.find((x) => x.id === seenId) : undefined
  return seen && seen.week_start >= c.week_start ? undefined : c
}

/**
 * What the card is about: last week's unseen result first, then this week's.
 * `skippedWeek` is the week start the person said "Not this week" to on this device; `seenId` as in `lastResult`.
 */
export function cardState(data: Pick<Data, 'challenges'>, on: string, skippedWeek: string | null, seenId: string | null = null): CardState {
  if (lastResult(data.challenges, on, seenId)) return 'result'
  const c = thisWeek(data.challenges, on)
  if (c) return c.status === 'won' ? 'won' : c.status === 'missed' ? 'missed' : 'active'
  const week = weekOf(on)
  return canTake(week, on) && skippedWeek !== week ? 'offers' : 'hidden'
}

/** The challenge the card shows: last week's unseen result, else this week's. */
export const cardChallenge = (data: Pick<Data, 'challenges'>, on: string, seenId: string | null): Challenge | undefined =>
  lastResult(data.challenges, on, seenId) ?? thisWeek(data.challenges, on)

/** The kind of last week's challenge, so the same one is not offered twice running. */
export function lastKindBefore(challenges: Challenge[], weekStart: string): ChallengeKind | null {
  return challenges.find((c) => c.week_start === addDays(weekStart, -7))?.kind ?? null
}

/** Wins other than this one: what `settle` needs to pick the reward. */
export const winsExcluding = (challenges: Challenge[], id: string): number => challenges.filter((c) => c.status === 'won' && c.id !== id).length

/**
 * Every active challenge that has ended, as a patch to store, oldest week first.
 * Rewards are numbered by a running win count (earlier wins + 1, then +1 for each win in this pass),
 * so two settling at once get 3 and 4, never 3 and 3. Write them in this order.
 */
export function planSettles(data: Data, on: string): { id: string; patch: Partial<Challenge> }[] {
  let wins = data.challenges.filter((c) => c.status === 'won').length
  const plan: { id: string; patch: Partial<Challenge> }[] = []
  const active = data.challenges.filter((c) => c.status === 'active').sort((a, b) => a.week_start.localeCompare(b.week_start))
  for (const c of active) {
    const patch = settle(c, data, on, wins)
    if (!patch) continue
    if (patch.status === 'won') wins += 1
    plan.push({ id: c.id, patch })
  }
  return plan
}

/** A camp item inside a sentence: "a clay lamp", "an omer basket of manna", "two sheep", "lambs", "Miriam's tambourine", "a palm". */
export function itemPhrase(name: string): string {
  const n = name.trim()
  if (/^(a|an|two|the) /i.test(n)) return n
  if (/^[A-Z][^\s]*'s /.test(n)) return n // a name's own thing: "Miriam's tambourine"
  if (!/\s/.test(n) && /[^s]s$/i.test(n)) return n // a bare plural: "lambs"
  return `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`
}

const NEAR_UP: ChallengeKind[] = ['goal_push', 'no_spend_days', 'log_daily', 'settle_up']
const LAST_DAY: ChallengeKind[] = ['trim_category', 'skip_place']

/** The `challenge` input for `mood()`: last week's unseen win is cheered first, as the card shows it. */
export function moodChallenge(data: Data, on: string, skippedWeek: string | null, offersWaiting: boolean, seenId: string | null = null): MoodInput['challenge'] {
  const state = cardState(data, on, skippedWeek, seenId)
  if (state === 'offers') return offersWaiting ? { state: 'offers' } : undefined
  const c = cardChallenge(data, on, seenId)
  if (!c) return undefined
  if (state === 'won' || (state === 'result' && c.status === 'won')) {
    const r = c.reward ? rewardFor(c.reward) : null
    return { state: 'won', item: r ? (r.kind === 'palm' ? 'palm' : r.name) : 'camp item' }
  }
  if (state === 'active') {
    const p = progress(c, data, on)
    if (p.state !== 'on') return undefined
    const line = p.line.replace(/\.$/, '')
    if (NEAR_UP.includes(c.kind) && p.target != null && p.target > 0 && p.value / p.target >= 0.8) return { state: 'close', line: `Almost there: ${line}.` }
    if (LAST_DAY.includes(c.kind) && p.daysLeft <= 1) return { state: 'close', line: `One more day and it’s yours: ${line}.` }
  }
  return undefined
}
