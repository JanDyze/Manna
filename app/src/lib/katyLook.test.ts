import { describe, expect, it } from 'vitest'
import raw from '../assets/manna-mascot.svg?raw'
import type { Challenge } from './types'
import { ACCESSORIES, CAPES, dressSvg, effectiveLook, lockedLine, newUnlock, unlocked, winUnlock } from './katyLook'

describe('the wardrobe', () => {
  it('matches the unlock table', () => {
    const at = (key: string) => CAPES.find((c) => c.key === key)?.wins ?? ACCESSORIES.find((a) => a.key === key)?.wins
    expect(CAPES.filter((c) => c.free).map((c) => c.key)).toEqual(['navy', 'olive', 'clay'])
    expect(at('flower')).toBe(1)
    expect(at('teal')).toBe(2)
    expect(at('salakot')).toBe(3)
    expect(at('rose')).toBe(4)
    expect(at('glasses')).toBe(6)
    expect(at('gold')).toBe(8)
    expect(at('headband')).toBe(10)
    expect(at('starpin')).toBe(12)
    expect(at('night')).toBe(15)
    expect(at('crown')).toBe(20)
  })

  it('puts each accessory in its slot', () => {
    const slot = Object.fromEntries(ACCESSORIES.map((a) => [a.key, a.slot]))
    expect(slot).toEqual({ flower: 'head', salakot: 'head', glasses: 'face', headband: 'head', starpin: 'neck', crown: 'head' })
  })
})

describe('unlocked', () => {
  it('has only the free capes before any win', () => {
    expect(unlocked(0)).toEqual({ capes: ['navy', 'olive', 'clay'], accessories: [] })
  })

  it('adds what each win count reaches', () => {
    expect(unlocked(1)).toEqual({ capes: ['navy', 'olive', 'clay'], accessories: ['flower'] })
    expect(unlocked(5)).toEqual({ capes: ['navy', 'olive', 'clay', 'teal', 'rose'], accessories: ['flower', 'salakot'] })
    expect(unlocked(12).accessories).toEqual(['flower', 'salakot', 'glasses', 'headband', 'starpin'])
    expect(unlocked(14).capes).not.toContain('night')
    expect(unlocked(15).capes).toContain('night')
  })

  it('has everything at twenty wins and more', () => {
    expect(unlocked(20).capes).toHaveLength(CAPES.length)
    expect(unlocked(99).accessories).toHaveLength(ACCESSORIES.length)
  })
})

describe('effectiveLook', () => {
  it('keeps what is unlocked', () => {
    expect(effectiveLook({ cape: 'teal', head: 'salakot', face: 'glasses', neck: 'starpin' }, 12)).toEqual({ cape: 'teal', head: 'salakot', face: 'glasses', neck: 'starpin' })
  })

  it('drops what is still locked', () => {
    expect(effectiveLook({ cape: 'night', head: 'crown', face: 'glasses' }, 6)).toEqual({ face: 'glasses' })
  })

  it('drops unknown keys and accessories in the wrong slot', () => {
    expect(effectiveLook({ cape: 'purple', head: 'glasses', face: 'flower', neck: 'nope' }, 99)).toEqual({})
    expect(effectiveLook({ cape: 'olive', hat: 'salakot' } as never, 99)).toEqual({ cape: 'olive' })
  })

  it('is her own look for nothing saved, or junk from an older database', () => {
    expect(effectiveLook(undefined, 5)).toEqual({})
    expect(effectiveLook(null, 5)).toEqual({})
    expect(effectiveLook('olive' as never, 5)).toEqual({})
    expect(effectiveLook([] as never, 5)).toEqual({})
    expect(effectiveLook({ cape: 3 } as never, 5)).toEqual({})
  })

  it('keeps the free capes with no wins', () => {
    expect(effectiveLook({ cape: 'clay', head: 'flower' }, 0)).toEqual({ cape: 'clay' })
  })
})

describe('newUnlock', () => {
  it('names an accessory a win unlocks', () => {
    expect(newUnlock(0, 1)).toBe('And KATY can wear a sampaguita flower now.')
    expect(newUnlock(2, 3)).toBe('And KATY can wear a salakot now.')
    expect(newUnlock(5, 6)).toBe('And KATY can wear round glasses now.')
    expect(newUnlock(19, 20)).toBe('And KATY can wear a crown of olive leaves now.')
  })

  it('names a cape a win unlocks', () => {
    expect(newUnlock(1, 2)).toBe('And KATY has a Teal cape now.')
    expect(newUnlock(14, 15)).toBe('And KATY has a Night-sky cape now.')
  })

  it('is null when the win unlocks nothing', () => {
    expect(newUnlock(4, 5)).toBeNull()
    expect(newUnlock(20, 21)).toBeNull()
    expect(newUnlock(3, 3)).toBeNull()
  })
})

describe('winUnlock', () => {
  const ch = (p: Partial<Challenge>): Challenge => ({ id: 'c', week_start: '2026-12-07', kind: 'log_daily', params: {}, title: 't', target: null, usual: null, status: 'won', saved: 0, reward: 3, finished_at: null, ...p })
  const one = (c: Challenge) => winUnlock([c], c)

  it('says what the win on the card unlocked', () => {
    expect(one(ch({}))).toBe('And KATY can wear a salakot now.')
    expect(one(ch({ reward: 2 }))).toBe('And KATY has a Teal cape now.')
    // last week's win, shown on Monday
    expect(one(ch({ week_start: '2026-11-30' }))).toBe('And KATY can wear a salakot now.')
  })

  it('counts the wins up to its week when the reward is missing', () => {
    const before = [ch({ id: 'a', week_start: '2026-11-30' }), ch({ id: 'b', week_start: '2026-11-23' })]
    const mine = ch({ reward: null })
    expect(winUnlock([mine, ...before], mine)).toBe('And KATY can wear a salakot now.')
    const later = ch({ id: 'z', week_start: '2026-12-14' })
    expect(winUnlock([mine, ...before, later], mine)).toBe('And KATY can wear a salakot now.')
  })

  it('is null for a win that unlocks nothing, a week not won, or no challenge', () => {
    expect(one(ch({ reward: 5 }))).toBeNull()
    expect(one(ch({ status: 'active', reward: null }))).toBeNull()
    expect(one(ch({ status: 'missed', reward: null }))).toBeNull()
    expect(winUnlock([], undefined)).toBeNull()
  })
})

describe('lockedLine', () => {
  it('says how many wins it takes', () => {
    expect(lockedLine(1)).toBe('Win 1 challenge')
    expect(lockedLine(3)).toBe('Win 3 challenges')
  })
})

describe('dressSvg', () => {
  const strip = (s: string) => s.replace(/#2A457E|#1E2C4D/g, '')

  it('leaves her as she is with no look', () => {
    expect(dressSvg(raw, {})).toBe(raw)
  })

  it('changes the cape colour and nothing else', () => {
    const teal = CAPES.find((c) => c.key === 'teal')!
    const out = dressSvg(raw, { cape: 'teal' })
    expect(out).not.toContain('#2A457E')
    expect(out).not.toContain('#1E2C4D')
    expect(out.split(`fill="${teal.colour}"`)).toHaveLength(3) // the flap and the wrap
    expect(strip(out.replaceAll(teal.colour, '').replaceAll(teal.edge, ''))).toBe(strip(raw))
  })

  it('keeps navy as drawn', () => {
    expect(dressSvg(raw, { cape: 'navy' })).toBe(raw)
  })

  it('puts the accessories inside her moving body, after the clasp', () => {
    const out = dressSvg(raw, { head: 'salakot', face: 'glasses', neck: 'starpin' })
    for (const k of ['salakot', 'glasses', 'starpin']) expect(out).toContain(`class="mm-wear mm-wear-${k}"`)
    const clasp = out.indexOf('r="13.5"')
    const wear = out.indexOf('mm-wear')
    expect(wear).toBeGreaterThan(clasp)
    // still inside the last .mm-upper: the three closing tags of upper, squash and move follow
    expect(out.slice(wear).replace(/<!--\/wear-->/g, '')).toMatch(/<\/g>\s*<\/g>\s*<\/g>\s*<\/g>\s*<path class="mm-heart"/)
    // the drawing itself is untouched around them
    expect(out.replace(/\s*<g class="mm-wear[\s\S]*?<!--\/wear-->/g, '')).toBe(raw)
  })

  it('draws a locked or unknown accessory only if asked to: it is effectiveLook that filters', () => {
    expect(dressSvg(raw, { head: 'nope' })).toBe(raw)
  })

  it('scatters stars on the night-sky cape, in both parts', () => {
    const out = dressSvg(raw, { cape: 'night' })
    expect(out.match(/class="mm-stars"/g)).toHaveLength(2)
  })
})
