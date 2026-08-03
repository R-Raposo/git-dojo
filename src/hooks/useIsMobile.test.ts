import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MOBILE_BREAKPOINT_PX, useIsMobile } from './useIsMobile'

function createMockMediaQueryList(matches: boolean) {
  return {
    matches,
    media: '',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }
}

describe('useIsMobile', () => {
  it('returns false when the viewport is wider than the breakpoint', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(createMockMediaQueryList(false)))

    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(false)

    vi.unstubAllGlobals()
  })

  it('returns true when the viewport starts at or below the breakpoint', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(createMockMediaQueryList(true)))

    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(true)

    vi.unstubAllGlobals()
  })

  it('updates when the media query match state changes (e.g. a resize)', () => {
    const mql = createMockMediaQueryList(false)
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(mql))

    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(false)

    const changeHandler = mql.addEventListener.mock.calls[0][1] as (event: {
      matches: boolean
    }) => void
    act(() => {
      changeHandler({ matches: true })
    })
    expect(result.current).toBe(true)

    vi.unstubAllGlobals()
  })

  it('removes its change listener on unmount', () => {
    const mql = createMockMediaQueryList(false)
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(mql))

    const { unmount } = renderHook(() => useIsMobile())
    const changeHandler = mql.addEventListener.mock.calls[0][1]
    unmount()

    expect(mql.removeEventListener).toHaveBeenCalledWith('change', changeHandler)
    vi.unstubAllGlobals()
  })

  it('queries the media list using the 480px breakpoint', () => {
    const matchMediaSpy = vi.fn().mockReturnValue(createMockMediaQueryList(false))
    vi.stubGlobal('matchMedia', matchMediaSpy)

    renderHook(() => useIsMobile())

    expect(matchMediaSpy).toHaveBeenCalledWith(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`)
    vi.unstubAllGlobals()
  })
})
