import { describe, expect, it } from 'vitest'
import { feeCategory, feeNote, feeRow } from './fees'
import { ACC, CAT, baseData } from './testing'
import { iconFromNote } from './entryIcon'

describe('a fee with an entry', () => {
  it('is named after what it was for', () => {
    expect(feeNote('transfer', 'Wise transfer')).toBe('Wise transfer fee')
    expect(feeNote('transfer', '')).toBe('Transfer fee')
    expect(feeNote('expense', null, 'Groceries')).toBe('Groceries fee')
    expect(feeNote('expense', 'ATM fee')).toBe('ATM fee')
  })

  it('goes to a fees category when there is one, else Bills, else Other', () => {
    const d = baseData()
    expect(feeCategory(d.categories)?.id).toBe(CAT.other)
    d.categories.push({ id: 'cat-bills', name: 'Bills', kind: 'expense', icon: 'bolt', sort: 5, archived: false })
    expect(feeCategory(d.categories)?.id).toBe('cat-bills')
    d.categories.push({ id: 'cat-fees', name: 'Bank fees', kind: 'expense', icon: 'percent', sort: 6, archived: false })
    expect(feeCategory(d.categories)?.id).toBe('cat-fees')
  })

  it('is spending from the same account on the same day', () => {
    const row = feeRow({ kind: 'transfer', account_id: ACC.bdo, occurred_on: '2026-12-02', note: 'Wise transfer' }, 50.555, baseData().categories)
    expect(row).toMatchObject({ kind: 'expense', amount: 50.56, account_id: ACC.bdo, occurred_on: '2026-12-02', category_id: CAT.other, note: 'Wise transfer fee', to_account_id: null })
    expect(row.affects_balance).toBeUndefined()
  })

  it('follows a history-only entry', () => {
    expect(feeRow({ kind: 'expense', account_id: ACC.bdo, occurred_on: '2026-11-02', note: null, affects_balance: false }, 15, baseData().categories).affects_balance).toBe(false)
  })

  it('wears the fee icon', () => {
    const row = feeRow({ kind: 'transfer', account_id: ACC.bdo, occurred_on: '2026-12-02', note: 'Wise transfer' }, 50, baseData().categories)
    expect(iconFromNote(row.note)).toBe('percent')
  })
})
