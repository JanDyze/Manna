import { describe, expect, it } from 'vitest'
import { flipSign, parseAmount, parseSigned } from './money'

describe('what an account really holds (month-end check)', () => {
  it('takes zero and negatives, which parseAmount refuses', () => {
    expect(parseAmount('0')).toBeNull()
    expect(parseSigned('0')).toBe(0)
    expect(parseSigned('0.00')).toBe(0)
    expect(parseSigned('-0')).toBe(0)
    expect(parseSigned('-1,200')).toBe(-1200)
    expect(parseSigned('−₱850.5')).toBe(-850.5)
    expect(parseSigned('– 40')).toBe(-40)
    expect(parseSigned('1,250.555')).toBe(1250.56)
    expect(parseSigned('.5')).toBe(0.5)
  })

  it('still refuses what is not a number', () => {
    for (const s of ['', '-', '−', 'abc', '12abc', '1-2', '--5', '.']) expect(parseSigned(s)).toBeNull()
  })

  it('reads back the recorded balance that "It matches" fills in', () => {
    expect(parseSigned(String(-5320.4))).toBe(-5320.4)
    expect(parseSigned(String(0))).toBe(0)
  })

  it('flips the sign of what is typed', () => {
    expect(flipSign('850')).toBe('-850')
    expect(flipSign('-850')).toBe('850')
    expect(flipSign('−850')).toBe('850')
    expect(flipSign('')).toBe('-')
    expect(flipSign('-')).toBe('')
  })
})
