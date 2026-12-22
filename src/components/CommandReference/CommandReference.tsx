import { useId, useState } from 'react'
import type { CommandReferenceGroup } from '../../lesson-content'
import CommandReferenceList from './CommandReferenceList'
import './CommandReference.css'

interface CommandReferenceProps {
  groups: CommandReferenceGroup[]
  openSections: readonly string[]
}

function CommandReference({ groups, openSections }: CommandReferenceProps) {
  const [isOpen, setIsOpen] = useState(false)
  const panelId = useId()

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
        <CommandReferenceList groups={groups} openSections={openSections} />
      </div>
    </div>
  )
}

export default CommandReference
