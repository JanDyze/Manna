import { describe, expect, it } from 'vitest'
import { missingTable } from './store'

describe('loading with an older database', () => {
  it('treats only a missing table as missing', () => {
    expect(missingTable({ code: '42P01', message: 'relation "manna.gallery" does not exist' })).toBe(true)
    expect(missingTable({ code: 'PGRST205', message: "Could not find the table 'manna.gallery' in the schema cache" })).toBe(true)
    expect(missingTable({ message: 'relation "manna.gallery" does not exist' })).toBe(true)
    expect(missingTable({ code: '42501', message: 'permission denied for table gallery' })).toBe(false)
    expect(missingTable({ message: 'Failed to fetch' })).toBe(false)
    expect(missingTable(null)).toBe(false)
  })
})
