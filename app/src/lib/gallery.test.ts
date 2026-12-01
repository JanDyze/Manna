import { describe, expect, it, vi } from 'vitest'
vi.mock('./assistant', async (orig) => ({ ...(await orig<typeof import('./assistant')>()), keepPhoto: vi.fn(async () => 'user-1/2026-11-30-abc.jpg') }))
vi.mock('./photos', async (orig) => ({ ...(await orig<typeof import('./photos')>()), removePhoto: vi.fn(async () => undefined) }))
import { addToGallery, deleteGallery, galleryUses, renameGallery, usesLine } from './gallery'
import { removePhoto } from './photos'
import { ACC, baseData, fakeStore } from './testing'
import type { Photo } from './photos'

const photo = { blob: new Blob(), url: 'blob:x', base64: 'AAA', type: 'image/jpeg' } as Photo

describe('gallery', () => {
  it('adds, renames and counts uses', async () => {
    const s = fakeStore(baseData())
    const g = await addToGallery(s, photo, 'Store front')
    expect(s.current().gallery).toHaveLength(1)
    expect(g).toMatchObject({ path: 'user-1/2026-11-30-abc.jpg', label: 'Store front' })
    await renameGallery(s, g.id, 'Sari-sari')
    expect(s.current().gallery[0].label).toBe('Sari-sari')
    await s.insert('places', { name: 'Aling Nena', note: null, picture: `gallery:${g.id}` })
    expect(galleryUses(s.current(), g.id)).toEqual({ places: 1, people: 0, entries: 0, items: 0 })
  })
  it('deleting clears item pictures, the row and the file', async () => {
    const s = fakeStore(baseData())
    const g = await addToGallery(s, photo)
    await s.insert('transactions', { kind: 'expense', amount: 10, occurred_on: '2026-11-30', account_id: ACC.wallet, to_account_id: null, category_id: null, debt_id: null, recurring_id: null, note: null, items: [{ name: 'Rice', amount: 5, category_id: null, picture: `gallery:${g.id}` }] })
    await deleteGallery(s, g.id)
    expect(s.current().gallery).toHaveLength(0)
    expect(s.current().transactions[0].items?.[0].picture).toBeNull()
    expect(removePhoto).toHaveBeenCalledWith('user-1/2026-11-30-abc.jpg')
  })
  it('deleting clears every use and an older photo_path pointing at the same file', async () => {
    const s = fakeStore(baseData())
    const g = await addToGallery(s, photo)
    const v = `gallery:${g.id}`
    await s.insert('places', { name: 'Aling Nena', note: null, picture: v, photo_path: g.path })
    await s.insert('people', { name: 'Ana', note: null, picture: 'icon:user', photo_path: g.path })
    await s.insert('people', { name: 'Ben', note: null, picture: null, photo_path: 'user-1/other.jpg' })
    await s.insert('transactions', { kind: 'expense', amount: 10, occurred_on: '2026-11-30', account_id: ACC.wallet, to_account_id: null, category_id: null, debt_id: null, recurring_id: null, note: null, picture: v })
    await deleteGallery(s, g.id)
    expect(s.current().places[0]).toMatchObject({ picture: null, photo_path: null })
    expect(s.current().people[0]).toMatchObject({ picture: 'icon:user', photo_path: null })
    expect(s.current().people[1]).toMatchObject({ photo_path: 'user-1/other.jpg' })
    expect(s.current().transactions[0].picture).toBeNull()
    await deleteGallery(s, g.id) // again: nothing left to do, no error
    expect(s.current().gallery).toHaveLength(0)
  })
  it('says what uses an image', () => {
    expect(usesLine({ places: 0, people: 0, entries: 0, items: 0 })).toBe('')
    expect(usesLine({ places: 1, people: 0, entries: 0, items: 0 })).toBe('1 place')
    expect(usesLine({ places: 2, people: 1, entries: 0, items: 0 })).toBe('2 places and 1 person')
    expect(usesLine({ places: 1, people: 2, entries: 3, items: 1 })).toBe('1 place, 2 people, 3 entries and 1 entry’s breakdown')
  })
})
