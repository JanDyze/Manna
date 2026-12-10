import { describe, expect, it } from 'vitest'
import { baseData } from './testing'
import type { Challenge } from './types'
import { cardState, lastKindBefore, moodChallenge, winsExcluding } from './challengeCard'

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
  it('ignores last week', () => {
    expect(cardState(withC(ch({ week_start: '2026-11-30', status: 'won' })), THU, null)).toBe('offers')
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
  it('close when 80% there, or on the last days', () => {
    const t = ch({ kind: 'goal_push', params: { goal_id: 'nope' }, target: 100 })
    // gone goal: not close
    expect(moodChallenge(withC(t), MON, null, false)?.state).not.toBe('won')
    const last = ch({}) // log_daily on Sunday: last day
    expect(moodChallenge(withC(last), '2026-12-13', null, false)?.state).toBe('close')
    expect(moodChallenge(withC(last), '2026-12-12', null, false)?.state).toBe('close')
    expect(moodChallenge(withC(last), MON, null, false)).toBeUndefined()
  })
  it('nothing for a missed challenge', () => {
    expect(moodChallenge(withC(ch({ status: 'missed' })), FRI, null, false)).toBeUndefined()
  })
})
