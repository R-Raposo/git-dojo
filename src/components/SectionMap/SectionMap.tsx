import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import './SectionMap.css'

export interface MapSection {
  /** Id of the section's element on the page. */
  id: string
  label: string
  /** Where the map's link for it goes. */
  to: string
}

interface SectionMapProps {
  sections: readonly MapSection[]
}

/**
 * A small commit-graph-like map pinned to the right edge of the screen: one
 * dot per page section, with the one currently on screen filled in.
 */
function SectionMap({ sections }: SectionMapProps) {
  const [activeId, setActiveId] = useState(sections[0]?.id)

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    // Shrinks the viewport to a thin band across its middle, so the section
    // under the middle of the screen is the active one.
    const observer = new IntersectionObserver(
      (entries) => {
        const entered = entries.find((entry) => entry.isIntersecting)
        if (entered) setActiveId(entered.target.id)
      },
      { rootMargin: '-50% 0px -49% 0px' },
    )
    for (const { id } of sections) {
      const element = document.getElementById(id)
      if (element) observer.observe(element)
    }
    return () => observer.disconnect()
  }, [sections])

  return (
    <nav className="section-map fluid-scale" aria-label="On this page">
      <ul>
        {sections.map(({ id, label, to }) => (
          <li key={id}>
            <Link to={to} aria-current={id === activeId ? 'true' : undefined}>
              <span className="section-map-label">{label}</span>
              <span className="section-map-dot" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}

export default SectionMap
