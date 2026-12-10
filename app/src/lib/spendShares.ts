// The month's spending by category, for Today's donut: the biggest few by name, the rest together as "Others".
// Counted as monthTotals counts spending (expenses in the month, balance fixes left out, a split counting only my
// share, which is what its entry holds), so the slices add up to the month's spent.
import { categoryShares, isFix } from './money'
import { monthOf } from './dates'
import type { Category, Tx } from './types'

export type SpendSlice = { id: string; name: string; amount: number }

const round2 = (n: number) => Math.round(n * 100) / 100

/**
 * The top `top` expense categories of the month by amount, then "Others" for everything else (smaller categories,
 * entries with no category, categories since deleted). When only one category is left over it keeps its own name.
 */
export function spendShares(txs: Tx[], categories: Category[], month: string, top = 3): { total: number; slices: SpendSlice[] } {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  const by = new Map<string, number>()
  let total = 0
  let loose = 0
  for (const t of txs) {
    if (t.kind !== 'expense' || isFix(t) || monthOf(t.occurred_on) !== month) continue
    total += t.amount
    let counted = 0
    for (const [cat, amt] of categoryShares(t)) {
      counted += amt
      if (names.has(cat)) by.set(cat, (by.get(cat) ?? 0) + amt)
      else loose += amt
    }
    // what no category covers
    loose += Math.max(0, t.amount - counted)
  }
  const ranked = [...by]
    .map(([id, amount]) => ({ id, name: names.get(id)!, amount: round2(amount) }))
    .filter((s) => s.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
  total = round2(total)
  // one left over and nothing loose: show it by name rather than as "Others"
  const keep = ranked.length === top + 1 && round2(loose) <= 0 ? top + 1 : top
  const slices = ranked.slice(0, keep)
  const rest = round2(total - slices.reduce((s, x) => s + x.amount, 0))
  if (rest > 0.005) slices.push({ id: 'others', name: 'Others', amount: rest })
  return { total, slices }
}

/** Round amounts for a chart's side: 0 up to a round top in at most `most` even steps (1, 2, 2.5 or 5 × 10ⁿ). */
export function amountTicks(max: number, most = 3): number[] {
  if (!(max > 0)) return [0]
  const mag = Math.pow(10, Math.floor(Math.log10(max / most)))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => Math.ceil(max / s - 1e-9) <= most) ?? 10 * mag
  const n = Math.ceil(max / step - 1e-9)
  return Array.from({ length: n + 1 }, (_, i) => round2(i * step))
}

/** A tick's short label: 0, 500, 10K, 2.5K, 1.2M. */
export function tickLabel(v: number): string {
  if (v >= 1_000_000) return `${+(v / 1_000_000).toFixed(1)}M`
  if (v >= 1000) return `${+(v / 1000).toFixed(1)}K`
  return String(Math.round(v))
}

/** The days marked under the month's chart: each week's start, then the last day. */
export const dayTicks = (days: number): number[] => [1, 8, 15, 22].filter((d) => d <= days - 4).concat(days)
