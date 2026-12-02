import { describe, expect, it, vi } from 'vitest'
vi.mock('./dates', async (orig) => ({ ...(await orig<typeof import('./dates')>()), today: () => '2026-12-02' }))
import { placeIn, readLocally } from './assistant'
import { fromLocal } from './katy'
import { checkReady } from './record'
import { iconFromNote } from './entryIcon'
import { ACC, CAT, baseData } from './testing'
import type { Data } from './store'

function data(): Data {
  const d = baseData()
  d.places = [{ id: 'pl-sm', name: 'SM Supermarket', note: null }]
  d.people = [{ id: 'p-mama', name: 'Mama', note: null }]
  return d
}
async function read(message: string, d = data()) {
  const r = await readLocally(message, d)
  return r.entries.map((e, i) => checkReady(fromLocal(e, i), d, '2026-12-02'))
}

describe('the phone reader records where, who and what', () => {
  it('a caramel macchiato at Sinag Cafe: the store, the item, iced coffee', async () => {
    const [e] = await read('caramel macchiato 180 at sinag cafe gcash')
    expect(e).toMatchObject({ kind: 'expense', amount: 180, place: 'Sinag Cafe', note: 'Caramel macchiato', account_id: ACC.gcash, category_id: CAT.food, status: 'ready' })
    expect(e.items).toEqual([{ name: 'Caramel macchiato', amount: 180, category_id: null }])
    expect(iconFromNote(e.note)).toBe('icedcoffee')
  })

  it('a store they have used before, anywhere in the message', async () => {
    const [e] = await read('groceries 2,450 sm supermarket bdo')
    expect(e).toMatchObject({ place: 'SM Supermarket', note: 'Groceries', account_id: ACC.bdo })
    // "groceries" is the kind of spending, not a product
    expect(e.items).toBeUndefined()
  })

  it('"sa" works in Taglish', async () => {
    const [e] = await read('lunch 150 sa jollibee kahapon')
    expect(e).toMatchObject({ place: 'Jollibee', note: 'Lunch', occurred_on: '2026-12-01' })
  })

  it('someone they know is the person, not a store', async () => {
    const [e] = await read('gift 500 sa Mama')
    expect(e.place).toBeUndefined()
    expect(e.person).toBe('Mama')
  })

  it('a time or an account after "at" is not a store', async () => {
    expect((await read('lunch 180 at 12'))[0].place).toBeUndefined()
    expect((await read('load 100 sa gcash'))[0].place).toBeUndefined()
  })

  it('several things in one message keep their own stores', async () => {
    const [a, b] = await read('iced latte 160 at Sinag Cafe, jeep 26')
    expect(a).toMatchObject({ place: 'Sinag Cafe', note: 'Iced latte' })
    expect(b.place).toBeUndefined()
    expect(iconFromNote(a.note)).toBe('icedcoffee')
  })

  it('moving money never gets a store', async () => {
    const d = data()
    const [e] = await read('transfer 1000 from bdo to gcash at wise', d)
    expect(e.kind).toBe('transfer')
    expect(e.place).toBeUndefined()
  })
})

describe('placeIn', () => {
  it('stops at an account, a day or a clause word, and takes at most four words', () => {
    const d = data()
    // "and" ends it (a message is split into entries at "and" anyway)
    expect(placeIn(' at the coffee bean and tea leaf gcash', d)?.name).toBe('The Coffee Bean')
    expect(placeIn(' at one two three four five', d)?.name).toBe('One Two Three Four')
    expect(placeIn(' @ 7-Eleven via gcash', d)?.name).toBe('7-Eleven')
    expect(placeIn(' at Sinag Cafe today', d)?.name).toBe('Sinag Cafe')
  })
})
