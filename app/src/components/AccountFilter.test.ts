import { describe, expect, it } from 'vitest'
import { accountFrom, inAccount } from './AccountFilter'
import type { Account, Tx } from '../lib/types'

const tx = (account_id: string, to_account_id: string | null = null) => ({ account_id, to_account_id }) as Tx

describe('Activity for one account', () => {
  it('keeps entries that leave or arrive in the account, transfers on both sides', () => {
    const only = inAccount('gcash')
    expect(only(tx('gcash'))).toBe(true)
    expect(only(tx('bdo', 'gcash'))).toBe(true)
    expect(only(tx('gcash', 'bdo'))).toBe(true)
    expect(only(tx('bdo'))).toBe(false)
  })

  it('keeps everything with no account picked', () => {
    expect(inAccount(null)(tx('bdo'))).toBe(true)
  })

  it('ignores a link to an account that is gone', () => {
    const accounts = [{ id: 'gcash', name: 'GCash' }] as Account[]
    expect(accountFrom(accounts, 'gcash')?.name).toBe('GCash')
    expect(accountFrom(accounts, 'deleted')).toBeUndefined()
    expect(accountFrom(accounts, null)).toBeUndefined()
  })
})
