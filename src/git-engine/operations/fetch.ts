import type { RepoState } from '../types'

export function fetch(repoState: RepoState): RepoState {
  const origin = repoState.remotes['origin']
  if (origin === undefined) return repoState
  const remoteTrackingBranches = { ...repoState.remoteTrackingBranches }
  for (const [name, commitId] of Object.entries(origin.branches)) {
    remoteTrackingBranches[`origin/${name}`] = commitId
  }
  return {
    ...repoState,
    commits: { ...repoState.commits, ...origin.commits },
    remoteTrackingBranches,
  }
}
