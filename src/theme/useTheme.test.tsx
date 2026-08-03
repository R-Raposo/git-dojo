import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useTheme } from './useTheme'

afterEach(() => {
  window.localStorage.clear()
  document.documentElement.dataset.theme = ''
})

describe('useTheme', () => {
  it('reads the initial theme from document.documentElement.dataset.theme', () => {
    document.documentElement.dataset.theme = 'dark'
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')
  })

  it('toggleTheme flips the theme and updates the DOM attribute', () => {
    document.documentElement.dataset.theme = 'light'
    const { result } = renderHook(() => useTheme())

    act(() => {
      result.current.toggleTheme()
    })

    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('toggleTheme persists the new theme to localStorage', () => {
    document.documentElement.dataset.theme = 'light'
    const { result } = renderHook(() => useTheme())

    act(() => {
      result.current.toggleTheme()
    })

    expect(window.localStorage.getItem('git-dojo:theme')).toBe('dark')
  })

  it('toggling twice returns to the original theme', () => {
    document.documentElement.dataset.theme = 'light'
    const { result } = renderHook(() => useTheme())

    act(() => {
      result.current.toggleTheme()
      result.current.toggleTheme()
    })

    expect(result.current.theme).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
