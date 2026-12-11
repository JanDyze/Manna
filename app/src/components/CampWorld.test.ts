import { describe, expect, it } from 'vitest'
// Scene first, as the app loads them: Scene -> CampBanner -> CampWorld, whose shapes CampBanner draws on loading
import './Scene'
import { CAMP_SLOTS, campHit } from './CampWorld'

type Box = { x: number; y: number; w: number; h: number }
const meet = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
const all = () => true

describe('tapping the camp', () => {
  it('the spring and the lambs never share a spot', () => {
    const lambs = campHit('lambs', all)
    for (const s of campHit('spring', all)) for (const l of lambs) expect(meet(s, l)).toBe(false)
  })
  it('the spring keeps the part of its patch round the lambs', () => {
    const area = campHit('spring', all).reduce((n, b) => n + b.w * b.h, 0)
    expect(area).toBeGreaterThan(CAMP_SLOTS.spring.w * 30)
  })
  it('before the lambs come, the spring has its whole patch', () => {
    expect(campHit('spring', (k) => k !== 'lambs')).toHaveLength(1)
  })
})
