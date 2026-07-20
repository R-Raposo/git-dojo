import type { RepoState } from '../types'

export function listRemotes(repoState: RepoState): string[] {
  return Object.keys(repoState.remotes).sort()
}
