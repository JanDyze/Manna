import { describe, expect, it } from 'vitest'
import { missingTable, notMigrated } from './store'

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

describe('writing before the migration', () => {
  it('knows a missing table or column from other failures', () => {
    expect(notMigrated({ code: 'PGRST205', message: "Could not find the table 'manna.challenges' in the schema cache" })).toBe(true)
    expect(notMigrated({ message: 'relation "manna.challenges" does not exist' })).toBe(true)
    expect(notMigrated({ code: 'PGRST204', message: "Could not find the 'katy_look' column of 'settings' in the schema cache" })).toBe(true)
    expect(notMigrated({ message: "Could not find the 'katy_look' column of 'settings' in the schema cache" })).toBe(true)
    expect(notMigrated({ code: '42703', message: 'column "katy_look" of relation "settings" does not exist' })).toBe(true)
    expect(notMigrated({ message: 'Failed to fetch' })).toBe(false)
    expect(notMigrated({ code: '23505', message: 'duplicate key value violates unique constraint' })).toBe(false)
    expect(notMigrated(null)).toBe(false)
  })
})

describe('the badges column', () => {
  it('a missing column is not migrated', () => {
    expect(notMigrated({ code: 'PGRST204', message: "Could not find the 'badges' column of 'settings' in the schema cache" })).toBe(true)
  })
})
