// The phone's own reader for KATY: a small rule-based reader for typed words and on-device OCR for receipts.
// It stands in for Claude (katy.ts) in demo mode, when the function has no key yet, when it can't be reached,
// or over the monthly limit. Also keeps receipt photos (one upload per photo).
import { addDays, endOfMonth, nextDayOfMonth, today } from './dates'
import type { Data } from './store'
import type { Frequency, TxItem } from './types'
import { answer, says } from './katyReads'
import { uploadPhoto, type Photo } from './photos'
import type { KatySplit } from './katy'
import { readReceipt, ReaderUnavailable, type ReadReceipt } from './receipt'

export type EntryKind = 'expense' | 'income' | 'giving' | 'transfer' | 'lend' | 'borrow' | 'note' | 'bill_paid' | 'bill_skip' | 'goal_new' | 'goal_add' | 'bill_new' | 'loan_paid' | 'budget' | 'let_go'
export type Entry = {
  kind: EntryKind
  /** for a note: money mentioned, if any (0 when none) */
  amount: number
  /** empty for a note */
  account_id: string
  to_account_id?: string
  category_id?: string
  person?: string
  note?: string
  occurred_on: string
  /** notes only: the day to bring it up again */
  remind_on?: string | null
  /** a photo to keep with it: the receipt it was read from, or one added on a note */
  photo?: Photo
  /** where it was bought, and the thing bought (as one item, so Insights can count it) */
  place?: string
  items?: TxItem[]
  /** goals, bills, loans: which one, and when (see KatyEntry) */
  goal_id?: string
  target_on?: string | null
  debt_id?: string
  /** an expense shared with others (see KatyEntry) */
  split?: KatySplit
  bill_id?: string
  frequency?: Frequency
  next_due?: string
}

// one upload per photo, even when a receipt becomes two entries
const uploaded = new WeakMap<Photo, Promise<string>>()
export function keepPhoto(userId: string, photo: Photo): Promise<string> {
  let path = uploaded.get(photo)
  if (!path) {
    path = uploadPhoto(userId, photo)
    path.catch(() => uploaded.delete(photo))
    uploaded.set(photo, path)
  }
  return path
}

// ---------------- demo mode: a small reader for everyday phrases ----------------

const WORDS: [string, RegExp][] = [
  ['Food', /\b(lunch|dinner|breakfast|merienda|snack|ulam|coffee|kape|jollibee|mcdo|food|eat|kain|milk ?tea|cafe|café|macchiato|latte|americano|mocha|frapp\w*|cappuccino)\b/i],
  ['Transport', /\b(grab|jeep|jeepney|tricycle|trike|bus|mrt|lrt|pamasahe|fare|taxi|angkas|gas|gasoline|parking|toll)\b/i],
  ['Bills', /\b(meralco|electric|electricity|kuryente|water|tubig|internet|wifi|pldt|globe|converge|load|bill)\b/i],
  ['Rent', /\b(rent|upa)\b/i],
  ['Groceries', /\b(grocer(y|ies)|palengke|market|puregold|sm)\b/i],
  ['Health', /\b(medicine|gamot|doctor|clinic|hospital|pharmacy|mercury|vitamins?)\b/i],
  ['Shopping', /\b(shop(ping)?|shopee|lazada|clothes|shoes|damit)\b/i],
  ['Subscriptions', /\b(netflix|spotify|youtube|icloud|subscription)\b/i],
  ['Fun', /\b(movie|sine|games?|concert|gala)\b/i],
  ['Family', /\b(family|nanay|tatay|mama|papa|kapatid|padala)\b/i],
]

export function amountIn(s: string): { amount: number; rest: string } | null {
  const m = s.match(/(?:₱|php|p)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k)?\b/i)
  if (!m) return null
  const amount = Number(m[1].replace(/,/g, '')) * (m[2] ? 1000 : 1)
  return amount > 0 ? { amount, rest: s.replace(m[0], ' ') } : null
}

// "take note", "remember", or someone asking for something: a note, not money moving
const NOTE_WORDS = /\b(take (a )?note|note (that|this|down)|note:|remember( that)?|paalala|tandaan|is asking|was asking|asked (me|if)|nagtatanong|humihingi|wants to borrow|won'?t give yet|not yet)\b/i
const ASK_NOTES = /\b(what|any|show|list)\b.*\b(notes?|remember|reminders?|pending|asked)\b|\bwhat did \w+ (ask|want|say)\b/i
const NOT_NAMES = new Set([
  'I', 'KATY', 'Katy', 'Take', 'Note', 'Remember', 'Please', 'Pls', 'Paalala', 'Tandaan', 'Hi', 'Hello', 'The', 'My', 'Not', 'But', 'And', 'So', 'He', 'She', 'They', 'We', 'It', 'This', 'That',
  // words that often start a note
  'Need', 'Buy', 'Pay', 'Remind', 'Ask', 'Call', 'Tell', 'Check', 'Give', 'Send', 'Get', 'Plan', 'Save', 'Pray', 'Think', 'Talk', 'Maybe', 'If', 'When', 'Next', 'Before', 'After', 'Don', 'Do', 'Should', 'Will', 'Can', 'Could', 'Wait', 'Wala', 'Bayad', 'Bili', 'Utang',
  // days and months
  'Today', 'Tomorrow', 'Yesterday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday',
  'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Jan', 'Feb', 'Mar', 'Apr', 'Jun', 'Jul', 'Aug', 'Sep', 'Sept', 'Oct', 'Nov', 'Dec',
  'Christmas', 'Payday', 'GCash', 'Maya', 'BDO', 'BPI',
])

export function personIn(text: string, data: Data): string | null {
  const known = data.people.find((p) => new RegExp(`\\b${p.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text))
  if (known) return known.name
  const titled = text.match(/\b(Ate|Kuya|Tita|Tito|Lola|Lolo|Pastor|Bro\.?|Sis\.?)\s+[A-Z][a-z]+/)
  if (titled) return titled[0]
  for (const w of text.match(/\b[A-Z][a-z]+\b/g) ?? []) if (!NOT_NAMES.has(w)) return w
  return null
}

function remindOn(text: string): string | null {
  if (/\b(tomorrow|bukas)\b/i.test(text)) return addDays(today(), 1)
  if (/\bnext week\b/i.test(text)) return addDays(today(), 7)
  const n = text.match(/\bin (\d{1,2}) days?\b/i)
  return n ? addDays(today(), Number(n[1])) : null
}

export async function readLocally(message: string, data: Data, photo?: Photo): Promise<{ reply: string; entries: Entry[] }> {
  // a photo with no amount typed: read the receipt here on the phone
  if (photo && !amountIn(message)) return readPhoto(message, data, photo)
  return readWords(message, data)
}

async function readPhoto(message: string, data: Data, photo: Photo): Promise<{ reply: string; entries: Entry[] }> {
  const cash = data.accounts.find((a) => a.kind === 'cash' && !a.archived) ?? data.accounts.find((a) => !a.archived)
  const other = data.categories.find((c) => c.kind === 'expense' && !c.archived && c.name === 'Other')
  const hit = WORDS.find(([, re]) => re.test(message))
  const typed = hit && data.categories.find((c) => c.kind === 'expense' && !c.archived && c.name === hit[0])
  // couldn't get a total: keep the photo (and whatever else was read) on an entry and let them type the amount
  const blank = (reply: string, r?: ReadReceipt): { reply: string; entries: Entry[] } => {
    const account = r?.account_id ?? cash?.id
    return {
      reply,
      entries: account
        ? [{ kind: r?.kind ?? 'expense', amount: 0, account_id: account, category_id: typed?.id ?? r?.category_id ?? other?.id, note: message.trim() || r?.note || 'Receipt', occurred_on: r?.date ?? today() }]
        : [],
    }
  }
  let r: ReadReceipt
  try {
    r = await readReceipt(photo, data)
  } catch (err) {
    console.warn('KATY: reading the photo failed', err)
    return blank(
      err instanceof ReaderUnavailable
        ? 'I couldn’t start my photo reader. It needs the internet the first time. I kept the photo; type the total and tap Save.'
        : 'Something went wrong reading that picture. I kept the photo; type the total and tap Save.',
    )
  }
  if (!r.total)
    return blank(
      r.text.trim().length < 15
        ? 'I couldn’t see any writing on that one. Try again closer, flat and in good light, or type the total and tap Save.'
        : 'I read the receipt but couldn’t find the total. I filled in what I could; type the total and tap Save.',
      r,
    )
  const e: Entry = {
    kind: r.kind,
    amount: r.total,
    account_id: r.account_id ?? cash?.id ?? '',
    // what they typed with the photo ("groceries") beats the guess
    category_id: typed?.id ?? r.category_id ?? undefined,
    note: message.trim() || r.note || 'Receipt',
    occurred_on: r.date ?? today(),
  }
  return {
    reply: r.sure
      ? `Read on your phone: looks like a ${r.type.toLowerCase()}. Check the total and tap Save.`
      : 'I couldn’t find a TOTAL line, so this total is my best guess. Please check it before saving.',
    entries: [e],
  }
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const BY_DATE = /\bby\s+(?:(\d{4}-\d{2}-\d{2})|(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\.?(?:\s+(\d{4}))?)\b/i
const DUE_DAY = /\b(?:on the|every|due(?: on)?(?: the)?|tuwing)\s+(\d{1,2})(?:st|nd|rd|th)?\b(?:\s+of the month)?/i
const tidy = (s: string) => {
  const t = s.replace(/[,:;.!]+/g, ' ').replace(/\s+/g, ' ').trim()
  return t ? t[0].toUpperCase() + t.slice(1) : ''
}

/** "by June" → the end of the next June; "by 2027-03-31" → that day. */
function targetDate(text: string, on = today()): string | null {
  const m = text.match(BY_DATE)
  if (!m) return null
  if (m[1]) return m[1]
  const month = MONTHS.indexOf(m[2].toLowerCase().slice(0, 3)) + 1
  let year = m[3] ? Number(m[3]) : Number(on.slice(0, 4))
  if (!m[3] && month < Number(on.slice(5, 7))) year++
  return endOfMonth(`${year}-${String(month).padStart(2, '0')}-01`)
}

/** Things to set up rather than spend: a goal, money set aside for one, a bill, a loan paid back, a limit, a bill paid. */
function readPlan(message: string, data: Data): { reply: string; entries: Entry[] } | null {
  const on = today()
  const base = { account_id: '', occurred_on: on }
  const named = data.accounts.filter((a) => !a.archived && says(message, a.name))

  // a new savings goal: "new goal laptop 40k by June"
  if (/\b(new goal|savings goal|set (a |up a )?goal|start (a )?goal|goal:)|^\s*goal\b/i.test(message)) {
    const by = targetDate(message, on)
    const rest = message.replace(BY_DATE, ' ')
    const m = amountIn(rest)
    const name = tidy((m ? m.rest : rest).replace(/\b(new|savings|set( up)?|start|a|goal|for|to|save|of|my)\b/gi, ' '))
    return {
      reply: m ? 'A new goal to save toward. Check it and tap Save.' : 'A new goal. How much are you aiming for?',
      entries: [{ ...base, kind: 'goal_new', amount: m?.amount ?? 0, note: name || undefined, target_on: by }],
    }
  }

  const money = amountIn(message)
  // money set aside for a goal: "add 2k to the laptop goal", "ipon 500 laptop"
  const goals = data.goals.filter((g) => !g.closed_at)
  const goal = goals.find((g) => says(message, g.name))
  if (money && /\b(add(ed)?|saved?|saving|set aside|put|ipon|inipon|nag-?ipon|tabi|itabi|towards?)\b/i.test(message) && (goal || /\bgoals?\b/i.test(message))) {
    return {
      reply: goal ? `Set aside for ${goal.name}. Check it and tap Save.` : 'Set aside for a goal. Which one?',
      entries: [{ ...base, kind: 'goal_add', amount: money.amount, goal_id: goal?.id, account_id: named[0]?.id ?? '' }],
    }
  }

  // a new bill or regular income: "new bill netflix 549 monthly on the 15th"
  if (/\b(new bill|add (a )?bill|bill:|new subscription|add (a )?subscription|monthly bill|remind me to pay)\b/i.test(message)) {
    const day = message.match(DUE_DAY)
    const rest = message.replace(DUE_DAY, ' ')
    const m = amountIn(rest)
    const frequency: Frequency = /\b(weekly|every week|lingguhan)\b/i.test(rest) ? 'weekly' : /\b(yearly|annual(ly)?|every year|taon-taon)\b/i.test(rest) ? 'yearly' : 'monthly'
    let words = m ? m.rest : rest
    for (const a of named) words = words.replace(new RegExp(a.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'), ' ')
    const title = tidy(words.replace(/\b(new|add|a|bill|subscription|monthly|weekly|yearly|annually|every|month|week|year|remind me to pay|from|via|using|sa)\b/gi, ' '))
    const hit = WORDS.find(([, re]) => re.test(message))
    const category = data.categories.find((c) => c.kind === 'expense' && !c.archived && c.name === (hit?.[0] === 'Subscriptions' || hit?.[0] === 'Rent' ? hit[0] : 'Bills'))
    return {
      reply: m ? 'A new bill to remind you of. Check it and tap Save.' : 'A new bill. How much is it?',
      entries: [{
        ...base, kind: 'bill_new', amount: m?.amount ?? 0, note: title || undefined, frequency, category_id: category?.id,
        account_id: named[0]?.id ?? '', ...(day && Number(day[1]) >= 1 && Number(day[1]) <= 31 && { next_due: nextDayOfMonth(Number(day[1]), on) }),
      }],
    }
  }

  // a loan paid back, either way: "Ana paid me back 500", "binayaran ko si Kuya Ben 1000"
  if (money && /\b(paid (me |you )?back|pay(ing)? back|binayaran|nagbayad|repaid|bayad (na )?(ni|si)|ibinalik)\b/i.test(message)) {
    const person = new Map(data.people.map((p) => [p.id, p.name]))
    const open = data.debts.filter((d) => !d.closed_at)
    const theirs = open.filter((d) => says(message, person.get(d.person_id) ?? ''))
    const mine = /^\s*(i|ako)\b|\b(binayaran ko|nagbayad ako|i paid|i repaid)\b/i.test(message)
    const pick = theirs.find((d) => d.direction === (mine ? 'i_owe' : 'owed_to_me')) ?? (theirs.length === 1 ? theirs[0] : undefined)
    if (pick || theirs.length || open.length) {
      return {
        reply: pick ? 'Money paid back on a loan. Check it and tap Save.' : 'Paid back on which loan?',
        entries: [{ ...base, kind: 'loan_paid', amount: money.amount, debt_id: pick?.id, person: pick ? person.get(pick.person_id) : undefined, account_id: named[0]?.id ?? '' }],
      }
    }
  }

  // a monthly limit: "budget food 6000", "set the transport limit to 2k"
  if (money && /\b(budget|limit)\b/i.test(message) && !/\b(spent|over)\b/i.test(message)) {
    const cat = data.categories.find((c) => c.kind === 'expense' && !c.archived && says(message, c.name))
    return {
      reply: cat ? `A monthly limit for ${cat.name}. Check it and tap Save.` : 'A monthly limit for which category?',
      entries: [{ ...base, kind: 'budget', amount: money.amount, category_id: cat?.id }],
    }
  }

  // skipping one this time: "skip netflix", "laktaw muna meralco"
  const skipping = data.recurring.find((r) => r.active && says(message, r.title))
  if (skipping && /\b(skip|skipped|laktaw|laktawan)\b/i.test(message)) {
    return {
      reply: `Skip ${skipping.title} this time? Tap Save.`,
      entries: [{ ...base, kind: 'bill_skip', amount: skipping.amount, bill_id: skipping.id, note: skipping.title }],
    }
  }

  // paying one of their bills: "paid meralco", "paid rent 8000 from BDO"
  const bill = data.recurring.find((r) => r.active && r.kind !== 'income' && says(message, r.title))
  if (bill && /\b(paid|pay|bayad|binayaran|settled)\b/i.test(message)) {
    return {
      reply: `${bill.title} paid. Check it and tap Save.`,
      entries: [{ ...base, kind: 'bill_paid', amount: money?.amount ?? bill.amount, bill_id: bill.id, account_id: named[0]?.id ?? '', note: bill.title }],
    }
  }
  return null
}

const escRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// words that end a store's name: an account, a day, another clause
const PLACE_STOP = /^(via|using|with|for|from|to|today|yesterday|kahapon|ngayon|paid|by|on|and|saka|tapos|kanina|para)$/i
// what was bought, unless it's only the kind of spending ("lunch at Jollibee" is a meal, not a product)
const GENERIC = /^(lunch|dinner|breakfast|merienda|snacks?|food|meals?|ulam|groceries|grocery|shopping|fare|pamasahe|ride|load|bills?|gas|parking|stuff|things|payment|coffee|kape)$/i

/**
 * The store in a bit of text: one they've used before (anywhere in it), or the words after "at", "@" or "sa", up to
 * four, stopping at an account, a day or another clause. Someone they know after "sa" is a person, not a store.
 * Returns the name and what to take out of the note.
 */
export function placeIn(text: string, data: Pick<Data, 'places' | 'people' | 'accounts'>): { name: string; phrase: RegExp } | null {
  const known = [...data.places].sort((a, b) => b.name.length - a.name.length).find((p) => says(text, p.name))
  if (known) return { name: known.name, phrase: new RegExp(`(?:\\b(?:at|sa)\\s+|@\\s*)?${escRe(known.name)}`, 'i') }
  const m = text.match(/(?:\b(?:at|sa)\b|@)\s*([^\s,.;!?][^,.;!?]*)/i)
  if (!m) return null
  const accountWords = new Set(data.accounts.flatMap((a) => a.name.toLowerCase().split(/\s+/)))
  const words: string[] = []
  for (const w of m[1].trim().split(/\s+/)) {
    // a number on its own (an amount, "12", "3pm") ends it; "7-Eleven" doesn't
    if (words.length >= 4 || PLACE_STOP.test(w) || accountWords.has(w.toLowerCase()) || /^₱?\d[\d,.:]*(am|pm|k)?$/i.test(w)) break
    words.push(w)
  }
  if (!words.length) return null
  const said = words.join(' ')
  if (data.people.some((p) => p.name.toLowerCase() === said.toLowerCase())) return null
  const name = words.map((w) => (/[A-Z]/.test(w) ? w : w[0].toUpperCase() + w.slice(1))).join(' ')
  return { name, phrase: new RegExp(`(?:\\b(?:at|sa)\\b|@)\\s*${words.map(escRe).join('\\s+')}`, 'i') }
}

function readWords(message: string, data: Data): { reply: string; entries: Entry[] } {
  // questions about what KATY remembers
  if (ASK_NOTES.test(message)) {
    const who = personIn(message.replace(/^\s*\w+/, ''), data)
    const open = data.notes.filter((n) => !n.done_at && (!who || (n.person ?? '').toLowerCase().includes(who.toLowerCase()) || n.body.toLowerCase().includes(who.toLowerCase())))
    if (!open.length) return { reply: who ? `I don’t have anything noted about ${who}.` : 'No open notes. Tell me anything you want me to remember.', entries: [] }
    return { reply: `Here’s what I’m keeping for you:\n${open.slice(0, 5).map((n) => `• ${n.body}`).join('\n')}`, entries: [] }
  }
  // questions about their money: balances, the month, budgets, goals, loans, bills, the tithe
  const asked = answer(message, data)
  if (asked) return { reply: asked, entries: [] }
  // something to remember rather than money moving
  if (NOTE_WORDS.test(message)) {
    const body = message
      .replace(/^\s*(katy[,!.:]?\s*)?(please\s+|pls\s+)?(take (a )?note( that| of)?|note( that| this| down)?:?|remember( that)?|paalala:?|tandaan:?)\s*/i, '')
      .trim()
    const text = body ? body[0].toUpperCase() + body.slice(1) : message
    const money = amountIn(message)
    return {
      reply: 'I’ll remember that. Check the note and tap Save.',
      entries: [{ kind: 'note', note: text, person: personIn(message, data) ?? undefined, amount: money?.amount ?? 0, account_id: '', occurred_on: today(), remind_on: remindOn(message) }],
    }
  }
  // goals, bills, loan payments, monthly limits, and paying a listed bill
  const plan = readPlan(message, data)
  if (plan) return plan

  const accounts = data.accounts.filter((a) => !a.archived)
  const cats = data.categories.filter((c) => !c.archived)
  const cash = accounts.find((a) => a.kind === 'cash') ?? accounts[0]
  const findAccount = (s: string) => accounts.filter((a) => new RegExp(`\\b${a.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(s))
  const cat = (kind: string, name: string) => cats.find((c) => c.kind === kind && c.name === name)?.id ?? cats.find((c) => c.kind === kind && c.name === 'Other')?.id

  const entries: Entry[] = []
  for (const raw of message.split(/,(?!\d)|[;\n]|\band\b|\bsaka\b/i)) {
    const chunk = raw.trim()
    const found = amountIn(chunk)
    if (!found || !cash) continue
    const on = /\b(yesterday|kahapon)\b/i.test(chunk) ? addDays(today(), -1) : today()
    const named = findAccount(chunk)
    let words = found.rest
    for (const a of named) words = words.replace(new RegExp(a.name, 'i'), ' ')
    // where it was bought and who it was for, before the note is tidied ("sa" is also a word it drops)
    const moving = /\b(lent|pinahiram|pautang|borrowed|utang ko|nangutang ako|transfer|moved?|cash ?in|withdr[ae]w)\b/i.test(chunk)
    const store = moving ? null : placeIn(words, data)
    if (store) words = words.replace(store.phrase, ' ')
    const forWhom = moving ? undefined : data.people.find((p) => says(chunk, p.name))?.name
    // "Mike paid for me", "Mike paid my lunch": someone else paid, so I owe my share. "hati", "split", "kkb", "share": equal shares.
    const payer = moving ? undefined : chunk.match(/\b([A-Z][\w-]+) paid (?:for me|my\b)/)?.[1]
    if (payer) words = words.replace(payer, ' ')
    const sharing = !moving && /\b(hati|split|kkb|share)\b/i.test(chunk)
    const note = words
      .replace(/\b(yesterday|kahapon|today|from|to|via|using|sa|for|paid|spent|bought|got|received|lent|borrowed|transfer(red)?|moved?|i|my|hati|split|kkb|share)\b/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim()
    const label = note ? note[0].toUpperCase() + note.slice(1) : undefined
    const base = { amount: found.amount, account_id: named[0]?.id ?? cash.id, occurred_on: on }
    // bought somewhere: the thing itself becomes an item, so "What you buy most" can count it
    const bought = store && label && !GENERIC.test(label) ? [{ name: label.slice(0, 80), amount: found.amount, category_id: null }] : undefined
    const tags = { ...(store && { place: store.name }), ...((forWhom || payer) && { person: forWhom ?? payer }), ...(bought && { items: bought }) }

    const who = (re: RegExp) => chunk.match(re)?.[1]
    const lend = /\b(lent|pinahiram|pautang)\b/i.test(chunk) ? [chunk, who(/\b(?:to|kay|si)\s+([A-Z][\w-]+)/) ?? 'Someone'] : null
    const borrow = /\b(borrowed|utang ko|nangutang ako)\b/i.test(chunk) ? [chunk, who(/\b(?:from|kay)\s+([A-Z][\w-]+)/) ?? 'Someone'] : null
    if (lend) entries.push({ ...base, kind: 'lend', person: lend[1], note: `Loan to ${lend[1]}` })
    else if (borrow) entries.push({ ...base, kind: 'borrow', person: borrow[1], note: `Borrowed from ${borrow[1]}` })
    else if (/\b(transfer|moved?|cash ?in|withdr[ae]w)\b/i.test(chunk) && named.length >= 2)
      entries.push({ ...base, kind: 'transfer', account_id: named[0].id, to_account_id: named[1].id, note: label })
    else if (/\b(tithes?|ikapu|offering|handog|missions?|donat\w*)\b/i.test(chunk)) {
      const name = /\bmissions?\b/i.test(chunk) ? 'Missions' : /\b(offering|handog)\b/i.test(chunk) ? 'Offering' : /\bdonat/i.test(chunk) ? 'Helping others' : 'Tithe'
      entries.push({ ...base, ...tags, kind: 'giving', category_id: cat('giving', name), note: label })
    } else if (/\b(salary|sweldo|payday|received|got paid|income|bonus|freelance|gift from)\b/i.test(chunk)) {
      const name = /\b(salary|sweldo|payday)\b/i.test(chunk) ? 'Salary' : /\bfreelance|side\b/i.test(chunk) ? 'Side work' : /\bgift\b/i.test(chunk) ? 'Gift' : 'Other'
      const bank = named[0] ?? accounts.find((a) => a.kind === 'bank') ?? cash
      entries.push({ ...base, ...tags, kind: 'income', account_id: bank.id, category_id: cat('income', name), note: label })
    } else {
      const hit = WORDS.find(([, re]) => re.test(chunk))
      const split: KatySplit | undefined = payer ? { paid_by: payer } : sharing && forWhom ? {} : undefined
      entries.push({ ...base, ...tags, kind: 'expense', category_id: cat('expense', hit?.[0] ?? 'Other'), note: label, ...(split && { split }) })
    }
  }

  const reply = entries.length
    ? entries.length === 1
      ? 'Got it. Check this and tap Save.'
      : `Got ${entries.length} things. Check them and save what’s right.`
    : /\b(hi|hello|hey|kumusta|musta)\b/i.test(message)
      ? 'Hi, I’m KATY! Tell me what you spent or received, like “lunch 180 GCash” or “sweldo 25k BDO”.'
      : 'I didn’t find an amount there. Try something like “grab 230” or “tithe 2,500 from BDO”.'
  return { reply, entries }
}
