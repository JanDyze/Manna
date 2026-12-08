// Split and settle: the money rules for shared expenses, in one pure module. IOUs are debts with kind 'split'.
import type { useStore } from './store'
import type { Debt, Tx } from './types'
import { debtLeft, debtPaid, peso } from './money'
import { addDays, daysBetween, fromISODate, today } from './dates'

type Store = ReturnType<typeof useStore>

export type Share = { person: string; amount: number }
export type SplitDraft = {
  paidBy: 'me' | string
  shares: Share[]
  myShare: number
}

const cents = (n: number) => Math.round(n * 100)
const round2 = (n: number) => Math.round(n * 100) / 100
const isSplit = (d: Debt) => d.kind === 'split'

/** Equal shares of total among me and n others, in centavos; leftover centavos go to me first. Returns [me, ...others]. */
export function equalShares(total: number, others: number): number[] {
  const n = Math.max(0, Math.floor(others)) + 1
  const all = cents(total)
  const base = Math.floor(all / n)
  const extra = all - base * n
  return Array.from({ length: n }, (_, i) => (base + (i < extra ? 1 : 0)) / 100)
}

/** The reason a split can't be saved, in plain words, or null. */
export function splitProblem(total: number, s: SplitDraft): string | null {
  if (!(total > 0)) return 'Enter the total first.'
  if (!Number.isFinite(s.myShare) || s.shares.some((x) => !Number.isFinite(x.amount))) return 'Enter each share as an amount.'
  if (s.myShare < 0) return "Your share can't be less than 0."
  if (s.paidBy === 'me') {
    if (s.shares.length === 0) return 'Add the people you split it with.'
    if (s.shares.some((x) => !(x.amount > 0))) return 'Everyone you split with needs a share above 0.'
    const sum = round2(s.shares.reduce((a, x) => a + x.amount, 0) + s.myShare)
    if (Math.abs(sum - total) >= 0.005) {
      const diff = round2(total - sum)
      return diff > 0 ? `The shares are ${peso(diff)} short of the total.` : `The shares are ${peso(-diff)} over the total.`
    }
    return null
  }
  if (!(s.myShare > 0)) return 'Your share has to be more than 0 when someone else paid.'
  if (s.myShare > total + 0.005) return "Your share can't be more than the total."
  return null
}

/** IOUs that came from an entry. */
export const iousOf = (entryId: string, debts: Debt[]): Debt[] => debts.filter((d) => isSplit(d) && d.entry_id === entryId)

/** True for the money row an IOU was created with (folded into the split entry in Activity), not a repayment. */
export function isIouOpening(t: Tx, debts: Debt[], txs: Tx[]): boolean {
  return iouOpeningTest(debts, txs)(t)
}

/** isIouOpening for many rows: a row folds into an entry only when its IOU's entry still exists, else it shows as an ordinary row. */
export function iouOpeningTest(debts: Debt[], txs: Tx[]): (t: Tx) => boolean {
  const ids = new Set(txs.map((t) => t.id))
  const byId = new Map(debts.map((d) => [d.id, d]))
  return (t) => {
    if (t.kind !== 'debt_out' || !t.debt_id) return false
    const d = byId.get(t.debt_id)
    return !!d && isSplit(d) && d.direction === 'owed_to_me' && !!d.entry_id && ids.has(d.entry_id)
  }
}

/** An entry's full total when it's a split I paid: my share + the others' shares. */
export function splitTotal(t: Tx, debts: Debt[]): number {
  const owed = iousOf(t.id, debts).filter((d) => d.direction === 'owed_to_me')
  return round2(t.amount + owed.reduce((a, d) => a + d.principal, 0))
}

/** The entry with its whole total as the amount when it's a split I paid, as a list row shows it; any other entry as it is. */
export const withSplitTotal = (t: Tx, debts: Debt[]): Tx => (iousOf(t.id, debts).some((d) => d.direction === 'owed_to_me') ? { ...t, amount: splitTotal(t, debts) } : t)

/** Open IOUs open for 7 days or more, oldest first. */
export function staleIous(debts: Debt[], txs: Tx[], on: string): Debt[] {
  const cutoff = addDays(on, -7)
  return debts
    .filter((d) => isSplit(d) && !d.closed_at && d.started_on <= cutoff && debtLeft(d, txs) > 0.005)
    .sort((a, b) => a.started_on.localeCompare(b.started_on))
}

/** Where an IOU came from, for a row: "Dinner · Nov 15" from its entry, else just its title. */
export function iouOrigin(d: Debt, txs: Tx[]): string {
  const e = d.entry_id ? txs.find((t) => t.id === d.entry_id) : undefined
  return e ? `${(e.note ?? '').trim() || d.title} · ${fromISODate(e.occurred_on).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : d.title
}

/** Whole days an IOU has been open (from the day it started). */
export const iouDaysOpen = (d: Debt, on: string): number => Math.max(0, daysBetween(d.started_on, on))

export const openLabel = (days: number): string => (days === 0 ? 'open today' : `open ${days} ${days === 1 ? 'day' : 'days'}`)

/** What a repayment already covered, per IOU, for refusals ("Mike already paid back ₱250"). */
export const repaid = (debt: Debt, txs: Tx[]): number => debtPaid(debt, txs)

const nameOf = (store: Store, personId: string) => store.current().people.find((p) => p.id === personId)?.name ?? 'Someone'

/** Saves an expense as a split. Returns what was made, for undo. */
export async function saveSplit(
  store: Store,
  base: Partial<Tx> & { amount: number; account_id: string; occurred_on: string },
  draft: SplitDraft,
  resolvePerson: (ref: string) => Promise<{ id: string; created: boolean }>,
): Promise<{ txIds: string[]; debtIds: string[]; createdPeople: string[] }> {
  const s: SplitDraft = { ...draft, myShare: round2(draft.myShare), shares: draft.shares.map((x) => ({ ...x, amount: round2(x.amount) })) }
  const problem = splitProblem(base.amount, s)
  if (problem) throw new Error(problem)
  const out = { txIds: [] as string[], debtIds: [] as string[], createdPeople: [] as string[] }
  const expense: { id: string | null } = { id: null }
  try {
    return await saveParts(store, base, s, resolvePerson, out, expense)
  } catch (e) {
    // Remove what this call made, newest first: money rows, then IOUs, then the expense. People can't be removed here.
    for (const id of [...out.txIds].reverse()) if (id !== expense.id) await store.remove('transactions', id).catch(() => {})
    for (const id of [...out.debtIds].reverse()) await store.remove('debts', id).catch(() => {})
    if (expense.id) await store.remove('transactions', expense.id).catch(() => {})
    if (e instanceof Error) (e as Error & { made?: typeof out }).made = out
    throw e
  }
}

async function saveParts(
  store: Store,
  base: Partial<Tx> & { amount: number; account_id: string; occurred_on: string },
  s: SplitDraft,
  resolvePerson: (ref: string) => Promise<{ id: string; created: boolean }>,
  out: { txIds: string[]; debtIds: string[]; createdPeople: string[] },
  expense: { id: string | null },
): Promise<{ txIds: string[]; debtIds: string[]; createdPeople: string[] }> {
  const resolve = async (ref: string) => {
    const r = await resolvePerson(ref)
    if (r.created) out.createdPeople.push(r.id)
    return r.id
  }
  const catName = store.current().categories.find((c) => c.id === base.category_id)?.name
  const title = ((base.note ?? '').trim() || catName || 'Split').slice(0, 80).trim()
  const { amount: total, ...rest } = base
  void total

  if (s.paidBy === 'me') {
    const ids: string[] = []
    for (const x of s.shares) ids.push(await resolve(x.person))
    let entryId: string | null = null
    if (s.myShare > 0) {
      const tx = await store.insert('transactions', {
        ...rest,
        kind: base.kind ?? 'expense',
        amount: s.myShare,
        person_id: ids[0],
        with_people: ids.length > 1 ? ids.slice(1) : [],
      } as Partial<Tx>)
      entryId = tx.id
      expense.id = tx.id
      out.txIds.push(tx.id)
    }
    for (let i = 0; i < s.shares.length; i++) {
      const debt = await store.insert('debts', {
        person_id: ids[i],
        direction: 'owed_to_me',
        kind: 'split',
        entry_id: entryId,
        title,
        principal: s.shares[i].amount,
        started_on: base.occurred_on,
        due_on: null,
        note: null,
        closed_at: null,
      } as Partial<Debt>)
      out.debtIds.push(debt.id)
      const row = await store.insert('transactions', {
        kind: 'debt_out',
        amount: s.shares[i].amount,
        occurred_on: base.occurred_on,
        account_id: base.account_id,
        debt_id: debt.id,
        note: title,
      } as Partial<Tx>)
      out.txIds.push(row.id)
    }
    return out
  }

  const payer = await resolve(s.paidBy)
  const tx = await store.insert('transactions', {
    ...rest,
    kind: base.kind ?? 'expense',
    amount: s.myShare,
    person_id: payer,
    with_people: [],
    affects_balance: false,
  } as Partial<Tx>)
  expense.id = tx.id
  out.txIds.push(tx.id)
  const debt = await store.insert('debts', {
    person_id: payer,
    direction: 'i_owe',
    kind: 'split',
    entry_id: tx.id,
    title,
    principal: s.myShare,
    started_on: base.occurred_on,
    due_on: null,
    note: null,
    closed_at: null,
  } as Partial<Debt>)
  out.debtIds.push(debt.id)
  return out
}

function refuseIfClosed(store: Store, ious: Debt[]) {
  const d = ious.find((x) => x.closed_at)
  if (d) throw new Error(`${nameOf(store, d.person_id)}'s share is already settled or let go, so this split can't change.`)
}

function refuseIfRepaid(store: Store, ious: Debt[], ending: string) {
  const txs = store.current().transactions
  for (const d of ious) {
    const x = repaid(d, txs)
    if (x > 0) throw new Error(`${nameOf(store, d.person_id)} already paid back ${peso(x)}. ${ending}`)
  }
}

/** Changes a split's total and shares (same people). Refused once any IOU has a repayment. */
export async function updateSplit(store: Store, entry: Tx, total: number, rawShares: { debtId: string; amount: number }[], rawMyShare: number, moves: { accountId?: string; occurredOn?: string } = {}): Promise<void> {
  const ious = iousOf(entry.id, store.current().debts)
  refuseIfRepaid(store, ious, "Shares can't change after a payment.")
  refuseIfClosed(store, ious)
  const myShare = round2(rawMyShare)
  const shares = rawShares.map((x) => ({ ...x, amount: round2(x.amount) }))
  if (!(myShare > 0)) throw new Error('Delete and add it again to change whose share is zero.')
  const iOwe = ious.some((d) => d.direction === 'i_owe')
  const draft: SplitDraft = iOwe
    ? { paidBy: 'other', shares: [], myShare }
    : { paidBy: 'me', shares: ious.map((d) => ({ person: d.person_id, amount: shares.find((x) => x.debtId === d.id)?.amount ?? d.principal })), myShare }
  const problem = splitProblem(total, draft)
  if (problem) throw new Error(problem)
  // the expense's own account and day move with it; an "I owe" split has no money rows, so only the day follows there
  const newDay = moves.occurredOn && moves.occurredOn !== entry.occurred_on ? moves.occurredOn : undefined
  const newAcct = moves.accountId && moves.accountId !== entry.account_id ? moves.accountId : undefined
  await store.update('transactions', entry.id, { amount: myShare, ...(newDay && { occurred_on: newDay }), ...(newAcct && { account_id: newAcct }) })
  for (const d of ious) {
    if (iOwe) {
      await store.update('debts', d.id, { principal: myShare, ...(newDay && { started_on: newDay }) })
      continue
    }
    const amount = shares.find((x) => x.debtId === d.id)?.amount ?? d.principal
    await store.update('debts', d.id, { principal: amount, ...(newDay && { started_on: newDay }) })
    const now = store.current()
    const opening = iouOpeningTest(now.debts, now.transactions)
    for (const t of now.transactions.filter((t) => t.debt_id === d.id && opening(t))) {
      await store.update('transactions', t.id, { amount, ...(newDay && { occurred_on: newDay }), ...(newAcct && { account_id: newAcct }) })
    }
  }
}

/** Throws if a split's IOUs can't be removed: any repayment, or any IOU settled or let go. */
export function checkSplitRemovable(store: Store, debtIds: string[]): void {
  const ious = store.current().debts.filter((d) => debtIds.includes(d.id))
  refuseIfRepaid(store, ious, 'Delete that payment first.')
  refuseIfClosed(store, ious)
}

/** Deletes a split entry with its IOUs and their money rows. Refused once any IOU has a repayment. */
export async function deleteSplit(store: Store, entry: Tx): Promise<void> {
  const ious = iousOf(entry.id, store.current().debts)
  checkSplitRemovable(store, ious.map((d) => d.id))
  for (const d of ious) {
    for (const t of store.current().transactions.filter((t) => t.debt_id === d.id)) await store.remove('transactions', t.id)
    await store.remove('debts', d.id)
  }
  await store.remove('transactions', entry.id)
}

/** Turns an IOU into an ordinary loan with a due date. */
export async function makeLoan(store: Store, debt: Debt, dueOn: string | null): Promise<void> {
  await store.update('debts', debt.id, { kind: 'loan', due_on: dueOn })
}

/** Lets an IOU go. Money owed to me becomes a history-only expense (or giving) of what's left; money I owe is just closed. */
export async function letGo(store: Store, original: Debt, as: 'expense' | 'giving'): Promise<{ entryId: string | null }> {
  const data = store.current()
  const debt = data.debts.find((d) => d.id === original.id)
  if (!debt || debt.closed_at) throw new Error('This one is already settled or let go.')
  const left = debtLeft(debt, data.transactions)
  let entryId: string | null = null
  if (debt.direction === 'owed_to_me' && left > 0.005) {
    const origin = debt.entry_id ? data.transactions.find((t) => t.id === debt.entry_id) : undefined
    const acct = origin?.account_id ?? data.transactions.find((t) => t.debt_id === debt.id)?.account_id ?? data.accounts[0]?.id
    const tx = await store.insert('transactions', {
      kind: as,
      amount: left,
      occurred_on: today(),
      account_id: acct,
      category_id: as === 'giving' ? null : (origin?.category_id ?? null),
      person_id: debt.person_id,
      affects_balance: false,
      note: `${debt.title} · ${nameOf(store, debt.person_id)}'s share`,
    } as Partial<Tx>)
    entryId = tx.id
  }
  const note = [debt.note, 'Let go'].filter(Boolean).join(' · ')
  try {
    await store.update('debts', debt.id, { closed_at: new Date().toISOString(), note })
  } catch (err) {
    if (entryId) await store.remove('transactions', entryId).catch(() => {})
    throw err
  }
  return { entryId }
}

/** Entries without the money rows that opened an IOU (the split entry stands for them). */
export const hideIouOpenings = (txs: Tx[], debts: Debt[]): Tx[] => {
  if (!debts.some(isSplit)) return txs
  const opening = iouOpeningTest(debts, txs)
  return txs.filter((t) => !opening(t))
}

/** The sub line of a split entry in a list, or null when it isn't one. */
export function splitSub(t: Tx, debts: Debt[], nameOf: (personId: string) => string): string | null {
  const ious = iousOf(t.id, debts)
  const owed = ious.filter((d) => d.direction === 'owed_to_me')
  if (owed.length) return `Split · yours ${peso(t.amount)}`
  const mine = ious.find((d) => d.direction === 'i_owe')
  return mine ? `${nameOf(mine.person_id)} paid · you owe ${peso(mine.principal)}` : null
}

/** True when a closed IOU (a split debt) was closed by letting it go (letGo stamps the note). */
export const wasLetGo = (d: Debt): boolean => isSplit(d) && !!d.closed_at && /let go/i.test(d.note ?? '')

/** An IOU's state in words: open, settled, let go, or how much is back (paid, when I owe it). */
export function iouState(d: Debt, txs: Tx[]): string {
  if (d.closed_at) return wasLetGo(d) ? 'let go' : 'settled'
  const paid = repaid(d, txs)
  if (paid <= 0.004) return 'open'
  return `${peso(paid)} of ${peso(d.principal)} ${d.direction === 'owed_to_me' ? 'back' : 'paid'}`
}
