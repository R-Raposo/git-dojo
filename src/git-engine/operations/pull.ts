import { fetch } from './fetch'
import { isWorkingTreeClean } from './isClean'
import { withPreservedIgnoredFiles } from './isIgnored'
import { mergeHeadWithCommit } from './merge'
import type { RepoState } from '../types'

export function pull(repoState: RepoState): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState
  if (repoState.head.type !== 'branch') return repoState
  if (repoState.remotes['origin'] === undefined) return repoState

  const branchName = repoState.head.branchName
  const fetched = fetch(repoState)
  const trackingId = fetched.remoteTrackingBranches[`origin/${branchName}`]
  if (trackingId === undefined) return fetched

  const oursId = fetched.branches[branchName]
  if (oursId === undefined) {
    const tip = fetched.commits[trackingId]
    if (tip === undefined || !isWorkingTreeClean(fetched)) return fetched
    return {
      ...fetched,
      branches: { ...fetched.branches, [branchName]: trackingId },
      workingDirectory: withPreservedIgnoredFiles(fetched, tip.tree),
      stagingArea: { ...tip.tree },
    }
  }

  return mergeHeadWithCommit(
    fetched,
    trackingId,
    `origin/${branchName}`,
    `Merge branch 'origin/${branchName}'`,
  )
}
