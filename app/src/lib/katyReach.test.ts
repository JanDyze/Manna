import { describe, expect, it, vi } from 'vitest'
vi.mock('./dates', async (orig) => ({ ...(await orig<typeof import('./dates')>()), today: () => '2026-12-02' }))
import { readLocally } from './assistant'
import { fromLocal, type KatyEntry } from './katy'
import { answer } from './katyReads'
import { checkReady, recordEntry, undoRecord } from './record'
import { ACC, BILL_ID, CAT, baseData, fakeStore } from './testing'
import type { Data } from './store'

const ON = '2026-12-02'

/** Their money with a goal, two loans, a food budget and some of the month spent. */
function data(): Data {
  const d = baseData()
  d.goals = [{ id: 'g-laptop', name: 'Laptop', target: 40000, target_on: null, icon: 'jar', closed_at: null }]
  d.goal_entries = [{ id: 'ge1', goal_id: 'g-laptop', amount: 10000, occurred_on: '2026-11-01', note: null }]
  d.people = [{ id: 'p-ana', name: 'Ana', note: null }, { id: 'p-ben', name: 'Kuya Ben', note: null }]
  d.debts = [
    { id: 'd-ana', person_id: 'p-ana', direction: 'owed_to_me', title: 'Loan to Ana', principal: 2000, started_on: '2026-11-01', due_on: null, note: null, closed_at: null },
    { id: 'd-ben', person_id: 'p-ben', direction: 'i_owe', title: 'Borrowed from Kuya Ben', principal: 5000, started_on: '2026-11-01', due_on: '2026-12-20', note: null, closed_at: null },
  ]
  d.budgets = [{ id: 'b-food', category_id: CAT.food, amount: 6000 }]
  d.categories.push({ id: 'cat-bills', name: 'Bills', kind: 'expense', icon: 'bolt', sort: 3, archived: false })
  d.transactions = [
    { id: 't1', kind: 'expense', amount: 1500, occurred_on: '2026-12-01', account_id: ACC.gcash, to_account_id: null, category_id: CAT.food, debt_id: null, recurring_id: null, note: 'Lunch' },
    { id: 't2', kind: 'income', amount: 30000, occurred_on: '2026-12-01', account_id: ACC.bdo, to_account_id: null, category_id: CAT.salary, debt_id: null, recurring_id: null, note: 'Salary' },
    { id: 't3', kind: 'debt_in', amount: 500, occurred_on: '2026-11-20', account_id: ACC.wallet, to_account_id: null, category_id: null, debt_id: 'd-ana', recurring_id: null, note: null },
  ]
  return d
}

/** What the phone reader makes of a message, as the capture sheet sees it (a draft, checked). */
async function read(message: string, d = data()) {
  const r = await readLocally(message, d)
  return { reply: r.reply, entries: r.entries.map((e, i) => checkReady(fromLocal(e, i), d, ON)) }
}

describe('KATY answers questions about their money (on the phone)', () => {
  it('balances, one account or all', () => {
    expect(answer('how much is in GCash?', data(), ON)).toBe('GCash has −₱500.')
    // the wallet holds Ana's ₱500 paid back too
    expect(answer('magkano pera ko?', data(), ON)).toBe('In all: ₱41,000.\n• Wallet: ₱1,500\n• GCash: −₱500\n• BDO: ₱40,000')
  })
  it('the month and a category’s budget', () => {
    expect(answer('how much did I spend this month?', data(), ON)).toBe('₱1,500 spent this month, ₱4,500 left of ₱6,000: about ₱150 a day.')
    expect(answer('how much is left for food?', data(), ON)).toBe('Food: ₱1,500 of ₱6,000 spent this month, ₱4,500 left.')
  })
  it('goals, loans, bills and the tithe', () => {
    expect(answer('how are my goals?', data(), ON)).toBe('Your goals:\n• Laptop: ₱10,000 of ₱40,000 (25%)')
    expect(answer('who owes me?', data(), ON)).toBe('Owed to you: Ana ₱1,500.\nYou owe: Kuya Ben ₱5,000 (due Dec 20, 2026).')
    expect(answer('how much do I owe Kuya Ben?', data(), ON)).toBe('You owe: Kuya Ben ₱5,000 (due Dec 20, 2026).')
    expect(answer('what bills are due?', data(), ON)).toBe('Coming up:\n• Meralco ₱1,850, due Dec 6, 2026')
    expect(answer('how much is my tithe?', data(), ON)).toBe('This month’s tithe is ₱3,000. ₱0 given so far, ₱3,000 still to give.')
  })
  it('only answers questions, not things to record', () => {
    expect(answer('budget food 6000', data(), ON)).toBeNull()
    expect(answer('lunch 180 gcash', data(), ON)).toBeNull()
  })
  it('the reader replies with the answer and records nothing', async () => {
    const r = await read('who owes me?')
    expect(r.entries).toHaveLength(0)
    expect(r.reply).toMatch(/^Owed to you: Ana/)
  })
})

describe('KATY records goals, bills, loan payments and limits (on the phone)', () => {
  it('skipping a bill this time', async () => {
    const { entries } = await read('skip meralco this month')
    expect(entries[0]).toMatchObject({ kind: 'bill_skip', bill_id: BILL_ID, note: 'Meralco', status: 'ready' })
  })
  it('a new goal, with a target date', async () => {
    const { entries } = await read('new goal emergency fund 30k by June')
    expect(entries[0]).toMatchObject({ kind: 'goal_new', amount: 30000, note: 'Emergency fund', target_on: '2027-06-30', status: 'ready' })
  })
  it('a new goal without an amount asks for it', async () => {
    const { entries } = await read('new goal bike')
    expect(entries[0]).toMatchObject({ kind: 'goal_new', status: 'needs', missing: 'amount', question: 'How much are you aiming for?' })
  })
  it('money set aside for a goal it knows', async () => {
    const { entries } = await read('add 2k to my laptop goal')
    expect(entries[0]).toMatchObject({ kind: 'goal_add', amount: 2000, goal_id: 'g-laptop', status: 'ready' })
  })
  it('a new bill, with its day and how often', async () => {
    const { entries } = await read('new bill netflix 549 monthly on the 15th')
    expect(entries[0]).toMatchObject({ kind: 'bill_new', amount: 549, note: 'Netflix', frequency: 'monthly', next_due: '2026-12-15', category_id: 'cat-bills', status: 'ready' })
  })
  it('a new bill with no day is next due a period from now', async () => {
    const { entries } = await read('add bill PLDT 1699 from GCash')
    expect(entries[0]).toMatchObject({ kind: 'bill_new', note: 'PLDT', next_due: '2027-01-02', account_id: ACC.gcash, status: 'ready' })
  })
  it('a loan paid back to me, into the usual account', async () => {
    const { entries } = await read('Ana paid me back 500')
    expect(entries[0]).toMatchObject({ kind: 'loan_paid', amount: 500, debt_id: 'd-ana', person: 'Ana', status: 'ready', account_assumed: true })
  })
  it('a loan I paid back', async () => {
    const { entries } = await read('I paid back Kuya Ben 1000 from BDO')
    expect(entries[0]).toMatchObject({ kind: 'loan_paid', amount: 1000, debt_id: 'd-ben', account_id: ACC.bdo, status: 'ready' })
  })
  it('more than is left on the loan asks', async () => {
    const { entries } = await read('Ana paid back 5000')
    expect(entries[0]).toMatchObject({ kind: 'loan_paid', status: 'needs', missing: 'amount' })
    expect(entries[0].choices?.[0].value).toBe('amount:1500')
  })
  it('a monthly limit for a category', async () => {
    const { entries } = await read('budget groceries 8000')
    expect(entries[0]).toMatchObject({ kind: 'budget', amount: 8000, category_id: CAT.groceries, status: 'ready' })
  })
  it('a limit for a category it can’t tell asks which', async () => {
    const { entries } = await read('set a budget of 3000')
    expect(entries[0]).toMatchObject({ kind: 'budget', status: 'needs', missing: 'what' })
    expect(entries[0].choices?.map((c) => c.label)).toContain('Groceries')
  })
  it('paying one of their bills', async () => {
    const { entries } = await read('paid meralco')
    expect(entries[0]).toMatchObject({ kind: 'bill_paid', bill_id: BILL_ID, amount: 1850, account_id: ACC.gcash, status: 'ready' })
  })
  it('everyday spending still reads as before', async () => {
    const { entries } = await read('lunch 180 gcash')
    expect(entries[0]).toMatchObject({ kind: 'expense', amount: 180, account_id: ACC.gcash })
  })
})

describe('money for a goal moves into savings', () => {
  const withSavings = (n = 1) => {
    const d = data()
    for (let i = 0; i < n; i++) d.accounts.push({ id: `acc-sav${i}`, name: i ? 'GoTyme' : 'Maribank', kind: 'savings', opening_balance: 0, sort: 5 + i, archived: false })
    return d
  }

  it('without a savings account it only counts', async () => {
    const { entries: [e] } = await read('add 2k to my laptop goal')
    expect(e).toMatchObject({ kind: 'goal_add', status: 'ready' })
    expect(e.account_id).toBeUndefined()
    expect(e.to_account_id).toBeUndefined()
  })
  it('with one, it moves from the usual account into it', async () => {
    const { entries: [e] } = await read('add 2k to my laptop goal', withSavings())
    expect(e).toMatchObject({ kind: 'goal_add', status: 'ready', to_account_id: 'acc-sav0', account_id: ACC.gcash, account_assumed: true })
  })
  it('from the account they name', async () => {
    const { entries: [e] } = await read('add 2k to my laptop goal from bdo', withSavings())
    expect(e).toMatchObject({ account_id: ACC.bdo, to_account_id: 'acc-sav0' })
    expect(e.account_assumed).toBeFalsy()
  })
  it('with two, it asks which', async () => {
    const { entries: [e] } = await read('add 2k to my laptop goal', withSavings(2))
    expect(e).toMatchObject({ status: 'needs', missing: 'to_account' })
    expect(e.choices?.map((c) => c.label)).toEqual(['Maribank', 'GoTyme'])
  })
  it('saving records the goal and the transfer; Undo takes back both', async () => {
    const d = withSavings()
    const s = fakeStore(d)
    const e = checkReady({ ref: 'r', status: 'ready', kind: 'goal_add', amount: 1000, goal_id: 'g-laptop', account_id: ACC.gcash }, d, ON)
    const rec = await recordEntry(s, e)
    expect(s.current().goal_entries.at(-1)).toMatchObject({ goal_id: 'g-laptop', amount: 1000 })
    expect(s.current().transactions.at(-1)).toMatchObject({ kind: 'transfer', amount: 1000, account_id: ACC.gcash, to_account_id: 'acc-sav0', note: 'Laptop goal' })
    await undoRecord(s, rec)
    expect(s.current().goal_entries).toHaveLength(1)
    expect(s.current().transactions).toHaveLength(3)
  })
})

describe('saving them, and Undo', () => {
  const entry = (e: Partial<KatyEntry>): KatyEntry => ({ ref: 'r', status: 'ready', kind: 'goal_new', amount: 1000, ...e })

  it('a new goal', async () => {
    const s = fakeStore(data())
    const rec = await recordEntry(s, entry({ kind: 'goal_new', amount: 30000, note: 'Emergency fund', target_on: '2027-06-30' }))
    expect(s.current().goals.at(-1)).toMatchObject({ name: 'Emergency fund', target: 30000, target_on: '2027-06-30', closed_at: null })
    await undoRecord(s, rec)
    expect(s.current().goals).toHaveLength(1)
  })
  it('money set aside for a goal', async () => {
    const s = fakeStore(data())
    const rec = await recordEntry(s, entry({ kind: 'goal_add', amount: 2000, goal_id: 'g-laptop', occurred_on: ON }))
    expect(s.current().goal_entries.at(-1)).toMatchObject({ goal_id: 'g-laptop', amount: 2000, occurred_on: ON })
    await undoRecord(s, rec)
    expect(s.current().goal_entries).toHaveLength(1)
  })
  it('a new bill', async () => {
    const s = fakeStore(data())
    const e = checkReady(entry({ kind: 'bill_new', amount: 549, note: 'Netflix', next_due: '2026-12-15' }), s.current(), ON)
    const rec = await recordEntry(s, e)
    expect(s.current().recurring.at(-1)).toMatchObject({ title: 'Netflix', kind: 'expense', amount: 549, frequency: 'monthly', every: 1, next_due: '2026-12-15', active: true, category_id: 'cat-bills' })
    await undoRecord(s, rec)
    expect(s.current().recurring).toHaveLength(1)
  })
  it('a loan paid in full closes it, and Undo opens it again', async () => {
    const s = fakeStore(data())
    const e = checkReady(entry({ kind: 'loan_paid', amount: 1500, debt_id: 'd-ana' }), s.current(), ON)
    const rec = await recordEntry(s, e)
    expect(s.current().transactions.at(-1)).toMatchObject({ kind: 'debt_in', amount: 1500, debt_id: 'd-ana', account_id: ACC.bdo })
    expect(s.current().debts.find((d) => d.id === 'd-ana')?.closed_at).toBeTruthy()
    await undoRecord(s, rec)
    expect(s.current().debts.find((d) => d.id === 'd-ana')?.closed_at).toBeNull()
    expect(s.current().debts).toHaveLength(2)
    expect(s.current().transactions).toHaveLength(3)
  })
  it('a part payment leaves the loan open', async () => {
    const s = fakeStore(data())
    const e = checkReady(entry({ kind: 'loan_paid', amount: 1000, debt_id: 'd-ben', account_id: ACC.bdo }), s.current(), ON)
    const rec = await recordEntry(s, e)
    expect(s.current().transactions.at(-1)).toMatchObject({ kind: 'debt_out', amount: 1000 })
    expect(s.current().debts.find((d) => d.id === 'd-ben')?.closed_at).toBeNull()
    expect(rec.reopenDebt).toBeUndefined()
  })
  it('a new limit, and a changed one goes back on Undo', async () => {
    const s = fakeStore(data())
    const added = await recordEntry(s, entry({ kind: 'budget', amount: 8000, category_id: CAT.groceries }))
    expect(s.current().budgets).toHaveLength(2)
    await undoRecord(s, added)
    expect(s.current().budgets).toHaveLength(1)
    const changed = await recordEntry(s, entry({ kind: 'budget', amount: 7000, category_id: CAT.food }))
    expect(s.current().budgets[0].amount).toBe(7000)
    await undoRecord(s, changed)
    expect(s.current().budgets[0].amount).toBe(6000)
  })
  it('never offers a duplicate check for them', () => {
    const d = data()
    d.transactions.push({ id: 'dup', kind: 'expense', amount: 1000, occurred_on: ON, account_id: ACC.wallet, to_account_id: null, category_id: CAT.food, debt_id: null, recurring_id: null, note: null, created_at: new Date().toISOString() })
    expect(checkReady(entry({ kind: 'budget', amount: 1000, category_id: CAT.food }), d, ON).status).toBe('ready')
  })
})
