import { describe, expect, it } from 'vitest'
import { recordEntry, undoRecord } from './record'
import { ACC, CAT, baseData, fakeStore } from './testing'
import type { KatyEntry } from './katy'

const entry = (e: Partial<KatyEntry> = {}): KatyEntry => ({ ref: 'r', status: 'ready', kind: 'expense', amount: 360, category_id: CAT.food, account_id: ACC.gcash, occurred_on: '2026-12-02', note: 'Coffee with Ana', ...e })

describe('an entry’s details', () => {
  it('are saved apart from the note, which stays the title', async () => {
    const s = fakeStore(baseData())
    const rec = await recordEntry(s, entry({ details: '  Split with Ana; she pays me back Friday.  ' }))
    expect(s.current().transactions[0]).toMatchObject({ note: 'Coffee with Ana', details: 'Split with Ana; she pays me back Friday.' })
    await undoRecord(s, rec)
    expect(s.current().transactions).toHaveLength(0)
  })

  it('aren’t sent at all when there are none (an older database has no column for them)', async () => {
    const s = fakeStore(baseData())
    await recordEntry(s, entry({ details: '   ' }))
    expect('details' in s.current().transactions[0]).toBe(false)
  })

  it('are cut at 2,000 characters', async () => {
    const s = fakeStore(baseData())
    await recordEntry(s, entry({ details: 'x'.repeat(2100) }))
    expect(s.current().transactions[0].details).toHaveLength(2000)
  })
})
