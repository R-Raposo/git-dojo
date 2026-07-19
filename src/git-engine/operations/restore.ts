import { resolveHeadTree } from './resolveHead'
import type { FilePath, RepoState } from '../types'

export function restore(repoState: RepoState, filePaths: FilePath[]): RepoState {
  const headTree = resolveHeadTree(repoState)
  const stagingArea = { ...repoState.stagingArea }
  for (const path of filePaths) {
    if (path in headTree) {
      stagingArea[path] = headTree[path]
    } else {
      delete stagingArea[path]
    }
  }
  return { ...repoState, stagingArea }
}
