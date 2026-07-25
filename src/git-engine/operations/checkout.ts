import { isWorkingTreeClean } from './isClean'
import { withPreservedIgnoredFiles } from './isIgnored'
import { resolveHeadCommitId } from './resolveHead'
import type { Head, RepoState } from '../types'

export function checkout(repoState: RepoState, target: string): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState

  const targetBranchCommitId = repoState.branches[target]
  const targetIsBranch = targetBranchCommitId !== undefined
  const targetCommit = targetIsBranch
    ? repoState.commits[targetBranchCommitId]
    : repoState.commits[target]
  if (targetCommit === undefined) return repoState

  if (repoState.head.type === 'branch' && repoState.head.branchName === target) {
    return repoState
  }

  const head: Head = targetIsBranch
    ? { type: 'branch', branchName: target }
    : { type: 'detached', commitId: target }

  if (resolveHeadCommitId(repoState) === targetCommit.id) {
    return { ...repoState, head }
  }

  if (!isWorkingTreeClean(repoState)) return repoState

  return {
    ...repoState,
    head,
    workingDirectory: withPreservedIgnoredFiles(repoState, targetCommit.tree),
    stagingArea: { ...targetCommit.tree },
  }
}
