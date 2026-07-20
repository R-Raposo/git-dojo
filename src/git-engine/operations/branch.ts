import { resolveHeadCommitId } from './resolveHead'
import type { BranchName, RepoState } from '../types'

export function branch(repoState: RepoState, branchName: BranchName): RepoState {
  if (branchName.length === 0) return repoState
  if (branchName in repoState.branches) return repoState
  if (repoState.mergeConflict !== undefined) return repoState
  const headCommitId = resolveHeadCommitId(repoState)
  if (headCommitId === undefined) return repoState
  return {
    ...repoState,
    branches: { ...repoState.branches, [branchName]: headCommitId },
  }
}
