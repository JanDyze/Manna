import { describe, expect, it } from 'vitest'
import type { Challenge } from './types'
import { campList, palmCount, pastWeeks } from './challengePage'

let i = 0
function ch(p: Partial<Challenge>): Challenge {
  return { id: `c${++i}`, week_start: '2026-12-07', kind: 'log_daily', params: {}, title: 't', target: null, usual: null, status: 'won', saved: 100, reward: 1, finished_at: '2026-12-14', ...p }
}

describe('campList', () => {
  it('lists all twelve, earned ones carrying their challenge', () => {
    const list = campList([ch({ title: 'No Jollibee', saved: 420, reward: 1 }), ch({ week_start: '2026-12-14', reward: 2, title: 'B', saved: 0 })])
    expect(list).toHaveLength(12)
    expect(list[0].earned).toEqual({ date: '2026-12-14', title: 'No Jollibee', saved: 420 })
    expect(list[1].earned?.title).toBe('B')
    expect(list[2].earned).toBeUndefined()
    expect(list.map((r) => r.n)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
  })
  it('ignores missed and active ones', () => {
    const list = campList([ch({ status: 'missed', reward: null }), ch({ status: 'active', reward: null })])
    expect(list.every((r) => !r.earned)).toBe(true)
  })
  it('matches by order when old wins have no reward number', () => {
    const list = campList([ch({ reward: null, title: 'first' }), ch({ reward: null, week_start: '2026-12-14', title: 'second' })])
    expect(list[0].earned?.title).toBe('first')
    expect(list[1].earned?.title).toBe('second')
  })
  it('is empty-handed with no challenges', () => {
    expect(campList([]).every((r) => !r.earned)).toBe(true)
  })
})

describe('palmCount', () => {
  it('counts wins past twelve, up to seventy', () => {
    const wins = (n: number) => Array.from({ length: n }, (_, k) => ch({ reward: k + 1 }))
    expect(palmCount(wins(12))).toBe(0)
    expect(palmCount(wins(15))).toBe(3)
    expect(palmCount(wins(200))).toBe(70)
  })
})

describe('pastWeeks', () => {
  it('is newest first, finished only', () => {
    const out = pastWeeks([ch({ id: 'a', week_start: '2026-11-30' }), ch({ id: 'b', week_start: '2026-12-14', status: 'active' }), ch({ id: 'c', week_start: '2026-12-07', status: 'missed', saved: null })])
    expect(out.map((w) => w.id)).toEqual(['c', 'a'])
    expect(out[0]).toMatchObject({ won: false, saved: 0 })
    expect(out[1]).toMatchObject({ won: true, saved: 100 })
  })
})
