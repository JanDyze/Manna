import { describe, expect, it } from 'vitest'
import { brandByKey } from './brands'
import { brandMatches, iconMatches } from './pictureSearch'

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
