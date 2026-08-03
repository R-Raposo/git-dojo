import { useEffect, useState } from 'react'

export const MOBILE_BREAKPOINT_PX = 480

function getMobileMediaQuery(): MediaQueryList {
  return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`)
}

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(() => getMobileMediaQuery().matches)

  useEffect(() => {
    const mediaQuery = getMobileMediaQuery()
    setIsMobile(mediaQuery.matches)

    function handleChange(event: MediaQueryListEvent) {
      setIsMobile(event.matches)
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  return isMobile
}
