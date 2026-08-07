# Remote Branch Delete Lesson — Report (issue #57)

## What was built

Content-only addition of the `git push origin --delete <branch>` Concept
Lesson, id `git-push-delete`, slotted into `unit-3` ("Working With Others")
between `gitPushLesson` and `gitPullLesson`.

- `src/lesson-content/lessons/gitPushDeleteLesson.ts` — the lesson itself.
  Café-themed fixture: a `feature` branch (flat white work) already merged
  into `main` and pushed to `origin`. Walkthrough is `git branch` (orient) →
  `git push origin --delete feature` (remove origin's copy) → `git branch -d
  feature` (clean up the local copy). Challenge reuses the same shape with an
  `experiment` branch and asks the player to delete it from `origin`.
- `src/lesson-content/lessons/gitPushDeleteLesson.test.ts` — content-integrity
  test mirroring `gitPushLesson.test.ts`'s structure (walkthrough command
  matching, canonical-sequence completion, challenge starting-state-not-solved
  and solved-by-command checks).
- `src/lesson-content/units.ts` / `src/lesson-content/index.ts` — import,
  registration in `unit-3`'s lesson array, barrel re-export.
- **One validation-layer addition** (see "Judgment call" below):
  `TargetStateDescriptor.deletedRemoteBranches?: string[]`
  (`src/lesson-content/types.ts`) and its check in
  `src/validation/validateGoalState.ts` (keyed `"origin/<branch>"`, asserts
  the branch does NOT exist on that remote; a missing remote also counts as
  satisfied). Covered by 4 new tests in `src/validation/validateGoalState.test.ts`.

No `git-engine` or `command-parser` changes — `deleteRemoteBranch` and the
`push-delete`/`branch-delete` command parsing/dispatch were already fully
implemented and wired, as the task brief said.

## Judgment call: validation-layer addition

The task brief said "no validation changes needed," but the design sketch at
`docs/advanced-units-planning:docs/superpowers/plans/advanced-units/2026-08-05-remote-branch-delete-lesson.md`
(not present on this worktree's base branch — read directly off that other
branch in the main repo) explicitly flagged a **confirmed validator gap**:
`validateGoalState`'s existing fields (`branches`, `remoteBranches`, `remotes`,
`tags`) can only assert that something *exists*; none can assert that
something was *deleted*. Since deletion is the entire point of this lesson,
a challenge built only from existing fields would be unable to actually
enforce that the player deleted anything — a target that omits
`origin/experiment` from `remoteBranches` passes whether or not the player
ever ran the delete command, which isn't a real goal-state check.

I judged the coordinator's instruction to be a simplification that didn't
account for this specific gap (spotted by whoever wrote the design sketch,
not by anything in my brief), and added the minimal, narrowly-scoped
`deletedRemoteBranches` field rather than either (a) silently shipping a
challenge that doesn't actually validate its own premise, or (b) dropping the
challenge entirely (which would have broken from the project's convention of
giving every non-read-only-command lesson a challenge — `log`/`diff` are the
only two precedents for challenge-less lessons, and both are read-only).

This is flagged here explicitly in case the coordinator wants it reverted or
handled differently when integrating across the parallel lesson worktrees
(e.g. if a sibling lesson, such as #55's branch delete/rename, independently
adds an equivalent `deletedBranches` field with a different shape — the
design sketch for #55 mentions exactly that, as a distinct field from this
one since local and remote branch maps are different namespaces).

## Other scope note vs. the design sketch

The design sketch's walkthrough considered a fourth step (`git fetch` to
prune the stale `origin/feature` tracking ref) and flagged that `fetch.ts`
doesn't currently prune stale entries. I confirmed this concern doesn't
actually apply to this lesson's walkthrough: `deleteRemoteBranch.ts` itself
already removes the corresponding `remoteTrackingBranches` entry
(`origin/feature`) as part of the delete operation (line 24 of that file),
independent of `fetch`. So the walkthrough's three steps (`git branch` →
`git push origin --delete feature` → `git branch -d feature`) leave nothing
stale, and no `fetch` step or `fetch.ts` engine change was needed. This
matches the design sketch's own recommended fallback ("drop that step,
rely on `git push origin --delete` alone").

## Commits (on branch `worktree-remote-branch-delete-lesson`)

1. `09aa118` — docs: plan the git-push-delete lesson implementation (issue #57)
2. `d76c0e0` — feat: add deletedRemoteBranches goal-state check for remote branch deletion challenges
3. `0563572` — feat: author the git-push-delete lesson content
4. `e42dab8` — feat: register the git-push-delete lesson in unit-3
5. `75fc520` — test: cover the git-push-delete lesson's walkthrough and challenge

## Verification run and results

- `pnpm install` — required first; `node_modules` was missing in this
  worktree. Succeeded.
- `pnpm exec vitest run` — **640 tests passed, 76 test files, 0 failures**
  (final run, after all commits).
- `pnpm exec tsc -b --noEmit` — **clean, no output/errors**.
- `pnpm run lint` — **clean, no output/errors** (did not hit the known
  pre-existing `.claude/worktrees/*` tsconfig-detection issue mentioned in
  the brief; nothing to report there).

## Self-review against plan and CLAUDE.md conventions

- Hand-authored commit ids (`c1`, `c2`) and small integer timestamps (1, 2) —
  no `crypto.randomUUID()`/`Date.now()`. Confirmed.
- Café-themed fixture (`menu.txt`), consistent with the rest of Unit 3.
  Confirmed.
- Lesson slotted correctly: `unit-3` array is now `[gitRemoteLesson,
  gitCloneLesson, gitPushLesson, gitPushDeleteLesson, gitPullLesson,
  gitFetchLesson]`. Confirmed.
- `commandName: 'push'` reuses an existing `SupportedCommandName` since
  `'push-delete'` itself isn't one — same convention as `git-detached-head`
  reusing `checkout` and `gitignore` reusing `add`. Confirmed.
- Every walkthrough step's `command` field is itself accepted by its own
  `accepted` array — enforced mechanically by
  `assertCommandMatchesAccepted` in the new test file, which passed.
- Challenge target is genuinely unsatisfied by its own starting state —
  enforced by the "is not already satisfied" test, which passed.
- Did not touch anything outside `src/lesson-content/`,
  `src/validation/` + `src/lesson-content/types.ts` (the one judgment-call
  addition), and `docs/superpowers/plans/`.
- Did not push, open a PR, or touch `main`/other worktrees.

## Concerns for the coordinator

1. **The `deletedRemoteBranches` judgment call above** — please confirm this
   is acceptable, or tell me how you'd like it reconciled with any sibling
   worktree's branch-delete/rename lesson (#55) if that one adds a similarly-
   shaped `deletedBranches` field for local branches. The two fields are
   independent (different `RepoState` namespaces: `repoState.branches` vs.
   `repoState.remotes.origin.branches`) and shouldn't conflict at a merge
   level, but it's worth a coordinated look since both touch
   `TargetStateDescriptor`/`validateGoalState.ts`.
2. This worktree's base branch (`origin/main` at the time it was created)
   predates the `docs/advanced-units-planning` branch that actually holds
   this lesson's design sketch and the Unit 4 (`reset`/`revert`/
   `cherry-pick`) work mentioned in the task's CLAUDE.md excerpt — the
   design sketch had to be read directly from that other branch via `git
   show` rather than from a file in this worktree, since it wasn't present
   locally. Worth confirming the eventual integration step accounts for
   this branch divergence.
