import { describe, expect, it } from 'vitest'
import { resolveInitialTheme } from './resolveInitialTheme'
import type { ThemeStore } from './types'

function storeReturning(theme: 'light' | 'dark' | null): ThemeStore {
  return { getTheme: () => theme, setTheme: () => {} }
}

describe('resolveInitialTheme', () => {
  it('uses the stored theme when one is present, regardless of system preference', () => {
    expect(resolveInitialTheme(storeReturning('light'), true)).toBe('light')
    expect(resolveInitialTheme(storeReturning('dark'), false)).toBe('dark')
  })

  it('falls back to dark when nothing is stored and the system prefers dark', () => {
    expect(resolveInitialTheme(storeReturning(null), true)).toBe('dark')
  })

  it('falls back to light when nothing is stored and the system does not prefer dark', () => {
    expect(resolveInitialTheme(storeReturning(null), false)).toBe('light')
  })
})
