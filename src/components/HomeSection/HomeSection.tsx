import { useRef } from 'react'
import type { ReactNode } from 'react'
import { useHasBeenInView } from '../../hooks/useHasBeenInView'
import './HomeSection.css'

interface HomeSectionProps {
  /** Anchor id, so the page can link and scroll to this section. */
  id: string
  title: string
  children: ReactNode
}

/**
 * One full-screen stop on the home page, below the hero. Descendants marked
 * `home-reveal` (plus an optional `home-reveal-1`…`-4` for their turn) fade
 * and rise into place the first time the section is seen.
 */
function HomeSection({ id, title, children }: HomeSectionProps) {
  const sectionRef = useRef<HTMLElement>(null)
  const isRevealed = useHasBeenInView(sectionRef)
  const headingId = `${id}-heading`

  return (
    <section
      ref={sectionRef}
      id={id}
      aria-labelledby={headingId}
      className={
        isRevealed
          ? 'home-section fluid-scale home-section-revealed'
          : 'home-section fluid-scale'
      }
    >
      <h2 id={headingId} tabIndex={-1} className="home-reveal">
        {title}
      </h2>
      {children}
    </section>
  )
}

export default HomeSection
