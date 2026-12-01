import { describe, expect, it } from 'vitest'
import { cleanItems, keepOnRename, toDrafts, topItems } from './parties'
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
