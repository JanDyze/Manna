// KATY's past conversations: what's kept of a chat, its title, and keeping it saved while it goes on.
import type { KatyTurn } from './katy'
import type { ChatLine, KatyChat } from './types'

/** The two store calls keeping a chat needs (the app's store fits). */
type Store = {
  insert: (table: 'katy_chats', row: Partial<KatyChat>) => Promise<KatyChat>
  update: (table: 'katy_chats', id: string, patch: Partial<KatyChat>) => Promise<KatyChat>
}

/** A chat's name in the list: its first message, else "Photos". */
export function chatTitle(lines: ChatLine[]): string {
  const first = lines.find((l) => l.role === 'user' && l.text.trim())
  if (first) {
    const t = first.text.trim().replace(/\s+/g, ' ')
    return t.length > 80 ? `${t.slice(0, 79)}…` : t
  }
  return lines.some((l) => l.role === 'user' && l.photos) ? 'Photos' : 'Chat with KATY'
}

/** Saved lines as KATY hears the conversation so far when it carries on (the same shape as a live chat's history). */
export function turnsFrom(lines: ChatLine[]): KatyTurn[] {
  return lines.map((l) =>
    l.role === 'user'
      ? { role: 'user', text: l.text || `(sent ${l.photos ?? 0} photo${l.photos === 1 ? '' : 's'})` }
      : {
          role: 'assistant',
          text: [l.text, ...(l.entries ?? []).filter((e) => e.state === 'saved').map((e) => `entry: ${e.kind} ${e.amount} ${e.title}`.trim())].filter(Boolean).join(' · '),
        },
  )
}

/** How many entries a chat saved (and didn't undo). */
export const savedCount = (c: Pick<KatyChat, 'lines'>) => c.lines.reduce((n, l) => n + (l.entries ?? []).filter((e) => e.state === 'saved').length, 0)

/** Newest first, by when they last changed. */
export const byRecent = (chats: KatyChat[]) => [...chats].sort((a, b) => (b.updated_at ?? b.created_at ?? '').localeCompare(a.updated_at ?? a.created_at ?? ''))

/**
 * Keeps one conversation saved while it goes on: the first save adds the row, later ones update it. Saves run one
 * after another, so a quick second message never makes a second row, and an unchanged chat isn't written again.
 * A failed save (an older database without the table, or offline) only logs: the chat itself carries on.
 */
export function chatKeeper(store: Store, id: string | null = null) {
  let current = id
  let last = ''
  let chain: Promise<void> = Promise.resolve()
  return {
    get id() {
      return current
    },
    save(lines: ChatLine[]): Promise<void> {
      if (!lines.length) return chain
      const body = JSON.stringify(lines)
      if (body === last) return chain
      last = body
      const title = chatTitle(lines)
      const updated_at = new Date().toISOString()
      chain = chain
        .then(async () => {
          if (current) await store.update('katy_chats', current, { title, lines, updated_at })
          else current = (await store.insert('katy_chats', { title, lines, updated_at })).id
        })
        .catch((e) => {
          last = ''
          console.warn('KATY: couldn’t keep this chat', e)
        })
      return chain
    },
  }
}
