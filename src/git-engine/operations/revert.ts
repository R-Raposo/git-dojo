import { isWorkingTreeClean } from './isClean'
import { withPreservedIgnoredFiles } from './isIgnored'
import { resolveHeadCommitId, resolveHeadTree } from './resolveHead'
import { resolveRelativeRef } from './resolveRelativeRef'
import { resolveThreeWayTree } from './resolveThreeWayTree'
import type { Commit, FileTree, RepoState } from '../types'

/**
 * Creates a new commit that undoes `target`'s change, leaving `target`
 * itself untouched in history. No-op when: mid-conflict, the working tree
 * isn't clean, `target` doesn't resolve to a known commit, `target` is the
 * root commit (nothing to diff against), or `target` is a merge commit
 * (real git's `-m` disambiguation is out of scope here).
 */
export function revert(repoState: RepoState, target: string): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState
  if (!isWorkingTreeClean(repoState)) return repoState

  const targetId = resolveRelativeRef(repoState, target)
  if (targetId === undefined) return repoState
  const targetCommit = repoState.commits[targetId]
  if (targetCommit === undefined) return repoState
  if (targetCommit.parents.length === 0) return repoState
  if (targetCommit.parents.length > 1) return repoState

  const headId = resolveHeadCommitId(repoState)
  if (headId === undefined) return repoState

  const parentCommit = repoState.commits[targetCommit.parents[0]]
  if (parentCommit === undefined) return repoState

  const headTree = resolveHeadTree(repoState)

  // Reusing merge's three-way shape for the "undo" direction: target's own
  // tree is the base to diff against, the current HEAD tree is "ours", and
  // target's parent tree (what target changed *from*) is "theirs" — so a
  // path that hasn't moved since target gets reverted to its pre-target
  // content, a path target never touched is left alone, and a path that
  // diverged from target's edit in an incompatible way conflicts.
  const { tree: resolvedTree, conflictedPaths } = resolveThreeWayTree(
    targetCommit.tree,
    headTree,
    parentCommit.tree,
  )

  const label = `Revert "${targetCommit.message}"`

  if (conflictedPaths.length === 0) {
    const revertCommit: Commit = {
      id: crypto.randomUUID(),
      parents: [headId],
      message: label,
      timestamp: Date.now(),
      tree: resolvedTree,
    }
    const commits = { ...repoState.commits, [revertCommit.id]: revertCommit }
    const workingDirectory = withPreservedIgnoredFiles(repoState, resolvedTree)
    const stagingArea = { ...resolvedTree }

    if (repoState.head.type === 'detached') {
      return {
        ...repoState,
        commits,
        head: { type: 'detached', commitId: revertCommit.id },
        workingDirectory,
        stagingArea,
      }
    }
    return {
      ...repoState,
      commits,
      branches: { ...repoState.branches, [repoState.head.branchName]: revertCommit.id },
      workingDirectory,
      stagingArea,
    }
  }

  const workingDirectory: FileTree = withPreservedIgnoredFiles(repoState, resolvedTree)
  const stagingArea: FileTree = { ...resolvedTree }
  for (const path of conflictedPaths) {
    const ours = headTree[path] ?? ''
    const theirs = parentCommit.tree[path] ?? ''
    workingDirectory[path] = `<<<<<<< HEAD\n${ours}=======\n${theirs}>>>>>>> ${label}\n`
    delete stagingArea[path]
  }

  return {
    ...repoState,
    workingDirectory,
    stagingArea,
    mergeConflict: {
      operation: 'revert',
      theirBranchName: label,
      // Points at target's *parent* (not target itself): checkoutSide's
      // "--theirs" resolves via this commit's tree, and the ">>>>>>>"
      // marker section above holds parentCommit's content too (the value
      // the revert is trying to restore) — the two must agree, or
      // "checkout --theirs" would silently pick the wrong side.
      theirCommitId: parentCommit.id,
      conflictedPaths,
    },
  }
}
