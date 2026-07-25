import { resolveHeadTree } from './resolveHead'
import { isIgnoredAndUntracked } from './isIgnored'
import type { FileStatus, RepoState, StatusMap } from '../types'

export function status(repoState: RepoState): StatusMap {
  const committedTree = resolveHeadTree(repoState)
  const { workingDirectory, stagingArea } = repoState
  const allPaths = new Set([
    ...Object.keys(committedTree),
    ...Object.keys(stagingArea),
    ...Object.keys(workingDirectory),
  ])

  const result: StatusMap = {}
  for (const path of allPaths) {
    const workingContent = workingDirectory[path]
    const stagedContent = stagingArea[path]
    const committedContent = committedTree[path]

    let fileStatus: FileStatus
    if (workingContent !== stagedContent) {
      fileStatus =
        stagedContent === undefined && committedContent === undefined
          ? 'untracked'
          : 'modified'
    } else if (stagedContent !== committedContent) {
      fileStatus = 'staged'
    } else {
      fileStatus = 'committed'
    }

    if (fileStatus === 'untracked' && isIgnoredAndUntracked(repoState, path)) continue
    result[path] = fileStatus
  }

  const conflict = repoState.mergeConflict
  if (conflict !== undefined) {
    for (const path of conflict.conflictedPaths) {
      if (stagingArea[path] === undefined) {
        result[path] = 'conflicted'
      }
    }
  }

  return result
}
