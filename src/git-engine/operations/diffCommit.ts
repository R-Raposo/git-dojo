import type { Commit, CommitId, FilePath, FileTree, RepoState } from '../types'

export type CommitFileChangeStatus = 'added' | 'modified' | 'deleted'

export interface CommitFileChange {
  path: FilePath
  status: CommitFileChangeStatus
}

/**
 * The files a commit changed relative to its first parent, sorted by path.
 * A root commit is compared with an empty tree, so all its files are added.
 */
export function diffCommit(
  repoState: RepoState,
  commitId: CommitId,
): CommitFileChange[] {
  const commit: Commit | undefined = repoState.commits[commitId]
  if (commit === undefined) return []

  const tree = commit.tree
  const parent: Commit | undefined = repoState.commits[commit.parents[0]]
  const parentTree: FileTree = parent === undefined ? {} : parent.tree

  const paths = new Set([...Object.keys(parentTree), ...Object.keys(tree)])
  const changes: CommitFileChange[] = []
  for (const path of [...paths].sort()) {
    const before: string | undefined = parentTree[path]
    const after: string | undefined = tree[path]
    if (before === after) continue
    changes.push({
      path,
      status:
        before === undefined
          ? 'added'
          : after === undefined
            ? 'deleted'
            : 'modified',
    })
  }
  return changes
}
