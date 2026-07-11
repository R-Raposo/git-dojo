import type { DiffStatus, FileDiff, RepoState } from '../types'

export function diff(repoState: RepoState): FileDiff[] {
  const { workingDirectory, stagingArea } = repoState
  const result: FileDiff[] = []

  for (const path of Object.keys(stagingArea)) {
    const workingContent = workingDirectory[path]
    const stagedContent = stagingArea[path]
    if (workingContent === stagedContent) continue

    const status: DiffStatus =
      workingContent === undefined ? 'removed' : 'modified'
    result.push({ path, status, workingContent, stagedContent })
  }

  return result
}
