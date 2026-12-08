import { describe, expect, it } from 'vitest'
import { balances, categoryShares, fixedTithe, flipSign, isFix, monthTotals, parseAmount, parseSigned, signed, signedFor, tithe, titheRule } from './money'
import { isIn, isSpend } from './parties'
import { canCopy } from './entry'
import type { Category, Tx } from './types'

const cats: Category[] = [{ id: 'c-tithe', name: 'Tithe', kind: 'giving', icon: 'wheat', sort: 0, archived: false }]
const tx = (kind: Tx['kind'], amount: number, occurred_on: string, category_id: string | null = null): Tx =>
  ({ id: crypto.randomUUID(), kind, amount, occurred_on, account_id: 'a', to_account_id: null, category_id, debt_id: null, recurring_id: null, note: null }) as Tx

describe('one account’s change (Activity filtered to an account)', () => {
  const move = { ...tx('transfer', 3000, '2026-12-02'), account_id: 'bdo', to_account_id: 'gcash' }
  it('counts a transfer into the account as in, and out of it as out', () => {
    expect(signedFor(move, 'gcash')).toBe(3000)
    expect(signedFor(move, 'bdo')).toBe(-3000)
    expect(signedFor(move, 'wallet')).toBe(0)
  })
  it('is the usual sign for everything else, and with no account', () => {
    expect(signedFor(move, null)).toBe(signed(move))
    expect(signedFor(tx('expense', 180, '2026-12-02'), 'a')).toBe(-180)
    expect(signedFor(tx('income', 500, '2026-12-02'), 'a')).toBe(500)
  })
  it('counts nothing for another account’s entry', () => {
    expect(signedFor(tx('expense', 180, '2026-12-02'), 'gcash')).toBe(0)
    expect(signedFor(tx('income', 500, '2026-12-02'), 'gcash')).toBe(0)
  })
  it('adds up to the account’s real change over a month', () => {
    const month = [move, { ...tx('expense', 8315, '2026-12-02'), account_id: 'gcash' }, { ...tx('income', 1500, '2026-12-02'), account_id: 'gcash' }, tx('expense', 999, '2026-12-02')]
    expect(month.reduce((s, t) => s + signedFor(t, 'gcash'), 0)).toBe(3000 - 8315 + 1500)
  })
})

describe('balance fixes from a month-end check', () => {
  const acc = [{ id: 'a', name: 'GCash', kind: 'ewallet', opening_balance: 1000, sort: 0, archived: false }] as Parameters<typeof balances>[0]
  const lunch = tx('expense', 180, '2026-12-02', 'c-food')
  const pay = tx('income', 30000, '2026-12-01')
  const lessFix = { ...tx('expense', 121, '2026-12-02'), is_adjustment: true }
  const moreFix = { ...tx('income', 162.12, '2026-12-02'), is_adjustment: true }
  const all = [lunch, pay, lessFix, moreFix]

  it('move the balance', () => {
    expect(balances(acc, all).get('a')).toBe(1000 - 180 + 30000 - 121 + 162.12)
  })
  it('are not the month’s spending or income, so budgets and the tithe ignore them', () => {
    expect(monthTotals(all, '2026-12')).toMatchObject({ spent: 180, income: 30000 })
    expect(tithe(all, cats, '2026-12', { tithe_percent: 10 }).due).toBe(3000)
  })
  it('stay out of Insights and can’t be copied with "again today"', () => {
    expect(isFix(lessFix) && !isFix(lunch)).toBe(true)
    expect(isSpend(lessFix) || isIn(moreFix)).toBe(false)
    expect(isSpend(lunch) && isIn(pay)).toBe(true)
    expect(canCopy(lessFix)).toBe(false)
    expect(canCopy(lunch)).toBe(true)
  })
})

describe('the tithe', () => {
  const txs = [tx('income', 30000, '2026-12-01'), tx('giving', 1000, '2026-12-02', 'c-tithe'), tx('income', 99999, '2026-11-30')]

  it('is a share of the month’s income by default', () => {
    const t = tithe(txs, cats, '2026-12', { tithe_percent: 10 })
    expect(t).toMatchObject({ income: 30000, due: 3000, given: 1000, done: false, fixed: null })
    expect(titheRule({ tithe_percent: 10 })).toBe('10% of income')
  })

  it('can be a set amount each month, whatever came in', () => {
    const s = { tithe_percent: 10, tithe_amount: 2500 }
    expect(fixedTithe(s)).toBe(2500)
    expect(tithe(txs, cats, '2026-12', s)).toMatchObject({ due: 2500, given: 1000, done: false, fixed: 2500 })
    // nothing received yet: a set tithe is still due
    expect(tithe([], cats, '2027-01', s)).toMatchObject({ income: 0, due: 2500, done: false })
    expect(tithe([...txs, tx('giving', 1500, '2026-12-20', 'c-tithe')], cats, '2026-12', s).done).toBe(true)
    expect(titheRule(s)).toBe('₱2,500 a month')
  })

  it('treats a missing or null amount as a share (older databases)', () => {
    expect(fixedTithe({ tithe_percent: 10, tithe_amount: null })).toBeNull()
    expect(fixedTithe({ tithe_percent: 10 })).toBeNull()
    // a set amount of zero means nothing is due
    expect(tithe(txs, cats, '2026-12', { tithe_percent: 10, tithe_amount: 0 })).toMatchObject({ due: 0, done: false, fixed: 0 })
  })
})

describe('what an account really holds (month-end check)', () => {
  it('takes zero and negatives, which parseAmount refuses', () => {
    expect(parseAmount('0')).toBeNull()
    expect(parseSigned('0')).toBe(0)
    expect(parseSigned('0.00')).toBe(0)
    expect(parseSigned('-0')).toBe(0)
    expect(parseSigned('-1,200')).toBe(-1200)
    expect(parseSigned('−₱850.5')).toBe(-850.5)
    expect(parseSigned('– 40')).toBe(-40)
    expect(parseSigned('1,250.555')).toBe(1250.56)
    expect(parseSigned('.5')).toBe(0.5)
  })

  it('still refuses what is not a number', () => {
    for (const s of ['', '-', '−', 'abc', '12abc', '1-2', '--5', '.']) expect(parseSigned(s)).toBeNull()
  })

  it('reads back the recorded balance that "It matches" fills in', () => {
    expect(parseSigned(String(-5320.4))).toBe(-5320.4)
    expect(parseSigned(String(0))).toBe(0)
  })

  it('flips the sign of what is typed', () => {
    expect(flipSign('850')).toBe('-850')
    expect(flipSign('-850')).toBe('850')
    expect(flipSign('−850')).toBe('850')
    expect(flipSign('')).toBe('-')
    expect(flipSign('-')).toBe('')
  })
})

describe('category shares with items without a price', () => {
  it('counts only priced items; the rest stays with the entry', () => {
    const shares = categoryShares({ amount: 300, category_id: 'food', items: [
      { name: 'Utensils', amount: null, category_id: 'home' },
      { name: 'Coke', amount: 100, category_id: 'drinks' },
    ] })
    expect(Object.fromEntries(shares)).toEqual({ drinks: 100, food: 200 })
  })
})
