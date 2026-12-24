import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

/**
 * False until `ref`'s element has scrolled meaningfully into the viewport,
 * then true for good. The bottom quarter of the viewport doesn't count, so an
 * element merely peeking over the fold isn't treated as seen. Without
 * IntersectionObserver support, everything counts as seen immediately.
 */
export function useHasBeenInView(ref: RefObject<Element | null>): boolean {
  const [hasBeenInView, setHasBeenInView] = useState(
    () => typeof IntersectionObserver === 'undefined',
  )

  useEffect(() => {
    const element = ref.current
    if (hasBeenInView || !element) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setHasBeenInView(true)
        }
      },
      { rootMargin: '0px 0px -25% 0px' },
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref, hasBeenInView])

  return hasBeenInView
}
