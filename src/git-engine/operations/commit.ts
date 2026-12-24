import { resolveHeadCommitId, resolveHeadTree } from './resolveHead'
import type { Commit, FileTree, RepoState } from '../types'

function fileTreesEqual(a: FileTree, b: FileTree): boolean {
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => a[key] === b[key])
}

function containsConflictMarkers(tree: FileTree): boolean {
  return Object.values(tree).some((content) =>
    content.split('\n').some((line) => line.startsWith('<<<<<<<')),
  )
}

/** Adds the commit and moves HEAD to it: the current branch, or HEAD itself when detached. */
function advanceHead(repoState: RepoState, newCommit: Commit): RepoState {
  const commits = { ...repoState.commits, [newCommit.id]: newCommit }
  if (repoState.head.type === 'detached') {
    return { ...repoState, commits, head: { type: 'detached', commitId: newCommit.id } }
  }
  return {
    ...repoState,
    commits,
    branches: { ...repoState.branches, [repoState.head.branchName]: newCommit.id },
  }
}

export function commit(repoState: RepoState, message: string): RepoState {
  const parentId = resolveHeadCommitId(repoState)
  const conflict = repoState.mergeConflict

  if (conflict !== undefined) {
    if (parentId === undefined) return repoState
    const allResolved = conflict.conflictedPaths.every(
      (path) => repoState.stagingArea[path] !== undefined,
    )
    if (!allResolved || containsConflictMarkers(repoState.stagingArea)) {
      return repoState
    }
    const concludingCommit: Commit = {
      id: crypto.randomUUID(),
      parents:
        conflict.operation === 'merge' ? [parentId, conflict.theirCommitId] : [parentId],
      message,
      timestamp: Date.now(),
      tree: { ...repoState.stagingArea },
    }
    const workingDirectory = { ...repoState.workingDirectory }
    for (const path of conflict.conflictedPaths) {
      workingDirectory[path] = repoState.stagingArea[path]
    }
    const next: RepoState = { ...advanceHead(repoState, concludingCommit), workingDirectory }
    delete next.mergeConflict
    return next
  }

  const parentTree = resolveHeadTree(repoState)

  if (fileTreesEqual(repoState.stagingArea, parentTree)) {
    return repoState
  }

  const newCommit: Commit = {
    id: crypto.randomUUID(),
    parents: parentId === undefined ? [] : [parentId],
    message,
    timestamp: Date.now(),
    tree: { ...repoState.stagingArea },
  }

  return advanceHead(repoState, newCommit)
}
