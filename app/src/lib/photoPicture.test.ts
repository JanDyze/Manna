import { describe, expect, it, vi } from 'vitest'
vi.mock('./assistant', async (orig) => ({ ...(await orig<typeof import('./assistant')>()), keepPhoto: vi.fn(async () => 'user-1/2026-12-02-photo.jpg') }))
vi.mock('./photos', async (orig) => ({ ...(await orig<typeof import('./photos')>()), removePhoto: vi.fn(async () => undefined) }))
import { recordEntry, undoRecord } from './record'
import { photoIsItem, type KatyEntry } from './katy'
import { ACC, CAT, baseData, fakeStore } from './testing'
import type { Photo } from './photos'

const photo = { url: 'blob:x', type: 'image/jpeg', base64: 'AAA' } as unknown as Photo
const entry = (e: Partial<KatyEntry> = {}): KatyEntry => ({ ref: 'r', status: 'ready', kind: 'expense', amount: 160, category_id: CAT.food, account_id: ACC.gcash, occurred_on: '2026-12-02', note: 'Iced latte', photo_indexes: [0], ...e })

describe('a photo of the thing itself becomes the entry’s picture', () => {
  it('on the phone: with the amount typed it’s the thing, unless they say receipt', () => {
    expect(photoIsItem('iced latte 160 at sinag cafe')).toBe(true)
    expect(photoIsItem('groceries 2450 resibo')).toBe(false)
    expect(photoIsItem('lunch 180 here is the receipt')).toBe(false)
    // no amount: the photo is read as a receipt
    expect(photoIsItem('lunch at jollibee')).toBe(false)
  })

  it('saved into the gallery and set as the picture, not as a receipt', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, entry(), [photo], [{ index: 0, use: 'item' }])
    const g = s.current().gallery[0]
    expect(g).toMatchObject({ path: 'user-1/2026-12-02-photo.jpg', label: 'Iced latte' })
    expect(s.current().transactions[0]).toMatchObject({ picture: `gallery:${g.id}`, receipt_path: null })
    await undoRecord(s, rec)
    expect(s.current().transactions).toHaveLength(0)
    expect(s.current().gallery).toHaveLength(0)
  })

  it('a receipt stays a receipt', async () => {
    const s = fakeStore(baseData())
    await recordEntry(s, entry(), [photo], [{ index: 0, use: 'receipt' }])
    expect(s.current().transactions[0]).toMatchObject({ receipt_path: 'user-1/2026-12-02-photo.jpg' })
    expect(s.current().transactions[0].picture).toBeUndefined()
    expect(s.current().gallery).toHaveLength(0)
  })

  it('a receipt and a photo of the thing: one of each', async () => {
    const s = fakeStore(baseData())
    await recordEntry(s, entry({ photo_indexes: [0, 1] }), [photo, { ...photo, url: 'blob:y' } as Photo], [{ index: 0, use: 'receipt' }, { index: 1, use: 'item' }])
    const t = s.current().transactions[0]
    expect(t.receipt_path).toBe('user-1/2026-12-02-photo.jpg')
    expect(t.picture).toMatch(/^gallery:/)
  })

  it('a picture already chosen wins', async () => {
    const s = fakeStore(baseData())
    await recordEntry(s, entry({ picture: 'icon:icedcoffee' }), [photo], [{ index: 0, use: 'item' }])
    expect(s.current().transactions[0].picture).toBe('icon:icedcoffee')
    expect(s.current().gallery).toHaveLength(0)
  })
})
