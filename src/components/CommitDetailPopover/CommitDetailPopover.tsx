import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import type {
  Commit,
  CommitFileChange,
  CommitFileChangeStatus,
} from '../../git-engine'
import type {
  GraphLabel,
  GraphLabelKind,
} from '../CommitGraph/computeGraphLayout'
import CommitHash from './CommitHash'
import { clampToViewport, placePopover } from './placePopover'
import type { Point, Position } from './placePopover'
import './CommitDetailPopover.css'

const STATUS_LABELS: Record<CommitFileChangeStatus, string> = {
  added: 'Added',
  modified: 'Modified',
  deleted: 'Deleted',
}

const REF_LABELS: Record<GraphLabelKind, string> = {
  branch: 'Branch',
  'remote-tracking': 'Remote branch',
  tag: 'Tag',
  head: 'Your current position',
}

interface CommitDetailPopoverProps {
  isOpen: boolean
  /** Viewport point to open beside. */
  anchor: Point
  onClose: () => void
  commit: Commit
  changes: CommitFileChange[]
  /** Resolved parent commits, first parent first. */
  parents: Commit[]
  refs: GraphLabel[]
}

/** Give it a new `key` per opening, so details and copy feedback start fresh. */
function CommitDetailPopover({
  isOpen,
  anchor,
  onClose,
  commit,
  changes,
  parents,
  refs,
}: CommitDetailPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const filesId = useId()

  useLayoutEffect(() => {
    const popover = popoverRef.current
    if (!popover) return
    if (!isOpen) {
      popover.togglePopover(false)
      return
    }

    // offsetWidth/offsetHeight ignore the opening scale animation.
    const size = () => ({
      width: popover.offsetWidth,
      height: popover.offsetHeight,
    })
    const viewport = () => ({
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
    })
    let position: Position
    function moveTo(next: Position) {
      position = next
      popover!.style.left = `${next.left}px`
      popover!.style.top = `${next.top}px`
      popover!.style.transformOrigin = `${anchor.x - next.left}px ${anchor.y - next.top}px`
    }

    popover.togglePopover(true)
    moveTo(placePopover(anchor, size(), viewport()))
    popover.focus({ preventScroll: true })

    // Expanding the details makes the popover taller. Nudge it back on
    // screen, but never flip sides under the player's pointer.
    const observer = new ResizeObserver(() =>
      moveTo(clampToViewport(position, size(), viewport())),
    )
    observer.observe(popover)
    return () => observer.disconnect()
  }, [isOpen, anchor])

  // The browser also closes the popover itself: outside click, Escape, or
  // another popover opening.
  useEffect(() => {
    const popover = popoverRef.current
    if (!popover) return
    function handleToggle(event: Event) {
      if ((event as ToggleEvent).newState === 'closed') onClose()
    }
    popover.addEventListener('toggle', handleToggle)
    return () => popover.removeEventListener('toggle', handleToggle)
  }, [onClose])

  // The anchor stops lining up once the page moves. Element scrolling does
  // not bubble to window, so scrolling inside the popover keeps it open.
  useEffect(() => {
    if (!isOpen) return
    window.addEventListener('resize', onClose)
    window.addEventListener('scroll', onClose)
    return () => {
      window.removeEventListener('resize', onClose)
      window.removeEventListener('scroll', onClose)
    }
  }, [isOpen, onClose])

  return (
    <div
      ref={popoverRef}
      popover="auto"
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="commit-detail"
    >
      <div className="commit-detail-panel">
        <header className="commit-detail-header">
          <div className="commit-detail-heading">
            <p className="commit-detail-label">Commit message</p>
            <h2 id={titleId} className="commit-detail-title">
              {commit.message}
            </h2>
          </div>
          <button
            type="button"
            className="commit-detail-icon-button"
            aria-label="Close"
            title="Close"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                d="M6 6l12 12M18 6L6 18"
              />
            </svg>
          </button>
        </header>
        <div className="commit-detail-body">
          <section>
            <h3 className="commit-detail-label">Commit hash</h3>
            <CommitHash hash={commit.id} />
          </section>
          <section>
            <h3 id={filesId} className="commit-detail-label">
              Changed files
            </h3>
            {parents.length > 1 && (
              <p className="commit-detail-note">
                {`Compared with the first parent, ${parents[0].message}.`}
              </p>
            )}
            {changes.length === 0 ? (
              <p className="commit-detail-note">No files changed.</p>
            ) : (
              <ul aria-labelledby={filesId} className="commit-detail-list">
                {changes.map((change) => (
                  <li key={change.path} className="commit-detail-row">
                    <code className="commit-detail-code">{change.path}</code>
                    <span
                      className={`commit-detail-status commit-detail-status-${change.status}`}
                    >
                      {STATUS_LABELS[change.status]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <details className="commit-detail-more">
            <summary className="commit-detail-more-header">Details</summary>
            <div className="commit-detail-more-body">
              <section>
                <h3 className="commit-detail-label">
                  {parents.length > 1 ? 'Parent commits' : 'Parent commit'}
                </h3>
                {parents.length === 0 ? (
                  <p className="commit-detail-note">
                    None. This is the first commit.
                  </p>
                ) : (
                  <ul className="commit-detail-list">
                    {parents.map((parent) => (
                      <li key={parent.id}>
                        <div>{parent.message}</div>
                        <div className="commit-detail-note">
                          {'Hash '}
                          <code className="commit-detail-code">
                            {parent.id}
                          </code>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section>
                <h3 className="commit-detail-label">Pointing here</h3>
                {refs.length === 0 ? (
                  <p className="commit-detail-note">
                    No branches or tags point here.
                  </p>
                ) : (
                  <ul className="commit-detail-list">
                    {refs.map((ref) => (
                      <li
                        key={`${ref.kind}-${ref.text}`}
                        className="commit-detail-row"
                      >
                        <code className="commit-detail-code">{ref.text}</code>
                        <span className="commit-detail-status">
                          {REF_LABELS[ref.kind]}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </details>
        </div>
      </div>
    </div>
  )
}

export default CommitDetailPopover
