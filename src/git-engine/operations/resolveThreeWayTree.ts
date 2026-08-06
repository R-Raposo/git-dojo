import type { FilePath, FileTree } from '../types'

export interface ThreeWayResolution {
  tree: FileTree
  conflictedPaths: FilePath[]
}

/**
 * Generic per-path three-way tree compare/resolve. Shared by `merge`
 * (`base` = the merge-base commit's tree, `ours`/`theirs` = each branch
 * tip's tree) and `revert` (`base` = the reverted commit's own tree,
 * `ours` = the current HEAD tree, `theirs` = the reverted commit's parent
 * tree — the "undo" direction). Not barrel-exported, same convention as
 * `resolveHead.ts`.
 */
export function resolveThreeWayTree(
  base: FileTree,
  ours: FileTree,
  theirs: FileTree,
): ThreeWayResolution {
  const allPaths = [
    ...new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)]),
  ].sort()

  const tree: FileTree = {}
  const conflictedPaths: FilePath[] = []
  for (const path of allPaths) {
    const baseValue = base[path]
    const oursValue = ours[path]
    const theirsValue = theirs[path]
    if (oursValue === theirsValue) {
      if (oursValue !== undefined) tree[path] = oursValue
    } else if (oursValue === baseValue) {
      if (theirsValue !== undefined) tree[path] = theirsValue
    } else if (theirsValue === baseValue) {
      if (oursValue !== undefined) tree[path] = oursValue
    } else {
      conflictedPaths.push(path)
    }
  }
  return { tree, conflictedPaths }
}
