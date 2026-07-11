import type { BranchName, RepoState } from './types'

export function createEmptyRepo(
  initialBranchName: BranchName = 'main',
): RepoState {
  return {
    commits: {},
    branches: {},
    head: { type: 'branch', branchName: initialBranchName },
    workingDirectory: {},
    stagingArea: {},
    remotes: {},
    remoteTrackingBranches: {},
  }
}
