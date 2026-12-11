import { describe, expect, it } from 'vitest'
import { badgesNotReady, missingFunction, missingTable, notMigrated } from './store'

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

describe('saving badges on a database without add_badges', () => {
  it('knows a missing function, from PostgREST or Postgres', () => {
    expect(missingFunction({ code: 'PGRST202', message: 'Could not find the function manna.add_badges(p) in the schema cache' })).toBe(true)
    expect(missingFunction({ code: '42883', message: 'function manna.add_badges(jsonb) does not exist' })).toBe(true)
    expect(missingFunction({ message: 'Could not find the function manna.add_badges(p) in the schema cache' })).toBe(true)
    expect(missingFunction({ code: '42501', message: 'permission denied for function add_badges' })).toBe(false)
    expect(missingFunction(null)).toBe(false)
  })
  it('treats it like a missing column: not ready, so no save, no toast, no retry', () => {
    expect(badgesNotReady({ code: 'PGRST202', message: 'Could not find the function manna.add_badges(p) in the schema cache' })).toBe(true)
    expect(badgesNotReady({ code: '42883', message: 'function manna.add_badges(jsonb) does not exist' })).toBe(true)
    expect(badgesNotReady({ code: 'PGRST204', message: "Could not find the 'badges' column of 'settings' in the schema cache" })).toBe(true)
    expect(badgesNotReady({ message: 'Failed to fetch' })).toBe(false)
    expect(badgesNotReady({ code: '23514', message: 'new row for relation "settings" violates check constraint' })).toBe(false)
  })
})
