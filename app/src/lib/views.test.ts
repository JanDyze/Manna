import { describe, expect, it } from 'vitest'
import type { Debt, GoalEntry, Tx } from './types'
import { ACC, BILL_ID, CAT } from './testing'
import { accountEntries, billPayments, budgetEntries, goalMoves } from './views'

const tx = (o: Partial<Tx> & { id: string }) =>
  ({ kind: 'expense', amount: 100, occurred_on: '2026-12-05', account_id: ACC.wallet, to_account_id: null, category_id: CAT.food, debt_id: null, recurring_id: null, note: null, ...o }) as Tx
const ids = (l: { id: string }[]) => l.map((x) => x.id)

describe('billPayments', () => {
  it('keeps only that bill, newest first', () => {
    const txs = [
      tx({ id: 'a', recurring_id: BILL_ID, occurred_on: '2026-10-06' }),
      tx({ id: 'b', recurring_id: 'other', occurred_on: '2026-11-06' }),
      tx({ id: 'c', recurring_id: BILL_ID, occurred_on: '2026-11-06' }),
      tx({ id: 'd' }),
    ]
    expect(ids(billPayments(BILL_ID, txs))).toEqual(['c', 'a'])
  })
  it('on the same day, the latest added comes first, or the day order if set', () => {
    const same = [tx({ id: 'a', recurring_id: BILL_ID }), tx({ id: 'b', recurring_id: BILL_ID })]
    expect(ids(billPayments(BILL_ID, same))).toEqual(['b', 'a'])
    const ordered = [tx({ id: 'a', recurring_id: BILL_ID, day_order: 1 }), tx({ id: 'b', recurring_id: BILL_ID, day_order: 2 })]
    expect(ids(billPayments(BILL_ID, ordered))).toEqual(['a', 'b'])
  })
})

describe('goalMoves', () => {
  it("keeps only that goal's entries, newest first, with negatives", () => {
    const e = (id: string, goal_id: string, amount: number, occurred_on: string) => ({ id, goal_id, amount, occurred_on, note: null }) as GoalEntry
    const entries = [e('a', 'g1', 500, '2026-11-01'), e('b', 'g2', 50, '2026-12-01'), e('c', 'g1', -200, '2026-12-02'), e('d', 'g1', 100, '2026-11-20')]
    const out = goalMoves('g1', entries)
    expect(ids(out)).toEqual(['c', 'd', 'a'])
    expect(out[0].amount).toBe(-200)
  })
})

describe('budgetEntries', () => {
  const month = '2026-12'
  it('takes this month’s expenses in the category', () => {
    expect(ids(budgetEntries(CAT.food, month, [tx({ id: 'a' })]))).toEqual(['a'])
  })
  it('leaves out last month', () => {
    expect(budgetEntries(CAT.food, month, [tx({ id: 'a', occurred_on: '2026-11-30' })])).toEqual([])
  })
  it('leaves out income in the category', () => {
    expect(budgetEntries(CAT.food, month, [tx({ id: 'a', kind: 'income' })])).toEqual([])
  })
  it('leaves out other categories', () => {
    expect(budgetEntries(CAT.food, month, [tx({ id: 'a', category_id: CAT.other })])).toEqual([])
  })
  it('takes an expense elsewhere with an item in the category', () => {
    const t = tx({ id: 'a', category_id: CAT.groceries, amount: 300, items: [{ name: 'Snack', amount: 80, category_id: CAT.food }] })
    expect(ids(budgetEntries(CAT.food, month, [t]))).toEqual(['a'])
  })
  it('leaves out an item with no price', () => {
    const t = tx({ id: 'a', category_id: CAT.groceries, amount: 300, items: [{ name: 'Snack', amount: null, category_id: CAT.food }] })
    expect(budgetEntries(CAT.food, month, [t])).toEqual([])
  })
  it('counts a history-only expense', () => {
    expect(ids(budgetEntries(CAT.food, month, [tx({ id: 'a', affects_balance: false })]))).toEqual(['a'])
  })
  it('leaves out a balance fix', () => {
    expect(budgetEntries(CAT.food, month, [tx({ id: 'a', is_adjustment: true })])).toEqual([])
  })
})

describe('accountEntries', () => {
  const txs = [
    tx({ id: 'a', occurred_on: '2026-12-01' }),
    tx({ id: 'b', kind: 'transfer', account_id: ACC.bdo, to_account_id: ACC.wallet, occurred_on: '2026-12-03', category_id: null }),
    tx({ id: 'c', account_id: ACC.gcash, occurred_on: '2026-12-04' }),
    tx({ id: 'd', occurred_on: '2026-12-02' }),
  ]
  it('matches from and to accounts, newest first', () => {
    expect(ids(accountEntries(ACC.wallet, txs))).toEqual(['b', 'd', 'a'])
  })
  it('respects the limit', () => {
    expect(ids(accountEntries(ACC.wallet, txs, 2))).toEqual(['b', 'd'])
  })
})

describe('accountEntries with splits', () => {
  it('leaves out the IOU opening rows', () => {
    const debts = [{ id: 'd1', kind: 'split', direction: 'owed_to_me', entry_id: 'e' }] as Debt[]
    const txs = [tx({ id: 'e' }), tx({ id: 'o', kind: 'debt_out', debt_id: 'd1' }), tx({ id: 'l', kind: 'debt_out', debt_id: 'loan' })]
    expect(ids(accountEntries(ACC.wallet, txs, 30, debts)).sort()).toEqual(['e', 'l'])
  })
})
