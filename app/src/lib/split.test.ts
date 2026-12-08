import { describe, expect, it } from 'vitest'
import { ACC, CAT, baseData, fakeStore } from './testing'
import { balances, monthTotals } from './money'
import { addDays, today } from './dates'
import type { Debt, Tx } from './types'
import { iouOrigin, iouDaysOpen, openLabel, hideIouOpenings, iouState, splitSub, deleteSplit, equalShares, isIouOpening, iousOf, letGo, makeLoan, saveSplit, splitProblem, splitTotal, staleIous, updateSplit, wasLetGo, withSplitTotal } from './split'

const MIKE = 'p-mike'
const MJ = 'p-mj'
const DAY = '2026-12-05'
const month = '2026-12'

function setup() {
  const data = baseData()
  data.people = [
    { id: MIKE, name: 'Mike', note: null },
    { id: MJ, name: 'MJ', note: null },
  ]
  const store = fakeStore(data)
  const resolve = async (ref: string) => ({ id: ref, created: false })
  return { store, resolve }
}

const base = { amount: 1500, account_id: ACC.gcash, occurred_on: DAY, category_id: CAT.food, note: 'Dinner' }

async function dinner() {
  const { store, resolve } = setup()
  const [me, a, b] = equalShares(1500, 2)
  const made = await saveSplit(store, base, { paidBy: 'me', shares: [{ person: MIKE, amount: a }, { person: MJ, amount: b }], myShare: me }, resolve)
  return { store, resolve, made }
}

const bal = (store: ReturnType<typeof fakeStore>) => balances(store.current().accounts, store.current().transactions).get(ACC.gcash)
const spent = (store: ReturnType<typeof fakeStore>) => monthTotals(store.current().transactions, month).spent

describe('equalShares', () => {
  it('gives leftover centavos to me first', () => {
    expect(equalShares(1000, 2)).toEqual([333.34, 333.33, 333.33])
    expect(equalShares(1500, 2)).toEqual([500, 500, 500])
  })
})

describe('splitProblem', () => {
  const sh = (...a: number[]) => a.map((amount, i) => ({ person: `p${i}`, amount }))
  it('refuses shares that do not add up, naming the difference', () => {
    expect(splitProblem(1000, { paidBy: 'me', shares: sh(300, 300), myShare: 300 })).toContain('₱100')
    expect(splitProblem(1000, { paidBy: 'me', shares: sh(400, 400), myShare: 400 })).toContain('over')
    expect(splitProblem(1000, { paidBy: 'me', shares: sh(500, 500), myShare: 0 })).toBeNull()
  })
  it('refuses a 0 share for another person', () => {
    expect(splitProblem(1000, { paidBy: 'me', shares: sh(0, 500), myShare: 500 })).not.toBeNull()
  })
  it('refuses a share that is not a number', () => {
    expect(splitProblem(1000, { paidBy: 'me', shares: [{ person: 'p', amount: NaN }], myShare: 500 })).toBe('Enter each share as an amount.')
    expect(splitProblem(1000, { paidBy: 'me', shares: [{ person: 'p', amount: 500 }], myShare: NaN })).toBe('Enter each share as an amount.')
  })
  it('allows my share 0 only when I paid', () => {
    expect(splitProblem(1000, { paidBy: 'me', shares: sh(500, 500), myShare: 0 })).toBeNull()
    expect(splitProblem(300, { paidBy: 'Mike', shares: [], myShare: 0 })).not.toBeNull()
    expect(splitProblem(300, { paidBy: 'Mike', shares: [], myShare: 300 })).toBeNull()
  })
})

describe('saveSplit', () => {
  it('I paid, equal: expense of my share, two IOUs, two money rows', async () => {
    const { store } = await dinner()
    const d = store.current()
    const expenses = d.transactions.filter((t) => t.kind === 'expense')
    expect(expenses).toHaveLength(1)
    expect(expenses[0]).toMatchObject({ amount: 500, person_id: MIKE, with_people: [MJ], account_id: ACC.gcash })
    expect(d.debts).toHaveLength(2)
    for (const x of d.debts) expect(x).toMatchObject({ kind: 'split', direction: 'owed_to_me', principal: 500, entry_id: expenses[0].id, closed_at: null, title: 'Dinner' })
    const out = d.transactions.filter((t) => t.kind === 'debt_out')
    expect(out).toHaveLength(2)
    for (const t of out) expect(t).toMatchObject({ amount: 500, account_id: ACC.gcash })
    expect(bal(store)).toBe(1000 - 1500)
    expect(spent(store)).toBe(500)
  })
  it('keeps an IOU title within 80 characters when the note is long', async () => {
    const { store, resolve } = setup()
    await saveSplit(store, { ...base, note: 'x'.repeat(120) }, { paidBy: 'me', shares: [{ person: MIKE, amount: 750 }, { person: MJ, amount: 750 }], myShare: 0 }, resolve)
    for (const x of store.current().debts) expect(x.title.length).toBeLessThanOrEqual(80)
  })
  it('my share 0: no expense, IOUs have no entry', async () => {
    const { store, resolve } = setup()
    await saveSplit(store, base, { paidBy: 'me', shares: [{ person: MIKE, amount: 750 }, { person: MJ, amount: 750 }], myShare: 0 }, resolve)
    const d = store.current()
    expect(d.transactions.filter((t) => t.kind === 'expense')).toHaveLength(0)
    expect(d.debts.every((x) => x.entry_id === null)).toBe(true)
    expect(spent(store)).toBe(0)
  })
  it('someone else paid: history-only expense and one IOU I owe', async () => {
    const { store, resolve } = setup()
    const made = await saveSplit(store, { ...base, amount: 300 }, { paidBy: MIKE, shares: [], myShare: 300 }, resolve)
    const d = store.current()
    const e = d.transactions.filter((t) => t.kind === 'expense')
    expect(e).toHaveLength(1)
    expect(e[0]).toMatchObject({ amount: 300, person_id: MIKE, affects_balance: false })
    expect(d.debts).toHaveLength(1)
    expect(d.debts[0]).toMatchObject({ direction: 'i_owe', kind: 'split', principal: 300, entry_id: e[0].id })
    expect(d.transactions.filter((t) => t.debt_id)).toHaveLength(0)
    expect(bal(store)).toBe(1000)
    expect(spent(store)).toBe(300)
    expect(made.txIds).toHaveLength(1)
  })
  it('reports people it created, and refuses a bad split', async () => {
    const { store } = setup()
    const resolve = async (ref: string) => ({ id: `new-${ref}`, created: true })
    const made = await saveSplit(store, base, { paidBy: 'me', shares: [{ person: 'Ann', amount: 750 }], myShare: 750 }, resolve)
    expect(made.createdPeople).toEqual(['new-Ann'])
    await expect(saveSplit(store, base, { paidBy: 'me', shares: [{ person: 'Ann', amount: 100 }], myShare: 100 }, resolve)).rejects.toThrow('short')
  })
})

describe('saveSplit failures and rounding', () => {
  it('cleans up after a failed save and reports what was made', async () => {
    const { store } = setup()
    let n = 0
    const failing = {
      ...store,
      insert: async (table: string, row: unknown) => {
        if (table === 'debts' && ++n === 2) throw new Error('boom')
        return (store.insert as (t: string, r: unknown) => Promise<unknown>)(table, row)
      },
    } as unknown as typeof store
    const resolve = async (ref: string) => ({ id: ref, created: ref === MJ })
    const err = await saveSplit(failing, base, { paidBy: 'me', shares: [{ person: MIKE, amount: 500 }, { person: MJ, amount: 500 }], myShare: 500 }, resolve).catch((e) => e)
    expect(err.message).toBe('boom')
    expect(err.made.createdPeople).toEqual([MJ])
    expect(store.current().transactions).toHaveLength(0)
    expect(store.current().debts).toHaveLength(0)
  })
  it('rounds shares to centavos and refuses when they no longer add up', async () => {
    const { store, resolve } = setup()
    const shares = [MIKE, MJ, 'p-x'].map((person) => ({ person, amount: 333.333 }))
    await expect(saveSplit(store, { ...base, amount: 1000 }, { paidBy: 'me', shares, myShare: 0 }, resolve)).rejects.toThrow('0.01 short')
    expect(store.current().debts).toHaveLength(0)
  })
  it('leaves with_people empty with one other person', async () => {
    const { store, resolve } = setup()
    await saveSplit(store, { ...base, amount: 1000 }, { paidBy: 'me', shares: [{ person: MIKE, amount: 500 }], myShare: 500 }, resolve)
    expect(store.current().transactions.find((t) => t.kind === 'expense')!.with_people).toEqual([])
  })
})

describe('helpers', () => {
  it('isIouOpening is true only for the IOU money row', async () => {
    const { store } = await dinner()
    const d = store.current()
    const opening = d.transactions.find((t) => t.kind === 'debt_out')!
    expect(isIouOpening(opening, d.debts, d.transactions)).toBe(true)
    const back = { ...opening, id: 'x', kind: 'debt_in' } as Tx
    expect(isIouOpening(back, d.debts, d.transactions)).toBe(false)
    const loan = { id: 'l1', person_id: MIKE, direction: 'owed_to_me', title: 'Loan', principal: 100, started_on: DAY, due_on: null, note: null, closed_at: null } as Debt
    expect(isIouOpening({ ...opening, debt_id: 'l1' }, [loan], d.transactions)).toBe(false)
  })
  it('isIouOpening needs the IOU entry entry to still exist', async () => {
    const { store } = await dinner()
    const d = store.current()
    const opening = d.transactions.find((t) => t.kind === 'debt_out')!
    const entry = d.transactions.find((t) => t.kind === 'expense')!
    const without = d.transactions.filter((t) => t.id !== entry.id)
    expect(isIouOpening(opening, d.debts, without)).toBe(false)
    expect(isIouOpening(opening, d.debts.map((x) => ({ ...x, entry_id: null })), d.transactions)).toBe(false)
    expect(hideIouOpenings(without, d.debts).some((t) => t.kind === 'debt_out')).toBe(true)
    expect(hideIouOpenings(d.transactions, d.debts).some((t) => t.kind === 'debt_out')).toBe(false)
  })
  it('a split with my share 0 keeps its money rows visible', async () => {
    const { store, resolve } = setup()
    await saveSplit(store, base, { paidBy: 'me', shares: [{ person: MIKE, amount: 1500 }], myShare: 0 }, resolve)
    const d = store.current()
    expect(hideIouOpenings(d.transactions, d.debts).map((t) => t.kind)).toEqual(['debt_out'])
  })
  it('withSplitTotal shows a split I paid at its full total, and leaves other entries alone', async () => {
    const { store } = await dinner()
    const d = store.current()
    const entry = d.transactions.find((t) => t.kind === 'expense')!
    expect(withSplitTotal(entry, d.debts).amount).toBe(1500)
    expect(withSplitTotal({ ...entry, id: 'other' }, d.debts).amount).toBe(500)
  })
  it('splitTotal adds the others\' shares', async () => {
    const { store } = await dinner()
    const d = store.current()
    const entry = d.transactions.find((t) => t.kind === 'expense')!
    expect(splitTotal(entry, d.debts)).toBe(1500)
    expect(iousOf(entry.id, d.debts)).toHaveLength(2)
  })
  it('staleIous: 7 days in, 6 out, closed out, loans out', () => {
    const t = today()
    const mk = (id: string, started: string, extra: Partial<Debt> = {}) =>
      ({ id, person_id: MIKE, direction: 'owed_to_me', kind: 'split', title: id, principal: 100, started_on: started, due_on: null, note: null, closed_at: null, ...extra }) as Debt
    const debts = [
      mk('old', addDays(t, -7)),
      mk('new', addDays(t, -6)),
      mk('closed', addDays(t, -20), { closed_at: 'x' }),
      mk('loan', addDays(t, -20), { kind: 'loan' }),
      mk('nokind', addDays(t, -20), { kind: undefined }),
      mk('older', addDays(t, -9)),
    ]
    expect(staleIous(debts, [], t).map((d) => d.id)).toEqual(['older', 'old'])
  })
})

describe('updateSplit', () => {
  it('changes the expense, the IOUs and their money rows', async () => {
    const { store } = await dinner()
    const entry = store.current().transactions.find((t) => t.kind === 'expense')!
    const ids = store.current().debts.map((d) => d.id)
    await updateSplit(store, entry, 1800, [{ debtId: ids[0], amount: 700 }, { debtId: ids[1], amount: 600 }], 500)
    const d = store.current()
    expect(d.transactions.find((t) => t.id === entry.id)!.amount).toBe(500)
    expect(d.debts.map((x) => x.principal)).toEqual([700, 600])
    expect(d.transactions.filter((t) => t.kind === 'debt_out').map((t) => t.amount)).toEqual([700, 600])
    expect(bal(store)).toBe(1000 - 1800)
    expect(spent(store)).toBe(500)
  })
  it('changes what I owe when someone else paid', async () => {
    const { store, resolve } = setup()
    await saveSplit(store, { ...base, amount: 300 }, { paidBy: MIKE, shares: [], myShare: 300 }, resolve)
    const entry = store.current().transactions.find((t) => t.kind === 'expense')!
    await updateSplit(store, entry, 400, [], 400)
    expect(store.current().debts[0].principal).toBe(400)
    expect(store.current().transactions.find((t) => t.id === entry.id)!.amount).toBe(400)
    expect(bal(store)).toBe(1000)
    expect(spent(store)).toBe(400)
  })
  it('is refused after a share was let go', async () => {
    const { store } = await dinner()
    const d = store.current()
    await letGo(store, d.debts.find((x) => x.person_id === MIKE)!, 'expense')
    const entry = d.transactions.find((t) => t.kind === 'expense')!
    await expect(updateSplit(store, entry, 1500, d.debts.map((x) => ({ debtId: x.id, amount: 500 })), 500)).rejects.toThrow("Mike's share is already settled or let go, so this split can't change.")
  })
  it('is refused after a repayment, naming the person and amount', async () => {
    const { store } = await dinner()
    const d = store.current()
    const mike = d.debts.find((x) => x.person_id === MIKE)!
    await store.insert('transactions', { kind: 'debt_in', amount: 250, occurred_on: DAY, account_id: ACC.gcash, debt_id: mike.id } as Partial<Tx>)
    const entry = d.transactions.find((t) => t.kind === 'expense')!
    await expect(updateSplit(store, entry, 1500, d.debts.map((x) => ({ debtId: x.id, amount: 500 })), 500)).rejects.toThrow("Mike already paid back ₱250")
  })
  it('refuses changing whose share is zero', async () => {
    const { store } = await dinner()
    const entry = store.current().transactions.find((t) => t.kind === 'expense')!
    const ds = store.current().debts
    await expect(updateSplit(store, entry, 1500, ds.map((x) => ({ debtId: x.id, amount: 750 })), 0)).rejects.toThrow('Delete and add it again')
  })
})

describe('updateSplit moving account and date', () => {
  it('moves the expense and every IOU money row to the new account', async () => {
    const { store } = await dinner()
    const entry = store.current().transactions.find((t) => t.kind === 'expense')!
    const ds = store.current().debts
    await updateSplit(store, entry, 1500, ds.map((x) => ({ debtId: x.id, amount: 500 })), 500, { accountId: ACC.bdo })
    const d = store.current()
    expect(d.transactions.find((t) => t.id === entry.id)!.account_id).toBe(ACC.bdo)
    const out = d.transactions.filter((t) => t.kind === 'debt_out')
    expect(out).toHaveLength(2)
    expect(out.every((t) => t.account_id === ACC.bdo)).toBe(true)
    expect(bal(store)).toBe(1000)
    expect(balances(d.accounts, d.transactions).get(ACC.bdo)).toBe(10000 - 1500)
  })
  it('moves the IOUs and their money rows to the new date', async () => {
    const { store } = await dinner()
    const entry = store.current().transactions.find((t) => t.kind === 'expense')!
    const ds = store.current().debts
    await updateSplit(store, entry, 1500, ds.map((x) => ({ debtId: x.id, amount: 500 })), 500, { occurredOn: '2026-12-01' })
    const d = store.current()
    expect(d.transactions.find((t) => t.id === entry.id)!.occurred_on).toBe('2026-12-01')
    expect(d.debts.every((x) => x.started_on === '2026-12-01')).toBe(true)
    expect(d.transactions.filter((t) => t.kind === 'debt_out').every((t) => t.occurred_on === '2026-12-01')).toBe(true)
  })
  it('keeps the account of a split someone else paid, and moves the date', async () => {
    const { store, resolve } = setup()
    await saveSplit(store, { ...base, amount: 300 }, { paidBy: MIKE, shares: [], myShare: 300 }, resolve)
    const entry = store.current().transactions.find((t) => t.kind === 'expense')!
    await updateSplit(store, entry, 300, [], 300, { occurredOn: '2026-12-02' })
    const d = store.current()
    expect(d.transactions.find((t) => t.id === entry.id)!.account_id).toBe(ACC.gcash)
    expect(d.debts[0].started_on).toBe('2026-12-02')
    expect(bal(store)).toBe(1000)
  })
})

describe('deleteSplit', () => {
  it('removes everything', async () => {
    const { store } = await dinner()
    const start = 1000
    await deleteSplit(store, store.current().transactions.find((t) => t.kind === 'expense')!)
    const d = store.current()
    expect(d.transactions).toHaveLength(0)
    expect(d.debts).toHaveLength(0)
    expect(bal(store)).toBe(start)
  })
  it('is refused after a share was let go', async () => {
    const { store } = await dinner()
    await letGo(store, store.current().debts.find((x) => x.person_id === MJ)!, 'expense')
    await expect(deleteSplit(store, store.current().transactions.find((t) => t.kind === 'expense')!)).rejects.toThrow("MJ's share is already settled or let go, so this split can't change.")
    expect(store.current().debts).toHaveLength(2)
  })
  it('is refused after a repayment', async () => {
    const { store } = await dinner()
    const mike = store.current().debts.find((x) => x.person_id === MIKE)!
    await store.insert('transactions', { kind: 'debt_in', amount: 100, occurred_on: DAY, account_id: ACC.gcash, debt_id: mike.id } as Partial<Tx>)
    await expect(deleteSplit(store, store.current().transactions.find((t) => t.kind === 'expense')!)).rejects.toThrow('Mike already paid back ₱100. Delete that payment first.')
    expect(store.current().debts).toHaveLength(2)
  })
})

describe('letGo', () => {
  it('money owed to me: closes it and adds a history-only expense of what is left', async () => {
    const { store } = await dinner()
    const mike = store.current().debts.find((x) => x.person_id === MIKE)!
    await store.insert('transactions', { kind: 'debt_in', amount: 100, occurred_on: DAY, account_id: ACC.gcash, debt_id: mike.id } as Partial<Tx>)
    const before = { bal: bal(store), spent: spent(store) }
    const { entryId } = await letGo(store, mike, 'expense')
    const d = store.current()
    expect(d.debts.find((x) => x.id === mike.id)!.closed_at).not.toBeNull()
    expect(d.debts.find((x) => x.id === mike.id)!.note).toBe('Let go')
    const e = d.transactions.find((t) => t.id === entryId)!
    expect(e).toMatchObject({ kind: 'expense', amount: 400, affects_balance: false, person_id: MIKE, category_id: CAT.food, note: "Dinner · Mike's share" })
    expect(bal(store)).toBe(before.bal)
    // the entry is dated today, so count it in its own month
    expect(monthTotals(d.transactions, today().slice(0, 7)).spent - (today().slice(0, 7) === month ? before.spent : 0)).toBe(400)
  })
  it('runs once: a second let go throws and adds nothing', async () => {
    const { store } = await dinner()
    const mike = store.current().debts.find((x) => x.person_id === MIKE)!
    await letGo(store, mike, 'expense')
    const n = store.current().transactions.length
    await expect(letGo(store, mike, 'expense')).rejects.toThrow('This one is already settled or let go.')
    expect(store.current().transactions).toHaveLength(n)
  })
  it('giving has no category', async () => {
    const { store } = await dinner()
    const { entryId } = await letGo(store, store.current().debts[0], 'giving')
    expect(store.current().transactions.find((t) => t.id === entryId)!.category_id).toBeNull()
  })
  it('money I owe: closes it and adds nothing', async () => {
    const { store, resolve } = setup()
    await saveSplit(store, { ...base, amount: 300 }, { paidBy: MIKE, shares: [], myShare: 300 }, resolve)
    const n = store.current().transactions.length
    const { entryId } = await letGo(store, store.current().debts[0], 'expense')
    expect(entryId).toBeNull()
    expect(store.current().debts[0].closed_at).not.toBeNull()
    expect(store.current().transactions).toHaveLength(n)
  })
})

describe('makeLoan', () => {
  it('sets kind and due date', async () => {
    const { store } = await dinner()
    await makeLoan(store, store.current().debts[0], '2027-01-15')
    expect(store.current().debts[0]).toMatchObject({ kind: 'loan', due_on: '2027-01-15' })
  })
})

describe('split display helpers', () => {
  it('hides opening rows but keeps the expense and repayments', async () => {
    const { store, made } = await dinner()
    const all = store.current().transactions
    const shown = hideIouOpenings(all, store.current().debts)
    expect(shown.map((t) => t.id)).toEqual([made.txIds[0]])
    expect(all.length).toBeGreaterThan(shown.length)
  })
  it('describes the sub line', async () => {
    const { store, made } = await dinner()
    const e = store.current().transactions.find((t) => t.id === made.txIds[0])!
    expect(splitSub(e, store.current().debts, () => 'x')).toBe('Split · yours ₱500')
  })
  it('states: open, part back, settled, let go', () => {
    const d = { id: 'd', principal: 250, direction: 'owed_to_me', kind: 'split', closed_at: null, note: null } as Debt
    expect(iouState(d, [])).toBe('open')
    const back = { kind: 'debt_in', debt_id: 'd', amount: 100 } as Tx
    expect(iouState(d, [back])).toBe('₱100 of ₱250 back')
    expect(iouState({ ...d, closed_at: 'x' }, [back])).toBe('settled')
    expect(iouState({ ...d, closed_at: 'x', note: 'Let go' }, [])).toBe('let go')
  })
})

describe('wasLetGo', () => {
  const d = { id: 'd', closed_at: null, note: null, kind: 'split' } as Debt
  it('is true only for a closed split debt whose note carries Let go', () => {
    expect(wasLetGo({ ...d, closed_at: 'x', note: 'Let go' })).toBe(true)
    expect(wasLetGo({ ...d, closed_at: 'x', note: 'Let go', kind: 'loan' })).toBe(false)
    expect(wasLetGo({ ...d, closed_at: 'x', note: 'Dinner · Let go' })).toBe(true)
    expect(wasLetGo({ ...d, closed_at: 'x', note: null })).toBe(false)
    expect(wasLetGo({ ...d, closed_at: 'x', note: 'Forgiven on 2026-11-20' })).toBe(false)
    expect(wasLetGo({ ...d, closed_at: null, note: 'Let go' })).toBe(false)
  })
})

describe('To settle row helpers', () => {
  it('names the origin entry with its date, or falls back to the title', async () => {
    const { store } = setup()
    const d = { id: 'd1', person_id: MIKE, direction: 'owed_to_me', title: 'Dinner', principal: 250, started_on: '2026-11-15', due_on: null, note: null, closed_at: null, kind: 'split', entry_id: 'e1' } as Debt
    const e = { id: 'e1', note: 'Dinner out', occurred_on: '2026-11-15' } as Tx
    expect(iouOrigin(d, [e])).toBe('Dinner out · Nov 15')
    expect(iouOrigin(d, [])).toBe('Dinner')
    expect(iouOrigin({ ...d, entry_id: null }, [e])).toBe('Dinner')
    expect(store).toBeTruthy()
  })
  it('counts open days from started_on', () => {
    expect(iouDaysOpen({ started_on: '2026-12-01' } as Debt, '2026-12-10')).toBe(9)
    expect(iouDaysOpen({ started_on: '2026-12-10' } as Debt, '2026-12-10')).toBe(0)
  })
  it('words the days', () => {
    expect(openLabel(9)).toBe('open 9 days')
    expect(openLabel(1)).toBe('open 1 day')
    expect(openLabel(0)).toBe('open today')
  })
})
