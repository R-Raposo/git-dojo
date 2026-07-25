import { isWorkingTreeClean } from './isClean'
import { withPreservedIgnoredFiles } from './isIgnored'
import type {
  Commit,
  CommitId,
  CommitMap,
  FilePath,
  FileTree,
  RepoState,
} from '../types'

function collectAncestors(commits: CommitMap, startId: CommitId): Set<CommitId> {
  const seen = new Set<CommitId>()
  const queue = [startId]
  while (queue.length > 0) {
    const id = queue.shift() as CommitId
    if (seen.has(id)) continue
    seen.add(id)
    const commitEntry = commits[id]
    if (commitEntry !== undefined) queue.push(...commitEntry.parents)
  }
  return seen
}

/** True when ancestorId is reachable from descendantId (a commit is its own ancestor). */
export function isAncestor(
  commits: CommitMap,
  ancestorId: CommitId,
  descendantId: CommitId,
): boolean {
  return collectAncestors(commits, descendantId).has(ancestorId)
}

function findMergeBase(
  commits: CommitMap,
  oursId: CommitId,
  theirsId: CommitId,
): CommitId | undefined {
  const theirAncestors = collectAncestors(commits, theirsId)
  const seen = new Set<CommitId>()
  const queue = [oursId]
  while (queue.length > 0) {
    const id = queue.shift() as CommitId
    if (seen.has(id)) continue
    seen.add(id)
    if (theirAncestors.has(id)) return id
    const commitEntry = commits[id]
    if (commitEntry !== undefined) queue.push(...commitEntry.parents)
  }
  return undefined
}

export function merge(repoState: RepoState, name: string): RepoState {
  if (repoState.head.type === 'branch' && name === repoState.head.branchName) {
    return repoState
  }
  const theirsId = repoState.branches[name] ?? repoState.remoteTrackingBranches[name]
  if (theirsId === undefined) return repoState
  return mergeHeadWithCommit(repoState, theirsId, name, `Merge branch '${name}'`)
}

/** Shared merge core used by merge and pull. Not exported from the barrel. */
export function mergeHeadWithCommit(
  repoState: RepoState,
  theirsId: CommitId,
  label: string,
  mergeMessage: string,
): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState
  if (repoState.head.type !== 'branch') return repoState
  const currentBranch = repoState.head.branchName

  const oursId = repoState.branches[currentBranch]
  if (oursId === undefined) return repoState
  const oursCommit = repoState.commits[oursId]
  const theirsCommit = repoState.commits[theirsId]
  if (oursCommit === undefined || theirsCommit === undefined) return repoState
  if (oursId === theirsId) return repoState

  if (!isWorkingTreeClean(repoState)) return repoState

  if (isAncestor(repoState.commits, theirsId, oursId)) return repoState

  if (isAncestor(repoState.commits, oursId, theirsId)) {
    return {
      ...repoState,
      branches: { ...repoState.branches, [currentBranch]: theirsId },
      workingDirectory: withPreservedIgnoredFiles(repoState, theirsCommit.tree),
      stagingArea: { ...theirsCommit.tree },
    }
  }

  const baseId = findMergeBase(repoState.commits, oursId, theirsId)
  const baseTree: FileTree = baseId !== undefined ? repoState.commits[baseId].tree : {}
  const oursTree = oursCommit.tree
  const theirsTree = theirsCommit.tree

  const allPaths = [
    ...new Set([
      ...Object.keys(baseTree),
      ...Object.keys(oursTree),
      ...Object.keys(theirsTree),
    ]),
  ].sort()

  const mergedTree: FileTree = {}
  const conflictedPaths: FilePath[] = []
  for (const path of allPaths) {
    const base = baseTree[path]
    const ours = oursTree[path]
    const theirs = theirsTree[path]
    if (ours === theirs) {
      if (ours !== undefined) mergedTree[path] = ours
    } else if (ours === base) {
      if (theirs !== undefined) mergedTree[path] = theirs
    } else if (theirs === base) {
      if (ours !== undefined) mergedTree[path] = ours
    } else {
      conflictedPaths.push(path)
    }
  }

  if (conflictedPaths.length === 0) {
    const mergeCommit: Commit = {
      id: crypto.randomUUID(),
      parents: [oursId, theirsId],
      message: mergeMessage,
      timestamp: Date.now(),
      tree: mergedTree,
    }
    return {
      ...repoState,
      commits: { ...repoState.commits, [mergeCommit.id]: mergeCommit },
      branches: { ...repoState.branches, [currentBranch]: mergeCommit.id },
      workingDirectory: withPreservedIgnoredFiles(repoState, mergedTree),
      stagingArea: { ...mergedTree },
    }
  }

  const workingDirectory: FileTree = withPreservedIgnoredFiles(repoState, mergedTree)
  const stagingArea: FileTree = { ...mergedTree }
  for (const path of conflictedPaths) {
    const ours = oursTree[path] ?? ''
    const theirs = theirsTree[path] ?? ''
    workingDirectory[path] = `<<<<<<< HEAD\n${ours}=======\n${theirs}>>>>>>> ${label}\n`
    delete stagingArea[path]
  }

  return {
    ...repoState,
    workingDirectory,
    stagingArea,
    mergeConflict: {
      theirBranchName: label,
      theirCommitId: theirsId,
      conflictedPaths,
    },
  }
}
