import { describe, expect, it, vi } from 'vitest'
vi.mock('./assistant', async (orig) => ({ ...(await orig<typeof import('./assistant')>()), keepPhoto: vi.fn(async () => 'user-1/2026-11-30-abc.jpg') }))
vi.mock('./photos', async (orig) => ({ ...(await orig<typeof import('./photos')>()), removePhoto: vi.fn(async () => undefined) }))
import { checkReady, findDuplicate, recordEntry, splitDraftOf, splitLine, undoRecord } from './record'
import { ACC, BILL_ID, CAT, baseData, fakeStore } from './testing'
import { ensureParty } from './parties'
import type { KatyEntry } from './katy'
import type { Photo } from './photos'

const ON = '2026-11-30'
const ready = (e: Partial<KatyEntry>): KatyEntry => ({ ref: 'e1', status: 'ready', kind: 'expense', amount: 180, category_id: CAT.food, account_id: ACC.gcash, occurred_on: ON, ...e })

describe('checkReady', () => {
  it('a skip needs no amount and takes the bill’s name', () => {
    const r = checkReady(ready({ kind: 'bill_skip', bill_id: BILL_ID, amount: null, category_id: undefined, account_id: undefined }), baseData(), ON)
    expect(r).toMatchObject({ status: 'ready', amount: 1850, note: 'Meralco' })
  })
  it('asks for a missing amount', () => {
    const r = checkReady(ready({ amount: null }), baseData(), ON)
    expect(r).toMatchObject({ status: 'needs', missing: 'amount' })
  })
  it('assumes the usual account', () => {
    const r = checkReady(ready({ account_id: undefined }), baseData(), ON)
    expect(r).toMatchObject({ status: 'ready', account_id: ACC.wallet, account_assumed: true })
  })
  it('never assumes a transfer account', () => {
    const r = checkReady(ready({ kind: 'transfer', account_id: ACC.bdo, category_id: undefined }), baseData(), ON)
    expect(r).toMatchObject({ status: 'needs', missing: 'to_account' })
    expect(r.choices?.map((c) => c.value)).toEqual([`to_account_id:${ACC.wallet}`, `to_account_id:${ACC.gcash}`])
  })
  it('gives spending without a category the Other category', () => {
    expect(checkReady(ready({ category_id: undefined }), baseData(), ON).category_id).toBe(CAT.other)
  })
  it('refuses items that add up to more than the total', () => {
    const r = checkReady(ready({ amount: 100, items: [{ name: 'a', amount: 80, category_id: null }, { name: 'b', amount: 40, category_id: null }] }), baseData(), ON)
    expect(r).toMatchObject({ status: 'needs', missing: 'amount' })
    expect(r.choices?.map((c) => c.value)).toEqual(['amount:120', 'items:clear'])
  })
  it('refuses a date in the future', () => {
    expect(checkReady(ready({ occurred_on: '2026-12-05' }), baseData(), ON)).toMatchObject({ status: 'needs', missing: 'date' })
  })
  it('catches a duplicate, unless confirmed', () => {
    const d = baseData()
    d.transactions = [{ id: 't1', kind: 'expense', amount: 180, occurred_on: ON, account_id: ACC.gcash, to_account_id: null, category_id: CAT.food, debt_id: null, recurring_id: null, note: null, created_at: new Date(Date.now() - 60_000).toISOString() }]
    expect(checkReady(ready({}), d, ON)).toMatchObject({ status: 'needs', missing: 'duplicate' })
    expect(checkReady(ready({ confirmed: true }), d, ON).status).toBe('ready')
    expect(findDuplicate(d, ready({}), Date.now() + 11 * 60_000)).toBeUndefined()
  })
  it('leaves KATY’s own questions alone', () => {
    const e = ready({ status: 'needs', missing: 'grouping', question: 'One receipt?' })
    expect(checkReady(e, baseData(), ON)).toBe(e)
  })
  it('pays a bill from the bill’s own account when none is named', () => {
    const r = checkReady(ready({ kind: 'bill_paid', bill_id: BILL_ID, account_id: undefined, category_id: undefined }), baseData(), ON)
    expect(r.status).toBe('ready')
    expect(r.account_id).toBe(ACC.gcash)
    expect(r.account_assumed).toBeFalsy()
  })
  it('asks which account pays a card bill when the usual account is the card', () => {
    const d = baseData()
    d.recurring = [{ ...d.recurring[0], kind: 'transfer', account_id: null, to_account_id: ACC.wallet, category_id: null }]
    const r = checkReady(ready({ kind: 'bill_paid', bill_id: BILL_ID, account_id: undefined, category_id: undefined }), d, ON)
    expect(r).toMatchObject({ status: 'needs', missing: 'account' })
    expect(r.choices?.map((c) => c.value)).toEqual([`account_id:${ACC.gcash}`, `account_id:${ACC.bdo}`])
  })
  it('items without a price don’t count toward the total', () => {
    const r = checkReady(ready({ amount: 100, items: [{ name: 'Utensils', amount: null, category_id: null }, { name: 'Coke', amount: 100, category_id: null }] }), baseData(), ON)
    expect(r.status).toBe('ready')
  })
  it('needs a name for a loan', () => {
    expect(checkReady(ready({ kind: 'lend', category_id: undefined }), baseData(), ON)).toMatchObject({ status: 'needs', missing: 'what' })
  })
})

describe('recordEntry and undoRecord', () => {
  it('saves spending with a new place, person and items, and undo removes all of it', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ place: 'Jollibee', person: 'Mama', items: [{ name: 'Chickenjoy', amount: 105, category_id: null }] }))
    const tx = s.current().transactions[0]
    expect(tx).toMatchObject({ amount: 180, place_id: s.current().places[0].id, person_id: s.current().people[0].id, items: [{ name: 'Chickenjoy', amount: 105, category_id: null }] })
    expect(rec.createdPlace?.id).toBe(s.current().places[0].id)
    await undoRecord(s, rec)
    expect(s.current().transactions).toHaveLength(0)
    expect(s.current().places).toHaveLength(0)
    expect(s.current().people).toHaveLength(0)
  })
  it('never removes a place that already existed', async () => {
    const d = baseData()
    d.places = [{ id: 'p1', name: 'Puregold', note: null }]
    const s = fakeStore(d)
    const rec = await recordEntry(s, ready({ place: 'puregold' }))
    expect(s.current().transactions[0].place_id).toBe('p1')
    expect(rec.createdPlace).toBeUndefined()
    await undoRecord(s, rec)
    expect(s.current().places).toHaveLength(1)
  })
  it('records a loan, and undo removes the loan, its money and the new person', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ kind: 'lend', person: 'Ana', category_id: undefined, amount: 500 }))
    expect(s.current().debts).toHaveLength(1)
    expect(s.current().transactions[0]).toMatchObject({ kind: 'debt_out', amount: 500 })
    await undoRecord(s, rec)
    expect(s.current().debts).toHaveLength(0)
    expect(s.current().transactions).toHaveLength(0)
    expect(s.current().people).toHaveLength(0)
  })
  it('saves more than one person, and undo removes the new ones', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ amount: 1500, person: 'Mike', with_people: ['MJ', 'Mike'] }))
    const t = s.current().transactions[0]
    const id = (name: string) => s.current().people.find((p) => p.name === name)!.id
    expect(t.person_id).toBe(id('Mike'))
    expect(t.with_people).toEqual([id('MJ')])
    await undoRecord(s, rec)
    expect(s.current().people).toHaveLength(0)
  })
  it('moves the next person up when there is no first person', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ amount: 300, with_people: ['MJ'] }))
    const t = s.current().transactions[0]
    expect(t.person_id).toBe(s.current().people.find((p) => p.name === 'MJ')!.id)
    expect(t.with_people ?? []).toEqual([])
    await undoRecord(s, rec)
    expect(s.current().people).toHaveLength(0)
  })
  it('pays a bill, and undo puts the bill back', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ kind: 'bill_paid', bill_id: BILL_ID, amount: 1850, category_id: undefined }))
    expect(s.current().recurring[0].next_due).toBe('2027-01-06')
    expect(s.current().transactions[0]).toMatchObject({ recurring_id: BILL_ID, amount: 1850 })
    await undoRecord(s, rec)
    expect(s.current().recurring[0].next_due).toBe('2026-12-06')
    expect(s.current().transactions).toHaveLength(0)
  })
  it('skips a bill without a payment, and undo puts the date back', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ kind: 'bill_skip', bill_id: BILL_ID, amount: 1850, category_id: undefined }))
    expect(s.current().recurring[0].next_due).toBe('2027-01-06')
    expect(s.current().transactions).toHaveLength(0)
    await undoRecord(s, rec)
    expect(s.current().recurring[0].next_due).toBe('2026-12-06')
  })
  it('keeps a note, and undo removes it', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ kind: 'note', note: 'Jonathan asked for help', amount: null, category_id: undefined, account_id: undefined }))
    expect(s.current().notes[0].body).toBe('Jonathan asked for help')
    await undoRecord(s, rec)
    expect(s.current().notes).toHaveLength(0)
  })
  it('marks a past entry as history only', async () => {
    const s = fakeStore(baseData())
    await recordEntry(s, ready({}), [], [], { affectsBalance: false })
    expect(s.current().transactions[0].affects_balance).toBe(false)
  })
  it('two saves in a row share one new place, and undoing the first keeps it', async () => {
    const s = fakeStore(baseData())
    const first = await recordEntry(s, ready({ place: 'Jollibee' }))
    const second = await recordEntry(s, ready({ place: 'Jollibee', amount: 90 }))
    expect(s.current().places).toHaveLength(1)
    const [a, b] = s.current().transactions
    expect(a.place_id).toBe(s.current().places[0].id)
    expect(b.place_id).toBe(a.place_id)
    expect(second.createdPlace).toBeUndefined()
    await undoRecord(s, first)
    expect(s.current().transactions).toHaveLength(1)
    expect(s.current().places).toHaveLength(1)
  })
  it('leaves nothing behind when saving fails part way', async () => {
    const s = fakeStore(baseData())
    const insert = s.insert
    s.insert = (async (table: string, row: never) => {
      if (table === 'transactions') throw new Error('offline')
      return insert(table as never, row)
    }) as unknown as typeof s.insert
    await expect(recordEntry(s, ready({ place: 'Jollibee' }))).rejects.toThrow('offline')
    expect(s.current().places).toHaveLength(0)
  })
})

describe('saving with pictures', () => {
  const photo = { blob: new Blob(), url: 'blob:x', base64: 'AAA', type: 'image/jpeg' } as Photo
  it('gives a new place its brand tile', async () => {
    const s = fakeStore(baseData())
    await recordEntry(s, ready({ place: 'Puregold Cubao' }))
    expect(s.current().places[0].picture).toBe('brand:puregold')
  })
  it('puts a new person photo in the gallery, and undo removes both', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ person: 'Ana' }), [photo], [{ index: 0, use: 'person', name: 'Ana' }])
    const g = s.current().gallery
    expect(g).toHaveLength(1)
    expect(s.current().people[0]).toMatchObject({ picture: `gallery:${g[0].id}`, photo_path: g[0].path })
    await undoRecord(s, rec)
    expect(s.current().people).toHaveLength(0)
    expect(s.current().gallery).toHaveLength(0)
  })
  it('keeps an existing place picture when none is given', async () => {
    const d = baseData()
    d.places = [{ id: 'pl1', name: 'Aling Nena', note: null, picture: 'icon:store' }]
    const s = fakeStore(d)
    await recordEntry(s, ready({ place: 'Aling Nena' }))
    expect(s.current().places[0].picture).toBe('icon:store')
  })
  it('stores an entry picture', async () => {
    const s = fakeStore(baseData())
    await recordEntry(s, ready({ picture: 'icon:rice' }))
    expect(s.current().transactions[0].picture).toBe('icon:rice')
  })
  const failing = (table: string) => {
    const s = fakeStore(baseData())
    const insert = s.insert.bind(s)
    s.insert = (async (t: string, row: unknown) => {
      if (t === table) throw new Error('boom')
      return insert(t as 'places', row as never)
    }) as typeof s.insert
    return s
  }
  it('leaves nothing behind when the person fails after the place was saved with a photo', async () => {
    const s = failing('people')
    await expect(
      recordEntry(s, ready({ place: 'Aling Nena', person: 'Ana' }), [photo], [{ index: 0, use: 'place', name: 'Aling Nena' }]),
    ).rejects.toThrow('boom')
    expect(s.current().gallery).toHaveLength(0)
    expect(s.current().places).toHaveLength(0)
  })
  it('removes the gallery row when the new place cannot be saved', async () => {
    const s = failing('places')
    await expect(ensureParty(s, 'place', { id: null, name: 'Aling Nena', photo })).rejects.toThrow('boom')
    expect(s.current().gallery).toHaveLength(0)
  })
  it('stores an explicit picture on a new party', async () => {
    const s = fakeStore(baseData())
    await ensureParty(s, 'person', { id: null, name: 'Ana', photo: null, picture: 'icon:user' })
    expect(s.current().people[0].picture).toBe('icon:user')
  })
  it('leaves the old gallery image when an existing party gets a new photo', async () => {
    const d = baseData()
    d.gallery = [{ id: 'g0', path: 'user-1/old.jpg', label: null } as never]
    d.people = [{ id: 'p1', name: 'Ana', note: null, photo_path: 'user-1/old.jpg', picture: 'gallery:g0' }]
    const s = fakeStore(d)
    await ensureParty(s, 'person', { id: null, name: 'Ana', photo })
    expect(s.current().gallery.some((g) => g.id === 'g0')).toBe(true)
    expect(s.current().people[0].picture).not.toBe('gallery:g0')
  })
  it('"No picture" on an existing party clears both the picture and the older photo', async () => {
    const d = baseData()
    d.places = [{ id: 'pl1', name: 'Aling Nena', note: null, photo_path: 'user-1/old.jpg', picture: null }]
    d.people = [{ id: 'p1', name: 'Ana', note: null, photo_path: 'user-1/ana.jpg', picture: 'icon:user' }]
    const s = fakeStore(d)
    await ensureParty(s, 'place', { id: 'pl1', name: 'Aling Nena', photo: null, picture: null })
    await ensureParty(s, 'person', { id: 'p1', name: 'Ana', photo: null, picture: null })
    expect(s.current().places[0]).toMatchObject({ picture: null, photo_path: null })
    expect(s.current().people[0]).toMatchObject({ picture: null, photo_path: null })
  })
})

describe('split and let go', () => {
  it('saves an equal split with new people, and undo removes everything', async () => {
    const s = fakeStore(baseData())
    const e = checkReady(ready({ amount: 1500, person: 'Mike', with_people: ['MJ'], split: {} }), baseData(), ON)
    expect(e.status).toBe('ready')
    const rec = await recordEntry(s, e)
    const d = s.current()
    expect(d.transactions.filter((t) => t.kind === 'expense').map((t) => t.amount)).toEqual([500])
    expect(d.debts.map((x) => [x.kind, x.direction, x.principal])).toEqual([['split', 'owed_to_me', 500], ['split', 'owed_to_me', 500]])
    expect(d.transactions.filter((t) => t.kind === 'debt_out')).toHaveLength(2)
    expect(rec.debtIds).toHaveLength(2)
    await undoRecord(s, rec)
    expect(s.current().transactions).toHaveLength(0)
    expect(s.current().debts).toHaveLength(0)
    expect(s.current().people).toHaveLength(0)
  })
  it('keeps people that existed before', async () => {
    const d = baseData()
    d.people = [{ id: 'p-mike', name: 'Mike', note: null }]
    const s = fakeStore(d)
    const rec = await recordEntry(s, ready({ amount: 300, person: 'Mike', split: {} }))
    await undoRecord(s, rec)
    expect(s.current().people.map((p) => p.name)).toEqual(['Mike'])
  })
  it('saves the someone-else-paid shape', async () => {
    const s = fakeStore(baseData())
    const e = checkReady(ready({ amount: 300, person: 'Mike', split: { paid_by: 'Mike' } }), baseData(), ON)
    expect(e.status).toBe('ready')
    await recordEntry(s, e)
    const d = s.current()
    expect(d.transactions).toHaveLength(1)
    expect(d.transactions[0]).toMatchObject({ amount: 300, affects_balance: false })
    expect(d.debts[0]).toMatchObject({ direction: 'i_owe', kind: 'split', principal: 300 })
  })
  it('asks who when a split has no people, and when the shares do not add up', () => {
    expect(checkReady(ready({ split: {} }), baseData(), ON)).toMatchObject({ status: 'needs', missing: 'what' })
    expect(checkReady(ready({ amount: 1000, person: 'Mike', split: { shares: [{ person: 'Mike', amount: 300 }], my_share: 300 } }), baseData(), ON)).toMatchObject({ status: 'needs', missing: 'what' })
  })
  it('removes the people it added when the save fails', async () => {
    const s = fakeStore(baseData())
    const real = s.insert
    s.insert = (async (table: string, row: unknown) => {
      if (table === 'debts' && s.current().debts.length === 1) throw new Error('boom')
      return real(table as 'debts', row as never)
    }) as typeof s.insert
    await expect(recordEntry(s, ready({ amount: 900, person: 'Mike', with_people: ['MJ'], split: {} }))).rejects.toThrow('boom')
    expect(s.current().people).toHaveLength(0)
    expect(s.current().transactions).toHaveLength(0)
    expect(s.current().debts).toHaveLength(0)
  })
  it('lets an IOU go, and undo reopens it', async () => {
    const s = fakeStore(baseData())
    const made = await recordEntry(s, ready({ amount: 500, person: 'Mike', split: {} }))
    const debt = s.current().debts[0]
    const e = checkReady({ ref: 'g', status: 'ready', kind: 'let_go', amount: null, debt_id: debt.id }, s.current(), ON)
    expect(e).toMatchObject({ status: 'ready', amount: 250, let_go_as: 'expense' })
    const rec = await recordEntry(s, e)
    expect(s.current().debts[0].closed_at).toBeTruthy()
    expect(s.current().debts[0].note).toBe('Let go')
    expect(s.current().transactions.some((t) => t.affects_balance === false)).toBe(true)
    await undoRecord(s, rec)
    expect(s.current().debts[0]).toMatchObject({ closed_at: null, note: null })
    expect(s.current().transactions.some((t) => t.affects_balance === false)).toBe(false)
    expect(s.current().debts).toHaveLength(1)
    void made
  })
  it('refuses to undo a split once someone paid back, and deletes nothing', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ amount: 500, person: 'Mike', split: {} }))
    const debt = s.current().debts[0]
    await recordEntry(s, { ref: 'p', status: 'ready', kind: 'loan_paid', amount: 100, debt_id: debt.id, account_id: ACC.gcash, occurred_on: ON })
    const before = s.current().transactions.length
    await expect(undoRecord(s, rec)).rejects.toThrow('Mike already paid back ₱100. Delete that payment first.')
    expect(s.current().transactions).toHaveLength(before)
    expect(s.current().debts).toHaveLength(1)
  })
  it('refuses to undo a split once an IOU was let go, and keeps the let-go entry', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, ready({ amount: 500, person: 'Mike', split: {} }))
    await recordEntry(s, checkReady({ ref: 'g', status: 'ready', kind: 'let_go', amount: null, debt_id: s.current().debts[0].id }, s.current(), ON))
    const before = s.current().transactions.length
    await expect(undoRecord(s, rec)).rejects.toThrow("Mike's share is already settled or let go")
    expect(s.current().transactions).toHaveLength(before)
    expect(s.current().debts).toHaveLength(1)
  })
  it('a split I paid cannot be history-only; someone else paid still can', async () => {
    const s = fakeStore(baseData())
    await expect(recordEntry(s, ready({ amount: 500, person: 'Mike', split: {} }), [], [], { affectsBalance: false })).rejects.toThrow("A split can't be history-only.")
    expect(s.current().transactions).toHaveLength(0)
    expect(s.current().debts).toHaveLength(0)
    expect(s.current().people).toHaveLength(0)
    await recordEntry(s, ready({ amount: 300, person: 'Mike', split: { paid_by: 'Mike' } }), [], [], { affectsBalance: false })
    expect(s.current().debts).toHaveLength(1)
  })
  it('shares that name people count as having people', () => {
    const e = checkReady(ready({ amount: 1000, split: { shares: [{ person: 'Mike', amount: 300 }], my_share: 700 } }), baseData(), ON)
    expect(e.status).toBe('ready')
  })
  it('paid_by me (any case, I, myself) means I paid', async () => {
    for (const who of ['me', 'Me', ' I ', 'myself']) {
      expect(splitDraftOf(ready({ amount: 600, person: 'Mike', split: { paid_by: who } }))).toMatchObject({ paidBy: 'me', shares: [{ person: 'Mike', amount: 300 }], myShare: 300 })
    }
    expect(checkReady(ready({ amount: 600, split: { paid_by: 'Me' } }), baseData(), ON)).toMatchObject({ status: 'needs', missing: 'what' })
    const s = fakeStore(baseData())
    await recordEntry(s, ready({ amount: 600, person: 'Mike', split: { paid_by: 'Me' } }))
    expect(s.current().debts[0]).toMatchObject({ direction: 'owed_to_me', principal: 300 })
    expect(s.current().people.map((p) => p.name)).toEqual(['Mike'])
  })
  it('a failed let go leaves no orphan history entry', async () => {
    const s = fakeStore(baseData())
    await recordEntry(s, ready({ amount: 500, person: 'Mike', split: {} }))
    const g = checkReady({ ref: 'g', status: 'ready', kind: 'let_go', amount: null, debt_id: s.current().debts[0].id }, s.current(), ON)
    const real = s.update
    s.update = (async () => { throw new Error('boom') }) as typeof s.update
    const before = s.current().transactions.length
    await expect(recordEntry(s, g)).rejects.toThrow('boom')
    s.update = real
    expect(s.current().transactions).toHaveLength(before)
  })
  it('describes a split for the card, never with an empty name list', () => {
    expect(splitLine(ready({ amount: 600, person: 'Mike', split: {} }))).toBe('Split with Mike · yours ₱300')
    expect(splitLine(ready({ amount: 600, split: {} }))).toBeUndefined()
    expect(splitLine(ready({ amount: 600, split: { paid_by: 'Mike' } }))).toMatch(/^Mike paid · you owe/)
  })
})
