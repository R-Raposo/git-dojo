import type { CommandReferenceGroup } from '../../lesson-content'
import InlineMarkup from '../InlineMarkup/InlineMarkup'
import './CommandReferenceList.css'

interface CommandReferenceListProps {
  groups: CommandReferenceGroup[]
}

function CommandReferenceList({ groups }: CommandReferenceListProps) {
  return (
    <>
      {groups.map((group) => (
        <section key={group.heading}>
          <h3 className="command-reference-heading">{group.heading}</h3>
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
        </section>
      ))}
    </>
  )
}

export default CommandReferenceList
