// Which version this is, what changed in each one, and noticing when a newer copy has been deployed.
import { useEffect, useState } from 'react'

export const APP_VERSION = __APP_VERSION__
export const APP_BUILD = __APP_BUILD__

export type Release = {
  version: string
  date: string
  /** a line in KATY's voice to open the release */
  title: string
  notes: { icon: string; text: string }[]
}

/**
 * Newest first. When you bump "version" in package.json, add its release here; the first entry should
 * match the package version, and anyone who last saw an older one is shown what's new once.
 */
export const RELEASES: Release[] = [
  {
    version: '0.11.0',
    date: '2026-12-11',
    title: 'Badges to collect, and the camp drawn again, bigger',
    notes: [
      { icon: 'moon', text: 'The camp is redrawn as one full screen: the sun by day and the moon at night, the tents, the things your wins brought, me at the front, and the golden pot filling with your savings goals. At night the cooking fire lights it all up.' },
      { icon: 'today', text: 'Today has a new look: the camp at sunrise in the banner, what I say in a speech bubble, laurels for your wins, your month’s spending by category, and a win card with the prize it brought.' },
      { icon: 'trophy', text: 'Badges! 24 of them on the Challenges page, for giving, goals, debts paid, logging, budgets and wins. Anything you’d already earned is on the shelf now, and I’ll tell you when a new one comes. Tap one to see what earned it.' },
      { icon: 'sparkles', text: 'Six of them are secrets. They show as ??? with a riddle from me until you find them. Happy hunting.' },
    ],
  },
  {
    version: '0.10.0',
    date: '2026-12-10',
    title: 'A little challenge each week, and a camp that grows with every win',
    notes: [
      { icon: 'target', text: 'Each Monday I pick three challenges from your own spending: trim a category, skip a place, no-spend days, a push on a goal, settling up, logging every day, or tithing early. Take one, Monday to Thursday. Progress follows your entries, and I’ll mention it on Today.' },
      { icon: 'trophy', text: 'A win adds to the camp: a clay lamp, a water jar, a goat, an omer basket, a cooking fire, a banner, sheep, Miriam’s tambourine, a donkey, a rug, a spring, lambs. After that come palms, toward Elim’s seventy. Most weeks are decided on Sunday, so the result waits for you on Today the next time you open it.' },
      { icon: 'sun', text: 'See the camp full screen with the little fire button on Today, or from the Challenges page. Swipe across it, and tap an item to see which challenge earned it.' },
      { icon: 'coins', text: 'The Challenges page keeps a running total of what your wins kept. Tap “Put it in a goal” to set that money aside for real.' },
      { icon: 'star', text: 'Dress me! Navy, Olive and Clay capes are free. Sampaguita, a salakot, glasses, a headband, a star pin, an olive crown and more capes unlock with wins. Find it in Settings → KATY’s look, on the Challenges page or in the camp.' },
      { icon: 'heart', text: 'No streaks to break. If a week goes by without a win, it just ends, and there’s a fresh start on Monday.' },
    ],
  },
  {
    version: '0.9.0',
    date: '2026-12-08',
    title: 'Paid for the group? I’ll keep track of who owes what',
    notes: [
      { icon: 'owed', text: 'Paying for everyone? Turn on Split when you add it. Your share counts as spending, and each friend’s share waits under Owed → To settle until they pay you back. Shares start equal; tap one to change it.' },
      { icon: 'hands', text: 'Someone paid for you? Pick them under Paid by. It counts as spending that day, and nothing leaves your accounts until you pay them back.' },
      { icon: 'spark', text: 'If one stays open for a week, I’ll mention it on Today. Tap it under Owed → To settle to settle it, make it a loan with a pay-back date, or let it go.' },
      { icon: 'chat', text: 'Or just tell me: “dinner 1500 with Mike and MJ, hati”, “Mike paid my lunch 300”, “Mike paid me back”, “let Mike’s 250 go”.' },
      { icon: 'eye', text: 'Tapping a bill, goal, budget, account, person or picture now shows it first, with its history: past payments, money put in, this month’s entries. Edit is one tap away.' },
      { icon: 'people', text: 'An entry can be with more than one person: “Someone else too” on the form. Insights shares the amount between them.' },
      { icon: 'receipt', text: 'Breakdown items can go without a price, with a count instead: Utensils, Coke ×2.' },
      { icon: 'repeat', text: 'A new Loan payments category for installments, and you can tell me “skip Netflix this month”.' },
    ],
  },
  {
    version: '0.8.0',
    date: '2026-12-03',
    title: 'I can do more, and Today asks less of you',
    notes: [
      { icon: 'chat', text: 'Tell me to start or add to a goal, add a bill, record a loan paid back, set a monthly limit or mark a bill paid. Ask me “who owes me?” or “how much is left for food?” too.' },
      { icon: 'cart', text: 'Say “caramel macchiato 180 at Sinag Cafe” and I keep the store, the item and who it was for, so Insights fills in. Send a photo of your drink and it becomes the entry’s picture.' },
      { icon: 'clock', text: 'Our chats are kept. Tap the clock in my header (or Settings → Past chats with KATY) to read one again or carry on.' },
      { icon: 'list', text: 'Activity shows each entry with its store’s logo or photo, the person, or the bank, and can show one account at a time, in Entries and Insights.' },
      { icon: 'jar', text: 'Putting money into a goal can move it into your savings account too, so it stops looking like money to spend.' },
      { icon: 'paid', text: 'Closing the month works at zero or below, and its differences are balance fixes: they correct your accounts without counting as spending or income.' },
      { icon: 'wheat', text: 'Your tithe can be a set amount each month: Settings → Tithe → Set amount.' },
      { icon: 'pen', text: 'Entries have Details for the longer story, and a new entry can carry a fee, like a Wise transfer fee. Today is simpler: one budget card, a calmer sky behind me, and the tithe only while some is left to give.' },
    ],
  },
  {
    version: '0.7.0',
    date: '2026-12-01',
    title: 'Pictures for places, people and items',
    notes: [
      { icon: 'snap', text: 'Tap the picture beside Where? or Who?, on a breakdown item, or on an entry’s Details step, and choose an icon, a logo, one of your photos, or take a new one.' },
      { icon: 'cart', text: 'Starter logos for stores, food chains, malls, rides and billers. Places named Jollibee, Puregold or Grab wear their tile without you lifting a finger.' },
      { icon: 'sparkles', text: 'My gallery (in Settings) keeps your own photos to reuse: a sari-sari store, Mama, your favorite carinderia. Give them labels, add several at once, or delete one.' },
      { icon: 'ricesack', text: 'About 50 new icons for groceries, personal care, home, health and getting around, from a rice sack and LPG tank to a beep card and padala.' },
      { icon: 'list', text: 'Activity, the entry sheet and Insights show the pictures, including “What you buy most”.' },
    ],
  },
  {
    version: '0.6.0',
    date: '2026-12-01',
    title: 'Just tell KATY',
    notes: [
      { icon: 'chat', text: 'The + button now opens KATY. Type what happened (“lunch 180, jeep 26”) or send photos of receipts, and she saves it right away. Undo and Change sit on every entry she saves.' },
      { icon: 'camera', text: 'Send up to 4 photos at once. Each receipt becomes its own entry, with the store and every item on it. A photo of a store or a person becomes their picture.' },
      { icon: 'spark', text: 'If something’s missing, KATY asks one short question with buttons to tap. She uses your usual account when you don’t say which one.' },
      { icon: 'cart', text: 'Entries can say where you spent and who it was for, and break a total into items. Activity → Insights shows where you spend the most and who you send to.' },
      { icon: 'list', text: 'Prefer the old way? “Fill it in myself” is at the top of KATY’s sheet.' },
    ],
  },
  {
    version: '0.5.0',
    date: '2026-11-19',
    title: 'KATY can reach you now',
    notes: [
      { icon: 'bell', text: 'Turn on reminders in Settings → Reminders. Each evening KATY sums up the day in a line: what you spent, what’s left for the month, and tomorrow’s bills.' },
      { icon: 'clock', text: 'On the weekday you pick she sums up the week instead, and on a month’s last day the month, with the tithe and a nudge to close it.' },
      { icon: 'megaphone', text: 'Alerts when something needs you: a bill due tomorrow, today or late, a budget at 80% or over, a loan due, a note on its day, a card near its limit. Only between 8 AM and 10 PM, and each one once.' },
      { icon: 'envelope', text: 'You can also get the week’s and month’s summary, and the alerts, by email.' },
    ],
  },
  {
    version: '0.4.0',
    date: '2026-11-19',
    title: 'Every entry wears its own icon',
    notes: [
      { icon: 'chicken', text: 'Entries pick an icon from what they say: Jollibee and McDo get fried chicken, gasoline a fuel pump, a Shopee order whatever you bought. The rest keep their category’s icon.' },
      { icon: 'hotcoffee', text: 'New icons: fried chicken, a hot coffee mug, iced coffee, and a scooter in the Burgman’s shape.' },
      { icon: 'list', text: 'Arranging a day’s entries shows just their names and the handle, without the amounts crowding in.' },
    ],
  },
  {
    version: '0.3.0',
    date: '2026-11-19',
    title: 'Feels like an app now',
    notes: [
      { icon: 'thumbs', text: 'Holding a button or a card no longer brings up the browser’s menu or selects text, and everything gives a little under your finger.' },
      { icon: 'list', text: 'Plan, Owed, Settings and the other pages keep their title at the top while you scroll.' },
      { icon: 'growth', text: 'Plan and Owed open with a navy summary, and each budget marks where an even pace would be today.' },
      { icon: 'wheat', text: 'Today shows what’s left to spend this month in its own strip. Flick the camp up to fold it, pull it down to open it again.' },
      { icon: 'sparkles', text: '93 new animated icons for categories and goals: jeepney, rice, milk tea, church, paw and many more, in a picker grouped by kind.' },
      { icon: 'repeat', text: 'Swipe sideways to move between Plan’s tabs, the steps of a new entry, setup, and Activity’s months.' },
      { icon: 'chat', text: 'The keyboard no longer covers what you’re typing in, and drawers stay still behind your finger.' },
    ],
  },
  {
    version: '0.2.0',
    date: '2026-11-19',
    title: 'Activity got a fresh coat',
    notes: [
      { icon: 'list', text: 'Activity keeps the month at the top while your entries scroll, with a bar for each day’s spending.' },
      { icon: 'receipt', text: 'Tap an entry to see it as a little receipt. Press and hold to pick several and view, edit, copy or delete them together.' },
      { icon: 'repeat', text: 'Drag entries to put them in order within a day.' },
      { icon: 'card', text: 'Card payment bills remind you before each installment, and bills can end after their last payment.' },
      { icon: 'card', text: 'Cards and pay-later (Atome, SPayLater) show what you owe and what’s left to spend, and Today shows what’s truly free to use after card debt.' },
      { icon: 'check', text: '“Already in my balance” records past entries for the history without changing your balances.' },
      { icon: 'message', text: 'Claude can now do everything the app can, from entries to bills and goals.' },
    ],
  },
  {
    version: '0.1.0',
    date: '2026-11-19',
    title: 'Manna begins',
    notes: [{ icon: 'spark', text: 'A money journal for faithful stewards: entries, budgets, the tithe, bills, loans and goals.' }],
  },
]

/** -1, 0 or 1, comparing "0.10.2" with "0.9.0" the way people mean it. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => parseInt(n, 10) || 0)
  const pb = b.split('.').map((n) => parseInt(n, 10) || 0)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? 0) - (pb[i] ?? 0)
    if (d) return d > 0 ? 1 : -1
  }
  return 0
}

/** The releases after `seen`, up to and including this one. */
export function releasesSince(seen: string): Release[] {
  return RELEASES.filter((r) => compareVersions(r.version, seen) > 0 && compareVersions(r.version, APP_VERSION) <= 0)
}

const SEEN_KEY = 'manna.seenVersion'

/** The version whose news this device has already shown, or null on a first visit. */
export function getSeenVersion(): string | null {
  try {
    return localStorage.getItem(SEEN_KEY)
  } catch {
    return null
  }
}

export function markVersionSeen() {
  try {
    localStorage.setItem(SEEN_KEY, APP_VERSION)
  } catch {
    // storage blocked: the news may show again next time, which is harmless
  }
}

/**
 * The last version before Manna kept track of what each device had seen. Someone already using the app with no
 * record was on this one; someone new is marked up to date when they finish setup (OnboardingPage).
 */
const BEFORE_TRACKING = '0.1.0'

/** What's new that this device hasn't been shown yet. */
export function unseenReleases(): Release[] {
  const seen = getSeenVersion() ?? BEFORE_TRACKING
  return compareVersions(APP_VERSION, seen) > 0 ? releasesSince(seen) : []
}

const CHECK_EVERY_MS = 30 * 60 * 1000

/**
 * True once a newer copy of Manna has been deployed than the one running. Checks when the app comes back to
 * the front and every half hour while it's open. Only in a production build, where version.json exists.
 */
export function useUpdateReady(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (!import.meta.env.PROD || ready) return
    let stopped = false
    async function check() {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return
      try {
        const res = await fetch('/version.json', { cache: 'no-store' })
        if (!res.ok) return
        const { build } = (await res.json()) as { build?: string }
        if (!stopped && build && build !== APP_BUILD) setReady(true)
      } catch {
        // offline or between deploys: try again later
      }
    }
    check()
    const timer = window.setInterval(check, CHECK_EVERY_MS)
    document.addEventListener('visibilitychange', check)
    return () => {
      stopped = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', check)
    }
  }, [ready])
  return ready
}
