import { resolveHeadTree } from './resolveHead'
import type { RepoState } from '../types'

export function mergeAbort(repoState: RepoState): RepoState {
  if (repoState.mergeConflict === undefined) return repoState
  const headTree = resolveHeadTree(repoState)
  const next: RepoState = {
    ...repoState,
    workingDirectory: { ...headTree },
    stagingArea: { ...headTree },
  }
  delete next.mergeConflict
  return next
}
