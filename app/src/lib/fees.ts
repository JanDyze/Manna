// A fee charged with an entry (a Wise or InstaPay transfer fee, a service or card fee): saved as its own spending, from
// the same account on the same day, so balances, budgets and the month's spending all include it.
import type { Category, Tx, TxKind } from './types'

/** Where a fee goes: a spending category about fees or charges, else Bills, else Other. */
export function feeCategory(categories: Category[]): Category | undefined {
  const live = categories.filter((c) => c.kind === 'expense' && !c.archived)
  return live.find((c) => /\b(fees?|charges?)\b/i.test(c.name)) ?? live.find((c) => c.name === 'Bills') ?? live.find((c) => c.name === 'Other')
}

/** "Wise transfer fee", "Transfer fee", "Lunch fee": what the fee was for, then "fee". */
export function feeNote(kind: TxKind, note: string | null | undefined, categoryName?: string): string {
  const what = note?.trim() || (kind === 'transfer' ? 'Transfer' : categoryName || 'Payment')
  return /\bfee$/i.test(what) ? what : `${what} fee`
}

/** The fee's own entry, from the main entry's account and day (a history-only entry's fee is history only too). */
export function feeRow(main: Pick<Tx, 'kind' | 'account_id' | 'occurred_on' | 'note' | 'affects_balance'>, amount: number, categories: Category[], categoryName?: string): Partial<Tx> {
  return {
    kind: 'expense',
    amount: Math.round(amount * 100) / 100,
    occurred_on: main.occurred_on,
    account_id: main.account_id,
    to_account_id: null,
    category_id: feeCategory(categories)?.id ?? null,
    debt_id: null,
    recurring_id: null,
    note: feeNote(main.kind, main.note, categoryName),
    ...(main.affects_balance === false && { affects_balance: false }),
  }
}
