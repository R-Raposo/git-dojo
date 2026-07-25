import type { BranchName, RepoState, Remote } from '../types'

function omitKey<T extends Record<string, unknown>>(obj: T, key: string): T {
  return Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key)) as T
}

/** Deletes `branchName` from the simulated `origin` remote and its local remote-tracking ref.
 * No-op if there is no `origin` remote, or if it doesn't have this branch.
 * Never touches local branches/commits/HEAD, and never prunes `origin.commits` — this
 * engine doesn't model GC, so now-unreachable commit objects simply persist, same as
 * everywhere else (e.g. after a merge --abort). */
export function deleteRemoteBranch(repoState: RepoState, branchName: BranchName): RepoState {
  const origin = repoState.remotes['origin']
  if (origin === undefined) return repoState
  if (!(branchName in origin.branches)) return repoState

  const updatedOrigin: Remote = {
    commits: origin.commits,
    branches: omitKey(origin.branches, branchName),
  }
  return {
    ...repoState,
    remotes: { ...repoState.remotes, origin: updatedOrigin },
    remoteTrackingBranches: omitKey(repoState.remoteTrackingBranches, `origin/${branchName}`),
  }
}
