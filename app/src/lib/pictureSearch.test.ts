import { describe, expect, it } from 'vitest'
import { brandByKey } from './brands'
import { brandMatches, iconLabel, iconMatches } from './pictureSearch'

describe('picture search', () => {
  it('matches everything when empty', () => {
    expect(iconMatches('cart', '  ')).toBe(true)
  })
  it('matches icons by name and alias', () => {
    expect(iconMatches('cart', 'car')).toBe(true)
    expect(iconMatches('cart', 'grocer')).toBe(true)
    expect(iconMatches('cart', 'plane')).toBe(false)
  })
  it('matches brands by name and words', () => {
    const b = brandByKey('jollibee')!
    expect(brandMatches(b, 'jolli')).toBe(true)
    expect(brandMatches(b, 'chickenjoy')).toBe(true)
    expect(brandMatches(b, 'kfc')).toBe(false)
  })
})

describe('icon labels', () => {
  it('reads as words', () => {
    expect(iconLabel('ricesack')).toBe('Rice sack')
    expect(iconLabel('lpg')).toBe('LPG tank')
    expect(iconLabel('rice')).toBe('Rice')
    expect(iconLabel('first-aid')).toBe('First aid')
  })
  it('lets the search find an icon by its label', () => {
    expect(iconMatches('ricesack', 'rice sack')).toBe(true)
  })
})
