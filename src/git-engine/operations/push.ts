import { isAncestor } from './merge'
import type { BranchName, RepoState, Remote } from '../types'

export function push(repoState: RepoState, branchName?: BranchName): RepoState {
  const origin = repoState.remotes['origin']
  if (origin === undefined) return repoState
  const branch =
    branchName ??
    (repoState.head.type === 'branch' ? repoState.head.branchName : undefined)
  if (branch === undefined) return repoState
  const localTip = repoState.branches[branch]
  if (localTip === undefined) return repoState

  const remoteTip = origin.branches[branch]
  if (remoteTip !== undefined) {
    if (remoteTip === localTip) return repoState
    if (
      !(remoteTip in repoState.commits) ||
      !isAncestor(repoState.commits, remoteTip, localTip)
    ) {
      return repoState
    }
  }

  const updatedOrigin: Remote = {
    commits: { ...origin.commits, ...repoState.commits },
    branches: { ...origin.branches, [branch]: localTip },
  }
  return {
    ...repoState,
    remotes: { ...repoState.remotes, origin: updatedOrigin },
    remoteTrackingBranches: {
      ...repoState.remoteTrackingBranches,
      [`origin/${branch}`]: localTip,
    },
  }
}
