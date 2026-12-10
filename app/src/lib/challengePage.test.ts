import { describe, expect, it } from 'vitest'
import type { Challenge } from './types'
import { campLabel, campList, palmCount, pastWeeks } from './challengePage'

let i = 0
function ch(p: Partial<Challenge>): Challenge {
  return { id: `c${++i}`, week_start: '2026-12-07', kind: 'log_daily', params: {}, title: 't', target: null, usual: null, status: 'won', saved: 100, reward: 1, finished_at: '2026-12-14', ...p }
}

describe('campList', () => {
  it('lists all twelve, earned ones carrying their challenge', () => {
    const list = campList([ch({ title: 'No Jollibee', saved: 420, reward: 1 }), ch({ week_start: '2026-12-14', reward: 2, title: 'B', saved: 0 })])
    expect(list).toHaveLength(12)
    expect(list[0].earned).toEqual({ date: '2026-12-13', title: 'No Jollibee', saved: 420 })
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

describe('campLabel', () => {
  it('names the item, the day it was won, the challenge and what was kept', () => {
    const all = [ch({ reward: 1, title: 'A' }), ch({ reward: 2, title: 'B' }), ch({ reward: 3, title: 'No Jollibee', saved: 420, finished_at: '2026-12-14' })]
    expect(campLabel(3, all)).toBe('Goat · Dec 13 · No Jollibee · kept ₱420')
    expect(campLabel(1, all)).toBe('Clay lamp · Dec 13 · A · kept ₱100')
  })
  it('leaves out "kept" when nothing was saved', () => {
    expect(campLabel(1, [ch({ reward: 1, title: 'Log every day', saved: 0, finished_at: '2026-12-06T12:00:00Z' })])).toMatch(/^Clay lamp · Dec [67] · Log every day$/)
  })
  it('counts palms out of seventy', () => {
    const wins = Array.from({ length: 15 }, (_, k) => ch({ reward: k + 1, title: `W${k + 1}`, saved: k === 14 ? 1250.5 : 0 }))
    expect(campLabel(15, wins)).toBe('Palm 3 of 70 · Dec 13 · W15 · kept ₱1,250.50')
    expect(campLabel(13, wins)).toBe('Palm 1 of 70 · Dec 13 · W13')
  })
  it('matches by order when wins have no reward number', () => {
    expect(campLabel(2, [ch({ reward: null, title: 'first' }), ch({ reward: null, week_start: '2026-12-14', title: 'second', saved: 0 })])).toBe('Water jar · Dec 14 · second')
  })
  it('is just the name when no win matches', () => {
    expect(campLabel(4, [ch({ reward: 1 })])).toBe('Omer basket of manna')
    expect(campLabel(20, [])).toBe('Palm 8 of 70')
  })
  it('dates a win by the day it ended, but never past its week’s Sunday', () => {
    // won early on Thursday: that day
    expect(campLabel(1, [ch({ reward: 1, title: 'A', saved: 0, finished_at: '2026-12-10' })])).toBe('Clay lamp · Dec 10 · A')
    // settled on the first open two weeks later: the week's Sunday
    const late = [ch({ reward: 1, title: 'A', saved: 0, finished_at: '2026-12-21' }), ch({ reward: 2, week_start: '2026-12-14', title: 'B', saved: 0, finished_at: '2026-12-21' })]
    expect(campLabel(1, late)).toBe('Clay lamp · Dec 13 · A')
    expect(campLabel(2, late)).toBe('Water jar · Dec 20 · B')
    expect(campList(late).map((r) => r.earned?.date).slice(0, 2)).toEqual(['2026-12-13', '2026-12-20'])
  })
})
