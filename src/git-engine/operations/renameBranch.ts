import type { BranchName, Head, RepoState } from '../types'

export function renameBranch(
  repoState: RepoState,
  oldName: BranchName,
  newName: BranchName,
): RepoState {
  if (newName.length === 0) return repoState
  if (!(oldName in repoState.branches)) return repoState
  if (newName in repoState.branches) return repoState
  if (repoState.mergeConflict !== undefined) return repoState

  const branches = { ...repoState.branches }
  const commitId = branches[oldName]
  delete branches[oldName]
  branches[newName] = commitId

  const headOnRenamedBranch =
    repoState.head.type === 'branch' && repoState.head.branchName === oldName
  const head: Head = headOnRenamedBranch
    ? { type: 'branch', branchName: newName }
    : repoState.head

  return { ...repoState, branches, head }
}
