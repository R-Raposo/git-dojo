import { resolveHeadCommitId } from './resolveHead'
import type { RepoState } from '../types'

export function tag(repoState: RepoState, tagName: string, target?: string): RepoState {
  if (tagName.length === 0) return repoState
  if (repoState.mergeConflict !== undefined) return repoState
  if (repoState.tags !== undefined && tagName in repoState.tags) return repoState

  let commitId: string | undefined
  if (target === undefined) {
    commitId = resolveHeadCommitId(repoState)
  } else if (target in repoState.branches) {
    commitId = repoState.branches[target]
  } else if (target in repoState.commits) {
    commitId = target
  }
  if (commitId === undefined) return repoState

  return {
    ...repoState,
    tags: { ...repoState.tags, [tagName]: commitId },
  }
}
