import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyChoice, askKaty, bareAmount, buildContext, fromLocal, normalize, usualAccounts, type KatyEntry } from './katy'
import { ACC, CAT, baseData } from './testing'
import type { Tx } from './types'
import type { Photo } from './photos'

const invoke = vi.hoisted(() => vi.fn())
vi.mock('./supabase', () => ({ supabase: { functions: { invoke } } }))
vi.mock('./mock', () => ({ mock: false }))
vi.mock('./assistant', async () => ({
  ...(await vi.importActual<typeof import('./assistant')>('./assistant')),
  readLocally: vi.fn(async () => ({ reply: 'Local', entries: [{ kind: 'expense', amount: 50, account_id: 'acc-wallet', occurred_on: '2026-11-30' }] })),
}))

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

describe('usualAccounts ties', () => {
  it('prefers the account with the lower sort when used equally', () => {
    const d = baseData()
    d.transactions = [tx(ACC.bdo, '2026-11-20'), tx(ACC.gcash, '2026-11-21')]
    expect(usualAccounts(d, '2026-11-30').expense).toBe(ACC.gcash)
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

describe('normalize hardening', () => {
  it('drops unknown kinds and bad missing values, rounds amounts', () => {
    const r = normalize({ entries: [{ kind: 'teleport', amount: 5 }, { kind: 'expense', missing: 'bogus', amount: 12.345 }] })
    expect(r.entries).toHaveLength(1)
    expect(r.entries[0].missing).toBeUndefined()
    expect(r.entries[0].amount).toBe(12.35)
  })
  it('keeps only pictures the app accepts, on items and on the entry', () => {
    const r = normalize({ entries: [{ kind: 'expense', amount: 30, picture: 'http://x', items: [
      { name: 'Rice', amount: 10, picture: 'icon:rice' },
      { name: 'Eggs', amount: 10, picture: 'Icon:EGG' },
      { name: 'Soap', amount: 10, picture: 'gallery:6f1c2b0e-1d2a-4c3b-9f00-1234567890ab' },
      { name: 'Milk', amount: 10, picture: 5 },
    ] }, { kind: 'expense', amount: 5, picture: 'brand:jollibee' }] })
    expect(r.entries[0].picture).toBeUndefined()
    expect(r.entries[0].items).toEqual([
      { name: 'Rice', amount: 10, picture: 'icon:rice' },
      { name: 'Eggs', amount: 10 },
      { name: 'Soap', amount: 10, picture: 'gallery:6f1c2b0e-1d2a-4c3b-9f00-1234567890ab' },
      { name: 'Milk', amount: 10 },
    ])
    expect(r.entries[1].picture).toBe('brand:jollibee')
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

describe('bareAmount', () => {
  it('reads a message that is only an amount', () => {
    expect(bareAmount('850')).toBe(850)
    expect(bareAmount(' ₱1,200.50 ')).toBe(1200.5)
    expect(bareAmount('2k')).toBe(2000)
    expect(bareAmount('lunch 850')).toBeNull()
    expect(bareAmount('850 gcash')).toBeNull()
    expect(bareAmount('hello')).toBeNull()
  })
})

describe('applyChoice', () => {
  const draft: KatyEntry = { ref: 'e1', status: 'needs', kind: 'transfer', amount: 3000, account_id: ACC.bdo, missing: 'to_account', question: 'To which account?' }
  it('sets a field and clears the question', () => {
    const r = applyChoice(draft, `to_account_id:${ACC.gcash}`)
    expect(r.entry).toMatchObject({ to_account_id: ACC.gcash, status: 'ready' })
    expect(r.entry?.missing).toBeUndefined()
  })
  it('accepts field-name aliases', () => {
    expect(applyChoice(draft, `to_account:${ACC.gcash}`).entry).toMatchObject({ to_account_id: ACC.gcash, status: 'ready' })
    expect(applyChoice(draft, `account:${ACC.gcash}`).entry?.account_id).toBe(ACC.gcash)
    expect(applyChoice(draft, 'category:c1').entry?.category_id).toBe('c1')
    expect(applyChoice(draft, 'date:2026-01-02').entry?.occurred_on).toBe('2026-01-02')
  })
  it('sends the label when an unknown machine value must go as words', () => {
    expect(applyChoice(draft, 'mystery:abc', 'Wallet').send).toBe('Wallet')
    expect(applyChoice(draft, 'Wallet', 'Wallet').send).toBe('Wallet')
  })
  it('parses amounts', () => {
    expect(applyChoice(draft, 'amount:250.5').entry?.amount).toBe(250.5)
  })
  it('leaves the entry alone for a bad amount', () => {
    expect(applyChoice(draft, 'amount:abc').entry).toBe(draft)
    expect(applyChoice(draft, 'amount:').entry).toBe(draft)
    expect(applyChoice(draft, 'amount:0').entry).toBe(draft)
  })
  it('rounds amounts to cents', () => {
    expect(applyChoice(draft, 'amount:12.345').entry?.amount).toBe(12.35)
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

const photo = { blob: new Blob(), url: 'u', base64: 'AAA', type: 'image/jpeg' } as Photo
const err = (status: number, body: unknown) => ({ data: null, error: { context: new Response(JSON.stringify(body), { status }) } })

describe('askKaty', () => {
  beforeEach(() => {
    invoke.mockReset()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
  })

  it('passes the answer through and limits what it sends', async () => {
    invoke.mockResolvedValue({ data: { reply: 'Saved', entries: [{ kind: 'expense', status: 'ready', amount: 90 }], photos: [], usage: { used: 3, limit: 100 } }, error: null })
    const history = Array.from({ length: 12 }, (_, i) => ({ role: 'user' as const, text: String(i) }))
    const drafts: KatyEntry[] = [{ ref: 'd1', status: 'needs', kind: 'expense', amount: 5, confirmed: true }]
    const r = await askKaty({ message: 'coffee', photos: Array(6).fill(photo), history, drafts, data: baseData() })
    expect(r.offline).toBe(false)
    expect(r.usage).toEqual({ used: 3, limit: 100 })
    expect(r.entries[0]).toMatchObject({ kind: 'expense', status: 'ready', amount: 90 })
    const body = invoke.mock.calls[0][1].body
    expect(body.images.length).toBe(4)
    expect(body.history.length).toBe(8)
    expect(body.drafts[0].confirmed).toBeUndefined()
    expect(body.drafts[0].ref).toBe('d1')
  })

  it('falls back to the phone when over the limit', async () => {
    invoke.mockResolvedValue(err(429, { error: 'x', resetsOn: '2026-12-01', usage: { used: 100, limit: 100 } }))
    const r = await askKaty({ message: 'coffee', photos: [], history: [], drafts: [], data: baseData() })
    expect(r.offline).toBe(true)
    expect(r.limited?.resetsOn).toBe('2026-12-01')
    expect(r.usage?.used).toBe(100)
    expect(r.entries.length).toBeGreaterThan(0)
    expect(r.entries.every((e) => e.status === 'needs')).toBe(true)
  })

  it.each([
    [400, 'That’s too much for KATY at once.'],
    [502, 'That was a lot at once. Try fewer photos at a time.'],
  ])('shows KATY’s own %i error instead of reading on the phone', async (status, error) => {
    const { readLocally } = await import('./assistant')
    vi.mocked(readLocally).mockClear()
    invoke.mockResolvedValue(err(status, { error }))
    const r = await askKaty({ message: 'a', photos: [photo], history: [], drafts: [], data: baseData() })
    expect(r).toMatchObject({ reply: error, entries: [], photos: [], usage: null, offline: false })
    expect(readLocally).not.toHaveBeenCalled()
  })

  it('keeps trying after a 503 that isn’t about the key', async () => {
    invoke.mockResolvedValue(err(503, { error: 'busy' }))
    await askKaty({ message: 'a', photos: [], history: [], drafts: [], data: baseData() })
    await askKaty({ message: 'b', photos: [], history: [], drafts: [], data: baseData() })
    expect(invoke).toHaveBeenCalledTimes(2)
  })

  it('keeps the photo on an offline draft', async () => {
    invoke.mockResolvedValue(err(500, { error: 'x' }))
    const r = await askKaty({ message: '', photos: [photo], history: [], drafts: [], data: baseData() })
    expect(r.offline).toBe(true)
    expect(r.entries[0].photo_indexes).toEqual([0])
  })

  // last: a 503 about the missing key switches KATY off for the rest of this module's life
  it('stops calling the function after a 503 about the key', async () => {
    invoke.mockResolvedValue(err(503, { error: 'KATY isn’t set up yet: add ANTHROPIC_API_KEY to the function’s secrets.' }))
    const a = await askKaty({ message: 'a', photos: [], history: [], drafts: [], data: baseData() })
    expect(a.offline).toBe(true)
    expect(invoke).toHaveBeenCalledTimes(1)
    const b = await askKaty({ message: 'b', photos: [], history: [], drafts: [], data: baseData() })
    expect(b.offline).toBe(true)
    expect(invoke).toHaveBeenCalledTimes(1)
  })
})

describe('split and let go in KATY entries', () => {
  const norm = (e: object) => normalize({ entries: [{ ref: 'a', status: 'ready', amount: 100, ...e }] }).entries[0]
  it('keeps a clean split on an expense only', () => {
    expect(norm({ kind: 'expense', split: { paid_by: 'Mike', shares: [{ person: 'MJ', amount: 5 }, { person: 'X', amount: 0 }], my_share: 3 } }).split).toEqual({ paid_by: 'Mike', shares: [{ person: 'MJ', amount: 5 }], my_share: 3 })
    expect(norm({ kind: 'expense', split: {} }).split).toEqual({})
    expect(norm({ kind: 'income', split: {} }).split).toBeUndefined()
    expect(norm({ kind: 'expense', split: { my_share: -1 } }).split).toEqual({})
  })
  it('knows let_go', () => {
    expect(norm({ kind: 'let_go', debt_id: 'd1', let_go_as: 'giving' })).toMatchObject({ kind: 'let_go', let_go_as: 'giving' })
  })
  it('lists loans with their kind, and IOUs with the entry they came from', () => {
    const d = baseData()
    d.people = [{ id: 'p1', name: 'Mike', note: null }]
    d.transactions = [{ id: 't1', kind: 'expense', amount: 500, occurred_on: '2026-12-01', account_id: ACC.gcash, to_account_id: null, category_id: CAT.food, debt_id: null, recurring_id: null, note: 'Dinner' }]
    const debt = { person_id: 'p1', direction: 'owed_to_me' as const, principal: 500, started_on: '2026-12-01', due_on: null, note: null, closed_at: null }
    d.debts = [{ ...debt, id: 'a', title: 'Loan' }, { ...debt, id: 'b', title: 'Dinner', kind: 'split', entry_id: 't1' }]
    const loans = buildContext(d).loans
    expect(loans[0]).toMatchObject({ id: 'a', kind: 'loan' })
    expect(loans[0]).not.toHaveProperty('entry')
    expect(loans[1]).toMatchObject({ id: 'b', kind: 'split', entry: { label: 'Dinner', date: '2026-12-01' } })
  })
})
