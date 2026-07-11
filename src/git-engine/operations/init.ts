import { createEmptyRepo } from '../createEmptyRepo'
import type { BranchName, RepoState } from '../types'

export function init(
  repoState: RepoState,
  initialBranchName: BranchName = 'main',
): RepoState {
  return {
    ...createEmptyRepo(initialBranchName),
    workingDirectory: repoState.workingDirectory,
  }
}
