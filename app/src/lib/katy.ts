// KATY capture: what the phone sends to the manna-mascot function and what comes back. KATY marks each entry
// ready (the app saves it at once, with Undo) or needs (the app asks, with tap-to-answer chips). Without Claude
// (demo mode, no key, offline, or over the monthly limit) the on-phone reader answers, and its entries are
// always drafts.
import { supabase } from './supabase'
import { mock } from './mock'
import { addDays, today } from './dates'
import { amountIn, readLocally, type Entry } from './assistant'
import type { Data } from './store'
import type { Photo } from './photos'
import type { Frequency, TxItem } from './types'
import { parsePicture } from './picture'
import { badgeContext, campContext, challengeContext, snapshot } from './katyReads'
import { patDay } from './pat'

/**
 * What KATY can record. Besides money moving: goal_new (a savings goal), goal_add (money set aside for one), bill_new (a
 * bill or regular income to be reminded of), loan_paid (money paid back on a loan, either way) and budget (a category's
 * monthly limit).
 */
export type KatyKind = 'expense' | 'income' | 'giving' | 'transfer' | 'lend' | 'borrow' | 'note' | 'bill_paid' | 'bill_skip' | 'goal_new' | 'goal_add' | 'bill_new' | 'loan_paid' | 'budget' | 'let_go'
export type Missing = 'amount' | 'what' | 'account' | 'to_account' | 'grouping' | 'duplicate' | 'date'
export type Choice = { label: string; value: string }
/** An expense shared with others. No shares: equal. No paid_by: I paid. my_share: what I owe of it (else the rest). */
export type KatySplit = { paid_by?: string; shares?: { person: string; amount: number }[]; my_share?: number }
export type KatyEntry = {
  ref: string
  status: 'ready' | 'needs'
  kind: KatyKind
  amount: number | null
  category_id?: string
  account_id?: string
  to_account_id?: string
  account_assumed?: boolean
  place?: string
  person?: string
  /** other people it was spent with or for, besides person */
  with_people?: string[]
  items?: TxItem[]
  note?: string
  /** longer context they gave, kept with the entry (the note stays its title) */
  details?: string
  occurred_on?: string
  remind_on?: string | null
  bill_id?: string
  photo_indexes?: number[]
  missing?: Missing
  question?: string
  choices?: Choice[]
  /** the person said "yes, save it" to a possible duplicate */
  confirmed?: boolean
  /** the entry's own picture (see picture.ts) */
  picture?: string | null
  /** goal_add: the goal it goes to */
  goal_id?: string
  /** goal_new: when they hope to reach it */
  target_on?: string | null
  /** loan_paid: the loan paid back on. let_go: the IOU let go. */
  debt_id?: string
  /** expense: shared with the people named (see KatySplit) */
  split?: KatySplit
  /** let_go: how the part still owed to me is counted */
  let_go_as?: 'expense' | 'giving'
  /** bill_new: how often it comes, and when it's next due */
  frequency?: Frequency
  next_due?: string
}
/** What a photo shows. item: the thing itself (a drink, a dish, something bought), which becomes the entry's picture. */
export type PhotoUse = { index: number; use: 'receipt' | 'item' | 'place' | 'person' | 'other'; name?: string }
export type Usage = { used: number; limit: number | null }
export type KatyTurn = { role: 'user' | 'assistant'; text: string }
export type KatyReply = { reply: string; entries: KatyEntry[]; photos: PhotoUse[]; usage: Usage | null; offline: boolean; limited?: { resetsOn: string } }
export type UsualKind = 'expense' | 'income' | 'giving'

const KINDS: readonly string[] = ['expense', 'income', 'giving', 'transfer', 'lend', 'borrow', 'note', 'bill_paid', 'bill_skip', 'goal_new', 'goal_add', 'bill_new', 'loan_paid', 'budget', 'let_go']
const MISSING: readonly string[] = ['amount', 'what', 'account', 'to_account', 'grouping', 'duplicate', 'date']
const cents = (n: number) => Math.round(n * 100) / 100

/** Each kind's usual account: the one used most in the last 60 days, else the first cash account, else the first. */
export function usualAccounts(data: Data, on = today()): Record<UsualKind, string | null> {
  const live = data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort)
  const since = addDays(on, -60)
  const pick = (kind: UsualKind) => {
    const n = new Map<string, number>()
    for (const t of data.transactions) if (t.kind === kind && !t.is_adjustment && t.occurred_on >= since && t.occurred_on <= on) n.set(t.account_id, (n.get(t.account_id) ?? 0) + 1)
    let best: string | null = null
    let most = 0
    for (const a of live) {
      const c = n.get(a.id) ?? 0
      if (c > most) (best = a.id), (most = c)
    }
    return best ?? (live.find((a) => a.kind === 'cash') ?? live[0])?.id ?? null
  }
  return { expense: pick('expense'), income: pick('income'), giving: pick('giving') }
}

/** What KATY needs to know about the person's money, kept small. */
export function buildContext(data: Data, now = Date.now()) {
  const on = today()
  const usual = usualAccounts(data, on)
  const place = new Map(data.places.map((p) => [p.id, p.name]))
  const s = snapshot(data, on)
  const balance = new Map(s.accounts.map((a) => [a.id, a.balance]))
  return {
    today: on,
    tithePercent: data.settings.tithe_percent,
    // a set tithe each month instead of a share of income (null when it's a share)
    titheAmount: data.settings.tithe_amount ?? null,
    accounts: data.accounts
      .filter((a) => !a.archived)
      .map((a) => ({ id: a.id, name: a.name, kind: a.kind, balance: balance.get(a.id) ?? 0, usualFor: (Object.keys(usual) as UsualKind[]).filter((k) => usual[k] === a.id) })),
    categories: data.categories.filter((c) => !c.archived).map((c) => ({ id: c.id, name: c.name, kind: c.kind })),
    people: data.people.map((p) => ({ name: p.name })),
    places: data.places.map((p) => ({ name: p.name })),
    bills: data.recurring.filter((r) => r.active).map((r) => ({ id: r.id, title: r.title, amount: r.amount, kind: r.kind, next_due: r.next_due })),
    // what she can answer about and add to: the month, budgets, goals, loans
    month: s.month,
    budgets: s.budgets.map(({ category_id, amount, spent }) => ({ category_id, amount, spent })),
    goals: s.goals,
    loans: s.loans,
    tithe: s.tithe,
    // this week's challenge (if they took one) and how big the camp is, so she can cheer and not invent
    challenge: challengeContext(data, on),
    camp: campContext(data),
    // the badges on the shelf: how many, and the newest one
    badges: badgeContext(data, on, patDay(data.settings.user_id)),
    notes: data.notes.filter((n) => !n.done_at).map((n) => ({ body: n.body, person: n.person, amount: n.amount, remind_on: n.remind_on, saved_on: n.created_at?.slice(0, 10) ?? null })),
    recent: data.transactions
      .filter((t) => t.created_at && now - Date.parse(t.created_at) <= 10 * 60_000)
      .map((t) => ({ kind: t.kind, amount: t.amount, occurred_on: t.occurred_on, place: t.place_id ? (place.get(t.place_id) ?? null) : null, category_id: t.category_id })),
  }
}

/** An item's picture only if it's one the app (and the database) accepts; anything else is dropped. */
function keepPicture(i: TxItem): TxItem {
  if (!('picture' in i)) return i
  const { picture, ...rest } = i
  return typeof picture === 'string' && parsePicture(picture) ? { ...rest, picture } : rest
}

/** A split from KATY, kept only when it is well formed. */
function cleanSplit(raw: unknown): KatySplit | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined
  const r = raw as Record<string, unknown>
  const out: KatySplit = {}
  if (typeof r.paid_by === 'string' && r.paid_by.trim()) out.paid_by = r.paid_by.trim().slice(0, 60)
  if (Array.isArray(r.shares)) {
    const shares = (r.shares as Record<string, unknown>[])
      .filter((x) => x && typeof x.person === 'string' && x.person.trim() && typeof x.amount === 'number' && Number.isFinite(x.amount) && x.amount > 0)
      .slice(0, 10)
      .map((x) => ({ person: (x.person as string).trim().slice(0, 60), amount: cents(x.amount as number) }))
    if (shares.length) out.shares = shares
  }
  if (typeof r.my_share === 'number' && Number.isFinite(r.my_share) && r.my_share >= 0) out.my_share = cents(r.my_share)
  return out
}

/** The function's answer, with safe defaults for anything missing or odd. */
export function normalize(raw: unknown): Omit<KatyReply, 'offline'> {
  const r = (raw ?? {}) as Record<string, unknown>
  const entries = (Array.isArray(r.entries) ? r.entries : []) as Record<string, unknown>[]
  return {
    reply: String(r.reply ?? ''),
    entries: entries.filter((e) => e && typeof e.kind === 'string' && KINDS.includes(e.kind)).map((e, i) => ({
      ...(e as unknown as KatyEntry),
      ref: String(e.ref || `k${Date.now().toString(36)}${i}`),
      status: e.status === 'ready' ? 'ready' : 'needs',
      amount: typeof e.amount === 'number' && e.amount > 0 ? cents(e.amount) : null,
      missing: typeof e.missing === 'string' && MISSING.includes(e.missing) ? (e.missing as Missing) : undefined,
      items: Array.isArray(e.items)
        ? (e.items as TxItem[])
            .filter((x) => x && typeof x.name === 'string' && x.name.trim() && (x.amount == null || (typeof x.amount === 'number' && x.amount > 0)))
            .map((x) => keepPicture({ ...x, amount: x.amount ?? null, ...(Number.isInteger(x.qty) && (x.qty as number) >= 1 ? { qty: x.qty } : { qty: undefined }) }))
        : undefined,
      with_people: Array.isArray(e.with_people)
        ? [...new Set((e.with_people as unknown[]).filter((x): x is string => typeof x === 'string' && !!x.trim()).map((x) => x.trim().slice(0, 60)))].slice(0, 10)
        : undefined,
      split: e.kind === 'expense' ? cleanSplit(e.split) : undefined,
      let_go_as: e.kind === 'let_go' ? (e.let_go_as === 'giving' ? 'giving' : 'expense') : undefined,
      picture: typeof e.picture === 'string' && parsePicture(e.picture) ? e.picture : undefined,
      choices: Array.isArray(e.choices) ? (e.choices as Choice[]).filter((c) => c && typeof c.label === 'string' && typeof c.value === 'string') : undefined,
    })),
    photos: Array.isArray(r.photos) ? (r.photos as PhotoUse[]) : [],
    usage: (r.usage as Usage | undefined) ?? null,
  }
}

const AMOUNT_QUESTION: Partial<Record<KatyKind, string>> = { goal_new: 'How much are you aiming for?', bill_new: 'How much is it each time?', budget: 'How much a month?' }

/** An on-phone reading as a draft: never saved without a tap. */
export function fromLocal(e: Entry, i: number): KatyEntry {
  const noAmount = e.kind !== 'note' && e.kind !== 'bill_skip' && !(e.amount > 0)
  return {
    ref: `local-${Date.now().toString(36)}-${i}`,
    status: 'needs',
    kind: e.kind,
    amount: e.amount > 0 ? e.amount : null,
    account_id: e.account_id || undefined,
    to_account_id: e.to_account_id,
    category_id: e.category_id,
    person: e.person,
    note: e.note,
    occurred_on: e.occurred_on,
    remind_on: e.remind_on ?? null,
    photo_indexes: e.photo ? [0] : undefined,
    ...(e.place && { place: e.place }),
    ...(e.items?.length && { items: e.items }),
    ...(e.goal_id && { goal_id: e.goal_id }),
    ...(e.target_on && { target_on: e.target_on }),
    ...(e.debt_id && { debt_id: e.debt_id }),
    ...(e.split && { split: e.split }),
    ...(e.bill_id && { bill_id: e.bill_id }),
    ...(e.frequency && { frequency: e.frequency }),
    ...(e.next_due && { next_due: e.next_due }),
    ...(noAmount && { missing: 'amount' as const, question: AMOUNT_QUESTION[e.kind] ?? 'How much was it?' }),
  }
}

const ALIASES: Record<string, string> = { account: 'account_id', to_account: 'to_account_id', category: 'category_id', date: 'occurred_on' }
const FIELDS = ['account_id', 'to_account_id', 'category_id', 'occurred_on', 'amount', 'goal_id', 'debt_id'] as const
const answered = (e: KatyEntry): KatyEntry => ({ ...e, status: 'ready', missing: undefined, question: undefined, choices: undefined })

/** The amount when a message is nothing but one ("850", "₱1,200", "2k"), else null. */
export function bareAmount(text: string): number | null {
  const m = amountIn(text)
  return m && /^[\s₱.,]*$/.test(m.rest) ? cents(m.amount) : null
}

/** A tapped chip: fill a field here (no Claude call), confirm or skip a duplicate, or send words back to KATY. */
export function applyChoice(e: KatyEntry, value: string, label?: string): { entry?: KatyEntry; send?: string; skip?: boolean } {
  if (value === 'confirm:no') return { skip: true }
  if (value === 'confirm:yes') return { entry: { ...answered(e), confirmed: true } }
  if (value === 'items:clear') return { entry: answered({ ...e, items: undefined }) }
  const i = value.indexOf(':')
  const raw = value.slice(0, i)
  const field = ALIASES[raw] ?? raw
  if (i > 0 && (FIELDS as readonly string[]).includes(field)) {
    const v = value.slice(i + 1)
    const n = Number(v)
    if (field === 'amount' && (v.trim() === '' || !Number.isFinite(n) || n <= 0)) return { entry: e }
    const patch: Partial<KatyEntry> = field === 'amount' ? { amount: cents(n) } : { [field]: v, ...(field === 'account_id' && { account_assumed: false }) }
    return { entry: answered({ ...e, ...patch }) }
  }
  if (value.startsWith('say:')) return { send: value.slice(4) }
  return { send: label && /^[a-z_]+:/.test(value) ? label : value }
}

// set when the function isn't there or has no key, so later messages go straight to the phone's reader
let katyOff = false
const WITH_PHOTO: readonly string[] = ['expense', 'income', 'giving', 'note']

// words that say a photo is a receipt, not the thing bought
const RECEIPT_WORDS = /\b(receipts?|resibo|invoice|official receipt|o\.r\.)\b/i

/** Sent with a photo: is it of the thing itself (the amount typed, no word of a receipt) rather than a receipt? */
export const photoIsItem = (message: string) => !!amountIn(message) && !RECEIPT_WORDS.test(message)

async function offline(message: string, photos: Photo[], data: Data): Promise<KatyReply> {
  const local = await readLocally(message, data, photos[0])
  // with the amount typed, a photo is most likely of the thing itself (their iced coffee): it becomes the first
  // entry's picture. With no amount, it was read as a receipt and stays one.
  const asItem = !!photos[0] && photoIsItem(message)
  // the first photo goes with what it was read into (as a picture, only with the first entry)
  const withPhoto = (e: Entry, i: number): Entry => (photos[0] && WITH_PHOTO.includes(e.kind) && (!asItem || i === 0) ? { ...e, photo: photos[0] } : e)
  return {
    reply: local.reply,
    entries: local.entries.map((e, i) => fromLocal(withPhoto(e, i), i)),
    photos: asItem ? [{ index: 0, use: 'item' }] : [],
    usage: null,
    offline: true,
  }
}

/** Send a message (and photos) to KATY. Falls back to the phone's reader when Claude isn't available. */
export async function askKaty(input: { message: string; photos: Photo[]; history: KatyTurn[]; drafts: KatyEntry[]; data: Data }): Promise<KatyReply> {
  const { message, photos, history, drafts, data } = input
  if (mock || katyOff) return offline(message, photos, data)
  try {
    const { data: out, error } = await supabase.functions.invoke('manna-mascot', {
      body: {
        message,
        images: photos.slice(0, 4).map((p) => ({ media_type: p.type, data: p.base64 })),
        history: history.slice(-8),
        drafts: drafts.map(({ confirmed: _c, ...d }) => d),
        context: buildContext(data),
      },
    })
    if (error) {
      const res = (error as { context?: Response }).context
      const detail = await res?.json?.().catch(() => null)
      if (res?.status === 429) {
        const local = await offline(message, photos, data)
        return { ...local, usage: detail?.usage ?? null, limited: { resetsOn: detail?.resetsOn ?? '' } }
      }
      // KATY's own refusal ("too much at once", "fewer photos"): say it, don't read it on the phone
      if ((res?.status === 400 || res?.status === 502) && typeof detail?.error === 'string' && detail.error)
        return { reply: detail.error, entries: [], photos: [], usage: detail?.usage ?? null, offline: false }
      if (res?.status === 404 || (res?.status === 503 && /ANTHROPIC_API_KEY/.test(String(detail?.error ?? '')))) katyOff = true
      throw new Error(detail?.error ?? 'KATY couldn’t be reached.')
    }
    return { ...normalize(out), offline: false }
  } catch (e) {
    console.warn('KATY: Claude unavailable, reading on the phone instead.', e)
    return offline(message, photos, data)
  }
}

/** This month's usage, for the "messages left" line before the first message. */
export async function katyUsage(): Promise<Usage | null> {
  if (mock || katyOff) return null
  try {
    const { data, error } = await supabase.functions.invoke('manna-mascot', { body: { usageOnly: true } })
    return error ? null : ((data?.usage as Usage | undefined) ?? null)
  } catch {
    return null
  }
}
