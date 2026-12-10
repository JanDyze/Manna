import { describe, expect, it } from 'vitest'
import { ACC, CAT, baseData } from './testing'
import type { Challenge } from './types'
import { cardChallenge, cardState, itemPhrase, lastKindBefore, moodChallenge, planSettles, winsExcluding } from './challengeCard'
import { CAMP_ITEMS } from './challenges'
import { addDays } from './dates'

const W = '2026-12-07' // a Monday
const MON = '2026-12-07'
const THU = '2026-12-10'
const FRI = '2026-12-11'

function ch(p: Partial<Challenge>): Challenge {
  return { id: 'c1', week_start: W, kind: 'log_daily', params: { days: 7 }, title: 't', target: null, usual: null, status: 'active', saved: null, reward: null, finished_at: null, ...p }
}
const withC = (...cs: Challenge[]) => ({ ...baseData(), challenges: cs })

describe('cardState', () => {
  it('offers Monday to Thursday when nothing is taken', () => {
    expect(cardState(withC(), MON, null)).toBe('offers')
    expect(cardState(withC(), THU, null)).toBe('offers')
  })
  it('hides from Friday with nothing taken, or when skipped for this week', () => {
    expect(cardState(withC(), FRI, null)).toBe('hidden')
    expect(cardState(withC(), THU, W)).toBe('hidden')
    expect(cardState(withC(), THU, '2026-11-30')).toBe('offers')
  })
  it('follows the challenge taken this week', () => {
    expect(cardState(withC(ch({})), FRI, null)).toBe('active')
    expect(cardState(withC(ch({ status: 'won' })), FRI, W)).toBe('won')
    expect(cardState(withC(ch({ status: 'missed' })), THU, null)).toBe('missed')
  })
})

describe('last week’s result', () => {
  const LAST = '2026-11-30'
  const won = ch({ id: 'last', week_start: LAST, status: 'won', reward: 3, saved: 600, finished_at: '2026-12-07T01:00:00Z' })
  const missed = ch({ id: 'last', week_start: LAST, status: 'missed', finished_at: '2026-12-07T01:00:00Z' })

  it('shows last week’s unseen win first, any day of the new week', () => {
    expect(cardState(withC(won), MON, null, null)).toBe('result')
    expect(cardState(withC(won), FRI, null, null)).toBe('result')
    expect(cardState(withC(won), THU, W, null)).toBe('result') // even when this week was skipped
    expect(cardChallenge(withC(won), MON, null)?.id).toBe('last')
  })
  it('once seen, this week’s offers', () => {
    expect(cardState(withC(won), MON, null, 'last')).toBe('offers')
    expect(cardChallenge(withC(won), MON, 'last')).toBeUndefined()
  })
  it('seeing a newer one counts for the older', () => {
    const d = withC(won, ch({ id: 'now', status: 'won', reward: 4 }))
    expect(cardState(d, FRI, null, null)).toBe('result')
    expect(cardState(d, FRI, null, 'now')).toBe('won')
    expect(cardChallenge(d, FRI, 'now')?.id).toBe('now')
  })
  it('shows a missed result, then dismisses it', () => {
    expect(cardState(withC(missed), MON, null, null)).toBe('result')
    expect(cardState(withC(missed), MON, null, 'last')).toBe('offers')
  })
  it('leaves out results two weeks old, and last week’s while still unsettled', () => {
    expect(cardState(withC({ ...won, week_start: '2026-11-23' }), MON, null, null)).toBe('offers')
    expect(cardState(withC({ ...won, status: 'active', reward: null }), MON, null, null)).toBe('offers')
  })
  it('KATY cheers an unseen win, and says nothing of a miss', () => {
    expect(moodChallenge(withC(won), MON, null, true, null)).toEqual({ state: 'won', item: 'goat' })
    expect(moodChallenge(withC(won), MON, null, true, 'last')).toEqual({ state: 'offers' })
    expect(moodChallenge(withC(missed), MON, null, true, null)).toBeUndefined()
  })
})

describe('lastKindBefore and winsExcluding', () => {
  it('finds the kind of the week before', () => {
    const d = withC(ch({ id: 'a', week_start: '2026-11-30', kind: 'tithe_early' }), ch({ id: 'b', week_start: '2026-11-23', kind: 'skip_place' }))
    expect(lastKindBefore(d.challenges, W)).toBe('tithe_early')
    expect(lastKindBefore([], W)).toBeNull()
  })
  it('counts wins other than this one', () => {
    const cs = [ch({ id: 'a', status: 'won' }), ch({ id: 'b', status: 'won' }), ch({ id: 'c', status: 'missed' }), ch({ id: 'd' })]
    expect(winsExcluding(cs, 'a')).toBe(1)
    expect(winsExcluding(cs, 'd')).toBe(2)
  })
})

describe('moodChallenge', () => {
  it('offers waiting', () => {
    expect(moodChallenge(withC(), THU, null, true)).toEqual({ state: 'offers' })
    expect(moodChallenge(withC(), THU, null, false)).toBeUndefined()
    expect(moodChallenge(withC(), THU, W, true)).toBeUndefined()
  })
  it('a win this week names the item', () => {
    const m = moodChallenge(withC(ch({ status: 'won', reward: 1 })), FRI, null, false)
    expect(m).toEqual({ state: 'won', item: 'clay lamp' })
    expect(moodChallenge(withC(ch({ status: 'won', reward: 13 })), FRI, null, false)).toEqual({ state: 'won', item: 'palm' })
  })
  it('close: kinds that count up say almost there at 80%', () => {
    const d = withC(ch({ kind: 'goal_push', params: { goal_id: 'g1' }, target: 100 }))
    d.goals.push({ id: 'g1', name: 'Fund', target: 5000, target_on: null, icon: 'star', closed_at: null })
    d.goal_entries.push({ id: 'e1', goal_id: 'g1', amount: 85, occurred_on: '2026-12-08', note: null })
    const m = moodChallenge(d, '2026-12-09', null, false)
    expect(m?.state).toBe('close')
    expect(m?.line).toMatch(/^Almost there: .+\.$/)
    d.goal_entries[0].amount = 20
    expect(moodChallenge(d, '2026-12-09', null, false)).toBeUndefined()
  })
  it('close: a log_daily far from done is not close, even on the last day', () => {
    expect(moodChallenge(withC(ch({})), '2026-12-13', null, false)).toBeUndefined()
    expect(moodChallenge(withC(ch({})), MON, null, false)).toBeUndefined()
  })
  it('close: trim_category only on the last day while still on track', () => {
    const d = withC(ch({ kind: 'trim_category', params: { category_id: CAT.food }, target: 1200, usual: 1500 }))
    d.transactions.push({ id: 'x1', kind: 'expense', amount: 1100, occurred_on: '2026-12-08', account_id: ACC.wallet, to_account_id: null, category_id: CAT.food, debt_id: null, recurring_id: null, note: null })
    expect(moodChallenge(d, '2026-12-09', null, false)).toBeUndefined() // 92% spent with days left: not "almost there"
    const m = moodChallenge(d, '2026-12-13', null, false)
    expect(m?.state).toBe('close')
    expect(m?.line).toMatch(/^One more day and it’s yours: /)
    d.transactions[0].amount = 1300 // over: lost
    expect(moodChallenge(d, '2026-12-13', null, false)).toBeUndefined()
  })
  it('nothing for a missed challenge', () => {
    expect(moodChallenge(withC(ch({ status: 'missed' })), FRI, null, false)).toBeUndefined()
  })
})

describe('planSettles', () => {
  /** a week (Monday) with an entry every day, so log_daily is won */
  function logged(d: ReturnType<typeof baseData>, week: string, short = false) {
    for (let k = 0; k < (short ? 6 : 7); k++) d.transactions.push({ id: `t${week}${k}`, kind: 'expense', amount: 10, occurred_on: addDays(week, k), account_id: ACC.wallet, to_account_id: null, category_id: null, debt_id: null, recurring_id: null, note: null })
  }
  const W0 = '2026-11-30'
  const ON = '2026-12-14' // both weeks are over

  it('two settle at once: oldest first, rewards 3 then 4', () => {
    const d = withC(
      ch({ id: 'w1', week_start: '2026-11-09', status: 'won', reward: 1 }),
      ch({ id: 'w2', week_start: '2026-11-16', status: 'won', reward: 2 }),
      ch({ id: 'new', week_start: W }),
      ch({ id: 'old', week_start: W0 }),
    )
    logged(d, W0)
    logged(d, W)
    const plan = planSettles(d, ON)
    expect(plan.map((p) => p.id)).toEqual(['old', 'new'])
    expect(plan.map((p) => p.patch.reward)).toEqual([3, 4])
  })
  it('a missed one does not use up a number', () => {
    const d = withC(ch({ id: 'old', week_start: W0 }), ch({ id: 'new', week_start: W }))
    logged(d, W0, true)
    logged(d, W)
    const plan = planSettles(d, ON)
    expect(plan.map((p) => [p.id, p.patch.status, p.patch.reward])).toEqual([['old', 'missed', null], ['new', 'won', 1]])
  })
  it('nothing to settle', () => {
    expect(planSettles(withC(), ON)).toEqual([])
    expect(planSettles(withC(ch({ status: 'won', reward: 1 })), ON)).toEqual([])
    expect(planSettles(withC(ch({})), '2026-12-09')).toEqual([]) // still running
  })
})

describe('itemPhrase', () => {
  it('phrases every camp item and a palm', () => {
    const got = Object.fromEntries(CAMP_ITEMS.map((it) => [it.name, itemPhrase(it.name)]))
    expect(got).toEqual({
      'clay lamp': 'a clay lamp',
      'water jar': 'a water jar',
      goat: 'a goat',
      'omer basket of manna': 'an omer basket of manna',
      'cooking fire': 'a cooking fire',
      "tribe's banner": "a tribe's banner",
      'two sheep': 'two sheep',
      "Miriam's tambourine": "Miriam's tambourine",
      donkey: 'a donkey',
      'woven rug': 'a woven rug',
      'spring with a little pool': 'a spring with a little pool',
      lambs: 'lambs',
    })
    expect(itemPhrase('palm')).toBe('a palm')
    expect(itemPhrase('camp item')).toBe('a camp item')
  })
})
