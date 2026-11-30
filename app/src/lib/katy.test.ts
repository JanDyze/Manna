import { describe, expect, it } from 'vitest'
import { applyChoice, buildContext, fromLocal, normalize, usualAccounts, type KatyEntry } from './katy'
import { ACC, CAT, baseData } from './testing'
import type { Tx } from './types'

const tx = (account_id: string, occurred_on: string, kind: Tx['kind'] = 'expense'): Tx => ({
  id: crypto.randomUUID(), kind, amount: 100, occurred_on, account_id, to_account_id: null, category_id: CAT.food, debt_id: null, recurring_id: null, note: null,
})

describe('usualAccounts', () => {
  it('falls back to the cash account with no history', () => {
    expect(usualAccounts(baseData(), '2026-11-30')).toEqual({ expense: ACC.wallet, income: ACC.wallet, giving: ACC.wallet })
  })
  it('picks the most used account in the last 60 days, per kind', () => {
    const d = baseData()
    d.transactions = [tx(ACC.gcash, '2026-11-20'), tx(ACC.gcash, '2026-11-21'), tx(ACC.wallet, '2026-11-22'), tx(ACC.wallet, '2026-08-01'), tx(ACC.wallet, '2026-08-02'), tx(ACC.wallet, '2026-08-03'), tx(ACC.bdo, '2026-11-15', 'income')]
    expect(usualAccounts(d, '2026-11-30')).toEqual({ expense: ACC.gcash, income: ACC.bdo, giving: ACC.wallet })
  })
})

describe('buildContext', () => {
  it('marks usual accounts and lists places', () => {
    const d = baseData()
    d.places = [{ id: 'p1', name: 'Puregold', note: null }]
    const c = buildContext(d, Date.parse('2026-11-30T03:00:00Z')) as { accounts: { id: string; usualFor: string[] }[]; places: { name: string }[] }
    expect(c.accounts.find((a) => a.id === ACC.wallet)?.usualFor).toEqual(['expense', 'income', 'giving'])
    expect(c.places).toEqual([{ name: 'Puregold' }])
  })
})

describe('normalize', () => {
  it('fills safe defaults', () => {
    const r = normalize({ reply: 'Hi', entries: [{ kind: 'expense', status: 'weird', amount: -5, choices: [{ label: 'A', value: 'x' }, { nope: 1 }] }] })
    expect(r.reply).toBe('Hi')
    expect(r.entries[0].status).toBe('needs')
    expect(r.entries[0].amount).toBeNull()
    expect(r.entries[0].ref).toBeTruthy()
    expect(r.entries[0].choices).toEqual([{ label: 'A', value: 'x' }])
    expect(r.photos).toEqual([])
    expect(r.usage).toBeNull()
  })
})

describe('fromLocal', () => {
  it('turns an on-phone reading into a draft, asking for a missing amount', () => {
    const e = fromLocal({ kind: 'expense', amount: 0, account_id: ACC.wallet, occurred_on: '2026-11-30', note: 'Receipt' }, 0)
    expect(e.status).toBe('needs')
    expect(e.missing).toBe('amount')
    const ok = fromLocal({ kind: 'expense', amount: 180, account_id: ACC.gcash, category_id: CAT.food, occurred_on: '2026-11-30' }, 1)
    expect(ok.amount).toBe(180)
    expect(ok.missing).toBeUndefined()
  })
})

describe('applyChoice', () => {
  const draft: KatyEntry = { ref: 'e1', status: 'needs', kind: 'transfer', amount: 3000, account_id: ACC.bdo, missing: 'to_account', question: 'To which account?' }
  it('sets a field and clears the question', () => {
    const r = applyChoice(draft, `to_account_id:${ACC.gcash}`)
    expect(r.entry).toMatchObject({ to_account_id: ACC.gcash, status: 'ready' })
    expect(r.entry?.missing).toBeUndefined()
  })
  it('parses amounts', () => {
    expect(applyChoice(draft, 'amount:250.5').entry?.amount).toBe(250.5)
  })
  it('confirms or skips a duplicate', () => {
    expect(applyChoice(draft, 'confirm:yes').entry?.confirmed).toBe(true)
    expect(applyChoice(draft, 'confirm:no').skip).toBe(true)
  })
  it('clears items', () => {
    expect(applyChoice({ ...draft, items: [{ name: 'x', amount: 1, category_id: null }] }, 'items:clear').entry?.items).toBeUndefined()
  })
  it('sends anything else back to KATY', () => {
    expect(applyChoice(draft, 'Separate receipts').send).toBe('Separate receipts')
    expect(applyChoice(draft, 'say:One receipt').send).toBe('One receipt')
  })
})
