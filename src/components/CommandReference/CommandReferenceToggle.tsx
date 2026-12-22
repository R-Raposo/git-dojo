import './CommandReferenceToggle.css'

interface CommandReferenceToggleProps {
  isOpen: boolean
  /** Id of the element this button shows and hides. */
  panelId: string
  onToggle: () => void
}

function CommandReferenceToggle({
  isOpen,
  panelId,
  onToggle,
}: CommandReferenceToggleProps) {
  const label = isOpen ? 'Hide commands' : 'Show commands'

  return (
    <button
      type="button"
      className="command-reference-toggle"
      aria-label={label}
      title={label}
      aria-expanded={isOpen}
      aria-controls={panelId}
      onClick={onToggle}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M12 6.5C10 5 7 4.5 3 4.5v14c4 0 7 .5 9 2 2-1.5 5-2 9-2v-14c-4 0-7 .5-9 2zM12 6.5v14"
        />
      </svg>
    </button>
  )
}

export default CommandReferenceToggle
