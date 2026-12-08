// Saving what KATY (or the Add form) recorded, in one place, and taking it back. Every save returns an
// UndoRecord naming exactly what it created, so Undo never touches anything that was there before.
import type { Data, useStore } from './store'
import type { CategoryKind, Recurring, Tx } from './types'
import { addDays, today } from './dates'
import { debtLeft, nextDue, peso } from './money'
import { checkSplitRemovable, equalShares, letGo, saveSplit, splitProblem, type SplitDraft } from './split'
import { addDebt, moveForGoal, payBill, recordPayment, savingsAccounts, skipBill } from './actions'
import { keepPhoto } from './assistant'
import { removePhoto, type Photo } from './photos'
import { addToGallery, deleteGallery, galleryUses } from './gallery'
import { ensureParty, entryPeople, findByName, type PartyDraft } from './parties'
import { usualAccounts, type Choice, type KatyEntry, type Missing, type PhotoUse } from './katy'

type Store = ReturnType<typeof useStore>

export type UndoRecord = {
  txIds: string[]
  debtId?: string
  /** IOUs a split made, with their money rows (undo removes them) */
  debtIds?: string[]
  /** an IOU let go: the history entry added, and the IOU as it was (undo reverses it) */
  letGo?: { debtId: string; entryId: string | null; closedBefore: string | null; noteBefore: string | null }
  noteId?: string
  billId?: string
  billBefore?: { next_due: string; payments_left: number | null; active: boolean }
  createdPlace?: { id: string }
  createdPerson?: { id: string }
  /** other people this save added (with_people) */
  createdPeople?: { id: string }[]
  /** a savings goal, money set aside for one, or a bill this save added */
  goalId?: string
  goalEntryId?: string
  newBillId?: string
  /** a loan this payment closed (undo opens it again) */
  reopenDebt?: string
  /** a monthly limit this save added, or the one it changed and what it was */
  budgetId?: string
  budgetBefore?: { id: string; amount: number }
  /** gallery images this save added (removed with it when nothing else uses them) */
  createdGallery: string[]
  /** receipt and note photos kept by this save */
  photoPaths: string[]
}

export type RecordOptions = {
  /** the Add form's place and person, with any photo taken there (instead of the entry's names) */
  place?: PartyDraft
  person?: PartyDraft
  /** the Add form's other people it was with or for */
  others?: PartyDraft[]
  /** false: a past entry the balances already include */
  affectsBalance?: boolean
  /** the Add form's split (person refs are names, or ids of people already saved); overrides the entry's own */
  split?: SplitDraft
}

const MONEY_KINDS = ['expense', 'income', 'giving']
/** Kinds that plan or set aside rather than move money between accounts (goal_add only tracks; loan_paid does move it). */
export const PLAN_KINDS: readonly string[] = ['goal_new', 'goal_add', 'bill_new', 'loan_paid', 'budget']
const round2 = (n: number) => Math.round(n * 100) / 100
/** The split an expense asks for, in full: equal shares when none are given, and my share the rest. */
export function splitDraftOf(e: KatyEntry): SplitDraft {
  const sp = e.split ?? {}
  const total = e.amount ?? 0
  const payer = otherPayer(sp.paid_by)
  if (payer) return { paidBy: payer, shares: [], myShare: round2(sp.my_share ?? total) }
  if (sp.shares?.length) {
    const sum = sp.shares.reduce((a, x) => a + x.amount, 0)
    return { paidBy: 'me', shares: sp.shares, myShare: round2(sp.my_share ?? total - sum) }
  }
  const names = splitPeople(e)
  if (sp.my_share !== undefined && names.length) {
    const rest = equalShares(round2(total - sp.my_share), names.length - 1)
    return { paidBy: 'me', shares: names.map((person, i) => ({ person, amount: rest[i] })), myShare: round2(sp.my_share) }
  }
  const eq = equalShares(total, names.length)
  return { paidBy: 'me', shares: names.map((person, i) => ({ person, amount: eq[i + 1] })), myShare: eq[0] }
}

/** Someone else who paid; null when nobody is named or it says I did ("me", "I", "myself"). */
function otherPayer(paidBy?: string): string | null {
  const n = paidBy?.trim() ?? ''
  return n && !/^(me|i|myself|ako)$/i.test(n) ? n : null
}

/** The card's line for a shared expense; nothing when no one is named yet. */
export function splitLine(e: KatyEntry): string | undefined {
  const d = splitDraftOf(e)
  if (d.paidBy !== 'me') return `${d.paidBy} paid · you owe ${peso(d.myShare)}`
  const names = d.shares.map((x) => x.person)
  if (!names.length) return undefined
  return `Split with ${names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : names[0]} · yours ${peso(d.myShare)}`
}

/** Who a split is with: the person and the others, each once. */
export function splitPeople(e: KatyEntry): string[] {
  const out: string[] = []
  for (const n of [e.person, ...(e.with_people ?? [])]) if (n?.trim() && !out.some((x) => same(x, n))) out.push(n.trim())
  return out
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()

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
  // skipping a bill this time moves no money: the bill gives the name and amount shown
  if (e.kind === 'bill_skip') {
    const bill = data.recurring.find((r) => r.id === e.bill_id)
    if (!bill) return need(e, 'what', 'Skip which bill?')
    if (!bill.active) return need(e, 'what', `${bill.title} isn’t waiting for a payment.`)
    return { ...e, amount: bill.amount, note: bill.title, occurred_on: e.occurred_on ?? on, status: 'ready', missing: undefined, question: undefined, choices: undefined }
  }
  if (e.kind === 'let_go') {
    const debt = data.debts.find((d) => d.id === e.debt_id)
    if (!debt || debt.kind !== 'split') return need({ ...e, debt_id: undefined }, 'what', 'Which one should I let go?')
    if (debt.closed_at) return need(e, 'what', 'That one is already settled or let go.')
    const left = debtLeft(debt, data.transactions)
    return { ...e, amount: left, let_go_as: e.let_go_as ?? 'expense', status: 'ready', missing: undefined, question: undefined, choices: undefined }
  }
  if (!e.amount || e.amount <= 0) return e.status === 'needs' && e.missing === 'amount' ? e : need(e, 'amount', 'How much was it?')

  if (PLAN_KINDS.includes(e.kind)) return checkPlan(e, data, on, need, has, accountChoices)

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

  if (out.kind === 'expense' && out.split) {
    if (!otherPayer(out.split.paid_by) && !splitPeople(out).length && !out.split.shares?.length) return need(out, 'what', 'Who did you split it with?')
    const problem = splitProblem(out.amount!, splitDraftOf(out))
    if (problem) return need(out, 'what', problem)
  }

  const itemized = round2((out.items ?? []).reduce((s, i) => s + (i.amount ?? 0), 0))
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

/** Goals, bills, loan payments and budgets: ready, or the one thing to ask. */
function checkPlan(
  e: KatyEntry,
  data: Data,
  on: string,
  need: (base: KatyEntry, missing: Missing, question: string, choices?: Choice[]) => KatyEntry,
  has: (id?: string) => boolean,
  accountChoices: (field: 'account_id' | 'to_account_id', except?: string) => Choice[],
): KatyEntry {
  const done = (x: KatyEntry): KatyEntry => ({ ...x, status: 'ready', missing: undefined, question: undefined, choices: undefined })
  const amount = e.amount!
  switch (e.kind) {
    case 'goal_new': {
      if (!(e.note ?? '').trim()) return need(e, 'what', 'What are you saving for?')
      // a target day that has passed isn't one to aim for
      return done({ ...e, target_on: e.target_on && e.target_on > on ? e.target_on : null })
    }
    case 'goal_add': {
      const open = data.goals.filter((g) => !g.closed_at)
      if (!open.length) return need(e, 'what', 'You don’t have a savings goal yet. Start one first, like “new goal laptop 40k”.')
      let out: KatyEntry = e
      if (!open.some((g) => g.id === e.goal_id)) {
        if (open.length !== 1) return need({ ...e, goal_id: undefined }, 'what', 'For which goal?', open.map((g) => ({ label: g.name, value: `goal_id:${g.id}` })))
        out = { ...e, goal_id: open[0].id }
      }
      // with a savings account, the money moves there too (as the Goals screen does): from the account named, or the usual one
      const savings = savingsAccounts(data.accounts)
      if (!savings.length) return done({ ...out, account_id: undefined, to_account_id: undefined, occurred_on: out.occurred_on ?? on })
      const into = savings.some((a) => a.id === out.to_account_id) ? out.to_account_id! : savings.length === 1 ? savings[0].id : undefined
      if (!into) return need(out, 'to_account', 'Into which savings account?', savings.map((a) => ({ label: a.name, value: `to_account_id:${a.id}` })))
      const spendable = (id?: string) => has(id) && !savings.some((a) => a.id === id) && data.accounts.find((a) => a.id === id)?.kind !== 'card'
      let from = spendable(out.account_id) ? out.account_id : undefined
      let assumed = false
      if (!from) {
        const usual = usualAccounts(data, on).expense
        from = spendable(usual ?? undefined) ? usual! : data.accounts.find((a) => !a.archived && spendable(a.id))?.id
        assumed = true
      }
      if (!from) return need(out, 'account', 'From which account?', accountChoices('account_id').filter((c) => spendable(c.value.slice('account_id:'.length))))
      return done({ ...out, account_id: from, account_assumed: assumed || out.account_assumed, to_account_id: into, occurred_on: out.occurred_on ?? on })
    }
    case 'bill_new': {
      if (!(e.note ?? '').trim()) return need(e, 'what', 'What’s the bill called?')
      const cat = data.categories.find((c) => c.id === e.category_id && !c.archived)
      const fallback = data.categories.find((c) => c.kind === 'expense' && !c.archived && c.name === 'Bills') ?? data.categories.find((c) => c.kind === 'expense' && !c.archived && c.name === 'Other')
      const frequency = e.frequency ?? 'monthly'
      // no day said: the next one after this period (this one is taken care of)
      const next = e.next_due && e.next_due >= on ? e.next_due : nextDue({ next_due: on, frequency, every: 1 })
      return done({ ...e, category_id: (cat ?? fallback)?.id, frequency, next_due: next, account_id: has(e.account_id) ? e.account_id : undefined, account_assumed: false })
    }
    case 'loan_paid': {
      const left = (id: string) => debtLeft(data.debts.find((d) => d.id === id)!, data.transactions)
      const person = new Map(data.people.map((p) => [p.id, p.name]))
      const open = data.debts.filter((d) => !d.closed_at && left(d.id) > 0)
      let debt = open.find((d) => d.id === e.debt_id)
      if (!debt && e.person) {
        const theirs = open.filter((d) => same(person.get(d.person_id) ?? '', e.person!))
        if (theirs.length === 1) debt = theirs[0]
      }
      if (!debt) {
        if (!open.length) return need({ ...e, debt_id: undefined }, 'what', 'There’s no open loan to pay back on.')
        const label = (d: (typeof open)[number]) => `${person.get(d.person_id) ?? d.title} · ${peso(left(d.id))} ${d.direction === 'owed_to_me' ? 'owed to you' : 'you owe'}`
        return need({ ...e, debt_id: undefined }, 'what', 'Which loan was this?', open.map((d) => ({ label: label(d), value: `debt_id:${d.id}` })))
      }
      const base = { ...e, debt_id: debt.id, person: person.get(debt.person_id) ?? e.person }
      const rest = left(debt.id)
      if (amount > rest + 0.004)
        return need(base, 'amount', `Only ${peso(rest)} is left on that loan. How much was paid?`, [{ label: `${peso(rest)}, all of it`, value: `amount:${rest}` }])
      // paid to me: money comes in; paid by me: money goes out
      let account = has(e.account_id) ? e.account_id! : undefined
      let assumed = false
      if (!account) {
        const usual = usualAccounts(data, on)[debt.direction === 'owed_to_me' ? 'income' : 'expense']
        if (!usual) return need(base, 'account', debt.direction === 'owed_to_me' ? 'Received in which account?' : 'Paid from which account?', accountChoices('account_id'))
        account = usual
        assumed = true
      }
      return done({ ...base, account_id: account, account_assumed: assumed || e.account_assumed, occurred_on: e.occurred_on && e.occurred_on <= on ? e.occurred_on : on })
    }
    case 'budget': {
      const live = data.categories.filter((c) => c.kind === 'expense' && !c.archived)
      if (!live.some((c) => c.id === e.category_id)) return need({ ...e, category_id: undefined }, 'what', 'A monthly limit for which category?', live.slice(0, 8).map((c) => ({ label: c.name, value: `category_id:${c.id}` })))
      return done(e)
    }
  }
  return e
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
  // a photo KATY saw as the thing itself (use "item") is the entry's picture; any other of its photos is its receipt
  const isItem = (i: number) => uses.some((u) => u.index === i && u.use === 'item')
  const own = e.photo_indexes ?? []
  const itemPhoto = e.kind === 'note' ? null : (own.filter(isItem).map((i) => photos[i]).find(Boolean) ?? null)
  const receipt = own.filter((i) => e.kind === 'note' || !isItem(i)).map((i) => photos[i]).find(Boolean) ?? null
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

  if (e.kind === 'bill_skip') {
    const bill = data.recurring.find((r) => r.id === e.bill_id) as Recurring | undefined
    if (!bill) throw new Error('That bill isn’t on your list anymore.')
    rec.billId = bill.id
    rec.billBefore = { next_due: bill.next_due, payments_left: bill.payments_left ?? null, active: bill.active }
    await skipBill(store, bill)
    return rec
  }

  if (e.kind === 'goal_new') {
    const g = await store.insert('goals', { name: (e.note ?? '').trim().slice(0, 60), target: round2(e.amount!), target_on: e.target_on ?? null, icon: 'jar', closed_at: null })
    rec.goalId = g.id
    return rec
  }
  if (e.kind === 'goal_add') {
    const goal = data.goals.find((g) => g.id === e.goal_id)
    if (!goal) throw new Error('That goal isn’t on your list anymore.')
    const move = e.account_id && e.to_account_id ? { from: e.account_id, to: e.to_account_id } : null
    const { entry, tx } = await moveForGoal(store, goal, round2(e.amount!), { on: e.occurred_on ?? today(), move })
    rec.goalEntryId = entry.id
    if (tx) rec.txIds.push(tx.id)
    return rec
  }
  if (e.kind === 'bill_new') {
    const cat = data.categories.find((c) => c.id === e.category_id)
    const r = await store.insert('recurring', {
      title: (e.note ?? '').trim().slice(0, 80),
      kind: (cat?.kind ?? 'expense') as CategoryKind,
      amount: round2(e.amount!),
      account_id: e.account_id ?? null,
      category_id: cat?.id ?? null,
      frequency: e.frequency ?? 'monthly',
      every: 1,
      next_due: e.next_due ?? today(),
      active: true,
      note: null,
    })
    rec.newBillId = r.id
    return rec
  }
  if (e.kind === 'loan_paid') {
    const debt = data.debts.find((d) => d.id === e.debt_id)
    if (!debt) throw new Error('That loan isn’t on your list anymore.')
    const paid = await recordPayment(store, debt, round2(e.amount!), e.account_id!, e.occurred_on ?? today())
    rec.txIds.push(paid.tx.id)
    if (paid.closed) rec.reopenDebt = debt.id
    return rec
  }
  if (e.kind === 'let_go') {
    const debt = data.debts.find((d) => d.id === e.debt_id)
    if (!debt || debt.kind !== 'split') throw new Error('That one isn’t on your list anymore.')
    const { entryId } = await letGo(store, debt, e.let_go_as === 'giving' ? 'giving' : 'expense')
    rec.letGo = { debtId: debt.id, entryId, closedBefore: debt.closed_at, noteBefore: debt.note }
    return rec
  }
  if (e.kind === 'budget') {
    const before = data.budgets.find((b) => b.category_id === e.category_id)
    if (before) {
      await store.update('budgets', before.id, { amount: round2(e.amount!) })
      rec.budgetBefore = { id: before.id, amount: before.amount }
    } else rec.budgetId = (await store.insert('budgets', { category_id: e.category_id!, amount: round2(e.amount!) })).id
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
  const splitting = e.kind === 'expense' && (opts.split || e.split) ? (opts.split ?? splitDraftOf(e)) : null
  if (splitting) return saveShared(store, e, splitting, { place, receipt, itemPhoto, partyPhoto, uid }, opts, rec)
  // the other people it was with or for: each one added if new, never the first person twice
  const othersDrafts = transfer ? [] : (opts.others ?? (e.with_people ?? []).map((name) => ({ id: null, name, photo: partyPhoto('person', name) })))
  const others: string[] = []
  for (const d of othersDrafts) {
    const o = await ensureParty(store, 'person', d)
    if (o.galleryId) rec.createdGallery.push(o.galleryId)
    if (!o.id || o.id === person.id || others.includes(o.id)) continue
    others.push(o.id)
    if (o.created) (rec.createdPeople ??= []).push({ id: o.id })
  }
  // no first person: the next one moves up, so the first is never repeated in with_people
  let personId = person.id
  if (!personId && others.length) personId = others.shift()!
  const receiptPath = receipt ? await keepPhoto(uid, receipt) : null
  // their photo of it, kept in the gallery (so it can be reused), unless a picture was already chosen
  let picture = e.picture ?? null
  if (!picture && itemPhoto && !transfer) {
    const before = new Set(store.current().gallery.map((g) => g.id))
    const g = await addToGallery(store, itemPhoto, e.items?.[0]?.name ?? e.note ?? null)
    if (!before.has(g.id)) rec.createdGallery.push(g.id)
    picture = `gallery:${g.id}`
  }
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
    ...(e.details?.trim() && { details: e.details.trim().slice(0, 2000) }),
    ...(picture && { picture }),
    ...(place.id && { place_id: place.id }),
    ...(personId && { person_id: personId }),
    ...(others.length && { with_people: others }),
    ...(items && { items }),
    ...(opts.affectsBalance === false && { affects_balance: false }),
  } as Partial<Tx>)
  rec.txIds.push(tx.id)
  return rec
}

/** An expense shared with others: my share, and an IOU for each person (see split.ts). */
async function saveShared(
  store: Store,
  e: KatyEntry,
  draft: SplitDraft,
  ctx: { place: { id: string | null }; receipt: Photo | null; itemPhoto: Photo | null; partyPhoto: (use: 'place' | 'person', name?: string) => Photo | null; uid: string },
  opts: RecordOptions,
  rec: UndoRecord,
): Promise<UndoRecord> {
  const drafts = new Map<string, PartyDraft>()
  for (const d of [opts.person, ...(opts.others ?? [])]) if (d?.name.trim()) drafts.set(d.name.trim().toLowerCase(), d)
  const resolve = async (ref: string) => {
    if (store.current().people.some((p) => p.id === ref)) return { id: ref, created: false }
    const d = drafts.get(ref.trim().toLowerCase()) ?? { id: null, name: ref, photo: ctx.partyPhoto('person', ref) }
    const r = await ensureParty(store, 'person', d)
    if (r.galleryId) rec.createdGallery.push(r.galleryId)
    if (!r.id) throw new Error('Who was it split with?')
    return { id: r.id, created: r.created }
  }
  if (opts.affectsBalance === false && draft.paidBy === 'me') throw new Error("A split can't be history-only.")
  const receiptPath = ctx.receipt ? await keepPhoto(ctx.uid, ctx.receipt) : null
  let picture = e.picture ?? null
  if (!picture && ctx.itemPhoto) {
    const before = new Set(store.current().gallery.map((g) => g.id))
    const g = await addToGallery(store, ctx.itemPhoto, e.note ?? null)
    if (!before.has(g.id)) rec.createdGallery.push(g.id)
    picture = `gallery:${g.id}`
  }
  if (receiptPath) rec.photoPaths.push(receiptPath)
  const base = {
    kind: 'expense',
    amount: round2(e.amount!),
    occurred_on: e.occurred_on ?? today(),
    account_id: e.account_id!,
    category_id: e.category_id ?? null,
    debt_id: null,
    recurring_id: null,
    note: e.note?.trim() || null,
    receipt_path: receiptPath,
    ...(e.details?.trim() && { details: e.details.trim().slice(0, 2000) }),
    ...(picture && { picture }),
    ...(ctx.place.id && { place_id: ctx.place.id }),
    ...(opts.affectsBalance === false && { affects_balance: false }),
  } as Partial<Tx> & { amount: number; account_id: string; occurred_on: string }
  try {
    const made = await saveSplit(store, base, draft, resolve)
    rec.txIds.push(...made.txIds)
    rec.debtIds = made.debtIds
    if (made.createdPeople.length) (rec.createdPeople ??= []).push(...made.createdPeople.map((id) => ({ id })))
  } catch (err) {
    // saveSplit took back its own rows; the people it added go too, unless something else uses them
    const made = (err as { made?: { createdPeople: string[] } }).made
    for (const id of made?.createdPeople ?? []) if (!personInUse(store, id, new Set(), [])) await store.remove('people', id).catch(() => {})
    throw err
  }
  return rec
}

/** Whether anything outside a save being taken back still uses a person. */
function personInUse(store: Store, id: string, gone: Set<string>, debtIds: string[]): boolean {
  const now = store.current()
  return now.transactions.some((t) => !gone.has(t.id) && entryPeople(t).includes(id)) || now.debts.some((d) => !debtIds.includes(d.id) && d.person_id === id)
}

/** Take a save back: its entries, loan, note or bill payment, and any person or place it created that nothing else uses. */
export async function undoRecord(store: Store, rec: UndoRecord): Promise<void> {
  const data = store.current()
  // a split can't be taken back once it can't be deleted: same refusals, before anything goes
  if (rec.debtIds?.length) checkSplitRemovable(store, rec.debtIds)
  const gone = new Set(rec.txIds)
  if (rec.debtId) for (const t of data.transactions) if (t.debt_id === rec.debtId) gone.add(t.id)
  const ious = rec.debtIds ?? []
  // an IOU's money rows, then the IOUs, then the expense they came from
  for (const t of data.transactions) if (t.debt_id && ious.includes(t.debt_id)) gone.add(t.id)
  const rows = new Set(data.transactions.filter((t) => t.debt_id && (ious.includes(t.debt_id) || t.debt_id === rec.debtId)).map((t) => t.id))
  for (const id of [...gone].filter((x) => rows.has(x))) await store.remove('transactions', id)
  for (const id of ious) await store.remove('debts', id)
  for (const id of [...gone].filter((x) => !rows.has(x))) await store.remove('transactions', id)
  if (rec.debtId) await store.remove('debts', rec.debtId)
  if (rec.letGo) {
    if (rec.letGo.entryId) await store.remove('transactions', rec.letGo.entryId)
    await store.update('debts', rec.letGo.debtId, { closed_at: rec.letGo.closedBefore, note: rec.letGo.noteBefore })
  }
  if (rec.noteId) await store.remove('notes', rec.noteId)
  if (rec.billId && rec.billBefore) await store.update('recurring', rec.billId, rec.billBefore)
  if (rec.reopenDebt) await store.update('debts', rec.reopenDebt, { closed_at: null })
  if (rec.goalEntryId) await store.remove('goal_entries', rec.goalEntryId)
  if (rec.goalId) await store.remove('goals', rec.goalId)
  if (rec.newBillId) await store.remove('recurring', rec.newBillId)
  if (rec.budgetId) await store.remove('budgets', rec.budgetId)
  if (rec.budgetBefore) await store.update('budgets', rec.budgetBefore.id, { amount: rec.budgetBefore.amount })
  const usedBy = (key: 'place_id' | 'person_id', id: string) => store.current().transactions.some((t) => !gone.has(t.id) && t[key] === id)
  if (rec.createdPlace && !usedBy('place_id', rec.createdPlace.id)) {
    await store.remove('places', rec.createdPlace.id)
  }
  const personUsed = (id: string) => personInUse(store, id, gone, [...ious, ...(rec.debtId ? [rec.debtId] : [])])
  for (const p of [rec.createdPerson, ...(rec.createdPeople ?? [])]) {
    if (p && !personUsed(p.id)) await store.remove('people', p.id)
  }
  for (const id of rec.createdGallery) {
    const u = galleryUses(store.current(), id)
    if (!u.places && !u.people && !u.entries && !u.items) await deleteGallery(store, id)
  }
  for (const path of rec.photoPaths) void removePhoto(path)
}
