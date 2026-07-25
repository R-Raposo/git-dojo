import { withPreservedIgnoredFiles } from './isIgnored'
import type { CommitId, RepoState } from '../types'

export function clone(repoState: RepoState): RepoState {
  const origin = repoState.remotes['origin']
  if (origin === undefined) return repoState
  if (Object.keys(repoState.commits).length > 0) return repoState
  if (Object.keys(repoState.branches).length > 0) return repoState

  const remoteBranchNames = Object.keys(origin.branches).sort()
  if (remoteBranchNames.length === 0) return repoState
  const defaultBranch = 'main' in origin.branches ? 'main' : remoteBranchNames[0]
  const tipId = origin.branches[defaultBranch]
  const tipCommit = origin.commits[tipId]
  if (tipCommit === undefined) return repoState

  const remoteTrackingBranches: Record<string, CommitId> = {}
  for (const name of remoteBranchNames) {
    remoteTrackingBranches[`origin/${name}`] = origin.branches[name]
  }

  return {
    ...repoState,
    commits: { ...origin.commits },
    branches: { [defaultBranch]: tipId },
    head: { type: 'branch', branchName: defaultBranch },
    workingDirectory: withPreservedIgnoredFiles(repoState, tipCommit.tree),
    stagingArea: { ...tipCommit.tree },
    remoteTrackingBranches,
  }
}
