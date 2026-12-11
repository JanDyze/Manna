import { describe, expect, it, vi } from 'vitest'
import { BADGES, earned, isFirstRun, mergeSaved, newBadges, planBadges, shelf, withPat, type BadgeData, type BadgeKey, type Found } from './badges'
import type { BalanceCheck, Budget, Category, Challenge, Debt, Goal, GoalEntry, Tx } from './types'
import { addDays } from './dates'

let n = 0
const id = () => `id${++n}`

const tx = (p: Partial<Tx> & Pick<Tx, 'kind' | 'amount' | 'occurred_on'>): Tx => ({
  id: id(), account_id: 'a1', to_account_id: null, category_id: null, debt_id: null, recurring_id: null, note: null, ...p,
})
const goal = (p: Partial<Goal> = {}): Goal => ({ id: id(), name: 'Bike', target: 1000, target_on: null, icon: 'x', closed_at: null, ...p })
const put = (goal_id: string, amount: number, occurred_on: string): GoalEntry => ({ id: id(), goal_id, amount, occurred_on, note: null })
const debt = (p: Partial<Debt> = {}): Debt => ({
  id: id(), person_id: 'p1', direction: 'i_owe', title: 'Loan from Mike', principal: 1000, started_on: '2026-09-01', due_on: null, note: null, closed_at: null, ...p,
})
const check = (p: Partial<BalanceCheck> = {}): BalanceCheck => ({
  id: id(), checked_on: '2026-10-31', month: '2026-10', account_id: 'a1', recorded: 500, actual: 480, adjustment_id: null, note: null, ...p,
})
const won = (finished: string): Challenge => ({
  id: id(), week_start: '2026-01-05', kind: 'log_daily', params: {}, title: 't', target: 7, usual: null, status: 'won', saved: 0, reward: 1,
  finished_at: `${finished}T12:00:00`,
})
const cat = (name: string, kind: Category['kind'] = 'giving'): Category => ({ id: id(), name, kind, icon: 'x', sort: 0, archived: false })

const data = (p: Partial<BadgeData> = {}): BadgeData => ({
  txs: [], categories: [], goals: [], goalEntries: [], debts: [], balanceChecks: [], budgets: [], challenges: [],
  settings: { user_id: 'u', currency: 'PHP', tithe_percent: 10, onboarded_at: null, badges: {} },
  ...p,
})

const NOW = '2026-12-11'
const get = (d: BadgeData, key: BadgeKey, now = NOW) => earned(d, now).get(key)
const has = (d: BadgeData, key: BadgeKey, now = NOW) => earned(d, now).has(key)
const gift = (on: string, amount = 500, category_id: string | null = null) => tx({ kind: 'giving', amount, occurred_on: on, category_id })
const spend = (on: string, amount = 100) => tx({ kind: 'expense', amount, occurred_on: on })

describe('the list', () => {
  it('has 24 badges, 18 visible and 6 secret, each with a riddle only if secret', () => {
    expect(BADGES).toHaveLength(24)
    expect(new Set(BADGES.map((b) => b.key)).size).toBe(24)
    expect(BADGES.filter((b) => b.secret)).toHaveLength(6)
    for (const b of BADGES) expect(!!b.riddle).toBe(b.secret)
    for (const b of BADGES.filter((x) => x.secret)) expect(b.riddle!.toLowerCase().replace(/[.…,]/g, '')).not.toContain(b.name.toLowerCase())
  })
  it('earns nothing from nothing', () => {
    expect(earned(data(), NOW).size).toBe(0)
  })
  it('never derives pat_pat', () => {
    expect(has(data({ txs: [gift('2026-11-03')] }), 'pat_pat')).toBe(false)
  })
})

describe('first_gift', () => {
  it('is the first giving entry, named in why', () => {
    const church = cat('Church')
    const f = get(data({ categories: [church], txs: [gift('2026-11-10', 100), gift('2026-11-03', 500, church.id)] }), 'first_gift')
    expect(f?.on).toBe('2026-11-03')
    expect(f?.why).toBe('Your first gift: ₱500 to Church, Nov 3')
  })
  it('misses with only expenses', () => {
    expect(has(data({ txs: [spend('2026-11-03')] }), 'first_gift')).toBe(false)
  })
  it('ignores a balance fix', () => {
    expect(has(data({ txs: [tx({ kind: 'giving', amount: 5, occurred_on: '2026-11-03', is_adjustment: true })] }), 'first_gift')).toBe(false)
  })
})

describe('cheerful_giver', () => {
  const days = Array.from({ length: 10 }, (_, i) => addDays('2026-10-01', i * 2))
  it('is the tenth giving entry', () => {
    const f = get(data({ txs: days.map((d) => gift(d)) }), 'cheerful_giver')
    expect(f?.on).toBe(days[9])
    expect(f?.why).toContain('Oct 19')
  })
  it('misses at nine', () => {
    expect(has(data({ txs: days.slice(0, 9).map((d) => gift(d)) }), 'cheerful_giver')).toBe(false)
  })
})

describe('faithful', () => {
  const tithes = cat('Tithe')
  const month = (m: string, given = 100) => [tx({ kind: 'income', amount: 1000, occurred_on: `${m}-02` }), gift(`${m}-05`, given, tithes.id)]
  const three = [...month('2026-08'), ...month('2026-09'), ...month('2026-10')]
  it('needs the tithe given in full three finished months in a row', () => {
    const f = get(data({ categories: [tithes], txs: three }), 'faithful')
    expect(f?.on).toBe('2026-10-31')
    expect(f?.why).toBe('Tithe given in full, Aug to Oct')
  })
  it('misses when one month falls short', () => {
    expect(has(data({ categories: [tithes], txs: [...month('2026-08'), ...month('2026-09', 50), ...month('2026-10')] }), 'faithful')).toBe(false)
  })
  it('misses when the months are not in a row', () => {
    expect(has(data({ categories: [tithes], txs: [...month('2026-07'), ...month('2026-08'), ...month('2026-10')] }), 'faithful')).toBe(false)
  })
  it('ignores the current month', () => {
    const d = data({ categories: [tithes], txs: [...month('2026-09'), ...month('2026-10'), ...month('2026-11')] })
    expect(has(d, 'faithful', '2026-11-20')).toBe(false)
    expect(has(d, 'faithful', '2026-12-01')).toBe(true)
  })
})

describe('christmas_giver', () => {
  it('is a gift on Dec 25', () => {
    const f = get(data({ txs: [gift('2025-12-25')] }), 'christmas_giver')
    expect(f?.on).toBe('2025-12-25')
    expect(f?.why).toContain('₱500')
  })
  it('misses on Dec 24, and for an expense on Dec 25', () => {
    expect(has(data({ txs: [gift('2025-12-24'), spend('2025-12-25')] }), 'christmas_giver')).toBe(false)
  })
})

describe('first_goal', () => {
  it('names the goal, dated by its first entry when no date is kept', () => {
    const g = goal({ name: 'Bike' })
    const f = get(data({ goals: [g], goalEntries: [put(g.id, 50, '2026-10-05')] }), 'first_goal')
    expect(f?.on).toBe('2026-10-05')
    expect(f?.why).toContain('Bike')
  })
  it('uses the goal row created_at when there is one', () => {
    const g = { ...goal(), created_at: new Date(2026, 8, 9, 14, 0).toISOString() }
    expect(get(data({ goals: [g] }), 'first_goal')?.on).toBe('2026-09-09')
  })
  it('misses without goals', () => {
    expect(has(data(), 'first_goal')).toBe(false)
  })
})

describe('goal_reached, three_goals, ahead_of_time', () => {
  const reach = (name: string, on: string, target_on: string | null = null) => {
    const g = goal({ name, target: 1000, target_on })
    return { g, entries: [put(g.id, 400, addDays(on, -10)), put(g.id, 600, on)] }
  }
  it('goal_reached is the day the saved amount crossed the target', () => {
    const r = reach('Bike', '2026-10-20')
    const f = get(data({ goals: [r.g], goalEntries: r.entries }), 'goal_reached')
    expect(f?.on).toBe('2026-10-20')
    expect(f?.why).toBe('Reached it: Bike, ₱1,000 saved')
  })
  it('goal_reached misses a peso short', () => {
    const g = goal()
    expect(has(data({ goals: [g], goalEntries: [put(g.id, 999, '2026-10-01')] }), 'goal_reached')).toBe(false)
  })
  it('three_goals is dated by the third reached', () => {
    const a = reach('A', '2026-08-01')
    const b = reach('B', '2026-09-01')
    const c = reach('C', '2026-10-01')
    const goals = [c.g, a.g, b.g]
    const goalEntries = [...a.entries, ...b.entries, ...c.entries]
    expect(get(data({ goals, goalEntries }), 'three_goals')?.on).toBe('2026-10-01')
    expect(has(data({ goals: goals.slice(1), goalEntries: [...a.entries, ...b.entries] }), 'three_goals')).toBe(false)
  })
  it('ahead_of_time needs the target date kept', () => {
    const early = reach('Early', '2026-10-01', '2026-10-01')
    expect(get(data({ goals: [early.g], goalEntries: early.entries }), 'ahead_of_time')?.why).toBe('Early reached by Oct 1')
    const late = reach('Late', '2026-10-02', '2026-10-01')
    expect(has(data({ goals: [late.g], goalEntries: late.entries }), 'ahead_of_time')).toBe(false)
    const none = reach('Open', '2026-10-02')
    expect(has(data({ goals: [none.g], goalEntries: none.entries }), 'ahead_of_time')).toBe(false)
  })
})

describe('clean_slate and all_square', () => {
  it('clean_slate: a debt closed, by its closed_at day', () => {
    const d = debt({ closed_at: new Date(2026, 10, 3, 15, 0).toISOString() })
    const f = get(data({ debts: [d] }), 'clean_slate')
    expect(f?.on).toBe('2026-11-03')
    expect(f?.why).toBe('Paid off: Loan from Mike')
  })
  it('clean_slate: a debt paid off, by its last payment', () => {
    const d = debt()
    const txs = [tx({ kind: 'debt_out', amount: 400, occurred_on: '2026-10-01', debt_id: d.id }), tx({ kind: 'debt_out', amount: 600, occurred_on: '2026-10-15', debt_id: d.id })]
    expect(get(data({ debts: [d], txs }), 'clean_slate')?.on).toBe('2026-10-15')
  })
  it('clean_slate misses a part-paid debt', () => {
    const d = debt()
    expect(has(data({ debts: [d], txs: [tx({ kind: 'debt_out', amount: 999, occurred_on: '2026-10-01', debt_id: d.id })] }), 'clean_slate')).toBe(false)
  })
  it('all_square needs a debt ever, and none open', () => {
    expect(has(data(), 'all_square')).toBe(false)
    const a = debt({ closed_at: '2026-10-01' })
    const b = debt({ closed_at: '2026-11-01' })
    expect(get(data({ debts: [a, b] }), 'all_square')?.on).toBe('2026-11-01')
    expect(has(data({ debts: [a, debt()] }), 'all_square')).toBe(false)
  })
  it('all_square leaves out a debt that only starts after today', () => {
    const a = debt({ closed_at: '2026-10-01' })
    const later = debt({ started_on: '2026-12-20' })
    expect(get(data({ debts: [a, later] }), 'all_square')?.on).toBe('2026-10-01')
    expect(has(data({ debts: [later] }), 'all_square')).toBe(false)
    expect(has(data({ debts: [a, later] }), 'all_square', '2026-12-20')).toBe(false)
  })
})

describe('week_logged and month_logged', () => {
  const run = (from: string, len: number) => Array.from({ length: len }, (_, i) => spend(addDays(from, i)))
  it('a week is 7 days in a row, dated the seventh', () => {
    expect(get(data({ txs: run('2026-11-01', 7) }), 'week_logged')?.on).toBe('2026-11-07')
  })
  it('misses at 6 days, or with a gap', () => {
    expect(has(data({ txs: run('2026-11-01', 6) }), 'week_logged')).toBe(false)
    expect(has(data({ txs: [...run('2026-11-01', 3), ...run('2026-11-05', 4)] }), 'week_logged')).toBe(false)
  })
  it('does not count balance fixes as logging', () => {
    const fixes = run('2026-11-01', 7).map((t) => ({ ...t, is_adjustment: true }))
    expect(has(data({ txs: fixes }), 'week_logged')).toBe(false)
  })
  it('a month is 30 days in a row', () => {
    expect(get(data({ txs: run('2026-10-01', 30) }), 'month_logged')?.on).toBe('2026-10-30')
    expect(has(data({ txs: run('2026-10-01', 29) }), 'month_logged')).toBe(false)
  })
})

describe('first_check, to_the_peso, zero', () => {
  it('first_check is the earliest check', () => {
    const f = get(data({ balanceChecks: [check({ checked_on: '2026-11-30' }), check({ checked_on: '2026-10-31' })] }), 'first_check')
    expect(f?.on).toBe('2026-10-31')
    expect(has(data(), 'first_check')).toBe(false)
  })
  it('to_the_peso needs recorded equal to actual', () => {
    const f = get(data({ balanceChecks: [check({ recorded: 480, actual: 480.01 }), check({ checked_on: '2026-11-30', recorded: 300, actual: 300 })] }), 'to_the_peso')
    expect(f?.on).toBe('2026-11-30')
    expect(has(data({ balanceChecks: [check({ recorded: 480, actual: 481 })] }), 'to_the_peso')).toBe(false)
  })
  it('zero needs an actual of exactly 0', () => {
    expect(get(data({ balanceChecks: [check({ actual: 0 })] }), 'zero')?.on).toBe('2026-10-31')
    expect(has(data({ balanceChecks: [check({ actual: 1 })] }), 'zero')).toBe(false)
  })
})

describe('under_budget', () => {
  const food = cat('Food', 'expense')
  const budgets: Budget[] = [{ id: id(), category_id: food.id, amount: 1000 }]
  it('a finished month with budgets, spending within the total', () => {
    const f = get(data({ categories: [food], budgets, txs: [spend('2026-10-05', 600), spend('2026-10-20', 400)] }), 'under_budget')
    expect(f?.on).toBe('2026-10-31')
    expect(f?.why).toBe('₱1,000 spent of ₱1,000 in Oct')
  })
  it('misses a peso over', () => {
    expect(has(data({ categories: [food], budgets, txs: [spend('2026-10-05', 1001)] }), 'under_budget')).toBe(false)
  })
  it('ignores the month still going, and has no budgets to keep within', () => {
    expect(has(data({ budgets, txs: [spend('2026-12-05', 100)] }), 'under_budget')).toBe(false)
    expect(has(data({ txs: [spend('2026-10-05', 100)] }), 'under_budget')).toBe(false)
  })
  it('counts spending like monthTotals: no fixes, only my share of a split', () => {
    const txs = [
      spend('2026-10-05', 900),
      tx({ kind: 'expense', amount: 500, occurred_on: '2026-10-06', is_adjustment: true }),
    ]
    expect(has(data({ budgets, txs }), 'under_budget')).toBe(true)
    // a split expense is stored as my share, so 900 + 150 > 1000 misses
    expect(has(data({ budgets, txs: [...txs, spend('2026-10-07', 150)] }), 'under_budget')).toBe(false)
  })
})

describe('challenge wins', () => {
  const wins = (k: number) => Array.from({ length: k }, (_, i) => won(addDays('2026-02-01', i * 7)))
  const lost = { ...won('2026-01-01'), status: 'missed' as const }
  it('first_win', () => {
    expect(get(data({ challenges: wins(1) }), 'first_win')?.on).toBe('2026-02-01')
    expect(has(data({ challenges: [lost] }), 'first_win')).toBe(false)
  })
  it('four_wins is the fourth win', () => {
    expect(get(data({ challenges: [...wins(4), lost] }), 'four_wins')?.on).toBe('2026-02-22')
    expect(has(data({ challenges: [...wins(3), lost] }), 'four_wins')).toBe(false)
  })
  it('camp_complete is the twelfth', () => {
    expect(get(data({ challenges: wins(12) }), 'camp_complete')?.on).toBe('2026-04-19')
    expect(has(data({ challenges: wins(11) }), 'camp_complete')).toBe(false)
  })
})

describe('sevens', () => {
  it('an entry of exactly 777', () => {
    expect(get(data({ txs: [spend('2026-11-02', 777)] }), 'sevens')?.on).toBe('2026-11-02')
    expect(has(data({ txs: [spend('2026-11-02', 777.5), spend('2026-11-02', 770)] }), 'sevens')).toBe(false)
  })
})

describe('night_owl', () => {
  const at = (h: number, m = 0) => ({ ...spend('2026-11-02', 50), created_at: new Date(2026, 10, 3, h, m).toISOString() })
  it('uses the local time of created_at, 00:00 to 03:59', () => {
    expect(get(data({ txs: [at(0, 0)] }), 'night_owl')?.on).toBe('2026-11-03')
    expect(has(data({ txs: [at(3, 59)] }), 'night_owl')).toBe(true)
  })
  it('misses at 04:00 and at 23:59', () => {
    expect(has(data({ txs: [at(4, 0), at(23, 59)] }), 'night_owl')).toBe(false)
  })
  it('takes the earliest by the moment, not by how the stamp is written, on the local day (not the UTC one)', () => {
    vi.stubEnv('TZ', 'Asia/Manila')
    try {
      // 01:30 on Nov 3 in Manila is 17:30 on Nov 2 in UTC; the later one (02:45 Manila) is written in UTC, so its
      // text sorts first even though it came after
      const early = { ...spend('2026-11-03', 50), created_at: '2026-11-03T01:30:00+08:00' }
      const later = { ...spend('2026-11-03', 50), created_at: '2026-11-02T18:45:00.000Z' }
      const f = get(data({ txs: [later, early] }), 'night_owl')
      expect(f?.on).toBe('2026-11-03')
      expect(f?.why).toMatch(/^An entry at 1:30\sAM$/)
    } finally {
      vi.unstubAllEnvs()
    }
  })
})

describe('sabbath', () => {
  // Nov 1, 2026 is a Sunday
  it('a past Sunday with no expense, after the first entry ever', () => {
    const f = get(data({ txs: [spend('2026-11-03'), spend('2026-11-08', 20)] }), 'sabbath')
    expect(f?.on).toBe('2026-11-15')
  })
  it('does not count the Sunday of the first entry, nor one before it', () => {
    expect(has(data({ txs: [spend('2026-11-08')] }), 'sabbath', '2026-11-12')).toBe(false)
  })
  it('does not count a Sunday that has not passed yet', () => {
    expect(has(data({ txs: [spend('2026-11-03')] }), 'sabbath', '2026-11-08')).toBe(false)
    expect(has(data({ txs: [spend('2026-11-03')] }), 'sabbath', '2026-11-09')).toBe(true)
  })
  it('an expense on the Sunday spoils it, but a balance fix does not', () => {
    const base = [spend('2026-11-03'), spend('2026-11-08'), spend('2026-11-15')]
    expect(has(data({ txs: base }), 'sabbath', '2026-11-16')).toBe(false)
    const fixed = [spend('2026-11-03'), { ...spend('2026-11-08'), is_adjustment: true }]
    expect(get(data({ txs: fixed }), 'sabbath', '2026-11-16')?.on).toBe('2026-11-08')
  })
  it('needs an entry first', () => {
    expect(has(data(), 'sabbath')).toBe(false)
  })
})

describe('loaves', () => {
  const entry = (items: string[], note: string | null = null) =>
    tx({ kind: 'expense', amount: 100, occurred_on: '2026-11-02', note, items: items.map((name) => ({ name, amount: null, category_id: null })) })
  it('needs bread and fish in one entry, case-insensitive', () => {
    expect(get(data({ txs: [entry(['Pandesal', 'TUNA'])] }), 'loaves')?.on).toBe('2026-11-02')
    expect(has(data({ txs: [entry(['loaf of bread', 'sardines'])] }), 'loaves')).toBe(true)
    expect(has(data({ txs: [entry(['tinapay', 'bangus'])] }), 'loaves')).toBe(true)
    expect(has(data({ txs: [entry(['bread', 'tilapia'])] }), 'loaves')).toBe(true)
    expect(has(data({ txs: [entry(['bread', 'isda'])] }), 'loaves')).toBe(true)
  })
  it('reads plurals: fishes, breads, loaves', () => {
    expect(has(data({ txs: [entry([], 'five loaves and two fishes')] }), 'loaves')).toBe(true)
    expect(has(data({ txs: [entry(['Breads', 'Fishes'])] }), 'loaves')).toBe(true)
    expect(has(data({ txs: [entry(['breads', 'fish'])] }), 'loaves')).toBe(true)
  })
  it('reads the note as well', () => {
    expect(has(data({ txs: [entry([], 'bread and fish for lunch')] }), 'loaves')).toBe(true)
    expect(has(data({ txs: [entry(['pandesal'], 'tuna')] }), 'loaves')).toBe(true)
  })
  it('misses with only one, or when they are in different entries', () => {
    expect(has(data({ txs: [entry(['bread', 'milk'])] }), 'loaves')).toBe(false)
    expect(has(data({ txs: [entry(['bread']), entry(['fish'])] }), 'loaves')).toBe(false)
    expect(has(data({ txs: [entry(['breadcrumbs', 'fishball'])] }), 'loaves')).toBe(false)
    expect(has(data({ txs: [entry(['breadsticks', 'fishesque'])] }), 'loaves')).toBe(false)
  })
})

describe('entries dated after now', () => {
  it('earn nothing yet', () => {
    expect(has(data({ txs: [gift('2026-12-12')] }), 'first_gift')).toBe(false)
  })
})

describe('keeping them', () => {
  const found = earned(data({ txs: [gift('2026-11-03')], balanceChecks: [check()] }), NOW)
  it('newBadges are the found ones not saved, in shelf order', () => {
    expect(newBadges({}, found).map((b) => b.key)).toEqual(['first_gift', 'first_check', 'sabbath'])
    expect(newBadges({ first_gift: '2026-11-03' }, found)).toEqual([{ key: 'first_check', on: '2026-10-31' }, { key: 'sabbath', on: '2026-11-08' }])
    expect(newBadges({ first_gift: 'x', first_check: 'y', sabbath: 'z' }, found)).toEqual([])
  })
  it('a saved badge stays even when it is no longer found', () => {
    expect(newBadges({ all_square: '2026-10-01' }, new Map())).toEqual([])
  })
  it('isFirstRun is an empty map', () => {
    expect(isFirstRun({})).toBe(true)
    expect(isFirstRun({ first_gift: '2026-11-03' })).toBe(false)
  })
  it('mergeSaved: the database\'s whole map over this device\'s copy', () => {
    // another page saved four_wins meanwhile: it arrives with the returned map, and nothing here is lost
    expect(mergeSaved({ first_gift: '2026-11-03' }, { first_gift: '2026-11-03', four_wins: '2026-12-01', pat_pat: '2026-12-11' })).toEqual({
      first_gift: '2026-11-03', four_wins: '2026-12-01', pat_pat: '2026-12-11',
    })
    expect(mergeSaved(undefined, { pat_pat: '2026-12-11' })).toEqual({ pat_pat: '2026-12-11' })
    expect(mergeSaved({ first_gift: '2026-11-03' }, { first_gift: '2026-11-02' })).toEqual({ first_gift: '2026-11-02' })
  })
})

describe('the shelf', () => {
  const found = earned(data({ txs: [gift('2026-11-03')], balanceChecks: [check()] }), NOW)
  const at = (s: ReturnType<typeof shelf>, key: BadgeKey) => s.find((b) => b.def.key === key)!
  it('lists all 24 in shelf order', () => {
    expect(shelf({}, found).map((b) => b.def.key)).toEqual(BADGES.map((b) => b.key))
  })
  it('found ones are earned with their day and why; the rest are locked, or secret if secret', () => {
    const s = shelf({}, found)
    expect(at(s, 'first_gift')).toMatchObject({ state: 'earned', on: '2026-11-03' })
    expect(at(s, 'first_gift').why).toMatch(/first gift/)
    expect(at(s, 'cheerful_giver')).toEqual({ def: BADGES[1], state: 'locked' })
    expect(at(s, 'sevens').state).toBe('secret')
    expect(at(s, 'sabbath').state).toBe('earned')
  })
  it('a saved day wins, and a saved badge no longer found keeps just its day', () => {
    const s = shelf({ first_gift: '2026-11-01', all_square: '2026-10-01', pat_pat: '2026-12-01' }, found)
    expect(at(s, 'first_gift')).toMatchObject({ state: 'earned', on: '2026-11-01' })
    expect(at(s, 'all_square')).toEqual({ def: at(s, 'all_square').def, state: 'earned', on: '2026-10-01' })
    expect(at(s, 'pat_pat')).toMatchObject({ state: 'earned', on: '2026-12-01' })
  })
  it('an older database (nothing saved) shows only what is found', () => {
    const s = shelf(undefined, found)
    expect(s.filter((b) => b.state === 'earned').map((b) => b.def.key)).toEqual(['first_gift', 'first_check', 'sabbath'])
  })
})

describe('planBadges', () => {
  const f = (on: string): Found => ({ on, why: '' })
  const found = (entries: [BadgeKey, string][]) => new Map(entries.map(([k, on]) => [k, f(on)]))

  it('saves and says nothing on an older database', () => {
    expect(planBadges(undefined, found([['first_gift', '2026-11-03']]), NOW)).toEqual({ save: null, toast: null })
  })
  it('does nothing when everything found is already kept', () => {
    expect(planBadges({ first_gift: '2026-11-01' }, found([['first_gift', '2026-11-03']]), NOW)).toEqual({ save: null, toast: null })
    expect(planBadges({}, new Map(), NOW)).toEqual({ save: null, toast: null })
  })
  it('names one new badge, keeping what was saved and its found day', () => {
    const p = planBadges({ first_gift: '2026-11-01' }, found([['first_gift', '2026-11-03'], ['sevens', '2026-12-10']]), NOW)
    expect(p.save).toEqual({ first_gift: '2026-11-01', sevens: '2026-12-10' })
    expect(p.toast).toEqual({ text: 'A badge: Seven sevens.', count: 1 })
  })
  it('counts several new ones in one toast', () => {
    const p = planBadges({ first_gift: '2026-11-01' }, found([['cheerful_giver', '2026-12-10'], ['first_check', '2026-12-10'], ['to_the_peso', '2026-12-10']]), NOW)
    expect(Object.keys(p.save!)).toEqual(['first_gift', 'cheerful_giver', 'first_check', 'to_the_peso'])
    expect(p.toast).toEqual({ text: '3 new badges.', count: 3 })
  })
  it('the first time, puts everything already earned on the shelf with one "found" toast', () => {
    const all = found([['first_gift', '2026-11-03'], ['first_check', '2026-11-30'], ['to_the_peso', '2026-11-30'], ['first_win', '2026-11-08']])
    const p = planBadges({}, all, NOW)
    expect(p.save).toEqual({ first_gift: '2026-11-03', first_check: '2026-11-30', to_the_peso: '2026-11-30', first_win: '2026-11-08' })
    expect(p.toast).toEqual({ text: "KATY found 4 badges you'd already earned.", count: 4 })
  })
  it('the first time with just one, or with only today’s, it is simply new', () => {
    expect(planBadges({}, found([['first_gift', '2026-11-03']]), NOW).toast?.text).toBe('A badge: First fruits.')
    expect(planBadges({}, found([['first_gift', NOW], ['sevens', NOW]]), NOW).toast?.text).toBe('2 new badges.')
  })
  it('never takes a saved badge away', () => {
    const p = planBadges({ all_square: '2026-10-01' }, found([['first_gift', '2026-11-03']]), NOW)
    expect(p.save).toEqual({ all_square: '2026-10-01', first_gift: '2026-11-03' })
  })
  it('a pat adds pat_pat to what is found, once', () => {
    const base = found([['first_gift', '2026-11-03']])
    expect(withPat(base, null)).toBe(base)
    const patted = withPat(base, '2026-12-11')
    expect(patted.get('pat_pat')?.on).toBe('2026-12-11')
    expect(base.has('pat_pat')).toBe(false)
    expect(planBadges({ first_gift: '2026-11-03' }, patted, NOW).toast?.text).toBe('A badge: Pat pat.')
  })
})

describe('the demo (?mock)', () => {
  it('has everything its entries earn saved already, so opening it announces nothing', async () => {
    const { mockData } = await import('./mock')
    const { today } = await import('./dates')
    const d = mockData()
    const found = earned(
      { txs: d.transactions, categories: d.categories, goals: d.goals, goalEntries: d.goal_entries, debts: d.debts, balanceChecks: d.balance_checks, budgets: d.budgets, challenges: d.challenges, settings: d.settings },
      today(),
    )
    expect(found.size).toBeGreaterThan(0)
    expect(planBadges(d.settings.badges, found, today())).toEqual({ save: null, toast: null })
  })
})

describe("KATY's view of the badges", () => {
  it('counts what is on the shelf and names the newest', async () => {
    const { mockData } = await import('./mock')
    const { badgeContext } = await import('./katyReads')
    const { today } = await import('./dates')
    const d = mockData()
    const c = badgeContext(d, today())
    const days = Object.values(d.settings.badges!).sort()
    expect(c.of).toBe(24)
    expect(c.earned).toBe(Object.keys(d.settings.badges!).length)
    expect(c.newest?.on).toBe(days.at(-1))
    expect(BADGES.some((b) => b.name === c.newest?.name)).toBe(true)
  })
  it('has none to name with nothing earned, and counts a pat kept on the device', async () => {
    const { mockData } = await import('./mock')
    const { badgeContext } = await import('./katyReads')
    const d = mockData()
    const bare = { ...d, transactions: [], goals: [], goal_entries: [], debts: [], balance_checks: [], budgets: [], challenges: [], settings: { ...d.settings, badges: {} } }
    expect(badgeContext(bare, NOW)).toEqual({ earned: 0, of: 24, newest: null })
    expect(badgeContext(bare, NOW, '2026-12-10')).toEqual({ earned: 1, of: 24, newest: { name: 'Pat pat', on: '2026-12-10' } })
  })
})
