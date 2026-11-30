import { describe, expect, it } from 'vitest'
import { autoPicture, formatPicture, parsePicture } from './picture'
import { brandFor, BRANDS } from './brands'

describe('picture values', () => {
  it('parses the three shapes and rejects anything else', () => {
    expect(parsePicture('icon:rice')).toEqual({ kind: 'icon', name: 'rice' })
    expect(parsePicture('brand:jollibee')).toEqual({ kind: 'brand', key: 'jollibee' })
    expect(parsePicture('gallery:6f1c2b0e-1d2a-4c3b-9f00-1234567890ab')).toEqual({ kind: 'gallery', id: '6f1c2b0e-1d2a-4c3b-9f00-1234567890ab' })
    for (const bad of [null, undefined, '', 'rice', 'icon:', 'icon:Rice', 'http://x', 'gallery:nope']) expect(parsePicture(bad)).toBeNull()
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
})

describe('autoPicture', () => {
  it('gives places their brand and items an icon', () => {
    expect(autoPicture('place', 'Puregold Cubao')).toBe('brand:puregold')
    expect(autoPicture('place', 'Aling Nena')).toBeNull()
    expect(autoPicture('item', 'Rice 5kg')).toBe('icon:rice')
    expect(autoPicture('item', null)).toBeNull()
  })
})
