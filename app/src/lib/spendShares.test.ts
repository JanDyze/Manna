import { describe, expect, it } from 'vitest'
import { amountTicks, dayTicks, spendShares, tickLabel } from './spendShares'
import { monthTotals } from './money'
import type { Category, Tx } from './types'

const cat = (id: string, name: string): Category => ({ id, name, kind: 'expense', icon: 'food', sort: 0, archived: false })
const cats = [cat('food', 'Food'), cat('ride', 'Transport'), cat('needs', 'Needs'), cat('fun', 'Fun'), cat('bills', 'Bills')]
const tx = (amount: number, category_id: string | null, extra: Partial<Tx> = {}): Tx =>
  ({ id: crypto.randomUUID(), kind: 'expense', amount, occurred_on: '2026-12-04', account_id: 'a', to_account_id: null, category_id, debt_id: null, recurring_id: null, note: null, ...extra }) as Tx

describe('the month’s spending by category (Today’s donut)', () => {
  it('names the top three and puts the rest together as Others', () => {
    const txs = [tx(6820, 'food'), tx(2350, 'ride'), tx(1180, 'needs'), tx(900, 'fun'), tx(750, 'bills')]
    const { total, slices } = spendShares(txs, cats, '2026-12')
    expect(total).toBe(12000)
    expect(slices).toEqual([
      { id: 'food', name: 'Food', amount: 6820 },
      { id: 'ride', name: 'Transport', amount: 2350 },
      { id: 'needs', name: 'Needs', amount: 1180 },
      { id: 'others', name: 'Others', amount: 1650 },
    ])
  })

  it('adds up to what monthTotals calls spent, leaving out other months, income, giving and balance fixes', () => {
    const txs = [
      tx(500, 'food'),
      tx(300, null),
      tx(200, 'food', { occurred_on: '2026-11-30' }),
      tx(1000, null, { kind: 'income' }),
      tx(100, null, { kind: 'giving' }),
      tx(121, null, { is_adjustment: true }),
    ]
    const { total, slices } = spendShares(txs, cats, '2026-12')
    expect(total).toBe(monthTotals(txs, '2026-12').spent)
    expect(slices.reduce((s, x) => s + x.amount, 0)).toBe(total)
  })

  it('counts a split by my share, which is what its entry holds', () => {
    // a ₱1,500 dinner split three ways: the entry is my ₱500; the others' shares are IOUs, not spending
    const { slices } = spendShares([tx(500, 'food', { person_id: 'mike' } as Partial<Tx>)], cats, '2026-12')
    expect(slices).toEqual([{ id: 'food', name: 'Food', amount: 500 }])
  })

  it('splits a broken-down entry across its items’ categories', () => {
    const t = tx(1000, 'food', { items: [{ name: 'Shampoo', amount: 240, category_id: 'needs' }, { name: 'Rice', amount: 320, category_id: null }] })
    expect(spendShares([t], cats, '2026-12').slices).toEqual([
      { id: 'food', name: 'Food', amount: 760 },
      { id: 'needs', name: 'Needs', amount: 240 },
    ])
  })

  it('keeps a lone fourth category by name instead of calling it Others', () => {
    const txs = [tx(400, 'food'), tx(300, 'ride'), tx(200, 'needs'), tx(100, 'fun')]
    expect(spendShares(txs, cats, '2026-12').slices.map((s) => s.name)).toEqual(['Food', 'Transport', 'Needs', 'Fun'])
  })

  it('puts entries with no category, or a deleted one, in Others', () => {
    const txs = [tx(400, 'food'), tx(300, null), tx(50, 'gone')]
    expect(spendShares(txs, cats, '2026-12').slices).toEqual([
      { id: 'food', name: 'Food', amount: 400 },
      { id: 'others', name: 'Others', amount: 350 },
    ])
  })

  it('is empty with no spending', () => {
    expect(spendShares([], cats, '2026-12')).toEqual({ total: 0, slices: [] })
  })
})

describe('chart axis labels', () => {
  it('rounds the amount side up to a few even steps', () => {
    expect(amountTicks(21290)).toEqual([0, 10000, 20000, 30000])
    expect(amountTicks(6000)).toEqual([0, 2000, 4000, 6000])
    expect(amountTicks(7400)).toEqual([0, 2500, 5000, 7500])
    expect(amountTicks(180)).toEqual([0, 100, 200])
    expect(amountTicks(0)).toEqual([0])
  })
  it('writes thousands short', () => {
    expect([0, 500, 2500, 10000, 30000, 1_250_000].map(tickLabel)).toEqual(['0', '500', '2.5K', '10K', '30K', '1.3M'])
  })
  it('marks the week starts and the last day', () => {
    expect(dayTicks(31)).toEqual([1, 8, 15, 22, 31])
    expect(dayTicks(28)).toEqual([1, 8, 15, 22, 28])
    expect(dayTicks(25)).toEqual([1, 8, 15, 25])
  })
})
