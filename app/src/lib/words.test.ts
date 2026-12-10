import { describe, expect, it } from 'vitest'
import { mood, type MoodInput } from './words'

const base: MoodInput = {
  hour: 14, name: null, overBudget: false, hasBudget: true, billSoon: null,
  titheDone: false, titheDue: 0, incomeToday: false, firstRun: false,
}

describe('mood: a week-old IOU', () => {
  it('says who still owes me', () => {
    const m = mood({ ...base, staleIou: { person: 'Mike', amount: 250, title: 'Dinner', toMe: true } })
    expect(m.line).toBe('Mike still owes you ₱250 from Dinner.')
    expect(m.action).toBe('think')
  })
  it('says who I still owe', () => {
    expect(mood({ ...base, staleIou: { person: 'Mike', amount: 300, title: 'Lunch', toMe: false } }).line).toBe('You still owe Mike ₱300 from Lunch.')
  })
  it('comes after a bill due in 3 days and before the tithe', () => {
    const iou = { person: 'Mike', amount: 250, title: 'Dinner', toMe: true }
    expect(mood({ ...base, staleIou: iou, billSoon: { title: 'Rent', days: 3 } }).line).toBe('Rent is due in 3 days.')
    expect(mood({ ...base, staleIou: iou, titheDone: true }).line).toContain('Mike still owes')
    expect(mood({ ...base, staleIou: iou, titheDue: 500 }).line).toContain('Mike still owes')
  })
  it('does not beat being over budget', () => {
    expect(mood({ ...base, overBudget: true, staleIou: { person: 'Mike', amount: 1, title: 'x', toMe: true } }).line).toContain('over')
  })
})

describe('mood: weekly challenge', () => {
  it('invites when offers are waiting', () => {
    const m = mood({ ...base, challenge: { state: 'offers' } })
    expect(m).toEqual({ action: 'nod', line: 'New challenges are in. Want one?' })
  })
  it('cheers a win with the item', () => {
    expect(mood({ ...base, challenge: { state: 'won', item: 'goat' } })).toEqual({ action: 'cheer', line: 'We did it! A goat for the camp.' })
    expect(mood({ ...base, challenge: { state: 'won', item: 'omer basket of manna' } }).line).toBe('We did it! An omer basket of manna for the camp.')
    expect(mood({ ...base, challenge: { state: 'won', item: 'two sheep' } }).line).toBe('We did it! Two sheep for the camp.')
    expect(mood({ ...base, challenge: { state: 'won', item: 'lambs' } }).line).toBe('We did it! Lambs for the camp.')
    expect(mood({ ...base, challenge: { state: 'won', item: "Miriam's tambourine" } }).line).toBe("We did it! Miriam's tambourine for the camp.")
  })
  it('says how close it is', () => {
    expect(mood({ ...base, challenge: { state: 'close', line: 'Almost there: 6 of 7 days logged.' } })).toEqual({ action: 'nod', line: 'Almost there: 6 of 7 days logged.' })
    expect(mood({ ...base, challenge: { state: 'close', line: 'One more day and it’s yours: No Starbucks so far.' } }).line).toBe('One more day and it’s yours: No Starbucks so far.')
  })
  it('comes after bills and stale IOUs, before the tithe', () => {
    const challenge = { state: 'offers' as const }
    expect(mood({ ...base, challenge, billSoon: { title: 'Rent', days: 2 } }).line).toBe('Rent is due in 2 days.')
    expect(mood({ ...base, challenge, staleIou: { person: 'Mike', amount: 250, title: 'Dinner', toMe: true } }).line).toContain('Mike still owes')
    expect(mood({ ...base, challenge, titheDone: true, titheDue: 500 }).line).toBe('New challenges are in. Want one?')
    expect(mood({ ...base, challenge, titheDue: 500 }).line).toBe('New challenges are in. Want one?')
  })
})
