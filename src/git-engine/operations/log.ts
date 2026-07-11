import { resolveHeadCommitId } from './resolveHead'
import type { Commit, RepoState } from '../types'

export function log(repoState: RepoState): Commit[] {
  const result: Commit[] = []
  let currentId = resolveHeadCommitId(repoState)
  while (currentId !== undefined) {
    const currentCommit = repoState.commits[currentId]
    result.push(currentCommit)
    currentId = currentCommit.parents[0]
  }
  return result
}
