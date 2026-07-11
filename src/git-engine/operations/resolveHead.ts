import type { CommitId, FileTree, RepoState } from '../types'

export function resolveHeadCommitId(
  repoState: RepoState,
): CommitId | undefined {
  if (repoState.head.type === 'detached') {
    return repoState.head.commitId
  }
  return repoState.branches[repoState.head.branchName]
}

export function resolveHeadTree(repoState: RepoState): FileTree {
  const commitId = resolveHeadCommitId(repoState)
  if (commitId === undefined) return {}
  return repoState.commits[commitId].tree
}
