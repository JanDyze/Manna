import { useLayoutEffect, useMemo, useState, type CSSProperties, type FormEvent } from 'react'
import { useSwipe } from '../lib/swipe'
import { useNavigate, useParams, useSearchParams, Link } from 'react-router-dom'
import { useStore } from '../lib/store'
import type { CategoryKind, Person, Tx, TxKind } from '../lib/types'
import { balances, monthTotals, parseAmount, peso } from '../lib/money'
import { addDays, addMonths, monthOf, today } from '../lib/dates'
import { DateField } from '../components/DateField'
import { Glyph } from '../components/Glyph'
import { goBack } from '../lib/back'
import { AccountChips, CategoryGrid, MoneyField } from '../components/Pickers'
import { feeRow } from '../lib/fees'
import { useToast } from '../components/Toast'
import { useConfirm } from '../components/Confirm'
import { PickPhoto, Thumb } from '../components/Photo'
import { removePhoto, type Photo } from '../lib/photos'
import { keepPhoto } from '../lib/assistant'
import { morph, morphing, settled } from '../lib/morph'
import { ItemsEditor, PartyField } from '../components/Party'
import { Picture } from '../components/Picture'
import { PicturePicker } from '../components/PicturePicker'
import { autoPicture } from '../lib/picture'
import { byUse, cleanItems, emptyParty, itemsSum, resolveParty, toDrafts, type ItemDraft, type PartyDraft } from '../lib/parties'
import { recordEntry } from '../lib/record'
import { deleteSplit, equalShares, iousOf, splitProblem, splitTotal, updateSplit, type SplitDraft } from '../lib/split'
import { askKaty, type KatyKind } from '../lib/katy'

const KINDS: { kind: TxKind; label: string }[] = [
  { kind: 'expense', label: 'Expense' },
  { kind: 'income', label: 'Income' },
  { kind: 'giving', label: 'Giving' },
  { kind: 'transfer', label: 'Transfer' },
]
const SAVE_LABEL: Partial<Record<TxKind, string>> = { expense: 'Save expense', income: 'Save income', giving: 'Save giving', transfer: 'Save transfer' }

/** The form comes one step at a time: how much, then what for, then where from and when. */
type Step = 'amount' | 'what' | 'where'

/** Add or edit one entry, in three short steps. Loan payments are edited here too, but their kind stays fixed. */
export function AddPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const store = useStore()
  const { data } = store
  const nav = useNavigate()
  const toast = useToast()
  const sure = useConfirm()
  const editing = id ? data.transactions.find((t) => t.id === id) : undefined

  const accounts = data.accounts.filter((a) => !a.archived || a.id === editing?.account_id || a.id === editing?.to_account_id).sort((a, b) => a.sort - b.sort)
  const startKind = (editing?.kind ?? (params.get('kind') as TxKind | null) ?? 'expense') as TxKind
  const [kind, setKind] = useState<TxKind>(startKind)
  // a split I'm editing: its IOUs fix the people; the amount field is the whole total
  const splitIous = editing ? iousOf(editing.id, data.debts) : []
  const splitEdit = splitIous.length > 0
  const iOweEdit = splitIous.some((d) => d.direction === 'i_owe')
  const [amount, setAmount] = useState(editing ? String(splitEdit ? splitTotal(editing, data.debts) : editing.amount) : (params.get('amount') ?? ''))
  const [note, setNote] = useState(editing?.note ?? '')
  // longer context than the note (which stays the entry's title)
  const [details, setDetails] = useState(editing?.details ?? '')
  const [categoryId, setCategoryId] = useState<string | null>(editing?.category_id ?? null)
  const [accountId, setAccountId] = useState<string | null>(editing?.account_id ?? accounts[0]?.id ?? null)
  const [toAccountId, setToAccountId] = useState<string | null>(editing?.to_account_id ?? accounts[1]?.id ?? null)
  const [date, setDate] = useState(editing?.occurred_on ?? today())
  const [repeat, setRepeat] = useState(false)
  // a fee charged with it (a Wise transfer fee, a service fee): saved as its own spending from the same account
  const [fee, setFee] = useState('')
  // history only: a past entry the balances already include (counts in totals, leaves balances alone)
  const [history, setHistory] = useState(editing?.affects_balance === false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // the receipt: a new photo picked here, or the one already kept with the entry
  const [receipt, setReceipt] = useState<Photo | null>(null)
  const [keptPath, setKeptPath] = useState<string | null>(editing?.receipt_path ?? null)
  const [reading, setReading] = useState(false)
  const [heard, setHeard] = useState<string | null>(null)
  // where the money went (or came from), who it went to (or came from), and the total broken down
  const [place, setPlace] = useState<PartyDraft>(() => {
    const p = editing?.place_id ? data.places.find((x) => x.id === editing.place_id) : undefined
    return p ? { id: p.id, name: p.name, photo: null } : emptyParty
  })
  const [person, setPerson] = useState<PartyDraft>(() => {
    const p = editing?.person_id ? data.people.find((x) => x.id === editing.person_id) : undefined
    return p ? { id: p.id, name: p.name, photo: null } : emptyParty
  })
  const [items, setItems] = useState<ItemDraft[]>(() => toDrafts(editing?.items))
  const [itemsOpen, setItemsOpen] = useState(() => (editing?.items?.length ?? 0) > 0)
  // the entry's own picture (optional): rows show it in place of the icon its words point to
  const [picture, setPicture] = useState<string | null>(editing?.picture ?? null)
  const [choosingPic, setChoosingPic] = useState(false)
  // split it with the people named: who paid, and each share (typed once the person edits one; until then equal)
  const [splitOn, setSplitOn] = useState(splitEdit)
  const [payer, setPayer] = useState<string>('me')
  const [touched, setTouched] = useState(splitEdit)
  const [typed, setTyped] = useState<Record<string, string>>(() => (splitEdit ? { me: String(editing!.amount), ...Object.fromEntries(splitIous.map((d) => [d.id, String(d.principal)])) } : {}))

  const isLoan = kind === 'debt_in' || kind === 'debt_out'
  /** who/where and a breakdown make sense for spending, money in and giving */
  const hasParties = kind === 'expense' || kind === 'income' || kind === 'giving'
  const placeOptions = useMemo(() => byUse(data.places, data.transactions, 'place'), [data.places, data.transactions])
  // the other people it was with or for ("dinner with Mike and MJ"); the first one is `person`
  const [others, setOthers] = useState<PartyDraft[]>(() =>
    (editing?.with_people ?? [])
      .map((id) => data.people.find((x) => x.id === id))
      .filter((p): p is Person => !!p)
      .map((p) => ({ id: p.id, name: p.name, photo: null })),
  )
  const personOptions = useMemo(() => byUse(data.people, data.transactions, 'person'), [data.people, data.transactions])
  const catKind = (kind === 'income' || kind === 'giving' ? kind : 'expense') as CategoryKind
  const cats = data.categories.filter((c) => c.kind === catKind && (!c.archived || c.id === categoryId)).sort((a, b) => a.sort - b.sort)
  const bal = useMemo(() => balances(data.accounts, data.transactions), [data.accounts, data.transactions])
  const value = parseAmount(amount)

  // the people named on a new entry, each once; their lowercase name is the key of their share
  const names: string[] = []
  for (const n of [person.name, ...others.map((o) => o.name)]) if (n.trim() && !names.some((x) => x.toLowerCase() === n.trim().toLowerCase())) names.push(n.trim())
  const splitActive = kind === 'expense' && (splitEdit || (!editing && splitOn && names.length > 0))
  const payerName = !splitEdit ? names.find((n) => n === payer) : undefined
  /** someone else paid: nothing leaves my accounts */
  const otherPaid = splitActive && (splitEdit ? iOweEdit : !!payerName)
  const shareRows: { key: string; label: string }[] = !splitActive
    ? []
    : splitEdit
      ? iOweEdit
        ? []
        : [{ key: 'me', label: 'Yours' }, ...splitIous.map((d) => ({ key: d.id, label: data.people.find((p) => p.id === d.person_id)?.name ?? 'Someone' }))]
      : otherPaid
        ? [{ key: 'me', label: 'Yours' }]
        : [{ key: 'me', label: 'Yours' }, ...names.map((n) => ({ key: n.toLowerCase(), label: n }))]
  const defaults: Record<string, string> = {}
  if (!splitEdit && value) {
    if (otherPaid) defaults.me = String(names.length === 1 ? value : equalShares(value, names.length)[0])
    else equalShares(value, names.length).forEach((x, i) => (defaults[i === 0 ? 'me' : names[i - 1].toLowerCase()] = String(x)))
  }
  const shown = (key: string) => (touched ? (typed[key] ?? '') : (defaults[key] ?? ''))
  const num = (t: string) => (t.trim() === '' ? NaN : Number(t.replace(/[,\s₱]/g, '')))
  const myShareNow = splitEdit && iOweEdit ? (value ?? NaN) : num(shown('me'))
  const draft: SplitDraft = otherPaid
    ? { paidBy: payerName || 'other', shares: [], myShare: myShareNow }
    : { paidBy: 'me', shares: splitEdit ? splitIous.map((d) => ({ person: d.person_id, amount: num(shown(d.id)) })) : names.map((n) => ({ person: n, amount: num(shown(n.toLowerCase())) })), myShare: myShareNow }
  const shareSum = Math.round((draft.shares.reduce((a, x) => a + x.amount, 0) + draft.myShare) * 100) / 100
  const addsUp = !otherPaid && value && Number.isFinite(shareSum) && Math.abs(shareSum - value) >= 0.005 ? `Adds up to ${peso(shareSum)} of ${peso(value)}` : null
  const setShare = (key: string, v: string) => {
    setTyped({ ...Object.fromEntries(shareRows.map((r) => [r.key, shown(r.key)])), [key]: v })
    setTouched(true)
    setError(null)
  }

  // steps: loan payments have no category, so they skip "what"
  const steps: Step[] = isLoan ? ['amount', 'where'] : ['amount', 'what', 'where']
  const [stepIx, setStepIx] = useState(0)
  const [dir, setDir] = useState<1 | -1>(1)
  const step = steps[Math.min(stepIx, steps.length - 1)]
  const last = stepIx >= steps.length - 1
  const stepLabel = (s: Step) => (s === 'amount' ? 'Amount' : s === 'what' ? (kind === 'transfer' ? 'Accounts' : 'Category') : 'Details')
  // rise in on its own, unless it's already growing out of the add button
  const [rise] = useState(() => !morphing())
  useLayoutEffect(() => settled(), [])
  const close = () => morph('close', () => goBack(nav))
  // swiping moves between steps like the step bar does; forward still checks each step is filled in
  const swipe = useSwipe(!last ? () => goTo(stepIx + 1) : undefined, stepIx > 0 ? () => goTo(stepIx - 1) : undefined)

  /** What's still missing on a step, if anything. */
  function missing(s: Step): string | null {
    if (s === 'amount') return value ? null : 'Enter an amount.'
    if (s === 'what') {
      if (kind !== 'transfer') return categoryId ? null : 'Pick a category.'
      if (!accountId) return 'Pick an account.'
      return !toAccountId || toAccountId === accountId ? 'Pick a different account to move the money to.' : null
    }
    if (kind !== 'transfer' && !accountId && !otherPaid) return 'Pick an account.'
    if (splitActive && !splitEdit && value) {
      const problem = splitProblem(value, draft)
      if (problem) return problem
    }
    if (fee.trim() && !parseAmount(fee)) return 'The fee should be an amount, or left empty.'
    if (hasParties && !splitActive && itemsOpen && value && itemsSum(cleanItems(items)) > value) return 'The items add up to more than the total.'
    return null
  }

  /** Move to a step. Going forward, each step on the way must be filled in first. */
  function goTo(i: number) {
    for (let k = stepIx; k < i; k++) {
      const m = missing(steps[k])
      if (m) {
        setError(m)
        if (k !== stepIx) (setDir(1), setStepIx(k))
        return
      }
    }
    setError(null)
    setDir(i >= stepIx ? 1 : -1)
    setStepIx(i)
    window.scrollTo({ top: 0 })
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (last) void save()
    else goTo(stepIx + 1)
  }

  // "Food: ₱1,390 left this month after this"
  const budgetHint = useMemo(() => {
    if (kind !== 'expense' || !categoryId) return null
    const b = data.budgets.find((x) => x.category_id === categoryId)
    if (!b) return null
    const totals = monthTotals(data.transactions.filter((t) => t.id !== editing?.id), monthOf(date))
    const left = b.amount - (totals.byCategory.get(categoryId) ?? 0) - (value ?? 0)
    const name = data.categories.find((c) => c.id === categoryId)?.name
    return { name, left }
  }, [kind, categoryId, data.budgets, data.transactions, data.categories, date, value, editing?.id])

  function pickKind(k: TxKind) {
    setKind(k)
    if (data.categories.find((c) => c.id === categoryId)?.kind !== k) setCategoryId(null)
  }

  /** A receipt was picked. On a new, empty entry KATY reads it and fills the form in. */
  async function gotReceipt(p: Photo, read: boolean) {
    setReceipt(p)
    setError(null)
    setHeard(null)
    if (!read) return
    setReading(true)
    try {
      const noTotal = 'I couldn’t make out the total. Type it in and I’ll keep the photo.'
      const out = await askKaty({ message: '', photos: [p], history: [], drafts: [], data: store.current() })
      const e = out.entries.find((x) => x.kind === 'expense' || x.kind === 'income' || x.kind === 'giving')
      if (!e) return setHeard(out.reply || noTotal)
      setKind(e.kind as TxKind)
      if (e.amount != null) setAmount(String(e.amount))
      if (e.note) setNote(e.note)
      if (e.category_id) setCategoryId(e.category_id)
      if (e.account_id) setAccountId(e.account_id)
      if (e.occurred_on) setDate(e.occurred_on)
      setHeard(e.amount == null ? noTotal : out.reply || 'Filled in from the receipt. Check it before saving.')
    } catch (err) {
      setHeard((err as Error).message)
    } finally {
      setReading(false)
    }
  }

  async function save() {
    setError(null)
    // anything missing: go back to the step it belongs to
    for (let k = 0; k < steps.length; k++) {
      const m = missing(steps[k])
      if (m) {
        setError(m)
        if (k !== stepIx) (setDir(k > stepIx ? 1 : -1), setStepIx(k))
        return
      }
    }
    const accountUsed = editing ? accountId : (otherPaid ? accounts[0]?.id : accountId)
    if (!value || !accountUsed) return
    const row: Partial<Tx> = {
      kind,
      amount: value,
      occurred_on: date,
      account_id: accountUsed,
      to_account_id: kind === 'transfer' ? toAccountId : null,
      category_id: kind === 'transfer' || isLoan ? null : categoryId,
      note: note.trim() || null,
      // only sent when it matters, so rows keep the database default
      ...((history || editing?.affects_balance === false) && { affects_balance: !history }),
      // moved to another day: it joins that day's top until it's arranged there
      ...(editing && editing.day_order != null && date !== editing.occurred_on && { day_order: null }),
      // only sent when there's one, or one to clear, so older rows stay as they were
      ...(!isLoan && (picture || editing?.picture) && { picture }),
    }
    setBusy(true)
    try {
      const kept = hasParties && !splitActive && itemsOpen ? cleanItems(items) : []
      if (editing) {
        // who, where and the breakdown: only sent when there's something to say, so older rows stay as they were
        if (hasParties && !splitEdit) {
          const placeId = await resolveParty(store, 'place', place)
          const personId = await resolveParty(store, 'person', person)
          if (placeId || editing.place_id) row.place_id = placeId
          if (personId || editing.person_id) row.person_id = personId
          const otherIds: string[] = []
          for (const o of others) {
            const id = await resolveParty(store, 'person', o)
            if (id && id !== personId && !otherIds.includes(id)) otherIds.push(id)
          }
          // the first person was cleared but others remain: the next one becomes the first
          if (!personId && otherIds.length) row.person_id = otherIds.shift()!
          if (otherIds.length || editing.with_people?.length) row.with_people = otherIds
          if (kept.length || editing.items?.length) row.items = kept.length ? kept : null
        } else if (kind === 'transfer') {
          if (editing.place_id) row.place_id = null
          if (editing.person_id) row.person_id = null
          if (editing.with_people?.length) row.with_people = []
          if (editing.items?.length) row.items = null
        }
        // only sent when there's some, or some to clear, so an older database without the column still saves
        if (details.trim() || editing.details) row.details = details.trim() || null
        row.receipt_path = receipt ? await keepPhoto(data.settings.user_id, receipt) : keptPath
        if (splitEdit) {
          await updateSplit(store, editing, value, iOweEdit ? [] : splitIous.map((d) => ({ debtId: d.id, amount: num(shown(d.id)) })), myShareNow, { occurredOn: date, ...(!iOweEdit && accountId && { accountId }) })
          row.amount = myShareNow
        }
        await store.update('transactions', editing.id, row)
        if (editing.receipt_path && editing.receipt_path !== row.receipt_path) void removePhoto(editing.receipt_path)
      } else {
        await recordEntry(
          store,
          {
            ref: 'form',
            status: 'ready',
            kind: kind as KatyKind,
            amount: value,
            account_id: accountUsed,
            to_account_id: kind === 'transfer' ? (toAccountId ?? undefined) : undefined,
            category_id: kind === 'transfer' ? undefined : (categoryId ?? undefined),
            note: note.trim() || undefined,
            details: details.trim() || undefined,
            occurred_on: date,
            picture: !isLoan && picture ? picture : undefined,
            items: kept.length ? kept : undefined,
            photo_indexes: receipt ? [0] : undefined,
          },
          receipt ? [receipt] : [],
          [],
          { place: hasParties ? place : undefined, person: hasParties ? person : undefined, others: hasParties ? others : undefined, affectsBalance: history && !splitActive ? false : undefined, split: splitActive ? draft : undefined },
        )
        const feeValue = !isLoan && !otherPaid ? parseAmount(fee) : null
        if (feeValue) await store.insert('transactions', feeRow({ kind, account_id: accountUsed, occurred_on: date, note: note.trim() || null, affects_balance: history && !splitActive ? false : undefined }, feeValue, data.categories, catName))
        if (repeat && !splitActive && kind !== 'transfer') {
          await store.insert('recurring', {
            title: note.trim() || data.categories.find((c) => c.id === categoryId)?.name || 'Bill',
            kind: kind as CategoryKind,
            amount: value,
            account_id: accountId,
            category_id: categoryId,
            frequency: 'monthly',
            every: 1,
            next_due: addMonths(date, 1),
            active: true,
            note: null,
          })
        }
      }
      const reaction = kind === 'income' ? 'cheer' : kind === 'giving' ? 'give' : 'nod'
      const withFee = !editing && !isLoan && parseAmount(fee) ? ` + ${peso(parseAmount(fee)!)} fee` : ''
      toast(editing ? 'Updated' : history && !splitActive ? `Kept for the record · ${peso(value)}${withFee}` : kind === 'giving' ? `Given · ${peso(value)}${withFee}` : `Saved · ${peso(value)}${withFee}`, reaction)
      close()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  async function remove() {
    if (!editing || !(await sure({ title: 'Delete this entry?', body: 'This can’t be undone.' }))) return
    setBusy(true)
    try {
      // a split goes with its IOUs and their money rows, and is refused once someone paid back
      if (iousOf(editing.id, store.current().debts).length) await deleteSplit(store, editing)
      else await store.remove('transactions', editing.id)
      void removePhoto(editing.receipt_path)
      toast('Deleted', 'nod')
      close()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  if (id && !editing) {
    return (
      <div className="page">
        <p className="muted">That entry isn’t here anymore.</p>
        <Link to="/activity" className="btn soft">Back to Activity</Link>
      </div>
    )
  }

  const kindLabel = KINDS.find((k) => k.kind === kind)?.label ?? 'Loan payment'
  const catName = data.categories.find((c) => c.id === categoryId)?.name
  const noteLabel = kind === 'income' ? 'From' : kind === 'transfer' ? 'Note' : 'What for?'
  const hint = budgetHint && (
    <p className="small muted" style={{ textAlign: 'center' }}>
      {budgetHint.name}:{' '}
      <strong className={budgetHint.left < 0 ? 'bad' : undefined} style={budgetHint.left < 0 ? undefined : { color: 'var(--ink)' }}>
        {budgetHint.left < 0 ? `${peso(-budgetHint.left)} over` : `${peso(budgetHint.left)} left`}
      </strong>{' '}
      this month after this
    </p>
  )
  const noteField = (
    <div className="field">
      <label htmlFor="note">
        {noteLabel} <span className="faint">(optional)</span>
      </label>
      <input id="note" value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === 'income' ? 'Salary, sideline, gift…' : kind === 'giving' ? 'Sunday tithe, missions…' : kind === 'transfer' ? 'Load GCash…' : 'Lunch, jeep fare…'} maxLength={120} />
      <label htmlFor="details" className="details-label">
        Details <span className="faint">(optional)</span>
      </label>
      <textarea id="details" className="input details-input" rows={3} value={details} onChange={(e) => setDetails(e.target.value)} placeholder="Anything worth remembering about it" maxLength={2000} />
    </div>
  )

  const placeField = (
    <PartyField
      kind="place"
      id="place"
      label={kind === 'income' ? 'Where from?' : kind === 'giving' ? 'Where?' : 'Where did you spend it?'}
      placeholder={kind === 'income' ? 'Employer, client, shop…' : kind === 'giving' ? 'Church, charity…' : 'Store, restaurant, jeep…'}
      value={place}
      onChange={setPlace}
      options={placeOptions}
    />
  )
  const personField = (
    <PartyField
      kind="person"
      id="person"
      label={kind === 'income' ? 'Who sent it?' : kind === 'giving' ? 'Given to' : 'For or with someone?'}
      placeholder={kind === 'income' ? 'Name of who sent it' : 'Name'}
      value={person}
      onChange={setPerson}
      options={personOptions}
    />
  )

  // in a split edit the people are fixed: shown, not editable
  const withNames = splitEdit && !iOweEdit && (
    <p className="small muted">{`With ${splitIous.map((d) => data.people.find((p) => p.id === d.person_id)?.name ?? 'someone').join(', ')} (the people can’t change on a split)`}</p>
  )

  const othersFields = (
    <>
      {others.map((o, i) => (
        <PartyField
          key={i}
          kind="person"
          id={`person-${i + 2}`}
          label="And"
          placeholder="Name"
          value={o}
          onChange={(d) => setOthers(others.map((x, j) => (j === i ? d : x)))}
          options={personOptions}
        />
      ))}
      {kind !== 'income' && !splitEdit && person.name.trim() && others.length < 9 && (others.length === 0 || others[others.length - 1].name.trim() !== '') && (
        <button type="button" className="btn soft sm" onClick={() => setOthers([...others, emptyParty])}>
          <Glyph name="plus" size={16} /> Someone else too
        </button>
      )}
    </>
  )

  const splitSection = kind === 'expense' && (splitEdit || (!editing && names.length > 0)) && (
    <section className="split-section">
      <label className="switch">
        <input type="checkbox" checked={splitActive} disabled={splitEdit} onChange={(e) => (setSplitOn(e.target.checked), setPayer('me'), setTouched(false), setError(null))} />
        <span className="grow">
          Split it with them
          <span className="hint" style={{ display: 'block' }}>{splitEdit ? 'To undo a split, delete the entry and add it again' : 'Your share is the expense; what the others owe becomes an IOU'}</span>
        </span>
      </label>
      {splitActive && !splitEdit && (
        <div className="chips" role="group" aria-label="Paid by">
          <span className="label split-paid">Paid by</span>
          {['me', ...names].map((n) => (
            <button type="button" key={n} className="chip" aria-pressed={(payerName || 'me') === n} onClick={() => (setPayer(n), setTouched(false), setError(null))}>
              {n === 'me' ? 'Me' : n}
            </button>
          ))}
        </div>
      )}
      {splitActive && shareRows.length > 0 && (
        <div className="split-lines">
          {shareRows.map((r) => (
            <div className="split-line" key={r.key}>
              <label htmlFor={`share-${r.key}`}>{r.label}</label>
              <div className="split-amt">
                <span className="muted">₱</span>
                <input id={`share-${r.key}`} inputMode="decimal" autoComplete="off" value={shown(r.key)} onChange={(e) => setShare(r.key, e.target.value)} placeholder="0" />
              </div>
            </div>
          ))}
          {addsUp && <p className="error small" role="status">{addsUp}</p>}
        </div>
      )}
      {splitActive && splitEdit && iOweEdit && <p className="small muted">Your share is the total above.</p>}
    </section>
  )

  return (
    <form className={`page add-flow${rise ? ' rise' : ''}`} onSubmit={submit} {...swipe}>
      <div className="topbar">
        {stepIx > 0 ? (
          <button type="button" className="icon-btn" aria-label="Back" onClick={() => goTo(stepIx - 1)}>
            <Glyph name="back" size={24} />
          </button>
        ) : (
          <button type="button" className="icon-btn" aria-label="Close" onClick={close}>
            <Glyph name="close" size={24} />
          </button>
        )}
        <p className="title-center">{editing ? (isLoan ? 'Loan payment' : 'Edit entry') : 'New entry'}</p>
        {editing ? (
          <button type="button" className="icon-btn" aria-label="Delete" onClick={remove}>
            <Glyph name="trash" size={20} />
          </button>
        ) : (
          <span style={{ width: 44 }} />
        )}
      </div>

      <ol className="add-steps" style={{ '--n': steps.length } as CSSProperties} aria-label={`Step ${stepIx + 1} of ${steps.length}`}>
        {steps.map((s, i) => (
          <li key={s} className={i < stepIx ? 'done' : i === stepIx ? 'now' : undefined}>
            <button type="button" onClick={() => goTo(i)} aria-current={i === stepIx ? 'step' : undefined}>
              <i aria-hidden="true" />
              <span>{stepLabel(s)}</span>
            </button>
          </li>
        ))}
      </ol>

      {stepIx > 0 && (
        <button type="button" className="add-recap" onClick={() => goTo(0)} aria-label="Change the amount">
          {kindLabel} · <strong className="num">{peso(value ?? 0)}</strong>
          {step === 'where' && kind !== 'transfer' && catName ? ` · ${catName}` : ''}
          <Glyph name="pen" size={14} />
        </button>
      )}

      <div className={`add-step${dir < 0 ? ' back' : ''}`} key={step}>
        {step === 'amount' && (
          <>
            {!isLoan && !splitEdit && (
              <div className="seg" role="group" aria-label="Kind">
                {KINDS.map((k) => (
                  <button type="button" key={k.kind} aria-pressed={kind === k.kind} onClick={() => pickKind(k.kind)}>
                    {k.label}
                  </button>
                ))}
              </div>
            )}
            <div className="amount-entry">
              <label htmlFor="amount" className="eyebrow">{splitEdit ? 'Total' : 'How much?'}</label>
              <div className="row">
                <span className="cur">₱</span>
                <input id="amount" inputMode="decimal" enterKeyHint="next" autoComplete="off" placeholder="0" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus={!editing} style={{ width: `${Math.max(1, amount.length) + 0.6}ch` }} />
              </div>
              {hint}
            </div>
            {!editing && !isLoan && (
              <div className="scan-row">
                <PickPhoto className="scan-btn" onPick={(p) => gotReceipt(p, !amount.trim())} onError={setError}>
                  <Glyph name="camera" size={18} /> Scan a receipt
                </PickPhoto>
                <Link to="/notes?new=1" replace className="add-note-link">
                  <Glyph name="pen" size={16} /> Not money yet? Add a note
                </Link>
              </div>
            )}
            {(reading || heard) && (
              <p className="small muted" role="status" aria-live="polite">
                {reading ? (
                  <span className="reading">KATY is reading the receipt <i /><i /><i /></span>
                ) : (
                  heard
                )}
              </p>
            )}
          </>
        )}

        {step === 'what' && kind !== 'transfer' && (
          <>
            <section>
              <p className="label" style={{ marginBottom: 8 }}>{kind === 'income' ? 'What came in?' : kind === 'giving' ? 'What are you giving to?' : 'What did you spend on?'}</p>
              <CategoryGrid categories={cats} value={categoryId} onChange={(c) => (setCategoryId(c), setError(null))} />
            </section>
            {hint}
            {kind === 'income' ? (
              <>
                {personField}
                {splitEdit ? withNames : othersFields}
                {placeField}
              </>
            ) : (
              <>
                {placeField}
                {!splitEdit && personField}
                {splitEdit ? withNames : othersFields}
                {splitSection}
              </>
            )}
            {noteField}
          </>
        )}

        {step === 'what' && kind === 'transfer' && (
          <>
            <section>
              <p className="label" style={{ marginBottom: 8 }}>From</p>
              <AccountChips accounts={accounts} value={accountId} onChange={setAccountId} balances={bal} label="Account" />
            </section>
            <section>
              <p className="label" style={{ marginBottom: 8 }}>To</p>
              <AccountChips accounts={accounts.filter((a) => a.id !== accountId)} value={toAccountId} onChange={setToAccountId} balances={bal} label="To account" />
            </section>
            {noteField}
          </>
        )}

        {step === 'where' && (
          <>
            {otherPaid && <p className="small muted">{`Paid by ${splitEdit ? (data.people.find((p) => p.id === splitIous[0].person_id)?.name ?? 'someone else') : payerName}: nothing leaves your accounts now`}</p>}
            {kind !== 'transfer' && !otherPaid && (
              <section>
                <p className="label" style={{ marginBottom: 8 }}>{kind === 'income' || kind === 'debt_in' ? 'Into' : 'From'}</p>
                <AccountChips accounts={accounts} value={accountId} onChange={setAccountId} balances={bal} label="Account" />
              </section>
            )}

            {hasParties && !splitActive && (
              <section className="items-section">
                {itemsOpen ? (
                  <>
                    <div className="card-head" style={{ marginBottom: 6 }}>
                      <p className="label">Breakdown</p>
                      {items.length === 0 && (
                        <button type="button" className="link" onClick={() => setItemsOpen(false)}>
                          Never mind
                        </button>
                      )}
                    </div>
                    <ItemsEditor items={items} onChange={(v) => (setItems(v), setError(null))} categories={cats} fallbackCategory={categoryId} total={value ?? 0} onUseSum={(s) => (setAmount(String(s)), setError(null))} />
                  </>
                ) : (
                  <button type="button" className="btn soft block" onClick={() => (setItemsOpen(true), items.length === 0 && setItems([{ key: crypto.randomUUID(), name: '', amount: '', qty: '', category_id: null }]))}>
                    <Glyph name="list" size={18} /> Break down this total
                  </button>
                )}
              </section>
            )}

            {!editing && !isLoan && !otherPaid && (
              <MoneyField
                id="fee"
                label="Fee (optional)"
                value={fee}
                onChange={(v) => (setFee(v), setError(null))}
                hint={kind === 'transfer' ? 'What moving it cost (Wise, InstaPay…). Saved as its own spending from the same account.' : 'A charge on top, like a service or card fee. Saved as its own spending from the same account.'}
              />
            )}

            <DateField label="Date" value={date} onChange={(v) => setDate(v || today())} max={addMonths(today(), 12)} presets={[{ label: 'Today', value: today() }, { label: 'Yesterday', value: addDays(today(), -1) }]} />

            {!splitActive && <label className="switch">
              <input type="checkbox" checked={history} onChange={(e) => setHistory(e.target.checked)} />
              <span className="grow">
                Already in my balance
                <span className="hint" style={{ display: 'block' }}>For past entries: counts in this month’s totals, but won’t change the account’s balance</span>
              </span>
            </label>}

            {!editing && kind !== 'transfer' && !isLoan && !splitActive && (
              <label className="switch">
                <input type="checkbox" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
                <span className="grow">
                  Repeat every month
                  <span className="hint" style={{ display: 'block' }}>Adds it to Bills so Manna reminds you next time</span>
                </span>
              </label>
            )}

            {!isLoan && (
              <div className="receipt-field">
                <button type="button" className="item-pic" aria-label={picture ? 'Change the picture' : 'Choose a picture'} onClick={() => setChoosingPic(true)}>
                  <Picture value={picture} auto={autoPicture('entry', note)} size={44} fallbackIcon="image" />
                </button>
                <div className="grow">
                  <p className="label">Picture</p>
                  <p className="tiny muted">{picture ? 'Shown with this entry in your lists' : 'An icon, logo or photo for this entry'}</p>
                </div>
                <button type="button" className="btn soft sm" onClick={() => setChoosingPic(true)}>
                  {picture ? 'Change' : 'Choose'}
                </button>
                {picture && (
                  <button type="button" className="icon-btn" aria-label="Remove the picture" onClick={() => setPicture(null)}>
                    <Glyph name="trash" size={18} />
                  </button>
                )}
              </div>
            )}
            {choosingPic && <PicturePicker kind="entry" name={note} value={picture} onPick={setPicture} onClose={() => setChoosingPic(false)} />}

            {!isLoan && (
              <div className="receipt-field">
                {receipt || keptPath ? (
                  <Thumb src={receipt?.url} path={receipt ? null : keptPath} size={52} />
                ) : (
                  <span className="tile">
                    <Glyph name="receipt" size={20} />
                  </span>
                )}
                <div className="grow">
                  <p className="label">Receipt</p>
                  <p className="tiny muted">{receipt || keptPath ? 'Tap the photo to see it' : 'Keep a photo with this entry'}</p>
                </div>
                <PickPhoto className="btn soft sm" onPick={(p) => gotReceipt(p, false)} onError={setError}>
                  {receipt || keptPath ? 'Replace' : 'Add photo'}
                </PickPhoto>
                {(receipt || keptPath) && (
                  <button type="button" className="icon-btn" aria-label="Remove the receipt" onClick={() => (setReceipt(null), setKeptPath(null))}>
                    <Glyph name="trash" size={18} />
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <div className="add-foot">
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          {editing && !last && (
            <button type="button" className="btn soft" disabled={busy} onClick={() => void save()}>
              Save
            </button>
          )}
          <button className="btn" disabled={busy}>
            {last ? (editing ? 'Save changes' : (SAVE_LABEL[kind] ?? 'Save')) : 'Continue'}
          </button>
        </div>
      </div>
    </form>
  )
}
