# Goal-State Challenge Validator — Design Spec

**Date:** 2026-07-18
**Status:** Approved for planning
**Implements:** GitHub issue #8 ("Implement goal-state challenge validator")

## Summary

A structural, order-independent comparison between the current `RepoState` and a lesson's `TargetStateDescriptor`, used to grade open-ended goal-state challenges (the fourth beat of a Concept Lesson). Implements the `ValidateGoalState` contract already defined in `src/validation/types.ts` (issue #6).

## Goals

- Implement `validateGoalState`, a concrete function conforming to `ValidateGoalState`: given a `RepoState` and a `TargetStateDescriptor`, return whether the repo state satisfies the target.
- Correctly pass multiple distinct valid command sequences that reach the same target state (the check is structural, not sequence-dependent).
- Correctly fail states that differ from target: wrong branch tip contents, wrong HEAD position, missing target branches.
- Unit tests covering both World-1-shaped (single branch, linear commits) and World-2-shaped (multiple branches) target states, per #8's acceptance criteria.

## Non-Goals (out of scope for this spec)

- Any UI wiring (challenge screen, pass/fail display, retry UX) — future issue, same as #26 is for the walkthrough validator.
- Comparing commit IDs, parent-chain shape, commit count, or commit messages — `TargetBranchDescriptor` only carries `tree` (tip file contents), a limit already fixed by issue #6's schema, unchanged here.
- Requiring a specific commit for a `{type: 'detached'}` HEAD target — the existing `TargetHeadDescriptor` schema (issue #6) has no `commitId` field for the detached case; a goal state can only require "HEAD is detached at all," not "detached at commit X." Widening this schema is out of scope for this issue.
- Actually authoring `branch`/`checkout`/`merge` engine operations — those don't exist yet (World 2, later issues). World-2-shaped test fixtures are hand-built `RepoState` literals with multiple branch entries, not the output of real branching operations.

## Design

### File structure

```
src/validation/
  types.ts                — (existing, from #6) ValidateWalkthroughStep, ValidateGoalState
  validateGoalState.ts     — implements ValidateGoalState
  validateGoalState.test.ts
  index.ts                 — barrel, adds the new export
```

### `validateGoalState`

```ts
import type { RepoState, FileTree } from '../git-engine'
import type { TargetStateDescriptor } from '../lesson-content'
import type { ValidateGoalState } from './types'

function treesEqual(actual: FileTree, expected: FileTree): boolean {
  const actualKeys = Object.keys(actual)
  const expectedKeys = Object.keys(expected)
  if (actualKeys.length !== expectedKeys.length) return false
  return expectedKeys.every((path) => actual[path] === expected[path])
}

export const validateGoalState: ValidateGoalState = (repoState, target) => {
  for (const [branchName, descriptor] of Object.entries(target.branches)) {
    const commitId = repoState.branches[branchName]
    if (commitId === undefined) return false
    const commit = repoState.commits[commitId]
    if (commit === undefined) return false
    if (!treesEqual(commit.tree, descriptor.tree)) return false
  }

  if (target.head.type === 'detached') {
    if (repoState.head.type !== 'detached') return false
  } else {
    if (repoState.head.type !== 'branch') return false
    if (repoState.head.branchName !== target.head.branchName) return false
  }

  return true
}
```

**Design notes:**

- **Branch lookup, not full inventory.** Only branches named in `target.branches` are checked. Branches present in `repoState.branches` but absent from `target.branches` (e.g. a leftover feature branch after a merge) do not cause a failure — the challenge is graded on reaching the target, not on tidiness. A future UI layer could choose to surface these as "unnecessary but harmless" without changing this function's contract.
- **Exact tree match.** A listed branch's tip tree must have exactly the same set of paths and contents as `descriptor.tree` — no extra files, no missing files. This is deliberately stricter than a subset match: file contents are part of the graded goal state, so a stray uncommitted-then-committed file should fail the challenge rather than being silently ignored.
- **Unborn/missing branches fail.** If `target.branches` names a branch that doesn't yet exist in `repoState.branches` (e.g. HEAD points at an unborn branch with no commits), `repoState.branches[branchName]` is `undefined` and the check fails — there is no tree to compare.
- **HEAD comparison mirrors `TargetHeadDescriptor`'s two variants exactly:** `{type: 'branch', branchName}` requires both the type and the exact branch name to match; `{type: 'detached'}` requires only that `repoState.head.type === 'detached'`, regardless of which commit HEAD is detached at (a known, deliberate schema limit from #6 — see Non-Goals).
- **Pure, total function.** Never throws; iterates `target.branches` via `Object.entries`, so behavior does not depend on key insertion order (satisfying the "order-independent" part of #8's description) — this was already implicit in using `Record`, not something this function has to work to guarantee, but it's called out here because #8's acceptance criteria phrases it as a requirement.
- **No commit-count/parent/message comparison**, consistent with `TargetBranchDescriptor` only carrying `tree`.

### Testing approach

`validateGoalState.test.ts`:

- **World-1-shaped, real engine output:** build a `RepoState` via real `init`/`add`/`commit` calls from `../git-engine`, assert a matching target passes and a target with different file content or a different HEAD branch name fails.
- **Structural, sequence-independent pass:** two different command sequences (different commit messages, different `add` call ordering) that arrive at the same final tree — both must pass against the same target, demonstrating the check doesn't care how the state was reached.
- **World-2-shaped, hand-built fixtures:** a `RepoState` literal with two branches (`main`, `feature`) pointing at different commits/trees. Cases:
  - Target names only one of the two branches — passes regardless of the other branch's contents.
  - Target names both branches with correct trees — passes.
  - An extra, unlisted third branch is present — still passes (per the "ignore extra branches" design note above).
- **Failure cases:** wrong tree content on a listed branch (extra file present — must fail under exact-match; a file with different content), a target branch that doesn't exist in `repoState.branches` at all, wrong HEAD branch name, HEAD detached when target wants a specific branch, and HEAD on a branch when target wants detached.

## Open Questions / Future Work

- Widening `TargetHeadDescriptor`'s detached variant to require a specific commit — deferred; no current lesson needs it and `branch`/`checkout` (which would produce interesting detached-HEAD states) don't exist yet.
- An "exact branch set" mode (no extra branches allowed) — deferred; not needed by any planned MVP lesson, and the current behavior was an explicit design choice for this issue, not an oversight.
