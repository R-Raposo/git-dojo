import { useId, useState } from 'react'
import type { CommandReferenceEntry } from '../../lesson-content'
import InlineMarkup from '../InlineMarkup/InlineMarkup'
import './CommandReference.css'

interface CommandReferenceProps {
  current: CommandReferenceEntry[]
  earlier: CommandReferenceEntry[]
}

function CommandReference({ current, earlier }: CommandReferenceProps) {
  const [isOpen, setIsOpen] = useState(false)
  const panelId = useId()

  const groups = [
    { heading: 'This lesson', entries: current },
    { heading: 'Earlier lessons', entries: earlier },
  ].filter((group) => group.entries.length > 0)

  if (groups.length === 0) return null

  return (
    <div className="command-reference">
      <button
        type="button"
        className="btn btn-secondary"
        aria-expanded={isOpen}
        aria-controls={panelId}
        onClick={() => setIsOpen((open) => !open)}
      >
        {isOpen ? 'Hide commands' : 'Show commands'}
      </button>
      <div id={panelId} className="command-reference-panel" hidden={!isOpen}>
        {groups.map((group) => (
          <section key={group.heading}>
            <h3 className="command-reference-heading">{group.heading}</h3>
            <ul className="command-reference-list">
              {group.entries.map((entry) => (
                <li key={entry.syntax}>
                  <code className="command-reference-syntax">
                    {entry.syntax}
                  </code>
                  <span className="command-reference-summary">
                    <InlineMarkup text={entry.summary} />
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}

export default CommandReference
