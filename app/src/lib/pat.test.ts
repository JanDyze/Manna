import { describe, expect, it } from 'vitest'
import { patDay, patKey, patTap } from './pat'

const run = (times: number[]) => {
  let taps: number[] = []
  return times.map((t) => {
    const r = patTap(taps, t)
    taps = r.taps
    return r.done
  })
}

describe('patting KATY', () => {
  it('seven taps within three seconds make a pat, on the seventh', () => {
    expect(run([0, 300, 600, 900, 1200, 1500, 1800])).toEqual([false, false, false, false, false, false, true])
  })
  it('six are not enough', () => {
    expect(run([0, 300, 600, 900, 1200, 1500]).some(Boolean)).toBe(false)
  })
  it('taps older than three seconds drop out', () => {
    expect(run([0, 500, 1000, 1500, 2000, 2500, 3000]).at(-1)).toBe(false)
    expect(run([0, 500, 1000, 1500, 2000, 2500, 3000, 3400]).at(-1)).toBe(true)
  })
  it('starts counting again after a pat', () => {
    const r = run([0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200, 1300])
    expect(r.filter(Boolean)).toHaveLength(2)
    expect(r[6]).toBe(true)
    expect(r[13]).toBe(true)
  })
  it('single taps now and then never add up', () => {
    expect(run([0, 4000, 8000, 12000, 16000, 20000, 24000]).some(Boolean)).toBe(false)
  })
})

describe('whose pat', () => {
  it('is kept per person on the device', () => {
    expect(patKey('u1')).toBe('manna.badges.pat.u1')
    expect(patKey('u1')).not.toBe(patKey('u2'))
  })
  it('belongs to no one before anyone is known', () => {
    expect(patDay('')).toBe(null)
  })
})
