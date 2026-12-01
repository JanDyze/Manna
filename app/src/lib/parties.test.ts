import { describe, expect, it } from 'vitest'
import { cleanItems, toDrafts, topItems } from './parties'
import type { Tx } from './types'

const tx = (occurred_on: string, items: Tx['items']) => ({ kind: 'expense', amount: 100, occurred_on, items }) as Tx

describe('breakdown pictures', () => {
  it('carries a picked picture through drafts and back', () => {
    const drafts = toDrafts([{ name: 'Rice', amount: 50, category_id: null, picture: 'icon:rice' }, { name: 'Eggs', amount: 20, category_id: null }])
    expect(drafts[0].picture).toBe('icon:rice')
    expect(drafts[1]).not.toHaveProperty('picture')
    expect(cleanItems(drafts)).toEqual([
      { name: 'Rice', amount: 50, category_id: null, picture: 'icon:rice' },
      { name: 'Eggs', amount: 20, category_id: null },
    ])
  })
  it('top items keep the latest picture picked for the name', () => {
    const top = topItems([
      tx('2026-11-02', [{ name: 'Rice', amount: 50, category_id: null, picture: 'icon:old' }]),
      tx('2026-11-20', [{ name: 'rice ', amount: 60, category_id: null, picture: 'icon:rice' }]),
      tx('2026-11-25', [{ name: 'Rice', amount: 40, category_id: null }, { name: 'Soap', amount: 30, category_id: null }]),
    ])
    expect(top).toEqual([
      { name: 'Rice', total: 150, count: 3, picture: 'icon:rice' },
      { name: 'Soap', total: 30, count: 1, picture: null },
    ])
  })
})
