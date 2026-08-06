import { resolveRelativeRef } from './resolveRelativeRef'
import { withPreservedIgnoredFiles } from './isIgnored'
import type { Head, RepoState } from '../types'

export type ResetMode = 'soft' | 'mixed' | 'hard'

export function reset(repoState: RepoState, target: string, mode: ResetMode): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState

  const targetCommitId = resolveRelativeRef(repoState, target)
  if (targetCommitId === undefined) return repoState
  const targetCommit = repoState.commits[targetCommitId]
  if (targetCommit === undefined) return repoState

  const head: Head =
    repoState.head.type === 'detached'
      ? { type: 'detached', commitId: targetCommitId }
      : repoState.head

  const branches =
    repoState.head.type === 'branch'
      ? { ...repoState.branches, [repoState.head.branchName]: targetCommitId }
      : repoState.branches

  if (mode === 'soft') {
    return { ...repoState, head, branches }
  }

  if (mode === 'mixed') {
    return { ...repoState, head, branches, stagingArea: { ...targetCommit.tree } }
  }

  return {
    ...repoState,
    head,
    branches,
    stagingArea: { ...targetCommit.tree },
    workingDirectory: withPreservedIgnoredFiles(repoState, targetCommit.tree),
  }
}
