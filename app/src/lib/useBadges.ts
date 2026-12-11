// Keeping and announcing badges: what the entries earn (plus a pat on this device) is compared with what's saved,
// new ones are saved in settings, and KATY says so in a toast with "See it". The deciding is planBadges (pure).
import { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { badgesNotReady, useStore } from './store'
import { earned, planBadges, withPat, type BadgeKey, type Found } from './badges'
import { today } from './dates'
import { forgetPat, usePatDay } from './pat'
import { introLeft } from './intro'
import { useToast } from '../components/Toast'

/** What the entries earn today, with pat_pat when KATY was patted on this device. */
export function useFound(): Map<BadgeKey, Found> {
  const { data } = useStore()
  const now = today()
  const pat = usePatDay(data.settings.user_id)
  return useMemo(
    () =>
      withPat(
        earned(
          {
            txs: data.transactions,
            categories: data.categories,
            goals: data.goals,
            goalEntries: data.goal_entries,
            debts: data.debts,
            balanceChecks: data.balance_checks,
            budgets: data.budgets,
            challenges: data.challenges,
            settings: data.settings,
          },
          now,
        ),
        pat,
      ),
    [data.transactions, data.categories, data.goals, data.goal_entries, data.debts, data.balance_checks, data.budgets, data.challenges, data.settings, now, pat],
  )
}

// Badges being saved (or saved and announced) in this visit, per person: the pages that mount useBadges, and React's
// doubled effects in development, all see these as kept already, so one badge is never saved or announced twice.
const claimed = new Map<string, Record<string, string>>()

/**
 * Saves newly earned badges and has KATY announce them, once each, whenever the data changes after loading.
 * Mounted where challenges settle (Today, Challenges, the camp), so a win's badge follows the win.
 */
export function useBadges() {
  const store = useStore()
  const toast = useToast()
  const nav = useNavigate()
  const found = useFound()
  const { loading } = store
  useEffect(() => {
    if (loading) return
    const settings = store.current().settings
    const saved = settings.badges
    const mine = claimed.get(settings.user_id) ?? {}
    const plan = planBadges(saved === undefined ? undefined : { ...saved, ...mine }, found, today())
    if (!plan.save || !plan.toast) {
      // already kept in settings (as loaded from the database, or as add_badges sent back): this device can let go
      // of its own note of the pat
      if (saved?.pat_pat) forgetPat(settings.user_id)
      return
    }
    const fresh = Object.fromEntries(Object.entries(plan.save).filter(([k]) => !(k in (saved ?? {})) && !(k in mine)))
    claimed.set(settings.user_id, { ...mine, ...fresh })
    const { text } = plan.toast
    void (async () => {
      try {
        // added to the saved map in the database itself (one write at a time), so a badge saved meanwhile by
        // another page or a pat is never overwritten; the device's pat goes once the database holds it
        const kept = await store.addBadges(fresh)
        if (kept.pat_pat) forgetPat(settings.user_id)
      } catch (e) {
        // an older database (no badges column, or no add_badges yet) is left alone: no toast, the pat stays on this
        // device; anything else is tried again on the next change
        if (!badgesNotReady(e as Error)) {
          const left = { ...(claimed.get(settings.user_id) ?? {}) }
          for (const k of Object.keys(fresh)) delete left[k]
          claimed.set(settings.user_id, left)
        }
        return
      }
      // on opening, after the logo's entrance, which would hide it
      const say = () => toast(text, 'cheer', { label: 'See it', onClick: () => nav('/challenges#badges') })
      const wait = introLeft()
      if (wait) window.setTimeout(say, wait)
      else say()
    })()
  }, [found, loading, store, toast, nav])
}
