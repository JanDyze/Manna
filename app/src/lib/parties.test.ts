import { describe, expect, it } from 'vitest'
import { cleanItems, entryPeople, partyStats, itemLabel, itemsSum, keepOnRename, parseQty, toDrafts, topItems } from './parties'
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

describe('a picked picture when the name is retyped', () => {
  const list = [
    { id: 'p1', name: 'Ana', note: null, picture: 'icon:user' },
    { id: 'p2', name: 'Ben', note: null, picture: null },
  ]
  it('keeps icons and photos for a new name, drops logos', () => {
    expect(keepOnRename('icon:rice', list, undefined, 'Aling')).toBe('icon:rice')
    expect(keepOnRename('brand:jollibee', list, undefined, 'Jolli')).toBeUndefined()
    expect(keepOnRename(null, list, undefined, 'Aling')).toBeNull()
  })
  it('keeps it while the name is still the same person or place', () => {
    expect(keepOnRename('icon:rice', list, 'p1', 'ana ')).toBe('icon:rice')
  })
  it('drops it when the name becomes a different existing one', () => {
    expect(keepOnRename('icon:rice', list, undefined, 'Ben')).toBeUndefined()
    expect(keepOnRename(null, list, 'p1', 'Ben')).toBeUndefined()
  })
})

describe('items without a price', () => {
  it('keeps a named line with no amount, with its quantity', () => {
    const drafts = [
      { key: 'a', name: 'Utensils', amount: '', qty: '', category_id: null },
      { key: 'b', name: 'Coke', amount: '', qty: '2', category_id: null },
      { key: 'c', name: 'Rice', amount: '50', qty: '', category_id: null },
      { key: 'd', name: '', amount: '', qty: '', category_id: null },
    ]
    expect(cleanItems(drafts)).toEqual([
      { name: 'Utensils', amount: null, category_id: null },
      { name: 'Coke', amount: null, qty: 2, category_id: null },
      { name: 'Rice', amount: 50, category_id: null },
    ])
  })
  it('round-trips through drafts', () => {
    const drafts = toDrafts([{ name: 'Coke', amount: null, qty: 2, category_id: null }])
    expect(drafts[0]).toMatchObject({ name: 'Coke', amount: '', qty: '2' })
  })
  it('sums only priced items', () => {
    expect(itemsSum([{ name: 'Utensils', amount: null, category_id: null }, { name: 'Rice', amount: 50, category_id: null }])).toBe(50)
  })
  it('labels a quantity', () => {
    expect(itemLabel({ name: 'Coke', amount: null, qty: 2, category_id: null })).toBe('Coke ×2')
    expect(itemLabel({ name: 'Rice', amount: 50, qty: 1, category_id: null })).toBe('Rice')
  })
  it('reads a quantity', () => {
    expect(parseQty('3')).toBe(3)
    expect(parseQty('')).toBeNull()
    expect(parseQty('0')).toBeNull()
    expect(parseQty('abc')).toBeNull()
  })
  it('top items count an unpriced line without adding to the total', () => {
    const top = topItems([tx('2026-11-02', [{ name: 'Coke', amount: null, qty: 2, category_id: null }, { name: 'Coke', amount: 30, category_id: null }])])
    expect(top).toEqual([{ name: 'Coke', total: 30, count: 2, picture: null }])
  })
})

describe('more than one person', () => {
  const dinner = { kind: 'expense', amount: 1500, occurred_on: '2026-11-15', person_id: 'p-mike', with_people: ['p-mj', 'p-mike'] } as Tx
  it('lists the people once, the first person first', () => {
    expect(entryPeople(dinner)).toEqual(['p-mike', 'p-mj'])
    expect(entryPeople({ person_id: null, with_people: null })).toEqual([])
  })
  it('divides the amount evenly between them in the stats', () => {
    const stats = partyStats([dinner], 'person')
    expect(stats.map((s) => [s.id, s.total, s.count])).toEqual([['p-mike', 750, 1], ['p-mj', 750, 1]])
  })
})
