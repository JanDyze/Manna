// Saving what KATY (or the Add form) recorded, in one place, and taking it back. Every save returns an
// UndoRecord naming exactly what it created, so Undo never touches anything that was there before.
import type { Data, useStore } from './store'
import type { Recurring, Tx } from './types'
import { addDays, today } from './dates'
import { peso } from './money'
import { addDebt, payBill } from './actions'
import { keepPhoto } from './assistant'
import { removePhoto, type Photo } from './photos'
import { deleteGallery, galleryUses } from './gallery'
import { ensureParty, findByName, type PartyDraft } from './parties'
import { usualAccounts, type Choice, type KatyEntry, type Missing, type PhotoUse } from './katy'

type Store = ReturnType<typeof useStore>

export type UndoRecord = {
  txIds: string[]
  debtId?: string
  noteId?: string
  billId?: string
  billBefore?: { next_due: string; payments_left: number | null; active: boolean }
  createdPlace?: { id: string }
  createdPerson?: { id: string }
  /** gallery images this save added (removed with it when nothing else uses them) */
  createdGallery: string[]
  /** receipt and note photos kept by this save */
  photoPaths: string[]
}

export type RecordOptions = {
  /** the Add form's place and person, with any photo taken there (instead of the entry's names) */
  place?: PartyDraft
  person?: PartyDraft
  /** false: a past entry the balances already include */
  affectsBalance?: boolean
}

const MONEY_KINDS = ['expense', 'income', 'giving']
const round2 = (n: number) => Math.round(n * 100) / 100

/** A matching entry saved in the last 10 minutes: same amount and day, and the same place or category. */
export function findDuplicate(data: Data, e: KatyEntry, now = Date.now()): Tx | undefined {
  if (!e.amount) return undefined
  const day = e.occurred_on ?? today()
  const placeId = e.place ? findByName(data.places, e.place)?.id : undefined
  return data.transactions.find(
    (t) =>
      !!t.created_at &&
      now - Date.parse(t.created_at) <= 10 * 60_000 &&
      Math.abs(t.amount - (e.amount ?? 0)) < 0.005 &&
      t.occurred_on === day &&
      ((!!placeId && t.place_id === placeId) || (!!e.category_id && t.category_id === e.category_id)),
  )
}

/**
 * Whether an entry can be saved now. Returns it ready (with the usual account or the Other category filled in
 * where needed), or as a draft with the one thing to ask and the chips to answer with. KATY's own questions
 * are left as they are.
 */
export function checkReady(e: KatyEntry, data: Data, on = today(), now = Date.now()): KatyEntry {
  if (e.status === 'needs' && e.missing && e.missing !== 'amount') return e
  const accounts = data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort)
  const has = (id?: string) => !!id && accounts.some((a) => a.id === id)
  const need = (base: KatyEntry, missing: Missing, question: string, choices: Choice[] = []): KatyEntry => ({ ...base, status: 'needs', missing, question, choices })
  const accountChoices = (field: 'account_id' | 'to_account_id', except?: string) => accounts.filter((a) => a.id !== except).map((a) => ({ label: a.name, value: `${field}:${a.id}` }))

  if (e.kind === 'note') return (e.note ?? '').trim() ? { ...e, status: 'ready', missing: undefined, question: undefined, choices: undefined } : need(e, 'what', 'What should I remember?')
  if (!e.amount || e.amount <= 0) return e.status === 'needs' && e.missing === 'amount' ? e : need(e, 'amount', 'How much was it?')

  let out: KatyEntry = { ...e }
  if (out.kind === 'bill_paid' && !data.recurring.some((r) => r.id === out.bill_id)) out = { ...out, kind: 'expense', bill_id: undefined }

  if (out.kind === 'transfer') {
    if (!has(out.account_id)) return need(out, 'account', 'Moved from which account?', accountChoices('account_id'))
    if (!has(out.to_account_id) || out.to_account_id === out.account_id) return need(out, 'to_account', 'Moved to which account?', accountChoices('to_account_id', out.account_id))
  } else if (out.kind === 'bill_paid') {
    // the bill knows its account; an assumed one from KATY counts as not said. A card is never paid from itself.
    const bill = data.recurring.find((r) => r.id === out.bill_id)!
    const card = bill.kind === 'transfer' ? (bill.to_account_id ?? undefined) : undefined
    const ok = (id?: string | null) => has(id ?? undefined) && id !== card
    if (!ok(out.account_id) || out.account_assumed) {
      if (ok(bill.account_id)) out = { ...out, account_id: bill.account_id!, account_assumed: false }
      else {
        const usual = usualAccounts(data, on)[bill.kind === 'income' || bill.kind === 'giving' ? bill.kind : 'expense']
        if (!ok(usual)) return need(out, 'account', bill.kind === 'income' ? 'Received in which account?' : 'Paid from which account?', accountChoices('account_id', card))
        out = { ...out, account_id: usual!, account_assumed: true }
      }
    }
  } else if (!has(out.account_id)) {
    const k = out.kind === 'income' || out.kind === 'giving' ? out.kind : 'expense'
    const usual = usualAccounts(data, on)[k]
    if (!usual) return need(out, 'account', 'Paid from which account?', accountChoices('account_id'))
    out = { ...out, account_id: usual, account_assumed: true }
  }

  if ((out.kind === 'lend' || out.kind === 'borrow') && !(out.person ?? '').trim()) return need(out, 'what', out.kind === 'lend' ? 'Who did you lend it to?' : 'Who lent it to you?')

  if (MONEY_KINDS.includes(out.kind)) {
    const kind = out.kind
    const ok = data.categories.some((c) => c.id === out.category_id && c.kind === kind && !c.archived)
    if (!ok) {
      const fallback = data.categories.find((c) => c.kind === kind && !c.archived && c.name === 'Other') ?? data.categories.find((c) => c.kind === kind && !c.archived)
      out = { ...out, category_id: fallback?.id }
    }
  }

  const itemized = round2((out.items ?? []).reduce((s, i) => s + i.amount, 0))
  if (itemized > out.amount! + 0.004)
    return need(out, 'amount', `The items add up to ${peso(itemized)}, but the total is ${peso(out.amount!)}. Which is right?`, [
      { label: `Make it ${peso(itemized)}`, value: `amount:${itemized}` },
      { label: `Keep ${peso(out.amount!)}, drop the items`, value: 'items:clear' },
    ])

  if (!out.occurred_on) out = { ...out, occurred_on: on }
  if (out.occurred_on! > addDays(on, 1))
    return need(out, 'date', 'That date is in the future. When was it?', [
      { label: 'Today', value: `occurred_on:${on}` },
      { label: 'Yesterday', value: `occurred_on:${addDays(on, -1)}` },
    ])

  if (!out.confirmed && out.kind !== 'bill_paid' && findDuplicate(data, out, now))
    return need(out, 'duplicate', `You saved ${peso(out.amount!)} like this a few minutes ago. Save it again?`, [
      { label: 'Yes, save it', value: 'confirm:yes' },
      { label: 'No, skip', value: 'confirm:no' },
    ])

  return { ...out, status: 'ready', missing: undefined, question: undefined, choices: undefined }
}

/** Save a ready entry. `photos` are the message's photos; `uses` says which are a place's or person's picture. */
export async function recordEntry(store: Store, e: KatyEntry, photos: Photo[] = [], uses: PhotoUse[] = [], opts: RecordOptions = {}): Promise<UndoRecord> {
  const rec: UndoRecord = { txIds: [], createdGallery: [], photoPaths: [] }
  try {
    return await save(store, e, photos, uses, opts, rec)
  } catch (err) {
    // something may already be saved: take it back, so a failed save leaves nothing behind
    await undoRecord(store, rec).catch(() => {})
    throw err
  }
}

async function save(store: Store, e: KatyEntry, photos: Photo[], uses: PhotoUse[], opts: RecordOptions, rec: UndoRecord): Promise<UndoRecord> {
  const data = store.current()
  const uid = data.settings.user_id
  const receipt = (e.photo_indexes ?? []).map((i) => photos[i]).find(Boolean) ?? null
  const partyPhoto = (use: 'place' | 'person', name?: string) => {
    const u = uses.find((x) => x.use === use && (!x.name || !name || x.name.trim().toLowerCase() === name.trim().toLowerCase()))
    return u ? (photos[u.index] ?? null) : null
  }

  if (e.kind === 'note') {
    const image = receipt ? await keepPhoto(uid, receipt) : null
    if (image) rec.photoPaths.push(image)
    const n = await store.insert('notes', { body: (e.note ?? '').trim(), person: e.person?.trim() || null, amount: e.amount && e.amount > 0 ? e.amount : null, remind_on: e.remind_on || null, done_at: null, image_path: image })
    rec.noteId = n.id
    return rec
  }

  if (e.kind === 'lend' || e.kind === 'borrow') {
    const name = (e.person ?? '').trim() || 'Someone'
    const existed = data.people.some((p) => p.name.trim().toLowerCase() === name.toLowerCase())
    const debt = await addDebt(store, {
      personName: name,
      direction: e.kind === 'lend' ? 'owed_to_me' : 'i_owe',
      title: e.note?.trim() || (e.kind === 'lend' ? `Loan to ${name}` : `Borrowed from ${name}`),
      principal: round2(e.amount!),
      startedOn: e.occurred_on ?? today(),
      dueOn: null,
      note: null,
      accountId: e.account_id ?? null,
    })
    rec.debtId = debt.id
    if (!existed) rec.createdPerson = { id: debt.person_id }
    return rec
  }

  if (e.kind === 'bill_paid') {
    const bill = data.recurring.find((r) => r.id === e.bill_id) as Recurring | undefined
    if (!bill) throw new Error('That bill isn’t on your list anymore.')
    rec.billId = bill.id
    rec.billBefore = { next_due: bill.next_due, payments_left: bill.payments_left ?? null, active: bill.active }
    const { tx } = await payBill(store, bill, { accountId: e.account_id, amount: e.amount ?? undefined, on: e.occurred_on })
    rec.txIds.push(tx.id)
    return rec
  }

  // spending, money in, giving, transfers
  const transfer = e.kind === 'transfer'
  const none = { id: null, created: false, galleryId: null as string | null }
  const place = transfer ? none : await ensureParty(store, 'place', opts.place ?? { id: null, name: e.place ?? '', photo: partyPhoto('place', e.place) })
  if (place.created && place.id) rec.createdPlace = { id: place.id }
  if (place.galleryId) rec.createdGallery.push(place.galleryId)
  const person = transfer ? none : await ensureParty(store, 'person', opts.person ?? { id: null, name: e.person ?? '', photo: partyPhoto('person', e.person) })
  if (person.created && person.id) rec.createdPerson = { id: person.id }
  if (person.galleryId) rec.createdGallery.push(person.galleryId)
  const receiptPath = receipt ? await keepPhoto(uid, receipt) : null
  if (receiptPath) rec.photoPaths.push(receiptPath)
  const items = !transfer && e.items?.length ? e.items : null
  const tx = await store.insert('transactions', {
    kind: e.kind,
    amount: round2(e.amount!),
    occurred_on: e.occurred_on ?? today(),
    account_id: e.account_id!,
    to_account_id: transfer ? (e.to_account_id ?? null) : null,
    category_id: transfer ? null : (e.category_id ?? null),
    debt_id: null,
    recurring_id: null,
    note: e.note?.trim() || null,
    receipt_path: receiptPath,
    ...(e.picture && { picture: e.picture }),
    ...(place.id && { place_id: place.id }),
    ...(person.id && { person_id: person.id }),
    ...(items && { items }),
    ...(opts.affectsBalance === false && { affects_balance: false }),
  } as Partial<Tx>)
  rec.txIds.push(tx.id)
  return rec
}

/** Take a save back: its entries, loan, note or bill payment, and any person or place it created that nothing else uses. */
export async function undoRecord(store: Store, rec: UndoRecord): Promise<void> {
  const data = store.current()
  const gone = new Set(rec.txIds)
  if (rec.debtId) for (const t of data.transactions) if (t.debt_id === rec.debtId) gone.add(t.id)
  for (const id of gone) await store.remove('transactions', id)
  if (rec.debtId) await store.remove('debts', rec.debtId)
  if (rec.noteId) await store.remove('notes', rec.noteId)
  if (rec.billId && rec.billBefore) await store.update('recurring', rec.billId, rec.billBefore)
  const usedBy = (key: 'place_id' | 'person_id', id: string) => store.current().transactions.some((t) => !gone.has(t.id) && t[key] === id)
  if (rec.createdPlace && !usedBy('place_id', rec.createdPlace.id)) {
    await store.remove('places', rec.createdPlace.id)
  }
  const p = rec.createdPerson
  if (p && !usedBy('person_id', p.id) && !store.current().debts.some((d) => d.id !== rec.debtId && d.person_id === p.id)) {
    await store.remove('people', p.id)
  }
  for (const id of rec.createdGallery) {
    const u = galleryUses(store.current(), id)
    if (!u.places && !u.people && !u.entries && !u.items) await deleteGallery(store, id)
  }
  for (const path of rec.photoPaths) void removePhoto(path)
}
