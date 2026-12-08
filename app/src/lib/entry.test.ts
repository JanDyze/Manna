import { describe, expect, it } from 'vitest'
import { copyOf } from './entry'
import type { Tx } from './types'

describe('copyOf', () => {
  it('keeps everyone the entry was with', () => {
    const t = { kind: 'spending', amount: 100, account_id: 'a', person_id: 'p1', with_people: ['p2', 'p3'] } as unknown as Tx
    expect(copyOf(t, '2026-01-01').with_people).toEqual(['p2', 'p3'])
    expect('with_people' in copyOf({ ...t, with_people: undefined } as Tx, '2026-01-01')).toBe(false)
  })
})
