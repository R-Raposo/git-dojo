import type { CommandReferenceGroup } from '../../lesson-content'
import InlineMarkup from '../InlineMarkup/InlineMarkup'
import './CommandReferenceList.css'

interface CommandReferenceListProps {
  groups: CommandReferenceGroup[]
  /** Ids of the groups that start expanded; the player can toggle any of them. */
  openSections: readonly string[]
}

function CommandReferenceList({
  groups,
  openSections,
}: CommandReferenceListProps) {
  return (
    <div className="command-reference-sections">
      {groups.map((group) => (
        // `open` only seeds the state: React leaves the DOM alone while the
        // prop is unchanged, so the player's own toggling survives re-renders.
        <details
          key={group.id}
          className="command-reference-section"
          open={openSections.includes(group.id)}
        >
          <summary className="command-reference-section-header">
            <h3 className="command-reference-heading">{group.heading}</h3>
            <span className="command-reference-count">
              {group.entries.length}
              <span className="sr-only">
                {group.entries.length === 1 ? ' command' : ' commands'}
              </span>
            </span>
          </summary>
          <ul className="command-reference-list">
            {group.entries.map((entry) => (
              <li key={entry.syntax}>
                <code className="command-reference-syntax">{entry.syntax}</code>
                <span className="command-reference-summary">
                  <InlineMarkup text={entry.summary} />
                </span>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  )
}

export default CommandReferenceList
