import { useEffect } from 'react'

/** Longer than the browser's own smooth scroll between two sections. */
const STEP_MS = 700
/** A pause this long between wheel events means a new gesture has begun. */
const GESTURE_GAP_MS = 150

/**
 * Makes one wheel or trackpad gesture move the page by exactly one section.
 *
 * CSS scroll snapping alone settles on the *nearest* section, so a single
 * wheel notch on a full-height section just springs back. This only takes over
 * while CSS has snapping switched on (`scroll-snap-type` on the root element),
 * and leaves touch, keyboard and scrollbar scrolling to the browser.
 *
 * `sectionIds` must be a stable reference, in page order.
 */
export function useSectionWheel(sectionIds: readonly string[]): void {
  useEffect(() => {
    let lastEventAt = -Infinity
    let lastStepAt = -Infinity
    let gestureHasStepped = false

    function handleWheel(event: WheelEvent) {
      // Ctrl+wheel is zoom, and a mostly sideways swipe isn't ours either.
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) {
        return
      }
      const snapType = getComputedStyle(document.documentElement).scrollSnapType
      if (!snapType || snapType === 'none') return

      const sections = sectionIds
        .map((id) => document.getElementById(id))
        .filter((element) => element !== null)
      const middle = window.innerHeight / 2
      const current = sections.findIndex(
        (element) => element.getBoundingClientRect().bottom > middle,
      )
      if (current === -1) return

      if (event.timeStamp - lastEventAt > GESTURE_GAP_MS) {
        gestureHasStepped = false
      }
      lastEventAt = event.timeStamp
      const isStepping = event.timeStamp - lastStepAt < STEP_MS
      const goingDown = event.deltaY > 0
      const { top, bottom } = sections[current].getBoundingClientRect()
      const hasMoreToShow = goingDown
        ? bottom > window.innerHeight + 1
        : top < -1
      // A section taller than the screen (large text, say) scrolls normally
      // until its edge is reached.
      if (hasMoreToShow && !isStepping && !gestureHasStepped) return

      event.preventDefault()
      // Trackpads keep sending events after the fingers lift; ignore those.
      if (isStepping || gestureHasStepped) return

      const next = sections[current + (goingDown ? 1 : -1)]
      if (!next) return
      gestureHasStepped = true
      lastStepAt = event.timeStamp
      const reduceMotion = window.matchMedia(
        '(prefers-reduced-motion: reduce)',
      ).matches
      next.scrollIntoView({ behavior: reduceMotion ? 'instant' : 'smooth' })
    }

    window.addEventListener('wheel', handleWheel, { passive: false })
    return () => window.removeEventListener('wheel', handleWheel)
  }, [sectionIds])
}
