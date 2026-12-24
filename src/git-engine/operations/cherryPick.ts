import { isWorkingTreeClean } from './isClean'
import { withPreservedIgnoredFiles } from './isIgnored'
import { isAncestor } from './merge'
import { resolveHeadCommitId, resolveHeadTree } from './resolveHead'
import { resolveRelativeRef } from './resolveRelativeRef'
import { resolveThreeWayTree } from './resolveThreeWayTree'
import type { Commit, FileTree, RepoState } from '../types'

/**
 * Creates a new commit on HEAD that carries `target`'s change, keeping
 * `target`'s original commit message. No-op when: mid-conflict, the working
 * tree isn't clean, `target` doesn't resolve to a known commit, `target` is
 * a merge commit (real git's `-m` disambiguation is out of scope here), or
 * `target` is already an ancestor of HEAD (nothing to pick).
 */
export function cherryPick(repoState: RepoState, target: string): RepoState {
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

  if (isAncestor(repoState.commits, targetId, headId)) return repoState

  const parentCommit = repoState.commits[targetCommit.parents[0]]
  if (parentCommit === undefined) return repoState

  const headTree = resolveHeadTree(repoState)

  // Same three-tree shape as revert's inverse-patch, applied forward:
  // target's own parent tree is the base to diff against, target's tree is
  // "theirs" (the change being replayed), and the current HEAD tree is
  // "ours" — so a path target changed gets that change applied onto HEAD, a
  // path target never touched is left alone, and a path that diverged from
  // target's edit in an incompatible way conflicts.
  const { tree: resolvedTree, conflictedPaths } = resolveThreeWayTree(
    parentCommit.tree,
    headTree,
    targetCommit.tree,
  )

  const label = targetCommit.message

  if (conflictedPaths.length === 0) {
    const pickedCommit: Commit = {
      id: crypto.randomUUID(),
      parents: [headId],
      message: label,
      timestamp: Date.now(),
      tree: resolvedTree,
    }
    const commits = { ...repoState.commits, [pickedCommit.id]: pickedCommit }
    const workingDirectory = withPreservedIgnoredFiles(repoState, resolvedTree)
    const stagingArea = { ...resolvedTree }

    if (repoState.head.type === 'detached') {
      return {
        ...repoState,
        commits,
        head: { type: 'detached', commitId: pickedCommit.id },
        workingDirectory,
        stagingArea,
      }
    }
    return {
      ...repoState,
      commits,
      branches: { ...repoState.branches, [repoState.head.branchName]: pickedCommit.id },
      workingDirectory,
      stagingArea,
    }
  }

  const workingDirectory: FileTree = withPreservedIgnoredFiles(repoState, resolvedTree)
  const stagingArea: FileTree = { ...resolvedTree }
  for (const path of conflictedPaths) {
    const ours = headTree[path] ?? ''
    const theirs = targetCommit.tree[path] ?? ''
    workingDirectory[path] = `<<<<<<< HEAD\n${ours}=======\n${theirs}>>>>>>> ${label}\n`
    delete stagingArea[path]
  }

  return {
    ...repoState,
    workingDirectory,
    stagingArea,
    mergeConflict: {
      operation: 'cherry-pick',
      theirBranchName: label,
      theirCommitId: targetId,
      conflictedPaths,
    },
  }
}
