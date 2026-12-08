// The history lists the read-only views show: what was paid toward a bill, moved in or out of a goal, counted in a
// budget, or moved through an account. All newest first.
import type { Debt, GoalEntry, Tx } from './types'
import { hideIouOpenings } from './split'
import { categoryShares, withinDay } from './money'
import { monthOf } from './dates'
import { isOut } from './parties'

/** Newest first, the way Activity orders a day: by date, then by the day's own order. On a tie, the latest added comes first. */
function newestFirst(txs: Tx[]): Tx[] {
  return [...txs].reverse().sort((a, b) => b.occurred_on.localeCompare(a.occurred_on) || withinDay(a, b))
}

/** Entries paid toward a bill (linked by recurring_id), newest first. */
export function billPayments(billId: string, txs: Tx[]): Tx[] {
  return newestFirst(txs.filter((t) => t.recurring_id === billId))
}

/** A goal's money put in (+) and taken out (−), newest first. */
export function goalMoves(goalId: string, entries: GoalEntry[]): GoalEntry[] {
  return [...entries]
    .reverse()
    .filter((e) => e.goal_id === goalId)
    .sort((a, b) => b.occurred_on.localeCompare(a.occurred_on))
}

/** Spending this month that counts toward a category: the entry's own category, or any of its items'. Newest first. */
export function budgetEntries(categoryId: string, month: string, txs: Tx[]): Tx[] {
  // the same entries monthTotals counts into a category (it skips balance fixes and income here)
  return newestFirst(txs.filter((t) => isOut(t) && monthOf(t.occurred_on) === month && categoryShares(t).some(([c]) => c === categoryId)))
}

/** Entries that moved money in or out of an account (account_id or to_account_id), newest first, at most `limit`. */
export function accountEntries(accountId: string, txs: Tx[], limit = 30, debts: Debt[] = []): Tx[] {
  return newestFirst(hideIouOpenings(txs, debts).filter((t) => t.account_id === accountId || t.to_account_id === accountId)).slice(0, limit)
}
