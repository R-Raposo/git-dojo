import { resolveHeadCommitId } from './resolveHead'
import type { Commit, RepoState } from '../types'

export function amend(repoState: RepoState, message?: string): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState

  const tipId = resolveHeadCommitId(repoState)
  if (tipId === undefined) return repoState

  const tip = repoState.commits[tipId]
  const newCommit: Commit = {
    id: crypto.randomUUID(),
    parents: [...tip.parents],
    message: message ?? tip.message,
    timestamp: Date.now(),
    tree: { ...repoState.stagingArea },
  }

  const commits = { ...repoState.commits, [newCommit.id]: newCommit }

  if (repoState.head.type === 'detached') {
    return { ...repoState, commits, head: { type: 'detached', commitId: newCommit.id } }
  }

  const branches = { ...repoState.branches, [repoState.head.branchName]: newCommit.id }
  return { ...repoState, commits, branches }
}
