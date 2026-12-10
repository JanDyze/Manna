import { afterEach, describe, expect, it, vi } from 'vitest'
import { sharedLook } from './sharedLook'

describe('sharedLook', () => {
  afterEach(() => sharedLook.set({}))

  it('starts as her own look', () => {
    expect(sharedLook.get()).toEqual({})
  })

  it('tells subscribers when the look changes, and stops when they leave', () => {
    const heard = vi.fn()
    const leave = sharedLook.subscribe(heard)
    sharedLook.set({ cape: 'rose', head: 'salakot' })
    expect(sharedLook.get()).toEqual({ cape: 'rose', head: 'salakot' })
    expect(heard).toHaveBeenCalledTimes(1)
    leave()
    sharedLook.set({ cape: 'teal' })
    expect(heard).toHaveBeenCalledTimes(1)
    expect(sharedLook.get()).toEqual({ cape: 'teal' })
  })

  it('keeps the same value (and stays quiet) when the look is the same', () => {
    const heard = vi.fn()
    sharedLook.set({ cape: 'rose' })
    const before = sharedLook.get()
    const leave = sharedLook.subscribe(heard)
    sharedLook.set({ cape: 'rose' })
    expect(sharedLook.get()).toBe(before)
    expect(heard).not.toHaveBeenCalled()
    leave()
  })
})
