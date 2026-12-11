// Badges: what can be earned, and the pure rules that read the entries to say what has been. No screens here.
import type { BalanceCheck, Budget, Category, Challenge, Debt, Goal, GoalEntry, Settings, Tx } from './types'
import { addDays, endOfMonth, fromISODate, monthOf, shiftMonth, toISODate } from './dates'
import { debtPaid, isFix, monthTotals, peso, tithe } from './money'

export type BadgeKey =
  | 'first_gift' | 'cheerful_giver' | 'faithful' | 'christmas_giver'
  | 'first_goal' | 'goal_reached' | 'three_goals' | 'ahead_of_time'
  | 'clean_slate' | 'all_square'
  | 'week_logged' | 'month_logged' | 'first_check' | 'to_the_peso'
  | 'under_budget'
  | 'first_win' | 'four_wins' | 'camp_complete'
  | 'sevens' | 'night_owl' | 'sabbath' | 'loaves' | 'pat_pat' | 'zero'

export type BadgeGroup = 'giving' | 'goals' | 'debts' | 'habits' | 'budget' | 'challenges' | 'secret'

export type BadgeDef = {
  key: BadgeKey
  name: string
  /** how it is earned, in a few plain words (for a secret one: shown only once it's found) */
  how: string
  secret: boolean
  /** secret ones only: KATY's riddle, shown while it is still hidden */
  riddle?: string
  group: BadgeGroup
}

const def = (key: BadgeKey, name: string, how: string, group: BadgeGroup): BadgeDef => ({ key, name, how, secret: false, group })
const secret = (key: BadgeKey, name: string, riddle: string, how: string): BadgeDef => ({ key, name, how, secret: true, riddle, group: 'secret' })

/** Every badge, in shelf order. */
export const BADGES: BadgeDef[] = [
  def('first_gift', 'First fruits', 'Record your first gift', 'giving'),
  def('cheerful_giver', 'Cheerful giver', 'Record 10 gifts', 'giving'),
  def('faithful', 'Faithful', 'Give your full tithe 3 months in a row', 'giving'),
  def('christmas_giver', 'Christmas giver', 'Give on Christmas Day', 'giving'),
  def('first_goal', 'A place to aim', 'Set your first goal', 'goals'),
  def('goal_reached', 'Reached it', 'Save a goal in full', 'goals'),
  def('three_goals', 'Three for three', 'Reach three goals', 'goals'),
  def('ahead_of_time', 'Ahead of time', 'Reach a goal by its date', 'goals'),
  def('clean_slate', 'Clean slate', 'Close or pay off your first debt', 'debts'),
  def('all_square', 'All square', 'Owe nothing and be owed nothing', 'debts'),
  def('week_logged', 'A week of it', 'Log entries 7 days in a row', 'habits'),
  def('month_logged', 'A month of it', 'Log entries 30 days in a row', 'habits'),
  def('first_check', 'Counted', 'Do your first balance check', 'habits'),
  def('to_the_peso', 'To the peso', 'Find a balance exactly as recorded', 'habits'),
  def('under_budget', 'Kept within', 'Finish a month within your budgets', 'budget'),
  def('first_win', 'First win', 'Win your first challenge', 'challenges'),
  def('four_wins', 'Four wins', 'Win 4 challenges', 'challenges'),
  def('camp_complete', 'The whole camp', 'Win 12 challenges', 'challenges'),
  secret('sevens', 'Seven sevens', 'Perfection, three times over.', 'Record an entry of exactly ₱777'),
  secret('night_owl', 'Midnight manna', "The camp sleeps, but you don't.", 'Record an entry between midnight and 4 am'),
  secret('sabbath', 'Sabbath rest', 'On the seventh day…', 'Spend nothing on a Sunday'),
  secret('loaves', 'Loaves and fishes', 'Five and two.', 'Buy bread and fish in one entry'),
  secret('pat_pat', 'Pat pat', 'She likes a little attention.', 'Tap KATY 7 times quickly'),
  secret('zero', 'Content', 'Nothing left, nothing lacking.', 'Check an account that holds exactly ₱0'),
]

export type BadgeData = {
  txs: Tx[]
  categories: Category[]
  goals: Goal[]
  goalEntries: GoalEntry[]
  debts: Debt[]
  balanceChecks: BalanceCheck[]
  budgets: Budget[]
  challenges: Challenge[]
  settings: Settings
}

export type Found = { on: string; why: string }

// ---- small helpers ----

const round2 = (n: number) => Math.round(n * 100) / 100

/** "Nov 3" */
const md = (day: string) => fromISODate(day).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
/** "Nov" for a 'YYYY-MM' */
const monthShort = (month: string) => fromISODate(`${month}-01`).toLocaleDateString('en-US', { month: 'short' })

/** The local calendar day a timestamp falls on (a plain date stays as it is). */
const dayOfStamp = (s: string) => (s.length === 10 ? s : toISODate(new Date(s)))

/** Oldest first: by day, then by when it was made. */
const byDayThenMade = (a: Tx, b: Tx) => a.occurred_on.localeCompare(b.occurred_on) || (a.created_at ?? '').localeCompare(b.created_at ?? '')

const earliest = <T>(xs: T[], day: (x: T) => string): T | undefined =>
  xs.reduce<T | undefined>((best, x) => (best === undefined || day(x) < day(best) ? x : best), undefined)

/** The first day on which a run of `n` days in a row is complete, among the given days. */
function runOfDays(days: Iterable<string>, n: number): string | null {
  const sorted = [...new Set(days)].sort()
  let run = 0
  let prev = ''
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1
    if (run >= n) return d
    prev = d
  }
  return null
}

/** The day each goal first reached its target (goals never reached are left out). */
function goalsReached(d: BadgeData, now: string): { goal: Goal; on: string }[] {
  const out: { goal: Goal; on: string }[] = []
  for (const g of d.goals) {
    if (!(g.target > 0)) continue
    const mine = d.goalEntries.filter((e) => e.goal_id === g.id && e.occurred_on <= now).sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
    let sum = 0
    for (const e of mine) {
      sum = round2(sum + e.amount)
      // the day's entries all count before the day is judged
      const last = mine[mine.indexOf(e) + 1]
      if (sum >= g.target - 0.005 && (!last || last.occurred_on !== e.occurred_on)) {
        out.push({ goal: g, on: e.occurred_on })
        break
      }
    }
  }
  return out.sort((a, b) => a.on.localeCompare(b.on))
}

/** The day a debt was closed or fully paid, or null while it is open. */
function debtDoneOn(debt: Debt, txs: Tx[]): string | null {
  if (debt.closed_at) return dayOfStamp(debt.closed_at)
  if (!(debt.principal > 0) || debtPaid(debt, txs) < debt.principal - 0.005) return null
  const back = debt.direction === 'owed_to_me' ? 'debt_in' : 'debt_out'
  const pays = txs.filter((t) => t.debt_id === debt.id && t.kind === back).sort(byDayThenMade)
  return pays.length ? pays[pays.length - 1].occurred_on : debt.started_on
}

const BREAD = /\b(breads?|tinapay|pandesal|loaf|loaves)\b/i
const FISH = /\b(fish(es)?|isda|tuna|bangus|tilapia|sardines?)\b/i

/** The day a challenge was won: when it finished, or the end of its week. */
const wonOn = (c: Challenge) => (c.finished_at ? dayOfStamp(c.finished_at) : addDays(c.week_start, 6))

// ---- the rules ----

/**
 * Every badge the entries earn as of `now` (YYYY-MM-DD, local): the day it first became true and a plain line on why.
 * pat_pat is never derived; it is only recorded. Entries dated after `now` are ignored.
 */
export function earned(d: BadgeData, now: string): Map<BadgeKey, Found> {
  const out = new Map<BadgeKey, Found>()
  const give = (key: BadgeKey, on: string, why: string) => void out.set(key, { on, why })

  const txs = d.txs.filter((t) => t.occurred_on <= now).sort(byDayThenMade)
  const entries = txs.filter((t) => !isFix(t))
  const checks = d.balanceChecks.filter((c) => c.checked_on <= now).sort((a, b) => a.checked_on.localeCompare(b.checked_on))
  const catName = (id: string | null) => d.categories.find((c) => c.id === id)?.name

  // giving
  const gifts = entries.filter((t) => t.kind === 'giving')
  if (gifts[0]) {
    const g = gifts[0]
    give('first_gift', g.occurred_on, `Your first gift: ${peso(g.amount)}${catName(g.category_id) ? ` to ${catName(g.category_id)}` : ''}, ${md(g.occurred_on)}`)
  }
  if (gifts.length >= 10) give('cheerful_giver', gifts[9].occurred_on, `Ten gifts given, the tenth on ${md(gifts[9].occurred_on)}`)
  const xmas = gifts.find((t) => t.occurred_on.slice(5) === '12-25')
  if (xmas) give('christmas_giver', xmas.occurred_on, `A gift on Christmas Day: ${peso(xmas.amount)}, ${md(xmas.occurred_on)}`)

  // the tithe, three finished months in a row
  if (entries.length) {
    const last = shiftMonth(monthOf(now), -1)
    let run = 0
    for (let m = monthOf(entries[0].occurred_on); m <= last; m = shiftMonth(m, 1)) {
      run = tithe(txs, d.categories, m, d.settings).done ? run + 1 : 0
      if (run >= 3) {
        give('faithful', endOfMonth(`${m}-01`), `Tithe given in full, ${monthShort(shiftMonth(m, -2))} to ${monthShort(m)}`)
        break
      }
    }
  }

  // goals: with no date kept for a goal being made, its first entry (or else today) stands in
  const made = d.goals.map((g) => {
    const stamp = (g as Goal & { created_at?: string }).created_at
    const first = earliest(d.goalEntries.filter((e) => e.goal_id === g.id && e.occurred_on <= now), (e) => e.occurred_on)
    return { g, on: stamp ? dayOfStamp(stamp) : first?.occurred_on ?? now }
  })
  const firstGoal = earliest(made, (m) => m.on)
  if (firstGoal) give('first_goal', firstGoal.on, `Your first goal: ${firstGoal.g.name}`)
  const reached = goalsReached(d, now)
  if (reached[0]) give('goal_reached', reached[0].on, `Reached it: ${reached[0].goal.name}, ${peso(reached[0].goal.target)} saved`)
  if (reached.length >= 3) give('three_goals', reached[2].on, `Three goals reached: ${reached.slice(0, 3).map((r) => r.goal.name).join(', ')}`)
  const early = reached.find((r) => r.goal.target_on && r.on <= r.goal.target_on)
  if (early) give('ahead_of_time', early.on, `${early.goal.name} reached by ${md(early.goal.target_on!)}`)

  // debts
  const closed = d.debts.flatMap((debt) => {
    const on = debtDoneOn(debt, txs)
    return on && on <= now ? [{ debt, on }] : []
  }).sort((a, b) => a.on.localeCompare(b.on))
  if (closed[0]) give('clean_slate', closed[0].on, `Paid off: ${closed[0].debt.title}`)
  // a debt that only starts after today doesn't count yet, either way
  const begun = d.debts.filter((debt) => debt.started_on <= now)
  const square = closed.filter((c) => begun.includes(c.debt))
  if (begun.length > 0 && square.length === begun.length) {
    const on = square[square.length - 1].on
    give('all_square', on, `Nothing owed, nothing owing, since ${md(on)}`)
  }

  // habits
  const logged = entries.map((t) => t.occurred_on)
  const week = runOfDays(logged, 7)
  if (week) give('week_logged', week, `Entries 7 days in a row, up to ${md(week)}`)
  const month = runOfDays(logged, 30)
  if (month) give('month_logged', month, `Entries 30 days in a row, up to ${md(month)}`)
  if (checks[0]) give('first_check', checks[0].checked_on, `Your first balance check, ${md(checks[0].checked_on)}`)
  const exact = checks.find((c) => round2(c.recorded) === round2(c.actual))
  if (exact) give('to_the_peso', exact.checked_on, `Balance exactly as recorded: ${peso(exact.actual)}, ${md(exact.checked_on)}`)

  // budgets: only finished months, spent counted the way the month's totals count it
  const budgetTotal = round2(d.budgets.reduce((s, b) => s + b.amount, 0))
  if (budgetTotal > 0 && entries.length) {
    const last = shiftMonth(monthOf(now), -1)
    for (let m = monthOf(entries[0].occurred_on); m <= last; m = shiftMonth(m, 1)) {
      const spent = monthTotals(txs, m).spent
      if (spent > 0 && spent <= budgetTotal + 0.005) {
        give('under_budget', endOfMonth(`${m}-01`), `${peso(spent)} spent of ${peso(budgetTotal)} in ${monthShort(m)}`)
        break
      }
    }
  }

  // challenges
  const wins = d.challenges.filter((c) => c.status === 'won').map(wonOn).sort()
  if (wins.length >= 1) give('first_win', wins[0], `Your first challenge won, ${md(wins[0])}`)
  if (wins.length >= 4) give('four_wins', wins[3], `Four challenges won, the fourth on ${md(wins[3])}`)
  if (wins.length >= 12) give('camp_complete', wins[11], `All twelve camp things won, ${md(wins[11])}`)

  // secret ones
  const sevens = entries.find((t) => round2(t.amount) === 777)
  if (sevens) give('sevens', sevens.occurred_on, `${peso(777)}${sevens.note ? `: ${sevens.note}` : ''}, ${md(sevens.occurred_on)}`)

  // the earliest by the moment it was made (stamps can be written in different offsets, so not by their text)
  const owl = entries
    .filter((t) => t.created_at && new Date(t.created_at).getHours() < 4)
    .reduce<Tx | undefined>((best, t) => (!best || Date.parse(t.created_at!) < Date.parse(best.created_at!) ? t : best), undefined)
  if (owl) give('night_owl', toISODate(new Date(owl.created_at!)), `An entry at ${new Date(owl.created_at!).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`)

  if (entries.length) {
    const spendDays = new Set(entries.filter((t) => t.kind === 'expense').map((t) => t.occurred_on))
    for (let day = addDays(entries[0].occurred_on, 1); day < now; day = addDays(day, 1)) {
      if (fromISODate(day).getDay() === 0 && !spendDays.has(day)) {
        give('sabbath', day, `A Sunday with nothing spent, ${md(day)}`)
        break
      }
    }
  }

  const loaf = entries.find((t) => {
    const text = [...(t.items ?? []).map((i) => i.name), t.note ?? ''].join(' ; ')
    return BREAD.test(text) && FISH.test(text)
  })
  if (loaf) give('loaves', loaf.occurred_on, `Bread and fish in one entry, ${md(loaf.occurred_on)}`)

  const zero = checks.find((c) => round2(c.actual) === 0)
  if (zero) give('zero', zero.checked_on, `An account counted at ${peso(0)}, ${md(zero.checked_on)}`)

  return out
}

/** The badges found that aren't saved yet, in shelf order. */
export function newBadges(saved: Record<string, string>, found: Map<BadgeKey, Found>): { key: BadgeKey; on: string }[] {
  return BADGES.filter((b) => found.has(b.key) && !(b.key in saved)).map((b) => ({ key: b.key, on: found.get(b.key)!.on }))
}

export type BadgeState = 'earned' | 'locked' | 'secret'

/** One place on the shelf: earned (with its day, and why when the entries still show it), not yet, or a secret not found. */
export type ShelfBadge = { def: BadgeDef; state: BadgeState; on?: string; why?: string }

/**
 * The whole shelf, in shelf order: what's saved together with what the entries earn now. A saved day wins over the
 * found one; `why` only comes from what's found (a saved badge no longer found, e.g. all_square after a new debt,
 * shows just its day). `saved` is undefined on an older database: then only what's found.
 */
export function shelf(saved: Record<string, string> | undefined, found: Map<BadgeKey, Found>): ShelfBadge[] {
  return BADGES.map((def) => {
    const f = found.get(def.key)
    const on = saved?.[def.key] ?? f?.on
    if (on) return { def, state: 'earned', on, ...(f ? { why: f.why } : {}) }
    return { def, state: def.secret ? 'secret' : 'locked' }
  })
}

/** Nothing saved yet: the first time badges are looked at. */
export const isFirstRun = (saved: Record<string, string>): boolean => Object.keys(saved).length === 0

/**
 * The saved map after adding badges: the database's whole map (what manna.add_badges returns) over this device's
 * copy, so a badge another write saved meanwhile shows up here too and nothing on this device is lost.
 */
export const mergeSaved = (local: Record<string, string> | undefined, saved: Record<string, string>): Record<string, string> => ({ ...(local ?? {}), ...saved })

/** What's found, with pat_pat added when KATY was patted (on `day`); pat_pat is recorded, never derived. */
export function withPat(found: Map<BadgeKey, Found>, day: string | null): Map<BadgeKey, Found> {
  if (!day || found.has('pat_pat')) return found
  return new Map(found).set('pat_pat', { on: day, why: 'You patted KATY seven times' })
}

/** What one look at the badges decides: the whole map to save (null: nothing to save) and what KATY says. */
export type BadgePlan = { save: Record<string, string> | null; toast: { text: string; count: number } | null }

/**
 * Compares what's saved with what's found and decides what to keep and announce. Saved badges are never taken away.
 * The first time (nothing saved yet) with several found and some of them from before today, they go on the shelf with
 * one "found" toast; otherwise one badge is named, and several are counted. `saved` undefined is an older database:
 * nothing is saved or announced there.
 */
export function planBadges(saved: Record<string, string> | undefined, found: Map<BadgeKey, Found>, now: string): BadgePlan {
  if (saved === undefined) return { save: null, toast: null }
  const fresh = newBadges(saved, found)
  if (!fresh.length) return { save: null, toast: null }
  const save = { ...saved, ...Object.fromEntries(fresh.map((b) => [b.key, b.on])) }
  const n = fresh.length
  const text =
    isFirstRun(saved) && n > 1 && fresh.some((b) => b.on < now)
      ? `KATY found ${n} badges you'd already earned.`
      : n === 1
        ? `A badge: ${BADGES.find((b) => b.key === fresh[0].key)!.name}.`
        : `${n} new badges.`
  return { save, toast: { text, count: n } }
}
