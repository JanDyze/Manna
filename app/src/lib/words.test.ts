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
