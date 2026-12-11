// Demo mode: open the app with ?mock (or ?mock=over, ?mock=new) to use made-up data that never
// touches the database. ?hour=21 pretends it's that hour, to see the scene at dawn, day, dusk or night.
import type { Account, BalanceCheck, Budget, Category, Debt, Challenge, GalleryImage, Goal, GoalEntry, KatyChat, Note, Person, Place, Recurring, Tx } from './types'
import type { Data } from './store'
import { addDays, addMonths, endOfMonth, monthOf, shiftMonth, today } from './dates'
import { earned } from './badges'

const params = new URLSearchParams(typeof location === 'undefined' ? '' : location.search)
const pick = params.get('mock')

// remember the choice for the session, so links inside the app keep demo mode on
function scenario(): 'normal' | 'over' | 'new' | null {
  try {
    if (pick === 'off') {
      sessionStorage.removeItem('manna.mock')
      return null
    }
    if (pick !== null) sessionStorage.setItem('manna.mock', pick || 'normal')
    const s = sessionStorage.getItem('manna.mock')
    return s === 'over' || s === 'new' ? s : s ? 'normal' : null
  } catch {
    return pick === null || pick === 'off' ? null : pick === 'over' || pick === 'new' ? pick : 'normal'
  }
}
const s = scenario()
export const mock = s ? { scenario: s } : null

const h = params.get('hour')
export const demoHour = h !== null && /^\d{1,2}(\.\d+)?$/.test(h) ? Math.min(23.99, Number(h)) : null

let n = 0
const id = (p: string) => `${p}-${++n}`

// the demo gallery: two pictures drawn here, so demo mode shows gallery pictures without any upload
const svg = (body: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${body}</svg>`)}`
const DEMO_PHOTOS: Record<string, string> = {
  // a sari-sari store front: sky, a striped awning, the counter window and a sign
  'demo/store-front.svg': svg(
    '<rect width="120" height="120" fill="#cfe7f3"/><rect x="14" y="40" width="92" height="70" fill="#f3e3c3"/>' +
      '<rect x="10" y="22" width="100" height="16" rx="3" fill="#2f6b4f"/><text x="60" y="34" font-family="sans-serif" font-size="10" font-weight="700" fill="#fff" text-anchor="middle">SARI-SARI</text>' +
      '<path d="M10 38h100l-6 12H16z" fill="#c94f3d"/><path d="M26 38h12l-2 12h-12zM50 38h12l-1 12H49zM74 38h12l2 12H76zM98 38h12l-6 12h-8z" fill="#fff"/>' +
      '<rect x="24" y="58" width="50" height="26" fill="#5a4636"/><rect x="28" y="62" width="10" height="9" fill="#f2b84b"/><rect x="41" y="62" width="10" height="9" fill="#e86f5a"/><rect x="54" y="62" width="10" height="9" fill="#7fbf6a"/>' +
      '<rect x="80" y="58" width="18" height="52" fill="#8b5e3c"/><circle cx="94" cy="85" r="1.6" fill="#f3e3c3"/><rect x="20" y="84" width="58" height="6" fill="#a87a4f"/>',
  ),
  // a smiling face with grey hair, for "Mama"
  'demo/mama.svg': svg(
    '<rect width="120" height="120" fill="#f6d9c8"/><circle cx="60" cy="54" r="30" fill="#9a9aa3"/><circle cx="60" cy="60" r="24" fill="#e7b58f"/>' +
      '<path d="M36 52c4-16 44-16 48 0-10-8-38-8-48 0z" fill="#b8b8c0"/><circle cx="51" cy="60" r="2.6" fill="#3a2a22"/><circle cx="69" cy="60" r="2.6" fill="#3a2a22"/>' +
      '<path d="M51 70c5 5 13 5 18 0" stroke="#3a2a22" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M24 120c4-22 18-30 36-30s32 8 36 30z" fill="#4f7cac"/>',
  ),
}

/** In demo mode, the image for one of the demo gallery's paths. */
export const demoPhoto = (path: string): string | null => DEMO_PHOTOS[path] ?? null

export function mockData(): Data {
  n = 0
  const t = today()
  const month = monthOf(t)
  const d = (offset: number) => addDays(t, offset)
  const dayOfMonth = Number(t.slice(8, 10))
  const inMonth = (day: number) => `${month}-${String(Math.min(day, dayOfMonth)).padStart(2, '0')}`

  const accounts: Account[] = [
    { id: id('acc'), name: 'Wallet', kind: 'cash', opening_balance: 1800, sort: 0, archived: false },
    { id: id('acc'), name: 'GCash', kind: 'ewallet', opening_balance: 4800, sort: 1, archived: false },
    { id: id('acc'), name: 'BDO', kind: 'bank', opening_balance: 9500, sort: 2, archived: false },
    { id: id('acc'), name: 'Atome', kind: 'card', opening_balance: -2000, sort: 3, archived: false, credit_limit: 8000 },
  ]
  const [wallet, gcash, bank, atome] = accounts
  // a brand-new user starts with the defaults and nothing in them yet
  // (like the real defaults: Wallet and GCash only; setup asks which bank)
  if (s === 'new') {
    accounts.splice(2)
    accounts.forEach((a) => (a.opening_balance = 0))
  }

  const cat = (kind: Category['kind'], name: string, icon: string, sort: number): Category => ({ id: id('cat'), kind, name, icon, sort, archived: false })
  const categories: Category[] = [
    cat('expense', 'Food', 'food', 0),
    cat('expense', 'Transport', 'transport', 1),
    cat('expense', 'Bills', 'bolt', 2),
    cat('expense', 'Rent', 'home', 3),
    cat('expense', 'Groceries', 'basket', 4),
    cat('expense', 'Health', 'heart', 5),
    cat('expense', 'Family', 'people', 6),
    cat('expense', 'Shopping', 'bag', 7),
    cat('expense', 'Fun', 'spark', 8),
    cat('expense', 'Subscriptions', 'repeat', 9),
    cat('expense', 'Other', 'dot', 10),
    cat('income', 'Salary', 'briefcase', 0),
    cat('income', 'Side work', 'tool', 1),
    cat('income', 'Gift', 'gift', 2),
    cat('income', 'Other', 'dot', 3),
    cat('giving', 'Tithe', 'wheat', 0),
    cat('giving', 'Offering', 'envelope', 1),
    cat('giving', 'Missions', 'globe', 2),
    cat('giving', 'Helping others', 'heart', 3),
  ]
  const c = (name: string, kind: Category['kind'] = 'expense') => categories.find((x) => x.name === name && x.kind === kind)!.id

  const empty: Data = {
    settings: { user_id: 'demo', currency: 'PHP', tithe_percent: 10, onboarded_at: s === 'new' ? null : '2026-10-01T00:00:00Z', badges: {} },
    accounts,
    categories,
    budgets: [],
    people: [],
    places: [],
    debts: [],
    goals: [],
    goal_entries: [],
    recurring: [],
    transactions: [],
    notes: [],
    balance_checks: [],
    gallery: [],
    katy_chats: [],
    challenges: [],
  }
  if (s === 'new') return empty

  const over = s === 'over'
  const budgets: Budget[] = [
    ['Food', 6000],
    ['Transport', 2500],
    ['Groceries', 4000],
    ['Bills', 3500],
    ['Fun', 1500],
    ['Shopping', 2000],
    ['Subscriptions', 1200],
  ].map(([name, amount]) => ({ id: id('bud'), category_id: c(name as string), amount: amount as number }))

  const tx = (kind: Tx['kind'], amount: number, on: string, account: Account, category: string | null, note: string, extra: Partial<Tx> = {}): Tx => ({
    id: id('tx'),
    kind,
    amount,
    occurred_on: on,
    account_id: account.id,
    to_account_id: null,
    category_id: category,
    debt_id: null,
    recurring_id: null,
    note: note || null,
    created_at: `${on}T0${n % 10}:00:00Z`,
    ...extra,
  })

  const gallery: GalleryImage[] = [
    { id: '7d1c3b9e-2f4a-4c61-9a0e-5b8f2d6c1a01', path: 'demo/store-front.svg', label: 'Aling Nena’s store', created_at: `${d(-6)}T09:00:00Z` },
    { id: '7d1c3b9e-2f4a-4c61-9a0e-5b8f2d6c1a02', path: 'demo/mama.svg', label: 'Mama', created_at: `${d(-3)}T09:00:00Z` },
  ]
  const people: Person[] = [
    { id: id('p'), name: 'Ate Joy', note: null },
    { id: id('p'), name: 'Marco', note: null },
    { id: id('p'), name: 'Kuya Paolo', note: null },
    { id: id('p'), name: 'Mama', note: null, picture: `gallery:${gallery[1].id}` },
    { id: id('p'), name: 'Kuya Ben', note: null },
  ]
  const who = (name: string) => people.find((p) => p.name === name)!.id
  // no stored pictures: the brand tiles (Jollibee, Puregold, Grab…) come from their names
  const places: Place[] = ['Jollibee', 'Puregold', 'SM Hypermarket', 'Siomai House', 'Grab', 'SM Cinema', 'Uniqlo', 'Meralco', 'Netflix', 'Work', 'Church'].map((name) => ({ id: id('pl'), name, note: null }))
  places.push({ id: id('pl'), name: 'Aling Nena’s store', note: null, picture: `gallery:${gallery[0].id}` })
  const at = (name: string) => places.find((p) => p.name === name)!.id
  const debts: Debt[] = [
    { id: id('debt'), person_id: people[0].id, direction: 'owed_to_me', title: 'Tuition help', principal: 3000, started_on: d(-20), due_on: addDays(t, 27), note: null, closed_at: null },
    { id: id('debt'), person_id: people[1].id, direction: 'owed_to_me', title: 'Concert ticket', principal: 2500, started_on: d(-26), due_on: d(9), note: null, closed_at: null },
    { id: id('debt'), person_id: people[2].id, direction: 'i_owe', title: 'Phone repair', principal: 4000, started_on: d(-40), due_on: d(12), note: null, closed_at: null },
  ]

  const goals: Goal[] = [
    { id: id('goal'), name: 'Emergency fund', target: 50000, target_on: addMonths(t, 8), icon: 'shield', closed_at: null },
    { id: id('goal'), name: 'Christmas gifts', target: 6000, target_on: `${t.slice(0, 4)}-12-20`, icon: 'gift', closed_at: null },
    { id: id('goal'), name: 'New laptop', target: 45000, target_on: null, icon: 'laptop', closed_at: null },
  ]
  const goal_entries: GoalEntry[] = [
    { id: id('ge'), goal_id: goals[0].id, amount: 15000, occurred_on: d(-60), note: null },
    { id: id('ge'), goal_id: goals[0].id, amount: 6000, occurred_on: d(-10), note: null },
    { id: id('ge'), goal_id: goals[1].id, amount: 3500, occurred_on: d(-5), note: null },
    { id: id('ge'), goal_id: goals[2].id, amount: 9000, occurred_on: d(-30), note: null },
  ]

  const recurring: Recurring[] = [
    { id: id('rec'), title: 'Rent', kind: 'expense', amount: 8500, account_id: bank.id, category_id: c('Rent'), frequency: 'monthly', every: 1, next_due: d(2), active: true, note: null },
    { id: id('rec'), title: 'Meralco', kind: 'expense', amount: 1850, account_id: gcash.id, category_id: c('Bills'), frequency: 'monthly', every: 1, next_due: d(6), active: true, note: null },
    { id: id('rec'), title: 'Netflix', kind: 'expense', amount: 549, account_id: bank.id, category_id: c('Subscriptions'), frequency: 'monthly', every: 1, next_due: d(10), active: true, note: null },
    { id: id('rec'), title: 'PLDT Fiber', kind: 'expense', amount: 1699, account_id: bank.id, category_id: c('Bills'), frequency: 'monthly', every: 1, next_due: d(15), active: true, note: null },
    { id: id('rec'), title: 'Atome', kind: 'transfer', amount: 1000, account_id: gcash.id, to_account_id: atome.id, category_id: null, frequency: 'monthly', every: 1, next_due: d(4), active: true, note: null, payments_left: 2 },
    { id: id('rec'), title: 'Salary', kind: 'income', amount: 19000, account_id: bank.id, category_id: c('Salary', 'income'), frequency: 'monthly', every: 1, next_due: d(13), active: true, note: '15th and 30th' },
  ]

  const transactions: Tx[] = [
    tx('income', 19000, inMonth(1), bank, c('Salary', 'income'), 'Salary', { place_id: at('Work') }),
    tx('income', 19000, inMonth(15), bank, c('Salary', 'income'), 'Salary', { place_id: at('Work') }),
    tx('income', 1500, inMonth(10), gcash, c('Side work', 'income'), 'Logo design', { person_id: who('Kuya Ben') }),
    tx('giving', 1900, inMonth(1), bank, c('Tithe', 'giving'), 'Tithe', { place_id: at('Church') }),
    tx('giving', 1900, inMonth(15), bank, c('Tithe', 'giving'), 'Tithe', { place_id: at('Church') }),
    tx('giving', 500, inMonth(9), wallet, c('Offering', 'giving'), 'Sunday offering', { place_id: at('Church') }),
    tx('giving', 600, inMonth(8), gcash, c('Helping others', 'giving'), 'For her son’s school project', { person_id: who('Ate Joy') }),
    tx('expense', 2000, inMonth(3), gcash, c('Family'), 'Allowance', { person_id: who('Mama') }),
    tx('expense', 1500, inMonth(13), gcash, c('Family'), 'Medicine', { person_id: who('Mama') }),
    tx('transfer', 3000, inMonth(2), bank, null, 'Load GCash', { to_account_id: gcash.id }),
    tx('expense', 8500, inMonth(2), bank, c('Rent'), 'Rent'),
    tx('expense', 1380, inMonth(4), bank, c('Groceries'), '', {
      place_id: at('SM Hypermarket'),
      items: [
        { name: 'Rice 5kg', amount: 320, category_id: null },
        { name: 'Chicken', amount: 280, category_id: null },
        { name: 'Vegetables', amount: 190, category_id: null },
        { name: 'Shampoo and soap', amount: 240, category_id: c('Shopping') },
        { name: 'Detergent', amount: 180, category_id: null },
      ],
    }),
    tx('expense', 1240, inMonth(11), gcash, c('Groceries'), '', {
      place_id: at('Puregold'),
      items: [
        { name: 'Eggs', amount: 230, category_id: null },
        { name: 'Milk', amount: 410, category_id: null },
        { name: 'Rice 5kg', amount: 360, category_id: null },
        { name: 'Snacks', amount: 240, category_id: c('Food') },
      ],
    }),
    tx('expense', 245, d(0), wallet, c('Food'), 'Lunch with the team', { place_id: at('Jollibee') }),
    tx('expense', 186, d(0), gcash, c('Transport'), 'Grab to the office', { place_id: at('Grab') }),
    tx('expense', 165, d(-1), wallet, c('Food'), 'Siomai rice', { place_id: at('Siomai House') }),
    tx('expense', 520, d(-2), gcash, c('Food'), 'Jollibee with family', { place_id: at('Jollibee'), person_id: who('Mama') }),
    tx('expense', 1850, inMonth(6), gcash, c('Bills'), 'Meralco', { recurring_id: recurring[1].id, place_id: at('Meralco') }),
    tx('expense', 549, inMonth(7), bank, c('Subscriptions'), 'Netflix', { place_id: at('Netflix') }),
    tx('expense', 899, inMonth(8), gcash, c('Fun'), 'Movie night', { place_id: at('SM Cinema'), picture: 'icon:movie' }),
    tx('expense', 96, d(0), wallet, c('Groceries'), '', {
      place_id: at('Aling Nena’s store'),
      items: [
        { name: 'Eggs', amount: 48, category_id: null },
        { name: 'Pandesal', amount: 30, category_id: c('Food') },
        { name: 'Load', amount: 18, category_id: c('Bills'), picture: 'icon:simcard' },
      ],
    }),
    tx('expense', over ? 3400 : 640, inMonth(10), gcash, c('Shopping'), over ? 'New shoes' : 'Shirt', { place_id: at('Uniqlo') }),
    tx('expense', 420, inMonth(12), wallet, c('Transport'), 'Jeep and tricycle, week'),
    tx('expense', 1100, inMonth(5), wallet, c('Food'), 'Groceries for lunch packs'),
    tx('debt_out', 3000, debts[0].started_on, bank, null, 'Tuition help', { debt_id: debts[0].id }),
    tx('debt_out', 2500, debts[1].started_on, bank, null, 'Concert ticket', { debt_id: debts[1].id }),
    tx('debt_in', 1000, d(-9), gcash, null, 'Concert ticket', { debt_id: debts[1].id }),
    tx('debt_in', 4000, debts[2].started_on, wallet, null, 'Phone repair', { debt_id: debts[2].id }),
    tx('debt_out', 2000, d(-12), gcash, null, 'Phone repair', { debt_id: debts[2].id }),
  ]
  if (over) {
    transactions.push(
      tx('expense', 2600, inMonth(13), bank, c('Fun'), 'Weekend trip'),
      tx('expense', 5200, inMonth(14), bank, c('Food'), 'Birthday dinner'),
      tx('expense', 3900, inMonth(9), bank, c('Shopping'), 'Phone case and earbuds'),
    )
  }
  const notes: Note[] = [
    { id: id('note'), body: 'Jonathan asked if I could help with his father’s medicine. Not yet; pray and think about it first.', person: 'Jonathan', amount: null, remind_on: d(3), done_at: null, created_at: `${d(-1)}T09:00:00Z` },
    { id: id('note'), body: 'Promised Ate Joy I’d help with her son’s school project materials next payday.', person: 'Ate Joy', amount: 800, remind_on: null, done_at: null, created_at: `${d(-4)}T09:00:00Z` },
  ]
  // last month's check: everything matched except a little cash
  const lastMonth = shiftMonth(t.slice(0, 7), -1)
  const balance_checks: BalanceCheck[] = [
    { id: id('chk'), checked_on: endOfMonth(`${lastMonth}-01`), month: lastMonth, account_id: wallet.id, recorded: 2140, actual: 2020, adjustment_id: null, note: 'Probably snacks I forgot to log' },
    { id: id('chk'), checked_on: endOfMonth(`${lastMonth}-01`), month: lastMonth, account_id: gcash.id, recorded: 3315, actual: 3315, adjustment_id: null, note: null },
    { id: id('chk'), checked_on: endOfMonth(`${lastMonth}-01`), month: lastMonth, account_id: bank.id, recorded: 18200, actual: 18200, adjustment_id: null, note: null },
  ]
  // one earlier talk with KATY, for Past chats
  const chatAt = (h: number) => `${d(-1)}T${String(h).padStart(2, '0')}:00:00Z`
  const katy_chats: KatyChat[] = [
    {
      id: id('chat'),
      title: 'jeep 26, lunch 180 gcash',
      created_at: chatAt(4),
      updated_at: chatAt(4),
      lines: [
        { role: 'user', text: 'jeep 26, lunch 180 gcash', at: chatAt(4) },
        {
          role: 'katy',
          text: 'Two for today: your jeep and lunch.',
          at: chatAt(4),
          entries: [
            { kind: 'expense', title: 'Jeep', line: 'Transport · Wallet (usual)', amount: '−₱26', state: 'saved' },
            { kind: 'expense', title: 'Lunch', line: 'Food · GCash', amount: '−₱180', state: 'saved' },
          ],
        },
        { role: 'user', text: 'what did Jonathan ask?', at: chatAt(4) },
        { role: 'katy', text: 'He asked if you could help with his father’s medicine. You said not yet; you wanted to pray and think about it first.', at: chatAt(4) },
      ],
    },
  ]
  // five wins in the five weeks before this one, so the camp shows five items
  const monday = addDays(t, -((new Date(`${t}T00:00:00`).getDay() + 6) % 7))
  const win = (weeksAgo: number, kind: Challenge['kind'], title: string, usual: number | null, target: number | null, saved: number, params: Challenge['params']): Challenge => ({
    id: id('chal'),
    week_start: addDays(monday, -7 * weeksAgo),
    kind,
    params,
    title,
    target,
    usual,
    status: 'won',
    saved,
    reward: 6 - weeksAgo,
    finished_at: `${addDays(monday, -7 * weeksAgo + 6)}T12:00:00Z`,
    created_at: `${addDays(monday, -7 * weeksAgo)}T01:00:00Z`,
  })
  const challenges: Challenge[] = [
    win(5, 'log_daily', 'Log every day for a week', null, null, 0, { days: 7 }),
    win(4, 'trim_category', 'Keep Food under ₱1,200 this week', 1500, 1200, 300, { category_id: c('Food') }),
    win(3, 'no_spend_days', 'Two days with no spending', 250, null, 250, { days: 2 }),
    win(2, 'tithe_early', 'Set aside the tithe early', null, null, 0, {}),
    win(1, 'trim_category', 'Keep Transport under ₱500 this week', 650, 500, 150, { category_id: c('Transport') }),
  ]
  // five wins: the demo KATY wears the sampaguita and the olive cape
  // badges kept on the shelf: a few saved before (some the sample entries no longer show), and everything the sample
  // entries earn, saved already, so opening the demo announces nothing (useBadges)
  const before: Record<string, string> = {
    cheerful_giver: addDays(today(), -40),
    faithful: endOfMonth(`${shiftMonth(monthOf(today()), -2)}-01`),
    goal_reached: addDays(today(), -25),
    clean_slate: addDays(today(), -60),
    sevens: addDays(today(), -33),
    pat_pat: addDays(today(), -6),
  }
  const found = earned(
    { txs: transactions, categories, goals, goalEntries: goal_entries, debts, balanceChecks: balance_checks, budgets, challenges, settings: empty.settings },
    today(),
  )
  const badges = { ...Object.fromEntries([...found].map(([k, f]) => [k, f.on])), ...before }
  const settings = { ...empty.settings, katy_look: { cape: 'olive', head: 'flower' }, badges }
  return { ...empty, settings, challenges, budgets, people, places, debts, goals, goal_entries, recurring, transactions, notes, balance_checks, gallery, katy_chats }
}
