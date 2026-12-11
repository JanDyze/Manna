// What KATY can tell about someone's money: one snapshot (balances, the month, budgets, goals, loans, bills, the
// tithe) that goes to Claude as context, and the phone reader's own answers to questions about it.
import type { Data } from './store'
import { fmtDate, monthOf, today } from './dates'
import { CAMP_ITEMS, PALMS, campCount, progress, thisWeek } from './challenges'
import { balances, debtLeft, goalSaved, moneyPicture, monthPlan, monthTotals, peso, tithe, upcoming } from './money'
import { BADGES, earned, shelf, withPat } from './badges'

const round2 = (n: number) => Math.round(n * 100) / 100
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** A name said in the text, as a whole word (case ignored). */
export const says = (text: string, name: string) => !!name.trim() && new RegExp(`(^|[^\\p{L}\\p{N}])${esc(name.trim())}($|[^\\p{L}\\p{N}])`, 'iu').test(text)

/** Everything KATY may need to answer or record, kept small. */
export function snapshot(data: Data, on = today()) {
  const month = monthOf(on)
  const bal = balances(data.accounts, data.transactions)
  const live = data.accounts.filter((a) => !a.archived).sort((a, b) => a.sort - b.sort)
  const totals = monthTotals(data.transactions, month)
  const plan = monthPlan(data.budgets, totals, on)
  const cat = new Map(data.categories.map((c) => [c.id, c.name]))
  const person = new Map(data.people.map((p) => [p.id, p.name]))
  const ti = tithe(data.transactions, data.categories, month, data.settings)
  return {
    accounts: live.map((a) => ({ id: a.id, name: a.name, kind: a.kind, balance: bal.get(a.id) ?? 0 })),
    money: moneyPicture(live, bal),
    month: { month, income: totals.income, spent: totals.spent, given: totals.given, budget: plan.total, left: plan.left, perDay: round2(plan.perDay) },
    budgets: data.budgets.map((b) => ({ category_id: b.category_id, category: cat.get(b.category_id) ?? '', amount: b.amount, spent: round2(totals.byCategory.get(b.category_id) ?? 0) })),
    spentBy: [...totals.byCategory].map(([id, amount]) => ({ category_id: id, category: cat.get(id) ?? '', amount: round2(amount) })),
    goals: data.goals.filter((g) => !g.closed_at).map((g) => ({ id: g.id, name: g.name, target: g.target, saved: goalSaved(g, data.goal_entries), target_on: g.target_on })),
    loans: data.debts
      .filter((d) => !d.closed_at)
      .map((d) => {
        // an IOU says which expense it came from, so she can tell them apart and let one go
        const from = d.kind === 'split' && d.entry_id ? data.transactions.find((t) => t.id === d.entry_id) : undefined
        const entry = d.kind === 'split' ? { label: from?.note?.trim() || (from?.category_id ? cat.get(from.category_id) : undefined) || d.title, date: from?.occurred_on ?? d.started_on } : undefined
        return { id: d.id, person: person.get(d.person_id) ?? '', direction: d.direction, kind: d.kind ?? 'loan', title: d.title, left: debtLeft(d, data.transactions), due_on: d.due_on, ...(entry && { entry }) }
      }),
    bills: upcoming(data.recurring, 14, on).map((r) => ({ id: r.id, title: r.title, amount: r.amount, kind: r.kind, next_due: r.next_due })),
    tithe: { due: ti.due, given: ti.given, left: Math.max(0, round2(ti.due - ti.given)), fixed: ti.fixed },
  }
}

/** This week's challenge as KATY sees it: its title, the progress line and where it stands (null when none was taken). */
export function challengeContext(data: Data, on = today()): { title: string; line: string; state: 'on' | 'won' | 'lost' | 'gone' } | null {
  const c = thisWeek(data.challenges, on)
  if (!c) return null
  const p = progress(c, data, on)
  return { title: c.title, line: p.line, state: p.state }
}

/** How much of the camp the wins have built: items (of 12) and palms (of 70). */
export function campContext(data: Data): { items: number; palms: number } {
  const n = campCount(data.challenges)
  return { items: Math.min(n, CAMP_ITEMS.length), palms: Math.min(Math.max(0, n - CAMP_ITEMS.length), PALMS) }
}

/**
 * The badges on the shelf: how many of the 24 are earned, and the newest one (its name and day), so she can mention
 * them. `pat` is the day KATY was patted on this device, if it was.
 */
export function badgeContext(data: Data, on = today(), pat: string | null = null): { earned: number; of: number; newest: { name: string; on: string } | null } {
  const found = earned(
    { txs: data.transactions, categories: data.categories, goals: data.goals, goalEntries: data.goal_entries, debts: data.debts, balanceChecks: data.balance_checks, budgets: data.budgets, challenges: data.challenges, settings: data.settings },
    on,
  )
  const got = shelf(data.settings.badges, withPat(found, pat)).filter((b) => b.state === 'earned')
  // the latest day; on the same day, the one further along the shelf
  const newest = got.reduce<(typeof got)[number] | null>((a, b) => (!a || b.on! >= a.on! ? b : a), null)
  return { earned: got.length, of: BADGES.length, newest: newest ? { name: newest.def.name, on: newest.on! } : null }
}

export type Snapshot = ReturnType<typeof snapshot>

// a question rather than something to record
const QUESTION = /\?\s*$|^\s*(how|what|what's|whats|which|who|when|where|show|list|tell me|do i|did i|am i|is my|are my|magkano|ilan|ano|anong|sino|kailan|may|meron|pakita)\b/i
const ASK_BALANCE = /\b(balances?|how much (money )?(do i have|is (in|left in|there in))|how much.*\b(in|on) my\b|pera ko|laman|free to use|my money|natitirang pera)\b/i
const ASK_SPENT = /\b(spent|spend|spending|gastos|nagastos|ginastos|budgets?|left (for|to spend)|natitira|per day|a day)\b/i
const ASK_GOALS = /\b(goals?|ipon|saving for|saved (up )?for|savings)\b/i
const ASK_LOANS = /\b(owes?|owed|utang|loans?|lent|borrowed|pautang|paid back)\b/i
const ASK_BILLS = /\b(bills?|due|bayarin|subscriptions?|upcoming)\b/i
const ASK_TITHE = /\b(tithes?|ikapu)\b/i

/** The phone reader's answer to a question about their money, or null when it isn't one it knows. */
export function answer(message: string, data: Data, on = today()): string | null {
  if (!QUESTION.test(message)) return null
  const s = snapshot(data, on)
  const named = s.accounts.find((a) => says(message, a.name))

  if (ASK_TITHE.test(message)) {
    const t = s.tithe
    if (t.due <= 0) return s.tithe.fixed != null ? 'Your tithe is set to nothing this month.' : 'Nothing has come in yet this month, so there’s no tithe to set apart yet.'
    return t.left > 0 ? `This month’s tithe is ${peso(t.due)}. ${peso(t.given)} given so far, ${peso(t.left)} still to give.` : `This month’s tithe of ${peso(t.due)} is given in full. Thank God!`
  }
  if (ASK_LOANS.test(message)) {
    const who = s.loans.filter((l) => says(message, l.person))
    const list = who.length ? who : s.loans
    if (!list.length) return who.length || !s.loans.length ? 'No open loans either way.' : 'No open loans with them.'
    const toMe = list.filter((l) => l.direction === 'owed_to_me' && l.left > 0)
    const mine = list.filter((l) => l.direction === 'i_owe' && l.left > 0)
    const line = (l: (typeof list)[number]) => `${l.person} ${peso(l.left)}${l.due_on ? ` (due ${fmtDate(l.due_on)})` : ''}`
    return [toMe.length && `Owed to you: ${toMe.map(line).join(', ')}.`, mine.length && `You owe: ${mine.map(line).join(', ')}.`].filter(Boolean).join('\n') || 'Those loans are all paid.'
  }
  if (ASK_GOALS.test(message)) {
    if (!s.goals.length) return 'No savings goals yet. Say something like “new goal laptop 40k by June”.'
    return `Your goals:\n${s.goals.map((g) => `• ${g.name}: ${peso(g.saved)} of ${peso(g.target)} (${Math.min(100, Math.round((g.saved / g.target) * 100))}%)`).join('\n')}`
  }
  if (ASK_BILLS.test(message)) {
    const out = s.bills.filter((b) => b.kind !== 'income')
    if (!out.length) return 'No bills due in the next two weeks.'
    return `Coming up:\n${out.map((b) => `• ${b.title} ${peso(b.amount)}, ${b.next_due < on ? 'late' : b.next_due === on ? 'due today' : `due ${fmtDate(b.next_due)}`}`).join('\n')}`
  }
  if (named && (ASK_BALANCE.test(message) || /\b(how much|magkano)\b/i.test(message)) && !ASK_SPENT.test(message)) {
    return named.kind === 'card' && named.balance < 0 ? `You owe ${peso(-named.balance)} on ${named.name}.` : `${named.name} has ${peso(named.balance)}.`
  }
  if (ASK_SPENT.test(message)) {
    const c = data.categories.find((x) => x.kind === 'expense' && says(message, x.name))
    if (c) {
      const spent = s.spentBy.find((x) => x.category_id === c.id)?.amount ?? 0
      const b = s.budgets.find((x) => x.category_id === c.id)
      if (!b) return `${c.name}: ${peso(spent)} spent this month, with no limit set.`
      const left = round2(b.amount - spent)
      return left >= 0 ? `${c.name}: ${peso(spent)} of ${peso(b.amount)} spent this month, ${peso(left)} left.` : `${c.name}: ${peso(spent)} spent, ${peso(-left)} over its ${peso(b.amount)}.`
    }
    const m = s.month
    if (m.budget <= 0) return `${peso(m.spent)} spent this month. There’s no monthly plan yet; say “budget food 6000” to set one.`
    return m.left >= 0
      ? `${peso(m.spent)} spent this month, ${peso(m.left)} left of ${peso(m.budget)}: about ${peso(m.perDay)} a day.`
      : `${peso(m.spent)} spent this month, ${peso(-m.left)} over the ${peso(m.budget)} plan.`
  }
  if (ASK_BALANCE.test(message) || /\bhow much\b/i.test(message)) {
    const lines = s.accounts.map((a) => `• ${a.name}: ${a.kind === 'card' && a.balance < 0 ? `${peso(-a.balance)} owed` : peso(a.balance)}`)
    return `${s.money.owed > 0 ? `Free to use: ${peso(s.money.free)}.` : `In all: ${peso(s.money.have)}.`}\n${lines.join('\n')}`
  }
  return null
}
