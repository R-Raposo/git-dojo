import type { FilePath, RepoState } from '../types'

export function add(repoState: RepoState, filePaths: FilePath[]): RepoState {
  const stagingArea = { ...repoState.stagingArea }
  for (const path of filePaths) {
    if (path in repoState.workingDirectory) {
      stagingArea[path] = repoState.workingDirectory[path]
    }
  }
  return { ...repoState, stagingArea }
}
