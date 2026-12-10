// Weekly challenges: what is offered, how progress reads from the entries, and what a win earns. Pure.
import type { Data } from './store'
import type { Challenge, ChallengeKind, Debt, Goal, Tx } from './types'
import { addDays, daysBetween, fromISODate, monthOf, toISODate } from './dates'
import { categoryShares, debtLeft, debtPaid, goalSaved, isFix, peso, tithe } from './money'
import { wasLetGo } from './split'

const round2 = (n: number) => Math.round(n * 100) / 100
const round50 = (n: number) => Math.round(n / 50) * 50
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))

// ---- the camp ----

export const CAMP_ITEMS: { n: number; key: string; name: string }[] = [
  ['lamp', 'clay lamp'],
  ['jar', 'water jar'],
  ['goat', 'goat'],
  ['omer', 'omer basket of manna'],
  ['fire', 'cooking fire'],
  ['banner', "tribe's banner"],
  ['sheep', 'two sheep'],
  ['tambourine', "Miriam's tambourine"],
  ['donkey', 'donkey'],
  ['rug', 'woven rug'],
  ['spring', 'spring with a little pool'],
  ['lambs', 'lambs'],
].map(([key, name], i) => ({ n: i + 1, key, name }))

export const PALMS = 70

/** The nth win's reward: the nth camp item, then palms (up to seventy). */
export function rewardFor(n: number): { n: number; kind: 'item' | 'palm'; key: string; name: string } {
  n = Math.max(1, n)
  const item = CAMP_ITEMS[n - 1]
  if (item) return { n, kind: 'item', key: item.key, name: item.name }
  const palm = clamp(n - CAMP_ITEMS.length, 1, PALMS)
  return { n, kind: 'palm', key: `palm-${palm}`, name: `Palm ${palm}` }
}

export const campCount = (challenges: Challenge[]): number => challenges.filter((c) => c.status === 'won').length

export const keptTotal = (challenges: Challenge[]): number =>
  round2(challenges.filter((c) => c.status === 'won').reduce((s, c) => s + (c.saved ?? 0), 0))

export const thisWeek = (challenges: Challenge[], on: string): Challenge | undefined => challenges.find((c) => c.week_start === weekOf(on))

// ---- weeks ----

/** That week's Monday. */
export function weekOf(day: string): string {
  return addDays(day, -((fromISODate(day).getDay() + 6) % 7))
}

/** Its Sunday. */
export const weekEnd = (weekStart: string): string => addDays(weekStart, 6)

/** A challenge can be taken from Monday to Thursday. */
export const canTake = (weekStart: string, on: string): boolean => on >= weekStart && on <= addDays(weekStart, 3)

const inWeek = (day: string, start: string) => day >= start && day <= weekEnd(start)

// ---- reading the entries ----

const isSpend = (t: Tx) => t.kind === 'expense' && !isFix(t)
const isEntry = (t: Tx) => !isFix(t)

/** How many full weeks (up to 8) the person has history for before weekStart. */
function historyWeeks(data: Data, weekStart: string): number {
  // only real entries: an old balance fix would pad the history with empty weeks
  let first = ''
  for (const t of data.transactions) if (isEntry(t) && t.occurred_on < weekStart && (!first || t.occurred_on < first)) first = t.occurred_on
  return first ? Math.min(8, Math.floor(daysBetween(weekOf(first), weekStart) / 7)) : 0
}

/** Which of the `weeks` weeks before weekStart a day falls in (0 = the last one), or -1. */
function weekIndex(day: string, weekStart: string, weeks: number): number {
  const back = daysBetween(day, weekStart)
  const i = Math.floor((back - 1) / 7)
  return back >= 1 && i < weeks ? i : -1
}

/** One number per history week: the sum of `measure` over the entries that week. */
export function usualWeeks(data: Data, weekStart: string, measure: (t: Tx) => number): number[] {
  const weeks = historyWeeks(data, weekStart)
  const out: number[] = Array(weeks).fill(0)
  for (const t of data.transactions) {
    const i = weekIndex(t.occurred_on, weekStart, weeks)
    if (i >= 0) out[i] += measure(t)
  }
  return out
}

export function median(xs: number[]): number {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const mid = s.length >> 1
  return round2(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2)
}

/** Per history week, how many distinct days have an entry that passes `test`. */
function daysPerWeek(data: Data, weekStart: string, test: (t: Tx) => boolean): number[] {
  const weeks = historyWeeks(data, weekStart)
  const seen: Set<string>[] = Array.from({ length: weeks }, () => new Set())
  for (const t of data.transactions) {
    const i = test(t) ? weekIndex(t.occurred_on, weekStart, weeks) : -1
    if (i >= 0) seen[i].add(t.occurred_on)
  }
  return seen.map((s) => s.size)
}

const weekTxs = (data: Data, start: string) => data.transactions.filter((t) => isEntry(t) && inWeek(t.occurred_on, start))

const daysOfWeek = (start: string) => Array.from({ length: 7 }, (_, i) => addDays(start, i))

/** The local calendar day a closed_at stamp falls on. */
const dayOfStamp = (s: string) => (s.length === 10 ? s : toISODate(new Date(s)))

// ---- offers ----

const TITLE_MAX = 80

/** A title around a name, with the name cut short ("…") so the whole thing fits the column. */
function fitTitle(before: string, name: string, after = ''): string {
  const room = TITLE_MAX - before.length - after.length
  const shown = name.length <= room ? name : `${name.slice(0, Math.max(0, room - 1)).trimEnd()}…`
  return `${before}${shown}${after}`
}

export type Offer = {
  kind: ChallengeKind
  params: Challenge['params']
  title: string
  why: string
  target: number | null
  usual: number | null
}

type Candidate = Offer & { score: number }

const SPENDING: ChallengeKind[] = ['trim_category', 'skip_place', 'no_spend_days']

function trimCandidates(data: Data, weekStart: string): Candidate[] {
  const weeks = historyWeeks(data, weekStart)
  const byCat = new Map<string, number[]>()
  for (const t of data.transactions) {
    const i = isSpend(t) ? weekIndex(t.occurred_on, weekStart, weeks) : -1
    if (i < 0) continue
    for (const [cat, amt] of categoryShares(t)) {
      if (!byCat.has(cat)) byCat.set(cat, Array(weeks).fill(0))
      byCat.get(cat)![i] += amt
    }
  }
  return data.categories
    .filter((c) => byCat.has(c.id))
    .map((c) => ({ c, usual: median(byCat.get(c.id)!) }))
    .sort((a, b) => b.usual - a.usual)
    .slice(0, 3)
    .filter((x) => x.usual >= 300)
    .map(({ c, usual }): Candidate => {
      const target = round50(usual * 0.8)
      return {
        kind: 'trim_category',
        params: { category_id: c.id },
        title: fitTitle('', c.name, ` under ${peso(target)} this week`),
        why: `You usually spend ${peso(usual)} a week on ${c.name.toLowerCase()}.`,
        target,
        usual,
        score: usual,
      }
    })
}

function skipCandidates(data: Data, weekStart: string): Candidate[] {
  const weeks = historyWeeks(data, weekStart)
  const byPlace = new Map<string, number[]>()
  for (const t of data.transactions) {
    const i = isSpend(t) && t.place_id ? weekIndex(t.occurred_on, weekStart, weeks) : -1
    if (i < 0) continue
    if (!byPlace.has(t.place_id!)) byPlace.set(t.place_id!, Array(weeks).fill(0))
    byPlace.get(t.place_id!)![i] += t.amount
  }
  return data.places.flatMap((p): Candidate[] => {
    const per = byPlace.get(p.id)
    if (!per || per.filter((x) => x > 0).length < 4) return []
    const usual = median(per)
    if (usual < 150) return []
    return [{ kind: 'skip_place', params: { place_id: p.id }, title: fitTitle('No ', p.name, ' this week'), why: `You usually spend ${peso(usual)} a week at ${p.name}.`, target: null, usual, score: usual }]
  })
}

function noSpendCandidate(data: Data, weekStart: string, hasHistory: boolean): Candidate {
  if (!hasHistory) return { kind: 'no_spend_days', params: { days: 1 }, title: '1 no-spend day', why: 'A day with no spending is a good start.', target: 1, usual: null, score: 0 }
  const usualFree = median(daysPerWeek(data, weekStart, isSpend).map((d) => 7 - d))
  const target = clamp(Math.round(usualFree) + 1, 1, 4)
  const daily = round2(median(usualWeeks(data, weekStart, (t) => (isSpend(t) ? t.amount : 0))) / 7)
  return {
    kind: 'no_spend_days',
    params: { days: target },
    title: `${target} no-spend ${target === 1 ? 'day' : 'days'}`,
    why: `You usually have ${Math.round(usualFree)} no-spend ${Math.round(usualFree) === 1 ? 'day' : 'days'} a week.`,
    target,
    usual: daily,
    score: daily * target,
  }
}

function goalCandidates(data: Data, weekStart: string): Candidate[] {
  return data.goals.flatMap((g): Candidate[] => {
    const before = data.goal_entries.filter((e) => e.occurred_on < weekStart)
    const left = round2(g.target - goalSaved(g, before))
    if (g.closed_at || left <= 0) return []
    const weeks = g.target_on ? Math.max(1, Math.ceil(daysBetween(weekStart, g.target_on) / 7)) : 0
    const raw = weeks ? left / weeks : left * 0.05
    const target = Math.min(left, Math.max(100, round50(raw)))
    return [{ kind: 'goal_push', params: { goal_id: g.id }, title: fitTitle(`${peso(target)} into `, g.name, ' by Sunday'), why: `${g.name} has ${peso(left)} to go.`, target, usual: null, score: 100 }]
  })
}

function settleCandidates(data: Data): Candidate[] {
  return data.debts.flatMap((d): Candidate[] => {
    const left = debtLeft(d, data.transactions)
    if (d.kind !== 'split' || d.direction !== 'owed_to_me' || d.closed_at || left <= 0.005) return []
    const name = data.people.find((p) => p.id === d.person_id)?.name ?? 'Someone'
    return [{ kind: 'settle_up', params: { debt_id: d.id }, title: fitTitle('Get ', name, `'s ${peso(left)} back`), why: `${name} still owes you ${peso(left)} for ${d.title}.`, target: left, usual: null, score: left }]
  })
}

function logCandidate(data: Data, weekStart: string, hasHistory: boolean): Candidate[] {
  const usual = hasHistory ? median(daysPerWeek(data, weekStart, isEntry)) : null
  if (usual != null && usual >= 5) return []
  const why = usual == null ? 'Seven days in a row builds the habit.' : `You usually log ${Math.round(usual)} ${Math.round(usual) === 1 ? 'day' : 'days'} a week.`
  return [{ kind: 'log_daily', params: {}, title: 'Log something every day', why, target: 7, usual, score: 10 }]
}

function titheCandidate(data: Data, weekStart: string): Candidate[] {
  const month = monthOf(weekStart)
  if (monthOf(addDays(weekStart, 2)) !== month) return []
  const t = tithe(data.transactions, data.categories, month, data.settings)
  if (t.done || t.due <= 0) return []
  return [{ kind: 'tithe_early', params: {}, title: 'Set apart your tithe by Wednesday', why: `This month's tithe is ${peso(t.due)}.`, target: t.due, usual: null, score: 10 }]
}

function candidates(data: Data, weekStart: string): Candidate[] {
  const hasHistory = historyWeeks(data, weekStart) >= 2
  if (!hasHistory) return [...logCandidate(data, weekStart, false), noSpendCandidate(data, weekStart, false)]
  const best = (list: Candidate[]) => list.sort((a, b) => b.score - a.score)
  return [
    ...best(trimCandidates(data, weekStart)).slice(0, 1),
    ...best(skipCandidates(data, weekStart)).slice(0, 1),
    noSpendCandidate(data, weekStart, true),
    ...best(goalCandidates(data, weekStart)).slice(0, 1),
    ...best(settleCandidates(data)).slice(0, 1),
    ...logCandidate(data, weekStart, true),
    ...titheCandidate(data, weekStart),
  ]
}

/** Up to three offers: best scores first, different kinds, at least one spending kind, last week's kind skipped. */
export function offers(data: Data, weekStart: string, lastKind?: ChallengeKind | null): Offer[] {
  const all = candidates(data, weekStart).sort((a, b) => b.score - a.score)
  const fresh = all.filter((c) => c.kind !== lastKind)
  const pool = fresh.length ? fresh : all
  let picks = pool.slice(0, 3)
  if (!picks.some((c) => SPENDING.includes(c.kind))) {
    const spend = pool.find((c) => SPENDING.includes(c.kind)) ?? all.find((c) => SPENDING.includes(c.kind))
    if (spend) picks = [...picks.slice(0, 2), spend]
  }
  return picks.map(({ score, ...offer }) => (void score, offer))
}

// ---- progress ----

export type Progress = {
  state: 'on' | 'won' | 'lost' | 'gone'
  value: number
  target: number | null
  line: string
  daysLeft: number
  done: boolean
}

type Frame = { start: string; over: boolean; daysLeft: number }
type Live = Pick<Progress, 'state' | 'value' | 'line' | 'done'>

const GONE = "That one's gone. New ones on Monday."
const left = (n: number) => (n <= 0 ? 'last day' : n === 1 ? '1 day left' : `${n} days left`)

/** Settled at the week's end; `broken` shows as lost meanwhile (and comes back if the entries change). */
function atEnd(f: Frame, ok: boolean, broken = false): Pick<Live, 'state' | 'done'> {
  if (broken) return { state: 'lost', done: f.over }
  if (!f.over) return { state: 'on', done: false }
  return { state: ok ? 'won' : 'lost', done: true }
}

/** Won the moment it is reached. */
function early(f: Frame, reached: boolean): Pick<Live, 'state' | 'done'> {
  if (reached) return { state: 'won', done: true }
  return { state: f.over ? 'lost' : 'on', done: f.over }
}

const gone = (f: Frame): Live => ({ state: 'gone', value: 0, line: GONE, done: f.over })

function trimLive(c: Challenge, data: Data, f: Frame): Live {
  const cat = c.params.category_id
  if (!data.categories.some((x) => x.id === cat)) return gone(f)
  const value = round2(weekTxs(data, f.start).filter(isSpend).flatMap((t) => categoryShares(t)).filter(([id]) => id === cat).reduce((s, [, a]) => s + a, 0))
  const target = c.target ?? 0
  const over = value > target + 0.005
  const base = `${peso(value)} of ${peso(target)}`
  const r = atEnd(f, !over, over)
  return { ...r, value, line: r.state === 'lost' ? `${base}. Next week, then.` : r.state === 'won' ? `${base}. Kept it under.` : `${base} · ${left(f.daysLeft)}` }
}

function skipLive(c: Challenge, data: Data, f: Frame): Live {
  const place = data.places.find((p) => p.id === c.params.place_id)
  if (!place) return gone(f)
  const hits = weekTxs(data, f.start).filter((t) => isSpend(t) && t.place_id === place.id).sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
  const value = round2(hits.reduce((s, t) => s + t.amount, 0))
  const r = atEnd(f, hits.length === 0, hits.length > 0)
  const weekday = hits[0] ? fromISODate(hits[0].occurred_on).toLocaleDateString('en-US', { weekday: 'long' }) : ''
  const line = r.state === 'lost' ? `${place.name} on ${weekday}. Next week, then.` : r.state === 'won' ? `No ${place.name} all week` : `No ${place.name} so far · ${left(f.daysLeft)}`
  return { ...r, value, line }
}

function noSpendLive(c: Challenge, data: Data, f: Frame, on: string): Live {
  const spent = new Set(weekTxs(data, f.start).filter(isSpend).map((t) => t.occurred_on))
  const value = daysOfWeek(f.start).filter((d) => (f.over || d < on) && !spent.has(d)).length
  const target = c.target ?? 1
  return { ...atEnd(f, value >= target), value, line: `${value} of ${target} no-spend days` }
}

const putIn = (data: Data, goalId: string | undefined, start: string) =>
  round2(data.goal_entries.filter((e) => e.goal_id === goalId && inWeek(e.occurred_on, start)).reduce((s, e) => s + e.amount, 0))

function goalLive(c: Challenge, data: Data, f: Frame): Live {
  const goal: Goal | undefined = data.goals.find((g) => g.id === c.params.goal_id)
  if (!goal) return gone(f)
  const value = Math.max(0, putIn(data, goal.id, f.start))
  const target = c.target ?? 0
  return { ...early(f, value >= target - 0.005), value, line: `${peso(value)} of ${peso(target)} in ${goal.name}` }
}

const repaidIn = (debt: Debt, data: Data, start: string) =>
  debtPaid(debt, data.transactions.filter((t) => inWeek(t.occurred_on, start)))

function settleLive(c: Challenge, data: Data, f: Frame): Live {
  const debt = data.debts.find((d) => d.id === c.params.debt_id)
  if (!debt) return gone(f)
  const value = repaidIn(debt, data, f.start)
  const name = data.people.find((p) => p.id === debt.person_id)?.name ?? 'Someone'
  if (debt.closed_at && wasLetGo(debt)) return { state: 'lost', value, line: `${name}'s share was let go. Next time, then.`, done: true }
  if (debt.closed_at && inWeek(dayOfStamp(debt.closed_at), f.start)) return { state: 'won', value, line: `${name} paid it all back`, done: true }
  if (debt.closed_at) return gone(f)
  return { ...early(f, false), value, line: `${name} has paid ${peso(value)} of ${peso(c.target ?? debt.principal)}` }
}

function logLive(data: Data, f: Frame, on: string): Live {
  const days = new Set(weekTxs(data, f.start).map((t) => t.occurred_on))
  const value = daysOfWeek(f.start).filter((d) => days.has(d) && (f.over || d <= on)).length
  return { ...atEnd(f, value >= 7), value, line: `${value} of 7 days logged` }
}

function titheLive(c: Challenge, data: Data, f: Frame, on: string): Live {
  const wednesday = addDays(f.start, 2)
  const counted = data.transactions.filter((t) => t.kind !== 'giving' || t.occurred_on <= wednesday)
  const t = tithe(counted, data.categories, monthOf(f.start), data.settings)
  const target = c.target ?? t.due
  // only givings up to Wednesday count, so from Thursday on it can no longer be won
  return { ...early({ ...f, over: f.over || on > wednesday }, t.done), value: t.given, line: `${peso(t.given)} of ${peso(target)} tithe set apart` }
}

function live(c: Challenge, data: Data, f: Frame, on: string): Live {
  switch (c.kind) {
    case 'trim_category': return trimLive(c, data, f)
    case 'skip_place': return skipLive(c, data, f)
    case 'no_spend_days': return noSpendLive(c, data, f, on)
    case 'goal_push': return goalLive(c, data, f)
    case 'settle_up': return settleLive(c, data, f)
    case 'log_daily': return logLive(data, f, on)
    case 'tithe_early': return titheLive(c, data, f, on)
  }
}

export function progress(c: Challenge, data: Data, on: string): Progress {
  const over = on > weekEnd(c.week_start)
  const f: Frame = { start: c.week_start, over, daysLeft: over ? 0 : Math.max(0, daysBetween(on, weekEnd(c.week_start))) }
  if (c.status !== 'active') {
    // A finished challenge shows what was stored, whatever the entries say now.
    const won = c.status === 'won'
    const kept = c.saved ?? 0
    return {
      state: won ? 'won' : 'lost',
      value: won ? c.target ?? kept : 0,
      target: c.target,
      line: won ? (kept > 0 ? `Won · kept ${peso(kept)}` : 'Won') : 'Not this time',
      daysLeft: 0,
      done: true,
    }
  }
  const p = live(c, data, f, on)
  return { ...p, target: c.target, daysLeft: f.daysLeft }
}

// ---- settling ----

/** What a win saved, by kind. */
function savedBy(c: Challenge, data: Data, p: Progress): number {
  switch (c.kind) {
    case 'trim_category': return Math.max(0, Math.round((c.usual ?? 0) - p.value))
    case 'skip_place': return Math.round(c.usual ?? 0)
    case 'no_spend_days': return Math.round((c.usual ?? 0) * (c.target ?? 0))
    case 'goal_push': return Math.round(p.value)
    case 'settle_up': {
      const debt = data.debts.find((d) => d.id === c.params.debt_id)
      return debt ? Math.round(repaidIn(debt, data, c.week_start)) : 0
    }
    default: return 0
  }
}

/** The patch to store when a challenge ends (null while it is still running). */
export function settle(c: Challenge, data: Data, on: string, winsBefore: number): Partial<Challenge> | null {
  if (c.status !== 'active') return null
  const p = progress(c, data, on)
  if (!p.done) return null
  const finished_at = new Date().toISOString()
  if (p.state === 'won') return { status: 'won', saved: savedBy(c, data, p), reward: winsBefore + 1, finished_at }
  return { status: 'missed', saved: null, reward: null, finished_at }
}
