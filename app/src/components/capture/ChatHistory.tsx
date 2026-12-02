import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../../lib/store'
import { byRecent, savedCount } from '../../lib/chats'
import { dayLabel, toISODate } from '../../lib/dates'
import type { ChatEntry, KatyChat } from '../../lib/types'
import { Glyph } from '../Glyph'
import { Mascot } from '../Mascot'
import { Sheet, type SheetHandle } from '../Sheet'
import { useConfirm } from '../Confirm'
import { useToast } from '../Toast'

const when = (iso?: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${dayLabel(toISODate(d))} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
}
const STATE_WORD: Record<ChatEntry['state'], string> = { saved: 'Saved', undone: 'Undone', draft: 'Not saved', skipped: 'Skipped' }

/**
 * KATY's past conversations: the list, newest first, and one chat to read again. "Carry on" reopens it with KATY,
 * who then remembers what was said; an entry it saved opens from there.
 */
export function ChatHistory({ currentId, onContinue, onClose }: { currentId?: string | null; onContinue: (chat: KatyChat) => void; onClose: () => void }) {
  const store = useStore()
  const nav = useNavigate()
  const ask = useConfirm()
  const toast = useToast()
  const sheet = useRef<SheetHandle>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const chats = byRecent(store.data.katy_chats)
  const chat = chats.find((c) => c.id === openId)
  const txIds = new Set(store.data.transactions.map((t) => t.id))

  async function remove(c: KatyChat) {
    if (!(await ask({ title: 'Delete this chat?', body: 'Only the conversation goes. Anything it saved stays in your entries and notes.' }))) return
    try {
      await store.remove('katy_chats', c.id)
      setOpenId(null)
      toast('Chat deleted', 'nod')
    } catch (e) {
      toast(`Couldn’t delete: ${(e as Error).message}`, 'worry')
    }
  }

  function openEntry(id: string) {
    nav(`/activity?e=${id}`)
    sheet.current?.close()
  }

  return (
    <Sheet ref={sheet} title={chat ? chat.title : 'Past chats with KATY'} className="chat-history" focus="sheet" onClose={onClose}>
      {chat ? (
        <div className="stack">
          <p className="small muted" style={{ margin: 0 }}>{when(chat.created_at ?? chat.updated_at)}</p>
          <div className="chat-log chat-past" aria-label="The conversation">
            {chat.lines.map((l, i) => (
              <div key={i} className={`chat-line ${l.role === 'user' ? 'user' : 'assistant'}`}>
                {l.notice && <p className="knotice small">{l.notice}</p>}
                {l.photos ? <p className="small muted chat-photo-note"><Glyph name="camera" size={14} /> {l.photos === 1 ? '1 photo' : `${l.photos} photos`}</p> : null}
                {l.text && <p className="chat-bubble">{l.text}</p>}
                {!!l.entries?.length && (
                  <div className="kcards">
                    {l.entries.map((e, j) => (
                      <article key={j} className={`kcard saved past${e.state !== 'saved' ? ' is-undone' : ''}`} aria-label={`${STATE_WORD[e.state]}: ${e.title} ${e.amount}`}>
                        <div className="kcard-top">
                          <span className="kcard-ic" aria-hidden="true">
                            <Glyph name={e.state === 'saved' ? 'check' : 'close'} size={16} />
                          </span>
                          <div className="grow">
                            <p className="kcard-title">{e.title}</p>
                            <p className="kcard-sub">{[STATE_WORD[e.state], e.line].filter(Boolean).join(' · ')}</p>
                          </div>
                          <span className="kcard-amt num">{e.amount}</span>
                        </div>
                        {e.state === 'saved' && e.tx_id && txIds.has(e.tx_id) && (
                          <div className="kcard-actions">
                            <button type="button" className="chip" onClick={() => openEntry(e.tx_id!)}>
                              Open entry
                            </button>
                          </div>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
          <div className="grid-2">
            <button type="button" className="btn soft" onClick={() => setOpenId(null)}>
              <Glyph name="back" size={18} />
              All chats
            </button>
            <button type="button" className="btn" onClick={() => (chat.id === currentId ? sheet.current?.close() : onContinue(chat))}>
              <Glyph name="chat" size={18} />
              Carry on
            </button>
          </div>
          <button type="button" className="btn danger block" onClick={() => void remove(chat)}>
            Delete this chat
          </button>
        </div>
      ) : chats.length === 0 ? (
        <div className="empty">
          <Mascot action="think" size={90} />
          <p>No past chats yet. What you tell me is kept here, so you can come back to it.</p>
        </div>
      ) : (
        <ul className="card flush list" aria-label="Past chats">
          {chats.map((c) => {
            const n = savedCount(c)
            return (
              <li key={c.id}>
                <button type="button" className="item" onClick={() => setOpenId(c.id)}>
                  <span className="tile">
                    <Glyph name="chat" size={18} />
                  </span>
                  <span className="grow" style={{ minWidth: 0 }}>
                    <span className="item-title ellipsis" style={{ display: 'block' }}>{c.title || 'Chat with KATY'}</span>
                    <span className="item-sub ellipsis" style={{ display: 'block' }}>
                      {c.id === currentId ? 'This chat · ' : ''}
                      {when(c.updated_at ?? c.created_at)}
                      {n ? ` · ${n} saved` : ''}
                    </span>
                  </span>
                  <Glyph name="fwd" size={18} className="faint" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Sheet>
  )
}
