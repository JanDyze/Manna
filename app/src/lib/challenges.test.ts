import { describe, expect, it } from 'vitest'
import { ACC, CAT, baseData } from './testing'
import { addDays } from './dates'
import type { Data } from './store'
import type { Challenge, Tx } from './types'
import { CAMP_ITEMS, PALMS, campCount, canTake, keptTotal, offers, progress, rewardFor, settle, thisWeek, usualWeeks, weekEnd, weekOf } from './challenges'

const W = '2026-12-07' // a Monday
const FIRST = '2026-10-12' // the Monday 8 weeks before W
let n = 0

function tx(day: string, amount: number, extra: Partial<Tx> = {}): Tx {
  return { id: `t${++n}`, kind: 'expense', amount, occurred_on: day, account_id: ACC.wallet, to_account_id: null, category_id: null, debt_id: null, recurring_id: null, note: null, ...extra }
}

/** Data whose first entry is long enough ago that all 8 weeks before W count as history. */
function seasoned(): Data {
  const d = baseData()
  d.transactions.push(tx('2026-10-01', 1, { kind: 'income', category_id: CAT.incomeOther }))
  return d
}

/** The Wednesday of the i-th week (0 = oldest) of the 8 before W. */
const wed = (i: number) => addDays(FIRST, 7 * i + 2)

function spendWeekly(d: Data, amounts: number[], extra: Partial<Tx>) {
  amounts.forEach((a, i) => a > 0 && d.transactions.push(tx(wed(i), a, extra)))
}

function ch(p: Partial<Challenge>): Challenge {
  return { id: 'c1', week_start: W, kind: 'trim_category', params: {}, title: 't', target: null, usual: null, status: 'active', saved: null, reward: null, finished_at: null, ...p }
}

const food = (d: Data, amounts: number[]) => spendWeekly(d, amounts, { category_id: CAT.food })
const kinds = (d: Data, last?: Challenge['kind']) => offers(d, W, last).map((o) => o.kind)

describe('weeks', () => {
  it('weekOf gives the Monday', () => {
    expect(weekOf('2026-12-10')).toBe('2026-12-07')
    expect(weekOf('2026-12-07')).toBe('2026-12-07')
    expect(weekOf('2026-12-13')).toBe('2026-12-07')
    expect(weekEnd('2026-12-07')).toBe('2026-12-13')
  })
  it('canTake is Monday to Thursday', () => {
    expect(['2026-12-07', '2026-12-10'].every((d) => canTake(W, d))).toBe(true)
    expect(['2026-12-11', '2026-12-13', '2026-12-14', '2026-12-06'].some((d) => canTake(W, d))).toBe(false)
  })
})

describe('usual', () => {
  it('is the median of 8 weeks, ignoring the week itself', () => {
    const d = seasoned()
    food(d, [1000, 1500, 1500, 2000, 1500, 1500, 1000, 1500])
    d.transactions.push(tx('2026-12-07', 5000, { category_id: CAT.food }), tx('2026-12-09', 5000, { category_id: CAT.food }))
    const o = offers(d, W).find((x) => x.kind === 'trim_category')!
    expect(o.usual).toBe(1500)
    expect(o.target).toBe(1200)
  })
  it('counts history from the first real entry, not a balance fix', () => {
    const d = baseData()
    d.transactions.push(tx('2026-10-01', 2000, { kind: 'income', is_adjustment: true }))
    d.transactions.push(tx(wed(6), 900, { category_id: CAT.food }), tx(wed(7), 900, { category_id: CAT.food }))
    expect(usualWeeks(d, W, (t) => (t.kind === 'expense' ? t.amount : 0))).toEqual([900, 900])
    expect(offers(d, W).find((x) => x.kind === 'trim_category')?.usual).toBe(900)
  })
  it('counts empty weeks as 0', () => {
    const d = seasoned()
    food(d, [0, 0, 0, 0, 900, 900, 900, 900])
    const o = offers(d, W).find((x) => x.kind === 'trim_category')!
    expect(o.usual).toBe(450)
    expect(o.target).toBe(350)
  })
})

describe('boundaries', () => {
  /** the trim offer's usual for food, given extra entries on top of a seasoned person */
  const usualOf = (txs: Tx[]) => {
    const d = seasoned()
    d.transactions.push(...txs)
    return offers(d, W).find((x) => x.kind === 'trim_category')?.usual
  }
  const f = (day: string, amount: number) => tx(day, amount, { category_id: CAT.food })
  it('counts an entry 56 days before the Monday, not 57 or on the Monday', () => {
    // three recent weeks of 1000: median of 8 is 0 (not offered); a fourth non-zero week makes it 500
    const recent = [5, 6, 7].map((i) => f(wed(i), 1000))
    expect(usualOf(recent)).toBeUndefined()
    expect(usualOf([...recent, f(addDays(W, -56), 1000)])).toBe(500)
    expect(usualOf([...recent, f(addDays(W, -57), 1000)])).toBeUndefined()
    expect(usualOf([...recent, f(W, 1000)])).toBeUndefined()
  })
  it('puts a Sunday in its own week and the Monday outside history', () => {
    const c = ch({ kind: 'trim_category', params: { category_id: CAT.food }, target: 1200 })
    const d = seasoned()
    d.transactions.push(f(addDays(W, 6), 700), f(addDays(W, 7), 900), f(addDays(W, -1), 300))
    expect(progress(c, d, addDays(W, 6)).value).toBe(700)
  })
  it('wins a trim exactly at the target', () => {
    const c = ch({ kind: 'trim_category', params: { category_id: CAT.food }, target: 1200, usual: 1500 })
    const d = seasoned()
    d.transactions.push(f('2026-12-08', 1200))
    expect(progress(c, d, '2026-12-14')).toMatchObject({ state: 'won', done: true })
  })
  it('takes the median over fewer than 8 history weeks', () => {
    const d = baseData()
    d.transactions.push(f(addDays(W, -21), 600), f(addDays(W, -14), 900), f(addDays(W, -7), 300))
    expect(offers(d, W).find((x) => x.kind === 'trim_category')?.usual).toBe(600)
  })
  it('counts history-only expenses as spending', () => {
    const hist = Array.from({ length: 8 }, (_, i) => tx(wed(i), 500, { category_id: CAT.food, affects_balance: false }))
    expect(usualOf(hist)).toBe(500)
  })
})

describe('titles', () => {
  it('never pass 80 characters', () => {
    const long = 'J'.repeat(100)
    const d = seasoned()
    d.places.push({ id: 'pl-long', name: long, note: null })
    spendWeekly(d, Array(8).fill(300), { category_id: CAT.food, place_id: 'pl-long' })
    const o = offers(d, W).find((x) => x.kind === 'skip_place')!
    expect(o.title.length).toBeLessThanOrEqual(80)
    expect(o.title.startsWith('No JJJ')).toBe(true)
    expect(o.title.endsWith('… this week')).toBe(true)
    const g = seasoned()
    g.goals.push({ id: 'g1', name: long, target: 5000, target_on: null, icon: 'star', closed_at: null })
    expect(offers(g, W).find((x) => x.kind === 'goal_push')!.title.length).toBeLessThanOrEqual(80)
  })
})

describe('trim_category', () => {
  it('is offered for a top-3 category with usual of at least 300', () => {
    const d = seasoned()
    food(d, Array(8).fill(1500))
    const o = offers(d, W).find((x) => x.kind === 'trim_category')!
    expect(o.params).toEqual({ category_id: CAT.food })
    expect(o.title).toBe('Food under ₱1,200 this week')
    expect(o.why).toBe('You usually spend ₱1,500 a week on food.')
  })
  it('is not offered under 300', () => {
    const d = seasoned()
    food(d, Array(8).fill(250))
    expect(kinds(d)).not.toContain('trim_category')
  })
  it('is not offered outside the top 3', () => {
    const d = seasoned()
    d.categories.push({ id: 'c4', name: 'Fun', kind: 'expense', icon: 'dot', sort: 9, archived: false })
    food(d, Array(8).fill(1000))
    spendWeekly(d, Array(8).fill(900), { category_id: CAT.groceries })
    spendWeekly(d, Array(8).fill(800), { category_id: CAT.other })
    spendWeekly(d, Array(8).fill(700), { category_id: 'c4' })
    const o = offers(d, W).filter((x) => x.kind === 'trim_category')
    expect(o.map((x) => x.params.category_id)).not.toContain('c4')
  })
  const c = ch({ kind: 'trim_category', params: { category_id: CAT.food }, target: 1200, usual: 1500 })
  it('reads this week, wins at the end and saves the difference', () => {
    const d = seasoned()
    d.transactions.push(tx('2026-12-08', 640, { category_id: CAT.food }))
    const p = progress(c, d, '2026-12-10')
    expect(p).toMatchObject({ state: 'on', value: 640, target: 1200, daysLeft: 3, done: false, line: '₱640 of ₱1,200 · 3 days left' })
    expect(progress(c, d, '2026-12-14')).toMatchObject({ state: 'won', done: true })
    expect(settle(c, d, '2026-12-10', 0)).toBeNull()
    expect(settle(c, d, '2026-12-14', 4)).toMatchObject({ status: 'won', saved: 860, reward: 5, finished_at: expect.any(String) })
  })
  it('is lost mid-week when over, and back on once the entry is removed', () => {
    const d = seasoned()
    const big = tx('2026-12-09', 800, { category_id: CAT.food })
    d.transactions.push(tx('2026-12-08', 640, { category_id: CAT.food }), big)
    expect(progress(c, d, '2026-12-10')).toMatchObject({ state: 'lost', done: false })
    d.transactions = d.transactions.filter((t) => t !== big)
    expect(progress(c, d, '2026-12-10')).toMatchObject({ state: 'on', done: false })
  })
  it('settles as missed at the end when over', () => {
    const d = seasoned()
    d.transactions.push(tx('2026-12-08', 1300, { category_id: CAT.food }))
    expect(progress(c, d, '2026-12-14')).toMatchObject({ state: 'lost', done: true })
    expect(settle(c, d, '2026-12-14', 2)).toMatchObject({ status: 'missed', saved: null, reward: null })
  })
  it('counts only expenses', () => {
    const d = seasoned()
    d.transactions.push(tx('2026-12-08', 5000, { kind: 'giving', category_id: CAT.food }))
    expect(progress(c, d, '2026-12-10').value).toBe(0)
  })
})

describe('skip_place', () => {
  const place = (d: Data) => d.places.push({ id: 'pl-jb', name: 'Jollibee', note: null })
  const atJb = (d: Data, amounts: number[]) => spendWeekly(d, amounts, { category_id: CAT.food, place_id: 'pl-jb' })
  it('needs 4 of 8 weeks and a usual of 150', () => {
    const a = seasoned()
    place(a)
    atJb(a, [300, 300, 300, 0, 0, 0, 0, 0])
    expect(kinds(a)).not.toContain('skip_place')
    const b = seasoned()
    place(b)
    atJb(b, [300, 300, 300, 300, 0, 0, 0, 0])
    const o = offers(b, W).find((x) => x.kind === 'skip_place')!
    expect(o.usual).toBe(150)
    expect(o.title).toBe('No Jollibee this week')
    const c = seasoned()
    place(c)
    atJb(c, Array(8).fill(100))
    expect(kinds(c)).not.toContain('skip_place')
  })
  const c = ch({ kind: 'skip_place', params: { place_id: 'pl-jb' }, usual: 300 })
  it('is on while nothing is spent there and wins at the end, saving the usual', () => {
    const d = seasoned()
    place(d)
    expect(progress(c, d, '2026-12-10')).toMatchObject({ state: 'on', line: 'No Jollibee so far · 3 days left' })
    expect(progress(c, d, '2026-12-14')).toMatchObject({ state: 'won', done: true })
    expect(settle(c, d, '2026-12-14', 0)).toMatchObject({ status: 'won', saved: 300, reward: 1 })
  })
  it('is lost on any spending there', () => {
    const d = seasoned()
    place(d)
    d.transactions.push(tx('2026-12-08', 20, { place_id: 'pl-jb' }))
    expect(progress(c, d, '2026-12-10')).toMatchObject({ state: 'lost', done: false, line: 'Jollibee on Tuesday. Next week, then.' })
    expect(settle(c, d, '2026-12-14', 0)).toMatchObject({ status: 'missed' })
  })
})

describe('no_spend_days', () => {
  /** every week spends on `days` days, 700 a week in all */
  function usualDays(days: number) {
    const d = seasoned()
    for (let w = 0; w < 8; w++) for (let k = 0; k < days; k++) d.transactions.push(tx(addDays(FIRST, 7 * w + k), 700 / days))
    return d
  }
  it('targets the usual no-spend days plus one, between 1 and 4', () => {
    const o = (d: Data) => offers(d, W).find((x) => x.kind === 'no_spend_days')!
    expect(o(usualDays(4))).toMatchObject({ target: 4, usual: 100, params: { days: 4 } })
    expect(o(usualDays(5)).target).toBe(3)
    expect(o(usualDays(7)).target).toBe(1)
    expect(o(seasoned()).target).toBe(4)
  })
  it('counts a day with only a transfer, and wins at the end', () => {
    const d = seasoned()
    const c = ch({ kind: 'no_spend_days', params: { days: 2 }, target: 2, usual: 100 })
    d.transactions.push(tx('2026-12-07', 50), tx('2026-12-09', 500, { kind: 'transfer', to_account_id: ACC.gcash }))
    expect(progress(c, d, '2026-12-10')).toMatchObject({ state: 'on', value: 2, line: '2 of 2 no-spend days', done: false })
    expect(progress(c, d, '2026-12-14')).toMatchObject({ state: 'won', value: 6, done: true })
    expect(settle(c, d, '2026-12-14', 0)).toMatchObject({ status: 'won', saved: 200 })
  })
  it('is missed when there are too few', () => {
    const d = seasoned()
    for (let k = 0; k < 7; k++) d.transactions.push(tx(addDays(W, k), 10))
    const c = ch({ kind: 'no_spend_days', target: 1 })
    expect(settle(c, d, '2026-12-14', 0)).toMatchObject({ status: 'missed' })
  })
})

describe('goal_push', () => {
  const goal = (d: Data, over: Partial<Data['goals'][0]> = {}) => d.goals.push({ id: 'g1', name: 'Emergency fund', target: 5000, target_on: null, icon: 'star', closed_at: null, ...over })
  const put = (d: Data, amount: number, day = '2026-11-20') => d.goal_entries.push({ id: `ge${++n}`, goal_id: 'g1', amount, occurred_on: day, note: null })
  const target = (d: Data) => offers(d, W).find((x) => x.kind === 'goal_push')?.target
  it('takes 5% of what is left, with no deadline', () => {
    const d = seasoned()
    goal(d)
    put(d, 1000)
    expect(target(d)).toBe(200)
  })
  it('spreads what is left over the weeks to the deadline', () => {
    const d = seasoned()
    goal(d, { target_on: '2026-12-31' })
    put(d, 1000)
    expect(target(d)).toBe(1000)
  })
  it('clamps to 100 and to what is left, in steps of 50', () => {
    const a = seasoned()
    goal(a, { target: 1500 })
    expect(target(a)).toBe(100)
    const b = seasoned()
    goal(b, { target: 80 })
    expect(target(b)).toBe(80)
    const c = seasoned()
    goal(c, { target: 3030 })
    expect(target(c)).toBe(150)
  })
  it('is not offered for a closed or reached goal', () => {
    const a = seasoned()
    goal(a, { closed_at: '2026-11-01T00:00:00Z' })
    expect(target(a)).toBeUndefined()
    const b = seasoned()
    goal(b)
    put(b, 5000)
    expect(target(b)).toBeUndefined()
  })
  const c = ch({ kind: 'goal_push', params: { goal_id: 'g1' }, target: 500 })
  it('counts the net put in this week and wins as soon as it is reached', () => {
    const d = seasoned()
    goal(d)
    put(d, 300, '2026-12-08')
    expect(progress(c, d, '2026-12-09')).toMatchObject({ state: 'on', value: 300, done: false, line: '₱300 of ₱500 in Emergency fund' })
    put(d, -100, '2026-12-09')
    expect(progress(c, d, '2026-12-09').value).toBe(200)
    put(d, 400, '2026-12-09')
    expect(progress(c, d, '2026-12-09')).toMatchObject({ state: 'won', value: 600, done: true })
    expect(settle(c, d, '2026-12-09', 7)).toMatchObject({ status: 'won', saved: 600, reward: 8 })
  })
  it('is lost at the end if short', () => {
    const d = seasoned()
    goal(d)
    expect(progress(c, d, '2026-12-14')).toMatchObject({ state: 'lost', done: true })
  })
})

describe('settle_up', () => {
  function owed(d: Data, over: Partial<Data['debts'][0]> = {}) {
    d.people.push({ id: 'p-mike', name: 'Mike', note: null })
    d.debts.push({ id: 'd1', person_id: 'p-mike', direction: 'owed_to_me', kind: 'split', title: 'Dinner', principal: 250, started_on: '2026-12-01', due_on: null, note: null, closed_at: null, ...over })
  }
  const c = ch({ kind: 'settle_up', params: { debt_id: 'd1' }, target: 250 })
  it('is offered for an open split IOU owed to me only', () => {
    const a = seasoned()
    owed(a)
    const o = offers(a, W).find((x) => x.kind === 'settle_up')!
    expect(o.title).toBe("Get Mike's ₱250 back")
    expect(o.params).toEqual({ debt_id: 'd1' })
    for (const over of [{ direction: 'i_owe' as const }, { kind: 'loan' as const }, { closed_at: '2026-12-01T00:00:00' }]) {
      const b = seasoned()
      owed(b, over)
      expect(kinds(b)).not.toContain('settle_up')
    }
  })
  it('reads the repayments this week', () => {
    const d = seasoned()
    owed(d)
    d.transactions.push(tx('2026-12-08', 100, { kind: 'debt_in', debt_id: 'd1' }))
    expect(progress(c, d, '2026-12-09')).toMatchObject({ state: 'on', value: 100, line: 'Mike has paid ₱100 of ₱250', done: false })
  })
  it('is won when closed this week, and saves what was paid back', () => {
    const d = seasoned()
    owed(d, { closed_at: '2026-12-09T10:00:00' })
    d.transactions.push(tx('2026-12-09', 250, { kind: 'debt_in', debt_id: 'd1' }))
    expect(progress(c, d, '2026-12-09')).toMatchObject({ state: 'won', done: true })
    expect(settle(c, d, '2026-12-09', 0)).toMatchObject({ status: 'won', saved: 250, reward: 1 })
  })
  it('is lost when it was let go', () => {
    const d = seasoned()
    owed(d, { closed_at: '2026-12-09T10:00:00', note: 'Let go' })
    expect(progress(c, d, '2026-12-09')).toMatchObject({ state: 'lost', done: true })
    expect(settle(c, d, '2026-12-09', 3)).toMatchObject({ status: 'missed', saved: null })
  })
})

describe('log_daily', () => {
  function logging(daysPerWeek: number) {
    const d = seasoned()
    for (let w = 0; w < 8; w++) for (let k = 0; k < daysPerWeek; k++) d.transactions.push(tx(addDays(FIRST, 7 * w + k), 10))
    return d
  }
  const c = ch({ kind: 'log_daily', target: 7 })
  it('is offered only when usual logging is under 5 days', () => {
    const o = offers(logging(3), W).find((x) => x.kind === 'log_daily')!
    expect(o).toMatchObject({ title: 'Log something every day', usual: 3, target: 7 })
    expect(kinds(logging(5))).not.toContain('log_daily')
  })
  it('wins when all 7 days have an entry', () => {
    const d = seasoned()
    for (let k = 0; k < 7; k++) d.transactions.push(tx(addDays(W, k), 10))
    expect(progress(c, d, '2026-12-10')).toMatchObject({ state: 'on', done: false })
    expect(progress(c, d, '2026-12-14')).toMatchObject({ state: 'won', value: 7, done: true })
    expect(settle(c, d, '2026-12-14', 0)).toMatchObject({ status: 'won', saved: 0 })
  })
  it('is missed with a day short', () => {
    const d = seasoned()
    for (let k = 0; k < 6; k++) d.transactions.push(tx(addDays(W, k), 10))
    expect(progress(c, d, '2026-12-10').line).toBe('4 of 7 days logged')
    expect(settle(c, d, '2026-12-14', 0)).toMatchObject({ status: 'missed' })
  })
})

describe('tithe_early', () => {
  const c = ch({ kind: 'tithe_early', target: 500 })
  const income = (d: Data, day = '2026-12-01') => d.transactions.push(tx(day, 5000, { kind: 'income', category_id: CAT.salary }))
  const give = (d: Data, day: string) => d.transactions.push(tx(day, 500, { kind: 'giving', category_id: CAT.tithe }))
  it('is offered while the tithe is still to give and Wednesday is in the month', () => {
    const a = seasoned()
    income(a)
    expect(offers(a, W).find((x) => x.kind === 'tithe_early')).toMatchObject({ title: 'Set apart your tithe by Wednesday', target: 500 })
    const b = seasoned()
    income(b)
    give(b, '2026-12-02')
    expect(kinds(b)).not.toContain('tithe_early')
    const e = seasoned()
    income(e, '2026-11-02')
    expect(offers(e, '2026-11-30').map((o) => o.kind)).not.toContain('tithe_early')
  })
  it('wins the moment it is given, on or before Wednesday', () => {
    const d = seasoned()
    income(d)
    expect(progress(c, d, '2026-12-08')).toMatchObject({ state: 'on', done: false })
    give(d, '2026-12-09')
    expect(progress(c, d, '2026-12-09')).toMatchObject({ state: 'won', done: true })
    expect(settle(c, d, '2026-12-09', 1)).toMatchObject({ status: 'won', saved: 0, reward: 2 })
  })
  it('does not count giving after Wednesday', () => {
    const d = seasoned()
    income(d)
    give(d, '2026-12-10')
    expect(progress(c, d, '2026-12-10').state).not.toBe('won')
    expect(progress(c, d, '2026-12-14')).toMatchObject({ state: 'lost', done: true })
  })
  it('is over from Thursday when it was not set apart by Wednesday', () => {
    const d = seasoned()
    income(d)
    expect(progress(c, d, '2026-12-09')).toMatchObject({ state: 'on', done: false })
    expect(progress(c, d, '2026-12-10')).toMatchObject({ state: 'lost', done: true })
    expect(settle(c, d, '2026-12-10', 0)).toMatchObject({ status: 'missed' })
  })
})

describe('picking', () => {
  function rich(): Data {
    const d = seasoned()
    food(d, Array(8).fill(1500))
    spendWeekly(d, Array(8).fill(900), { category_id: CAT.groceries })
    d.places.push({ id: 'pl-jb', name: 'Jollibee', note: null })
    spendWeekly(d, Array(8).fill(300), { category_id: CAT.other, place_id: 'pl-jb' })
    d.goals.push({ id: 'g1', name: 'Fund', target: 5000, target_on: null, icon: 'star', closed_at: null })
    d.people.push({ id: 'p-mike', name: 'Mike', note: null })
    d.debts.push({ id: 'd1', person_id: 'p-mike', direction: 'owed_to_me', kind: 'split', title: 'Dinner', principal: 250, started_on: '2026-12-01', due_on: null, note: null, closed_at: null })
    return d
  }
  it('offers at most 3, different kinds, with a spending kind', () => {
    const k = kinds(rich())
    expect(k).toHaveLength(3)
    expect(new Set(k).size).toBe(3)
    expect(k.some((x) => ['trim_category', 'skip_place', 'no_spend_days'].includes(x))).toBe(true)
  })
  it('avoids last week\'s kind when something else qualifies', () => {
    const d = rich()
    const first = kinds(d)[0]
    expect(kinds(d, first)).not.toContain(first)
  })
  it('still has a spending kind when only habits and money kinds score high', () => {
    const d = seasoned()
    d.goals.push({ id: 'g1', name: 'Fund', target: 5000, target_on: null, icon: 'star', closed_at: null })
    d.people.push({ id: 'p-mike', name: 'Mike', note: null })
    d.debts.push({ id: 'd1', person_id: 'p-mike', direction: 'owed_to_me', kind: 'split', title: 'Dinner', principal: 5000, started_on: '2026-12-01', due_on: null, note: null, closed_at: null })
    d.transactions.push(tx('2026-12-02', 1000, { kind: 'income', category_id: CAT.salary }))
    const k = kinds(d)
    expect(k).toHaveLength(3)
    expect(k).toContain('no_spend_days')
  })
  it('offers only habits to someone with under 2 weeks of history', () => {
    const d = baseData()
    d.transactions.push(tx('2026-12-03', 100, { category_id: CAT.food }))
    d.goals.push({ id: 'g1', name: 'Fund', target: 5000, target_on: null, icon: 'star', closed_at: null })
    const o = offers(d, W)
    expect(o.map((x) => x.kind).sort()).toEqual(['log_daily', 'no_spend_days'])
    expect(o.find((x) => x.kind === 'no_spend_days')).toMatchObject({ target: 1, usual: null })
  })
})

describe('gone subjects', () => {
  it('shows gone and settles as missed at the end', () => {
    const d = seasoned()
    const c = ch({ kind: 'trim_category', params: { category_id: 'deleted' }, target: 500, usual: 700 })
    expect(progress(c, d, '2026-12-10')).toMatchObject({ state: 'gone', line: "That one's gone. New ones on Monday.", done: false })
    expect(settle(c, d, '2026-12-10', 0)).toBeNull()
    expect(progress(c, d, '2026-12-14').done).toBe(true)
    expect(settle(c, d, '2026-12-14', 0)).toMatchObject({ status: 'missed', saved: null, reward: null })
  })
  it('covers places, goals and IOUs', () => {
    const d = seasoned()
    for (const c of [ch({ kind: 'skip_place', params: { place_id: 'x' } }), ch({ kind: 'goal_push', params: { goal_id: 'x' }, target: 100 }), ch({ kind: 'settle_up', params: { debt_id: 'x' }, target: 100 })]) {
      expect(progress(c, d, '2026-12-10').state).toBe('gone')
    }
  })
})

describe('finished challenges and the camp', () => {
  it('shows their stored result', () => {
    const d = seasoned()
    expect(progress(ch({ status: 'won', saved: 100, reward: 1, target: 1200, params: { category_id: CAT.food } }), d, '2026-12-20')).toMatchObject({ state: 'won', done: true })
    expect(progress(ch({ status: 'missed', target: 1200, params: { category_id: CAT.food } }), d, '2026-12-20')).toMatchObject({ state: 'lost', done: true })
    expect(settle(ch({ status: 'won' }), d, '2026-12-20', 1)).toBeNull()
  })
  it('rewards: 12 items, then palms up to 70', () => {
    expect(CAMP_ITEMS).toHaveLength(12)
    expect(PALMS).toBe(70)
    expect(rewardFor(1)).toMatchObject({ kind: 'item', key: 'lamp' })
    expect(rewardFor(12)).toMatchObject({ kind: 'item', key: 'lambs' })
    expect(rewardFor(13)).toMatchObject({ kind: 'palm', name: 'Palm 1' })
    expect(rewardFor(82)).toMatchObject({ kind: 'palm', name: 'Palm 70' })
    expect(rewardFor(90)).toMatchObject({ kind: 'palm', name: 'Palm 70' })
  })
  it('rewardFor clamps n of 0 or less to the first item', () => {
    expect(rewardFor(0)).toMatchObject({ n: 1, kind: 'item', key: 'lamp' })
    expect(rewardFor(-5)).toMatchObject({ n: 1, kind: 'item', key: 'lamp' })
  })
  it("keeps a finished challenge's result when entries change later", () => {
    const d = seasoned()
    d.transactions.push(tx('2026-12-08', 1300, { category_id: CAT.food }))
    const won = ch({ status: 'won', saved: 420, reward: 1, target: 1200, params: { category_id: CAT.food } })
    expect(progress(won, d, '2026-12-20')).toMatchObject({ state: 'won', done: true, value: 1200, line: 'Won · kept ₱420' })
    expect(progress({ ...won, saved: 0 }, d, '2026-12-20').line).toBe('Won')
    const missed = ch({ status: 'missed', params: { place_id: 'pl-gone' } })
    expect(progress(missed, d, '2026-12-20')).toMatchObject({ state: 'lost', done: true, line: 'Not this time' })
  })
  it('counts wins, kept money and this week\'s challenge', () => {
    const list = [ch({ id: 'a', week_start: '2026-11-30', status: 'won', saved: 400 }), ch({ id: 'b', week_start: '2026-11-23', status: 'missed' }), ch({ id: 'c', status: 'active' })]
    expect(campCount(list)).toBe(1)
    expect(keptTotal(list)).toBe(400)
    expect(thisWeek(list, '2026-12-10')?.id).toBe('c')
    expect(thisWeek(list, '2026-12-14')).toBeUndefined()
  })
})
