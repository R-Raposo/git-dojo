import { useCallback, useRef, useState } from 'react'
import { diffCommit } from '../../git-engine'
import type { Commit, CommitId, RepoState } from '../../git-engine'
import CommitDetailPopover from '../CommitDetailPopover/CommitDetailPopover'
import type { Point } from '../CommitDetailPopover/placePopover'
import CommitGraph from '../CommitGraph/CommitGraph'
import { computeGraphLayout } from '../CommitGraph/computeGraphLayout'
import './InspectableCommitGraph.css'

interface Selection {
  commitId: CommitId
  anchor: Point
  /** Changes on every opening, so the popover's content starts fresh. */
  openCount: number
}

interface InspectableCommitGraphProps {
  repoState: RepoState
}

/** An interactive commit graph whose commits open a popover with their details. */
function InspectableCommitGraph({ repoState }: InspectableCommitGraphProps) {
  // Separate from isOpen so the content stays put while the close animates.
  const [selection, setSelection] = useState<Selection | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const openAtPressRef = useRef<CommitId | null>(null)

  const handleClose = useCallback(() => setIsOpen(false), [])

  function handleCommitSelect(commitId: CommitId, anchor: Point) {
    const openAtPress = openAtPressRef.current
    openAtPressRef.current = null
    // The browser has already closed the popover by the time a click arrives,
    // so without this, clicking the open commit would reopen it.
    if (commitId === openAtPress) {
      setIsOpen(false)
      return
    }
    setSelection((previous) => ({
      commitId,
      anchor,
      openCount: (previous?.openCount ?? 0) + 1,
    }))
    setIsOpen(true)
  }

  const commit: Commit | undefined = selection
    ? repoState.commits[selection.commitId]
    : undefined

  return (
    <div
      className="inspectable-commit-graph"
      onPointerDownCapture={() => {
        openAtPressRef.current = isOpen ? (selection?.commitId ?? null) : null
      }}
      onKeyDownCapture={() => {
        openAtPressRef.current = null
      }}
    >
      <CommitGraph
        repoState={repoState}
        interactive
        onCommitSelect={handleCommitSelect}
      />
      {selection && commit && (
        <CommitDetailPopover
          key={selection.openCount}
          isOpen={isOpen}
          anchor={selection.anchor}
          onClose={handleClose}
          commit={commit}
          changes={diffCommit(repoState, commit.id)}
          parents={commit.parents.map((id) => repoState.commits[id])}
          refs={computeGraphLayout(repoState).labels.filter(
            (label) => label.commitId === commit.id,
          )}
        />
      )}
    </div>
  )
}

export default InspectableCommitGraph
