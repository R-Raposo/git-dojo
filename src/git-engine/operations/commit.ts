import { resolveHeadCommitId, resolveHeadTree } from './resolveHead'
import type { Commit, FileTree, RepoState } from '../types'

function fileTreesEqual(a: FileTree, b: FileTree): boolean {
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => a[key] === b[key])
}

export function commit(repoState: RepoState, message: string): RepoState {
  const parentId = resolveHeadCommitId(repoState)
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

  const commits = { ...repoState.commits, [newCommit.id]: newCommit }

  if (repoState.head.type === 'detached') {
    return {
      ...repoState,
      commits,
      head: { type: 'detached', commitId: newCommit.id },
    }
  }

  const branches = {
    ...repoState.branches,
    [repoState.head.branchName]: newCommit.id,
  }
  return { ...repoState, commits, branches }
}
