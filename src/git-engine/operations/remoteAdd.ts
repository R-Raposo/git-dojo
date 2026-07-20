import type { RepoState } from '../types'

export function remoteAdd(repoState: RepoState, name: string): RepoState {
  if (name.length === 0) return repoState
  if (name in repoState.remotes) return repoState
  return {
    ...repoState,
    remotes: { ...repoState.remotes, [name]: { commits: {}, branches: {} } },
  }
}
