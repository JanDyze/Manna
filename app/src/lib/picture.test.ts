import { describe, expect, it } from 'vitest'
import { autoPicture, formatPicture, parsePicture, shownPicture } from './picture'
import { brandFor, BRANDS } from './brands'

describe('picture values', () => {
  it('parses the three shapes and rejects anything else', () => {
    expect(parsePicture('icon:rice')).toEqual({ kind: 'icon', name: 'rice' })
    expect(parsePicture('brand:jollibee')).toEqual({ kind: 'brand', key: 'jollibee' })
    expect(parsePicture('gallery:6f1c2b0e-1d2a-4c3b-9f00-1234567890ab')).toEqual({ kind: 'gallery', id: '6f1c2b0e-1d2a-4c3b-9f00-1234567890ab' })
    for (const bad of [null, undefined, '', 'rice', 'icon:', 'icon:Rice', 'http://x', 'gallery:nope']) expect(parsePicture(bad)).toBeNull()
  })
  it('is strict about the shape', () => {
    expect(parsePicture('gallery:' + '-'.repeat(36))).toBeNull()
    expect(parsePicture('gallery:' + 'a'.repeat(36))).toBeNull()
    expect(parsePicture('iconrice')).toBeNull()
  })
  it('formats back', () => {
    expect(formatPicture({ kind: 'brand', key: 'shell' })).toBe('brand:shell')
  })
})

describe('brands', () => {
  it('has unique keys, short labels and valid colours', () => {
    const keys = BRANDS.map((b) => b.key)
    expect(new Set(keys).size).toBe(keys.length)
    for (const b of BRANDS) {
      expect(b.key).toMatch(/^[a-z0-9-]{1,40}$/)
      if (!b.logo) {
        expect(b.label.length).toBeGreaterThan(0)
        expect(b.label.length).toBeLessThanOrEqual(4)
        expect(b.bg).toMatch(/^#[0-9a-f]{6}$/i)
        expect(b.fg).toMatch(/^#[0-9a-f]{6}$/i)
      }
    }
    expect(BRANDS.length).toBeGreaterThanOrEqual(80)
  })
  it('matches place names by whole words', () => {
    expect(brandFor('Jollibee SM North')?.key).toBe('jollibee')
    expect(brandFor('mcdo')?.key).toBe('mcdonalds')
    expect(brandFor('711 near office')?.key).toBe('seven-eleven')
    expect(brandFor('Seven Eleven')?.key).toBe('seven-eleven')
    expect(brandFor('SM Hypermarket')?.key).toBe('sm-hypermarket')
    expect(brandFor('Shell Magallanes')?.key).toBe('shell')
    expect(brandFor('shellfish stall')).toBeUndefined()
    expect(brandFor('Lola’s sari-sari')).toBeUndefined()
    expect(brandFor('BDO')?.logo).toBeTruthy()
  })
  it('prefers a store over the mall it is in', () => {
    expect(brandFor('Starbucks SM Megamall')?.key).toBe('starbucks')
    expect(brandFor('SM North Edsa')?.key).toBe('sm')
    expect(brandFor('Mercury Drug Robinsons Galleria')?.key).toBe('mercury-drug')
  })
  it('ignores common words unless they start the name', () => {
    expect(brandFor('Aling Maya')).toBeUndefined()
    expect(brandFor('Maya')?.key).toBe('maya')
    expect(brandFor('my pal’s carinderia')).toBeUndefined()
    expect(brandFor('Grab to the office')?.key).toBe('grab')
    expect(brandFor('Lola’s Smart load')).toBeUndefined()
    expect(brandFor('Smart store')?.key).toBe('smart')
    expect(brandFor('Petron EDSA')?.key).toBe('petron')
    expect(brandFor('bili dito sa bahay')).toBeUndefined()
    expect(brandFor('DITO store')?.key).toBe('dito')
  })
  it('keeps tile text readable (contrast at least 3)', () => {
    const lum = (h: string) => {
      const c = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]
    }
    const bad = BRANDS.filter((b) => !b.logo)
      .filter((b) => {
        const [hi, lo] = [lum(b.bg), lum(b.fg)].sort((x, y) => y - x)
        return (hi + 0.05) / (lo + 0.05) < 3
      })
      .map((b) => b.key)
    expect(bad).toEqual([])
  })
})

describe('autoPicture', () => {
  it('gives places their brand and items an icon', () => {
    expect(autoPicture('place', 'Puregold Cubao')).toBe('brand:puregold')
    expect(autoPicture('place', 'Aling Nena')).toBeNull()
    expect(autoPicture('item', 'Rice 5kg')).toBe('icon:ricesack')
    expect(autoPicture('item', null)).toBeNull()
    expect(autoPicture('entry', 'Jollibee')).toBe('icon:chicken')
  })
})

describe('shownPicture', () => {
  const g1 = '7d1c3b9e-2f4a-4c61-9a0e-5b8f2d6c1a01'
  const g2 = '7d1c3b9e-2f4a-4c61-9a0e-5b8f2d6c1a02'
  const canDraw = (p: { kind: string; name?: string; key?: string; id?: string }) =>
    p.kind === 'icon' ? p.name === 'rice' : p.kind === 'brand' ? p.key === 'jollibee' : p.id === g1
  it('draws the value when it can, else auto, else nothing', () => {
    expect(shownPicture(`gallery:${g1}`, 'icon:rice', canDraw)).toEqual({ kind: 'gallery', id: g1 })
    expect(shownPicture(`gallery:${g2}`, 'icon:rice', canDraw)).toEqual({ kind: 'icon', name: 'rice' })
    expect(shownPicture('icon:nope', 'brand:jollibee', canDraw)).toEqual({ kind: 'brand', key: 'jollibee' })
    expect(shownPicture(`gallery:${g2}`, 'brand:nope', canDraw)).toBeNull()
    expect(shownPicture(null, null, canDraw)).toBeNull()
  })
})
