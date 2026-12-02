import { describe, expect, it, vi } from 'vitest'
import { byRecent, chatKeeper, chatTitle, savedCount, turnsFrom } from './chats'
import type { ChatLine, KatyChat } from './types'

const at = '2026-12-02T01:00:00Z'
const lines: ChatLine[] = [
  { role: 'user', text: '  jeep 26,   lunch 180 gcash ', at },
  {
    role: 'katy',
    text: 'Two for today.',
    at,
    entries: [
      { kind: 'expense', title: 'Jeep', amount: '−₱26', state: 'saved' },
      { kind: 'expense', title: 'Lunch', amount: '−₱180', state: 'undone' },
    ],
  },
]

function fakeStore() {
  const rows: KatyChat[] = []
  return {
    rows,
    insert: vi.fn(async (_t: string, row: Partial<KatyChat>) => {
      await new Promise((r) => setTimeout(r, 5))
      const saved = { ...row, id: `chat-${rows.length + 1}` } as KatyChat
      rows.push(saved)
      return saved
    }),
    update: vi.fn(async (_t: string, id: string, patch: Partial<KatyChat>) => {
      const r = rows.find((x) => x.id === id)!
      Object.assign(r, patch)
      return r
    }),
  }
}

describe('past chats with KATY', () => {
  it('names a chat by its first message', () => {
    expect(chatTitle(lines)).toBe('jeep 26, lunch 180 gcash')
    expect(chatTitle([{ role: 'user', text: '', photos: 2, at }])).toBe('Photos')
    expect(chatTitle([])).toBe('Chat with KATY')
    expect(chatTitle([{ role: 'user', text: 'x'.repeat(200), at }])).toHaveLength(80)
  })

  it('counts only what stayed saved', () => {
    expect(savedCount({ lines })).toBe(1)
    expect(savedCount({ lines: [] })).toBe(0)
  })

  it('carries a chat on with what was said and saved', () => {
    expect(turnsFrom(lines)).toEqual([
      { role: 'user', text: '  jeep 26,   lunch 180 gcash ' },
      { role: 'assistant', text: 'Two for today. · entry: expense −₱26 Jeep' },
    ])
    expect(turnsFrom([{ role: 'user', text: '', photos: 1, at }])[0].text).toBe('(sent 1 photo)')
  })

  it('lists the newest first', () => {
    const c = (id: string, updated_at?: string, created_at?: string) => ({ id, title: id, lines: [], updated_at, created_at })
    expect(byRecent([c('a', '2026-12-01'), c('b', '2026-12-02'), c('c', undefined, '2026-12-03')]).map((x) => x.id)).toEqual(['c', 'b', 'a'])
  })
})

describe('keeping a chat saved', () => {
  it('saves nothing for an empty chat', async () => {
    const s = fakeStore()
    const k = chatKeeper(s)
    await k.save([])
    expect(s.insert).not.toHaveBeenCalled()
    expect(k.id).toBeNull()
  })

  it('adds the row once, then updates it, even when saves come quickly', async () => {
    const s = fakeStore()
    const k = chatKeeper(s)
    void k.save(lines.slice(0, 1))
    await k.save(lines)
    expect(s.insert).toHaveBeenCalledTimes(1)
    expect(s.update).toHaveBeenCalledTimes(1)
    expect(s.rows).toHaveLength(1)
    expect(s.rows[0]).toMatchObject({ id: 'chat-1', title: 'jeep 26, lunch 180 gcash', lines })
    expect(k.id).toBe('chat-1')
  })

  it('doesn’t write an unchanged chat again', async () => {
    const s = fakeStore()
    const k = chatKeeper(s)
    await k.save(lines)
    await k.save(structuredClone(lines))
    expect(s.insert).toHaveBeenCalledTimes(1)
    expect(s.update).not.toHaveBeenCalled()
  })

  it('carries on an existing chat in its own row', async () => {
    const s = fakeStore()
    s.rows.push({ id: 'old', title: 'old', lines: [] })
    const k = chatKeeper(s, 'old')
    await k.save(lines)
    expect(s.insert).not.toHaveBeenCalled()
    expect(s.rows[0].lines).toEqual(lines)
  })

  it('a failed save is only logged, and the next one tries again', async () => {
    const s = fakeStore()
    s.insert.mockRejectedValueOnce(new Error('relation "manna.katy_chats" does not exist'))
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const k = chatKeeper(s)
    await k.save(lines)
    expect(warn).toHaveBeenCalled()
    await k.save(lines)
    expect(s.rows).toHaveLength(1)
    warn.mockRestore()
  })
})
