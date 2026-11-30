import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../../lib/store'
import { peso } from '../../lib/money'
import { fromISODate } from '../../lib/dates'
import { applyChoice, askKaty, bareAmount, katyUsage, type KatyEntry, type KatyTurn, type PhotoUse, type Usage } from '../../lib/katy'
import { checkReady, recordEntry, undoRecord, type UndoRecord } from '../../lib/record'
import type { Photo } from '../../lib/photos'
import { Glyph } from '../Glyph'
import { Mascot, type MascotAction } from '../Mascot'
import { Speech as Typed } from '../Speech'
import { Sheet, type SheetHandle } from '../Sheet'
import { Thumb } from '../Photo'
import { useToast } from '../Toast'
import { Composer } from './Composer'
import { SavedCard } from './SavedCard'
import { DraftCard } from './DraftCard'
import { mergeReply } from './mergeReply'

type CardState = 'draft' | 'saving' | 'saved' | 'undone' | 'skipped'
type Card = { key: string; entry: KatyEntry; photos: Photo[]; uses: PhotoUse[]; state: CardState; undo?: UndoRecord; error?: string; offline: boolean }
type Line = { id: string; role: 'user'; text: string; photos: Photo[] } | { id: string; role: 'katy'; text: string; cards: string[]; notice?: string }

const newId = () => crypto.randomUUID()
const longDay = (s: string) => (s ? fromISODate(s).toLocaleDateString('en-US', { month: 'long', day: 'numeric' }) : 'the 1st')
const TX_KINDS = ['expense', 'income', 'giving', 'transfer', 'bill_paid']

/**
 * KATY's capture sheet: say what happened or send photos. Complete entries save at once (with Undo and
 * Change); anything missing comes back as a draft with one question and chips to answer.
 */
export function CaptureSheet({ initialPhotos = [], onClose }: { initialPhotos?: Photo[]; onClose: () => void }) {
  const store = useStore()
  const nav = useNavigate()
  const toast = useToast()
  const sheet = useRef<SheetHandle>(null)
  const end = useRef<HTMLDivElement>(null)
  const [lines, setLines] = useState<Line[]>([])
  const [cards, setCards] = useState<Record<string, Card>>({})
  const [busy, setBusy] = useState(false)
  const [usage, setUsage] = useState<Usage | null>(null)
  const [mood, setMood] = useState<MascotAction>('wave')
  const [talking, setTalking] = useState(false)
  // handlers run after awaits; read the latest store and cards, not the ones from when they started
  const storeRef = useRef(store)
  storeRef.current = store
  const cardsRef = useRef(cards)
  cardsRef.current = cards
  const inflight = useRef(new Set<string>())

  useEffect(() => {
    void katyUsage().then((u) => u && setUsage(u))
  }, [])
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [lines, cards, busy])

  const patch = (key: string, p: Partial<Card>) => setCards((cs) => ({ ...cs, [key]: { ...cs[key], ...p } }))

  async function commit(key: string, entry: KatyEntry, photos: Photo[], uses: PhotoUse[]) {
    if (inflight.current.has(key)) return false
    inflight.current.add(key)
    patch(key, { state: 'saving', entry, error: undefined })
    try {
      const undo = await recordEntry(storeRef.current, entry, photos, uses)
      patch(key, { state: 'saved', undo })
      return true
    } catch (err) {
      patch(key, { state: 'draft', error: (err as Error).message })
      return false
    } finally {
      inflight.current.delete(key)
    }
  }

  function summary(c: Card): string {
    const e = c.entry
    return `entry: ${e.kind} ${e.amount ? peso(e.amount) : ''}${e.place ? ` at ${e.place}` : ''}${e.note ? ` (${e.note})` : ''}`.trim()
  }

  async function send(text: string, photos: Photo[]) {
    if (busy || (!text && !photos.length)) return
    const history: KatyTurn[] = lines.map((l) =>
      l.role === 'user'
        ? { role: 'user', text: l.text || `(sent ${l.photos.length} photo${l.photos.length === 1 ? '' : 's'})` }
        : { role: 'assistant', text: [l.text, ...l.cards.map((k) => cardsRef.current[k]).filter((c) => c?.state === 'saved').map(summary)].filter(Boolean).join(' · ') },
    )
    const open = Object.values(cardsRef.current).filter((c) => c.state === 'draft')
    setLines((ls) => [...ls, { id: newId(), role: 'user', text, photos }])
    setBusy(true)
    setMood('think')
    const fresh: Record<string, Card> = {}
    const order: string[] = []
    try {
    const reply = await askKaty({ message: text, photos, history, drafts: open.map((c) => c.entry), data: storeRef.current.current() })
    if (reply.usage) setUsage(reply.usage)
    const away = reply.limited
      ? `You’ve used this month’s KATY messages. They come back on ${longDay(reply.limited.resetsOn)}. Meanwhile I read it on the phone; check before saving.`
      : reply.offline
        ? 'KATY’s offline, so I read it on the phone. Check before saving.'
        : undefined
    // offline, a bare amount answers the one draft waiting for its amount (keeping its photo), not a new card
    const amount = reply.offline && !photos.length ? bareAmount(text) : null
    const waiting = open.filter((c) => c.entry.missing === 'amount')
    if (amount != null && waiting.length === 1) {
      const c = waiting[0]
      const entry = checkReady(applyChoice(c.entry, `amount:${amount}`).entry!, storeRef.current.current())
      patch(c.key, { entry, error: undefined, offline: true })
      setLines((ls) => [...ls, { id: newId(), role: 'katy', text: entry.status === 'ready' ? 'Got it. Check it and tap Save.' : (entry.question ?? ''), cards: [], notice: away }])
      setMood('nod')
      return
    }
    const { completed, fresh: added } = mergeReply(open, reply.entries)
    let recheck = false
    const place = (key: string, raw: KatyEntry, prior?: Card) => {
      const own = prior && !raw.photo_indexes?.length ? prior : undefined
      const entry = checkReady(raw, storeRef.current.current())
      if (!reply.offline && raw.status === 'ready' && entry.status !== 'ready') recheck = true
      fresh[key] = { key, entry, photos: own?.photos ?? photos, uses: own?.uses ?? reply.photos, state: !reply.offline && entry.status === 'ready' ? 'saving' : 'draft', offline: reply.offline }
      order.push(key)
    }
    for (const [key, raw] of completed) place(key, raw, open.find((c) => c.key === key))
    for (const raw of added) place(newId(), raw)
    const replaced = new Set(completed.keys())
    const notice = away ?? (recheck ? 'I need one more check before saving this.' : undefined)
    setLines((ls) => [...ls.map((l) => (l.role === 'katy' ? { ...l, cards: l.cards.filter((k) => !replaced.has(k)) } : l)), { id: newId(), role: 'katy', text: reply.reply, cards: order, notice }])
    setCards((cs) => ({ ...cs, ...fresh }))
    } catch (err) {
      toast(`KATY couldn’t answer: ${(err as Error).message}`, 'worry')
      setMood('worry')
      return
    } finally {
      setBusy(false)
    }

    let saved = 0
    for (const key of order) {
      const c = fresh[key]
      if (c.state === 'saving' && (await commit(key, c.entry, c.photos, c.uses))) saved++
    }
    setMood(saved ? 'happy' : order.length ? 'think' : 'nod')
  }

  async function choose(key: string, value: string, label: string) {
    const c = cardsRef.current[key]
    if (!c) return
    const r = applyChoice(c.entry, value, label)
    if (r.skip) return patch(key, { state: 'skipped' })
    if (r.send != null) return send(r.send, [])
    const entry = checkReady(r.entry!, storeRef.current.current())
    if (entry.status !== 'ready') return patch(key, { entry })
    if (c.offline) return patch(key, { entry })
    await commit(key, entry, c.photos, c.uses)
  }

  async function saveDraft(key: string) {
    const c = cardsRef.current[key]
    if (!c) return
    const entry = checkReady({ ...c.entry, ...(c.entry.missing ? {} : { status: 'ready' as const }) }, storeRef.current.current())
    if (entry.status !== 'ready') return patch(key, { entry })
    await commit(key, entry, c.photos, c.uses)
  }

  async function undo(key: string) {
    const c = cardsRef.current[key]
    if (!c?.undo) return
    if (inflight.current.has(key)) return
    inflight.current.add(key)
    patch(key, { state: 'saving' })
    try {
      await undoRecord(storeRef.current, c.undo)
      patch(key, { state: 'undone' })
      setMood('nod')
    } catch (err) {
      patch(key, { state: 'saved' })
      toast(`Couldn’t undo: ${(err as Error).message}`, 'worry')
    } finally {
      inflight.current.delete(key)
    }
  }

  function change(key: string) {
    const id = cardsRef.current[key]?.undo?.txIds[0]
    if (!id) return
    nav(`/add/${id}`)
    sheet.current?.close()
  }

  function closed() {
    const n = Object.values(cardsRef.current).filter((c) => c.state === 'saved').length
    if (n) toast(n === 1 ? '1 entry saved' : `${n} entries saved`, 'cheer')
    onClose()
  }

  const left = usage?.limit != null ? Math.max(0, usage.limit - usage.used) : null
  const head = (
    <header className={`chat-head${talking ? ' is-talking' : ''}`}>
      <Mascot action={mood} size={56} />
      <div className="grow">
        <h2>Tell KATY</h2>
        <p className="small muted">{left != null && left <= 20 ? `${left} KATY message${left === 1 ? '' : 's'} left this month` : 'I’ll save it. You can undo anything.'}</p>
      </div>
      <button
        type="button"
        className="link kfill"
        onClick={() => {
          nav('/add')
          sheet.current?.close()
        }}
      >
        Fill it in myself
      </button>
      <button type="button" className="icon-btn" aria-label="Close" onClick={() => sheet.current?.close()}>
        <Glyph name="close" size={22} />
      </button>
    </header>
  )

  const foot = <Composer busy={busy} onSend={(t, p) => void send(t, p)} initialPhotos={initialPhotos} onError={(m) => toast(m, 'worry')} />

  return (
    <Sheet ref={sheet} label="Tell KATY" className="chat capture" head={head} foot={foot} bodyProps={{ className: 'chat-log', 'aria-live': 'polite' }} onClose={closed}>
      {lines.length === 0 && (
        <div className="chat-line assistant">
          <p className="chat-bubble">What did you spend or receive? Type it, or send photos of receipts. I’ll ask only if something’s missing.</p>
        </div>
      )}
      {lines.map((l, i) =>
        l.role === 'user' ? (
          <div key={l.id} className="chat-line user">
            {l.photos.length > 0 && (
              <span className="chat-photos">
                {l.photos.map((p, n) => (
                  <Thumb key={p.url} src={p.url} size={72} label={`Photo ${n + 1}`} />
                ))}
              </span>
            )}
            {l.text && <p className="chat-bubble">{l.text}</p>}
          </div>
        ) : (
          <div key={l.id} className="chat-line assistant">
            {l.notice && <p className="knotice small">{l.notice}</p>}
            {l.text && (i === lines.length - 1 ? <Typed className="chat-bubble" text={l.text} delay={80} onTalking={setTalking} /> : <p className="chat-bubble">{l.text}</p>)}
            {l.cards.length > 0 && (
              <div className="kcards">
                {l.cards.map((k) => {
                  const c = cards[k]
                  if (!c || c.state === 'skipped') return null
                  if (c.state === 'saved' || c.state === 'undone' || (c.state === 'saving' && c.undo))
                    return <SavedCard key={k} entry={c.entry} undone={c.state === 'undone'} busy={c.state === 'saving'} onUndo={() => void undo(k)} onChange={c.undo?.txIds.length && TX_KINDS.includes(c.entry.kind) ? () => change(k) : undefined} />
                  return <DraftCard key={k} entry={c.entry} offline={c.offline} busy={c.state === 'saving' || busy} error={c.error} onChoose={(v, l) => void choose(k, v, l)} onSave={() => void saveDraft(k)} onSkip={() => patch(k, { state: 'skipped' })} />
                })}
              </div>
            )}
          </div>
        ),
      )}
      {busy && (
        <div className="chat-line assistant">
          <p className="chat-bubble reading" role="status">
            <span className="sr-only">KATY is thinking</span>
            <i />
            <i />
            <i />
          </p>
        </div>
      )}
      <div ref={end} />
    </Sheet>
  )
}
