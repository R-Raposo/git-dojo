import { resolveHeadTree } from './resolveHead'
import type { FilePath, RepoState } from '../types'

export function checkoutSide(
  repoState: RepoState,
  side: 'ours' | 'theirs',
  filePaths: FilePath[],
): RepoState {
  const conflict = repoState.mergeConflict
  if (conflict === undefined) return repoState
  const theirsCommit = repoState.commits[conflict.theirCommitId]
  if (theirsCommit === undefined) return repoState

  const sourceTree = side === 'ours' ? resolveHeadTree(repoState) : theirsCommit.tree
  const workingDirectory = { ...repoState.workingDirectory }
  let changed = false
  for (const path of filePaths) {
    if (!conflict.conflictedPaths.includes(path)) continue
    changed = true
    if (path in sourceTree) {
      workingDirectory[path] = sourceTree[path]
    } else {
      delete workingDirectory[path]
    }
  }
  if (!changed) return repoState
  return { ...repoState, workingDirectory }
}
