import { describe, expect, it } from 'vitest'
import { mergeReply } from './mergeReply'

type E = { ref: string; amount: number }
const open = [{ key: 'k1', entry: { ref: 'd-aaaa1111', amount: 0 } }]

describe('mergeReply', () => {
  it('completes an open draft only by its d- ref', () => {
    const r = mergeReply<E>(open, [{ ref: 'd-aaaa1111', amount: 850 }])
    expect(r.completed.get('k1')).toEqual({ ref: 'd-aaaa1111', amount: 850 })
    expect(r.fresh).toEqual([])
  })
  it('a new entry reusing a Claude-style ref does not replace an open draft', () => {
    const drafts = [{ key: 'k1', entry: { ref: 'd-aaaa1111', amount: 0 } }]
    const r = mergeReply<E>(drafts, [{ ref: 'e1', amount: 90 }])
    expect(r.completed.size).toBe(0)
    expect(r.fresh).toHaveLength(1)
    expect(r.fresh[0].amount).toBe(90)
    expect(r.fresh[0].ref).toMatch(/^d-[0-9a-f]{8}$/)
  })
  it('two entries with the same ref both appear, each with its own ref', () => {
    const r = mergeReply<E>([], [{ ref: 'n1', amount: 1 }, { ref: 'n1', amount: 2 }])
    expect(r.fresh.map((e) => e.amount)).toEqual([1, 2])
    expect(new Set(r.fresh.map((e) => e.ref)).size).toBe(2)
  })
  it('a d- ref repeated in one reply completes the draft once; the other is new', () => {
    const r = mergeReply<E>(open, [{ ref: 'd-aaaa1111', amount: 850 }, { ref: 'd-aaaa1111', amount: 60 }])
    expect(r.completed.get('k1')?.amount).toBe(850)
    expect(r.fresh.map((e) => e.amount)).toEqual([60])
    expect(r.fresh[0].ref).not.toBe('d-aaaa1111')
  })
})
