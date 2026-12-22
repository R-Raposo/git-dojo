import { useId, useState } from 'react'
import type { CommandReferenceEntry } from '../../lesson-content'
import CommandReferenceList from './CommandReferenceList'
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
        <CommandReferenceList groups={groups} />
      </div>
    </div>
  )
}

export default CommandReference
