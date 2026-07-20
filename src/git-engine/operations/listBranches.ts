import type { RepoState } from '../types'

export interface BranchListEntry {
  name: string
  isCurrent: boolean
}

export function listBranches(repoState: RepoState): BranchListEntry[] {
  return Object.keys(repoState.branches)
    .sort()
    .map((name) => ({
      name,
      isCurrent:
        repoState.head.type === 'branch' && repoState.head.branchName === name,
    }))
}
