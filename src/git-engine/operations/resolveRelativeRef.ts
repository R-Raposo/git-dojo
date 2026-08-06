import { resolveHeadCommitId } from './resolveHead'
import type { Commit, CommitId, RepoState } from '../types'

function walkFirstParent(
  repoState: RepoState,
  startId: CommitId,
  steps: number,
): CommitId | undefined {
  let currentId: CommitId | undefined = startId
  for (let i = 0; i < steps; i++) {
    if (currentId === undefined) return undefined
    const commit: Commit | undefined = repoState.commits[currentId]
    if (commit === undefined) return undefined
    currentId = commit.parents[0]
  }
  return currentId
}

/**
 * Resolves `HEAD`, `HEAD~n`, `<branch>~n`, a literal commit id, or a plain
 * branch name to a commit id. Not barrel-exported — same convention as the
 * existing `resolveHead.ts` internal helper. `~n` walks `parents[0]` only
 * (first-parent, matching the "no octopus/criss-cross subtlety" precedent
 * `merge.ts` already sets). The tilde syntax only resolves against `HEAD` or
 * a branch name — `<commitId>~n` (a literal commit id followed by `~n`) is
 * NOT supported and returns `undefined`, even though the bare commit id
 * alone resolves fine.
 */
export function resolveRelativeRef(repoState: RepoState, ref: string): CommitId | undefined {
  const headMatch = /^HEAD(?:~(\d+))?$/.exec(ref)
  if (headMatch !== null) {
    const base = resolveHeadCommitId(repoState)
    if (base === undefined) return undefined
    const steps = headMatch[1] === undefined ? 0 : Number(headMatch[1])
    return walkFirstParent(repoState, base, steps)
  }

  const branchMatch = /^(.+)~(\d+)$/.exec(ref)
  if (branchMatch !== null) {
    const [, branchName, stepsText] = branchMatch
    const base = repoState.branches[branchName]
    if (base === undefined) return undefined
    return walkFirstParent(repoState, base, Number(stepsText))
  }

  if (ref in repoState.commits) return ref
  return repoState.branches[ref]
}
