import type { BranchName, RepoState } from '../types'

export function deleteBranch(repoState: RepoState, branchName: BranchName): RepoState {
  if (!(branchName in repoState.branches)) return repoState
  if (repoState.mergeConflict !== undefined) return repoState
  if (repoState.head.type === 'branch' && repoState.head.branchName === branchName) {
    return repoState
  }
  const branches = { ...repoState.branches }
  delete branches[branchName]
  return { ...repoState, branches }
}
