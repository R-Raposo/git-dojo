# `git rebase` (linear) Lesson — Design & Plan

Unit 4 ("Rewriting History"), lesson 4. Reuses `cherry-pick`'s replay primitive,
looped over a range of commits. See
`docs/superpowers/specs/2026-08-05-advanced-units-scope.md` for roster context.
Interactive rebase is a **separate** lesson/file
(`2026-08-05-git-rebase-interactive-lesson.md`) — this one only covers the
plain, non-interactive replay.

## Metaphor seed

Picking up your whole branch and setting it down again starting from a newer
point, so it looks like you'd started your work later than you actually did —
one continuous line instead of two that later have to be woven together. Same
commits, same content, different foundation and (necessarily) different ids,
since each replayed commit's parent changed.

## Scope decision: teach rebase as "the merge alternative," explicitly contrasted

This lesson should not be taught in isolation — its entire pedagogical point is
the contrast with `merge` (already taught in Unit 2): same end goal (bring
`main`'s new work into your feature branch, or vice versa), different shape of
history afterward (rebase: linear, no merge commit, rewritten commit ids; merge:
a merge commit with two parents, original commits untouched). The explainer text
should say this outright rather than assume the player remembers Unit 2 well
enough to infer it.

## Engine changes (`src/git-engine/operations/rebase.ts`)

```ts
export function rebase(repoState: RepoState, onto: CommitId): RepoState
```

- `onto` resolves via the shared relative-ref resolver (branch name, commit id,
  or `HEAD~n`) — typically a branch name in practice (`git rebase main`).
- No-op when: HEAD is detached with no branch to move, tree is dirty, a
  conflict/rebase is already in progress, current branch is already an ancestor
  of `onto` (nothing to replay — real git says "up to date," matching the
  existing `merge` "already up to date" precedent), or `onto` is an ancestor of
  the current branch already (a fast-forward case — real git still just moves
  the pointer with no replay needed; reuse that exact "fast-forward" wording
  from `merge`'s dispatch messages for consistency).
- Otherwise: finds the merge base of current branch and `onto` (reuse `merge`'s
  existing ancestor-walk helper), collects the ordered list of commits on the
  current branch since that base (oldest first), and replays them one at a time
  onto `onto` using the same `applyCommitDiff` primitive `cherry-pick` uses —
  each replay's result becomes the "onto" for the next one in the loop, exactly
  mirroring real git's one-commit-at-a-time internal behavior.
- **Conflict case**: stops at the first commit in the list that conflicts,
  populates a rebase-specific progress marker (see below — deliberately *not*
  reusing `mergeConflict` this time, because rebase must remember its **entire
  remaining list of commits to replay**, not just one pending conflict, so it
  can continue after each resolution).

### New `RepoState` field: `rebaseInProgress`

Unlike `revert`/`cherry-pick` (one commit, one possible conflict, done),
`rebase` replays a whole list and must resume after each conflict resolution —
`mergeConflict`'s shape (one `theirCommitId`) doesn't carry a queue. Propose:

```ts
export interface RebaseInProgress {
  ontoCommitId: CommitId
  /** Commits still to be replayed, oldest first, not including the one currently conflicted. */
  remainingCommitIds: CommitId[]
  /** The commit currently blocked on conflict resolution. */
  currentCommitId: CommitId
  conflictedPaths: FilePath[]
  /** The branch being rebased, so `--continue`/`--abort` know what to move. */
  branchName: BranchName
}
```

`RepoState.rebaseInProgress?: RebaseInProgress` — present only mid-rebase-conflict,
same "optional, absent-means-normal" convention as `mergeConflict`. Working
directory gains the same `<<<<<<<`/`=======`/`>>>>>>>` marker-text treatment as a
merge conflict for the conflicted paths (reuse that formatting verbatim).

`status`'s existing `'conflicted'` file-status logic needs to also check
`rebaseInProgress` (in addition to `mergeConflict`) — a small, mechanical
extension, not a redesign.

### New operations: `rebaseContinue` / `rebaseAbort`

```ts
export function rebaseContinue(repoState: RepoState): RepoState
export function rebaseAbort(repoState: RepoState): RepoState
```

- `rebaseContinue`: no-op unless `rebaseInProgress` present and no `<<<<<<<`
  marker remains in staged content (mirrors `commit`'s existing merge-conflict
  check). Commits the resolved tree (parent = the previous replayed commit, or
  `ontoCommitId` if this was the first), then continues replaying
  `remainingCommitIds` from the fresh result — if another conflict hits,
  `rebaseInProgress` updates to the next one; if the list empties, the branch
  ref moves to the final replayed commit and `rebaseInProgress` clears.
- `rebaseAbort`: no-op unless `rebaseInProgress` present. Restores the branch ref
  and working/staging tree to exactly where they were before the rebase started
  (this requires remembering the pre-rebase tip — add `originalTipCommitId` to
  `RebaseInProgress` above) and clears `rebaseInProgress`. Same "guaranteed
  escape hatch" principle as `mergeAbort`.

This is the single largest engine addition in the whole Unit 4/5 roster — flag
for extra review/test investment per the project's stated priority (git-engine
gets the heaviest test investment of any layer).

## Command parser

```ts
| { type: 'rebase'; onto: string }
| { type: 'rebase-continue' }
| { type: 'rebase-abort' }
```

- `git rebase <onto>`, `git rebase --continue`, `git rebase --abort`.
- Dispatch: clean → `Successfully rebased and updated refs/heads/<branch>`
  (matches real git's actual message); conflict →
  `CONFLICT: rebasing <shortCommitId> (<message>) onto <shortOnto>` +
  `fix the files, git add them, then git rebase --continue (or git rebase
  --abort)`; continue with nothing resolved → same unresolved-conflict error
  style as `commit` during a merge conflict; abort → `Rebase aborted` /
  `error: no rebase in progress`.
- `git commit` during `rebaseInProgress` should itself error
  (`error: cannot commit during a rebase — use git rebase --continue`) to avoid
  a confusing dual path — worth an explicit `executeCommand` guard alongside the
  existing merge-conflict one.

## Walkthrough sketch

Starting state: `main` has advanced two commits since a `feature` branch
diverged (so there's real "onto" content to replay against); `feature` has two
of its own commits that don't touch the same files as `main`'s new ones (clean
rebase, no conflict — save the conflict experience for the challenge or a later
callout, keep the walkthrough's first exposure friction-free per the project's
existing "teach the happy path in the walkthrough, harder cases in the
challenge" convention visible in every shipped lesson).

1. `git log --oneline` on both branches (or `git log feature`) — see the fork
   point and each branch's own commits.
2. `git checkout feature`.
3. `git rebase main` — narration: both of `feature`'s commits are replayed on
   top of `main`'s tip; new commit ids, same messages/content.
4. `git log` — one straight line now, `feature`'s work sitting after `main`'s.

## Challenge sketch

Prompt: "Rebase `bugfix` onto the latest `main` so it's ready to merge as a
straight line — resolve the conflict you'll hit along the way." Starting state
deliberately engineered so one of `bugfix`'s commits touches the same file
`main` changed. Target: `branches.bugfix.tree` matches the expected
fully-replayed result, `rebaseInProgress` absent (finished), HEAD back on
`bugfix`. No new `TargetStateDescriptor` field needed — final tree/HEAD checks
already cover it; mid-rebase state isn't something a goal-state check needs to
assert.

## Open risks / decisions

- This is the riskiest engine addition in the roster (new persistent multi-step
  in-progress state, new continue/abort commands, new status-check
  integration). Recommend prototyping `rebaseInProgress` + `rebaseContinue`
  against unit tests before touching lesson content, same as the existing
  `merge` conflict machinery was built and tested first in issue #16.
- Whether `rebase`'s conflict UI needs anything beyond reusing the existing
  merge-conflict marker-text/status/checkout-side flow — current recommendation
  is no, reuse it verbatim; if it turns out `checkoutSide` needs to know "am I
  resolving a merge or a rebase" that's a small parameter addition, not a new
  component.
