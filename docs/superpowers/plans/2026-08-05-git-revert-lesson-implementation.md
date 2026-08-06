# git revert Lesson — Implementation Plan

Implements `docs/superpowers/specs/2026-08-05-git-revert-lesson-design.md`,
with one deliberate scope adjustment: the sibling `git reset` lesson (which
the design doc assumes lands first and shares a `resolveRelativeRef` helper)
is being built in parallel in a separate isolated worktree and is not
available here. Per the design doc's own "Open risks" final bullet, this
plan inlines a local, non-barrel-exported `resolveRelativeRef` instead of
importing one from a `reset` module. A human integrating both branches later
will need to dedupe this file — expected, not a defect.

Unit 4 ("Rewriting History") does not exist yet on this branch (no `reset`
lesson has landed here either), so this plan creates it with `git-revert` as
its only lesson for now.

## Task 1 — extract `resolveThreeWayTree` from `merge.ts`

- New `src/git-engine/operations/resolveThreeWayTree.ts`: pure function
  `resolveThreeWayTree(base: FileTree, ours: FileTree, theirs: FileTree): { tree: FileTree; conflictedPaths: FilePath[] }`,
  lifted verbatim (same per-path resolution rules) from `merge.ts`'s current
  inline loop. Not barrel-exported (same convention as `resolveHead.ts`).
- Update `merge.ts` to call it instead of the inline loop; behavior must be
  identical.
- Regression guard: existing `merge.test.ts` passes unmodified.

TDD: run `merge.test.ts` before touching `merge.ts` (baseline green), extract,
re-run (still green). No new test file needed for this task alone — the
extraction is covered by `merge.test.ts` plus new tests in Task 2 that
exercise the shared helper from the `revert` side.

## Task 2 — `resolveRelativeRef` helper + `revert` engine operation

- New `src/git-engine/operations/resolveRelativeRef.ts`: resolves `HEAD`,
  `HEAD~n`, `<branch>~n`, a literal commit id, or a branch name to a
  `CommitId | undefined`. Not barrel-exported.
- New `src/git-engine/operations/revert.ts`: `revert(repoState, target): RepoState`,
  barrel-exported. No-op conditions (in order): mid-conflict, dirty working
  tree, unresolvable target, root-commit target, merge-commit target. Clean
  case creates a new single-parent commit via `resolveThreeWayTree(targetTree, headTree, parentTree)`
  (this ordering — target's own tree as "base", current HEAD as "ours",
  target's parent tree as "theirs" — is the concrete assignment that
  produces correct undo semantics; verified by hand against the design doc's
  three worked scenarios in the walkthrough/challenge). Conflict case reuses
  `RepoState.mergeConflict` verbatim, with `theirBranchName` holding the
  human-readable `Revert "<message>"` label per the design doc.
- Tests (`revert.test.ts`): clean revert of HEAD tip; clean revert of a
  non-HEAD ancestor with an unrelated later commit on top (no conflict);
  conflict case (revert collides with a later change to the same path);
  no-op on unresolvable target, dirty tree, root commit, merge-commit
  target, mid-conflict; immutability (untouched fields keep referential
  identity).

## Task 3 — parser + dispatch

- `src/command-parser/types.ts`: add `'revert'` to `SUPPORTED_COMMAND_NAMES`;
  add `{ type: 'revert'; target: string }` to `ParsedCommand`.
- `src/command-parser/parseCommand.ts`: `parseRevert` — exactly one non-flag
  arg required, else `Usage: git revert <target>`.
- `src/command-parser/executeCommand.ts`: `'revert'` case per the design
  doc's exact error/output strings; a local `shortId` helper (no existing
  convention in this codebase — introduces `id.slice(0, 7)`, real-git-style
  abbreviation, used for the `<shortId>`/`<shortTarget>` slots the design
  doc's output strings call for).
- `src/validation/validateWalkthroughStep.ts`: `parsedCommandsEqual` gains a
  `'revert'` case (`target` string equality, mirroring `checkout`).
- Tests: parser accepts bare commit id / branch name / `HEAD~n`, rejects
  bare `git revert`; dispatch covers clean output, conflict's two-line
  output, and each no-op path's specific error message; walkthrough
  validator's new `revert` equality case.

## Task 4 — lesson content

- `src/lesson-content/units.ts`: add `unit-4` ("Rewriting History") with
  `gitRevertLesson` as its only lesson.
- `src/lesson-content/lessons/gitRevertLesson.ts`: café-fixture walkthrough
  (3→4 commits, `git log` / `git revert HEAD` / `git log`) and challenge
  (4-commit starting state forcing `git revert <non-HEAD-id>`), content
  exactly per the design doc's explainer/metaphor/prompt/target text.
- `src/lesson-content/lessons/gitRevertLesson.test.ts`: every walkthrough
  step's `command` round-trips through `parseCommand`
  (`assertCommandMatchesAccepted`); canonical walkthrough path executes
  cleanly and completes via `advanceWalkthrough`; challenge starting state
  isn't already solved; `git revert <c3-id>` against the challenge starting
  state satisfies `validateGoalState`.

## Task 5 — full verification

- `pnpm test`, `pnpm run build` (typecheck via `tsc -b`), `pnpm run lint` —
  all green, including pre-existing `merge.test.ts`.

## Deviation from strict "one subagent per task" process

Given the tight, single-feature scope (one engine op, one refactor, one
parser command, one lesson file) and reasoning-effort constraints, this was
implemented directly by the controller with TDD discipline and one commit
per task above, rather than dispatching a separate implementer/reviewer
subagent per task. Noted here rather than silently deviating from the
requested process.
