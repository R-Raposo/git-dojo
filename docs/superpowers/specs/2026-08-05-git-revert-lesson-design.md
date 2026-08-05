# git revert Lesson — Design (Unit 4, lesson 2)

See `docs/superpowers/specs/2026-08-05-advanced-units-scope.md` for roster
context and `docs/superpowers/plans/advanced-units/2026-08-05-git-revert-lesson.md`
for the originating plan this design formalizes. Depends on the `git reset`
lesson (`docs/superpowers/specs/2026-08-05-git-reset-lesson-design.md`) for
two things: the "reset erases, revert adds" contrast the narration leans on,
and the shared `resolveRelativeRef` helper reset's design introduces.

## Goal

Author the `git revert` Concept Lesson teaching history-preserving undo
through a "crossing out a logbook entry" metaphor, as Unit 4's second lesson,
explicitly contrasted against the just-taught `reset`.

## Scope summary

Three pieces of work:

1. **Engine**: a new `revert` operation, reusing `reset`'s
   `resolveRelativeRef` helper and `merge`'s three-way tree-compare shape.
2. **Parser/dispatch**: `git revert <target>` support, including the
   conflict-output path.
3. **Content**: `gitRevertLesson` — explainer, walkthrough, and challenge.

No validation-layer changes — see "3. Validation" below.

## 1. Engine: `revert` operation

`src/git-engine/operations/revert.ts`, exported from the barrel:

```ts
export function revert(repoState: RepoState, target: string): RepoState
```

- Resolves `target` via `resolveRelativeRef` (same acceptance as `reset`:
  `HEAD`, `HEAD~n`, `<branch>~n`, literal commit id/branch name).
- No-op (returns `repoState` unchanged) when:
  - `target` doesn't resolve to a known commit.
  - `repoState.mergeConflict !== undefined` (must abort/resolve first — same
    precedent as every other operation).
  - the working tree isn't clean (`isWorkingTreeClean`, the same helper
    `checkout`/`merge` already use) — real git requires a clean tree to
    revert.
  - `target.parents.length === 0` (the root commit has nothing to diff
    against — nothing to "undo onto").
  - `target.parents.length > 1` (a merge commit — real git's `-m` flag
    disambiguates which parent to revert against; out of scope here, same
    "no octopus/criss-cross subtlety" precedent set elsewhere).
- **Computing the inverse patch**: let `base = commits[target.parents[0]].tree`
  (the tree *before* the target commit), `theirs = target.tree` (the tree
  *after* it), and `ours = resolveHeadTree(repoState)` (the tree right now).
  This is exactly `merge.ts`'s three-tree shape (`base`/`ours`/`theirs`), just
  with different trees plugged in — reuse `merge.ts`'s per-path resolution
  loop by extracting it into a shared, generically-named helper (e.g.
  `resolveThreeWayTree(base, ours, theirs): { tree: FileTree; conflictedPaths: FilePath[] }`,
  not exported from the barrel) rather than duplicating the loop verbatim.
  Concretely, for the "undo" direction, `ours` stays put wherever it already
  diverged from `base` (something else changed that file since `target`), and
  the *reverse* of `target`'s edit applies wherever `ours` still matches
  `base` unchanged.
- **Conflict case**: any path where the three-way resolution can't cleanly
  pick a side (i.e. `ours` differs from `base` in a way that collides with
  `target`'s edit) is a real conflict, structurally identical to `merge`'s.
  Reuses `RepoState.mergeConflict` verbatim — `theirBranchName` holds a
  human-readable label like `Revert "<target's message>"` rather than a real
  branch name (the field's existing consumers, `checkoutSide`/`commit`'s
  conflict-conclusion logic, only display it and don't validate it's an
  actual branch), `theirCommitId: target.id`, `conflictedPaths` as computed.
  This means `checkout --ours/--theirs` + `add` + `commit`'s existing
  conflict-resolution arc works on a revert conflict with zero changes to
  those operations.
- **Clean case**: creates a new commit — single parent (current HEAD's
  commit id), `message: 'Revert "<target's original message>"'`, `tree` = the
  resolved inverse-applied tree, fresh `id`/`timestamp` (`crypto.randomUUID()`/
  `Date.now()`, matching every other commit-creating operation). Moves the
  current branch ref to it, and sets `stagingArea`/`workingDirectory` to the
  new tree (mirroring `commit`'s post-commit invariant that staging equals
  the tip).

No new `RepoState` fields — reuses `mergeConflict` as-is.

## 2. Parser and dispatch

`'revert'` joins `SUPPORTED_COMMAND_NAMES`; `ParsedCommand` gains:

```ts
| { type: 'revert'; target: string }
```

- Only `git revert <target>` parses — no `--no-commit`/`-n`, `-m`, or
  `--continue`. If a conflict happens, resolution is the exact same
  `checkout --ours/--theirs` + `add` + `commit` arc the merge lesson already
  teaches, not a separate `revert --continue` command — this keeps the
  lesson's new surface area to one command.
- Bare `git revert` (no target) is a usage error:
  `Usage: git revert <target>`.
- Dispatch (`executeCommand`'s `'revert'` case):
  - `revert()` returns the same `repoState` reference ->
    - `repoState.mergeConflict` present ->
      `error: finish the merge first (git commit or git merge --abort)`.
    - working tree dirty -> `error: cannot revert — commit or restore your changes first`.
    - `target` unresolvable -> `error: unknown revision '<target>'`.
    - `target` is root or a merge commit -> `error: cannot revert <shortTarget> — no parent to revert onto` /
      `error: reverting a merge commit is not supported`.
  - Clean success -> `output: ['[<branchLabel> <shortId>] Revert "<original message>"']`
    (mirrors real git's commit-confirmation style, and `commit`/`commit-amend`'s
    existing dispatch output shape).
  - Conflict -> `output: ['CONFLICT: revert of <shortTarget> conflicts with changes to <paths.join(", ")>', 'Fix the files, git add them, then git commit to conclude the revert.']`
    (reworded from `merge`'s existing conflict output, same two-line shape).
- `parsedCommandsEqual` gains a `revert` case: `target` string equality, same
  as `checkout`'s `target` comparison.

## 3. Validation

No new fields needed, for the same reason as `reset`: the challenge below
only needs `branches`/`head`, both already supported by
`TargetStateDescriptor`. A revert conflict is validated the same way an
unresolved merge conflict already is — there's no revert-specific validation
concept to add.

## 4. Lesson content

`src/lesson-content/lessons/gitRevertLesson.ts` exporting `gitRevertLesson`
(`id: 'git-revert'`, `unitId: 'unit-4'`, `title: 'git revert'`,
`commandName: 'revert'`), second lesson in `UNITS[3].lessons`, immediately
after `gitResetLesson`.

### Explainer

- **Explainer text**: sometimes you want to undo a commit without erasing
  it — especially once other people may already have it. `git revert` makes
  a *new* commit that does the opposite of an old one, leaving the original
  fully intact in history.
- **Metaphor text**: crossing out a mistake in a paper logbook instead of
  tearing the page out. The original entry is still there, still readable —
  a new entry right after it says "undo the above." History only grows
  forward; nothing already written is erased. That's exactly why `revert`
  (unlike `reset --hard`) is safe on a branch other people have already
  pulled — you never make their copy of history stop matching yours.

### Walkthrough (café fixture)

Starting state: 3 commits on `main` — `c1` "Open the cafe", `c2` "Add
recipes", `c3` "Remove seasonal latte" (a deliberate mistake: `c3`'s tree
drops an entry from `menu.txt` that `c2`'s tree had).

| # | Narration beat | Command |
|---|-----------------|---------|
| 1 | Orient: three commits, the last one is the mistake to undo | `git log` |
| 2 | Undo it without touching history | `git revert HEAD` |
| 3 | Check: four commits now, `c3` still sits there unchanged, right above it | `git log` |
| 4 | Confirm the seasonal latte is really back | *(open `menu.txt` in the FileExplorer, read-only — no command)* |

Step 3's narration explicitly draws the contrast: "compare this to what
`git reset --hard HEAD~1` would have done — erased `c3` from `main` entirely,
as if it never happened. `revert` keeps it, and adds to the story instead."

### Goal-state challenge

`walkthroughCompleteText`: "You just saw `revert` add a new commit that
undoes an old one, keeping both visible in history. Now try it on a commit
that isn't the most recent one."

Prompt: "A teammate's commit accidentally deleted the recipes file, and
someone else has already committed on top of that mistake. Undo just the
deletion, without touching anything committed after it."

Starting state: 4 commits — `c1` "Open the cafe", `c2` "Add recipes", `c3`
"Remove recipes file" (deletes `recipes.txt`), `c4` "Update menu" (an
unrelated edit to `menu.txt`, unrelated to `c3`'s change so no conflict
arises). This forces `git revert <c3-id>` (a non-HEAD target) rather than
`git revert HEAD`, the one meaningfully new skill beyond the walkthrough.

Target descriptor:

- `branches.main.tree` — `recipes.txt` restored to `c2`'s content, `menu.txt`
  still holding `c4`'s edit, both `c3` and `c4` still present as ancestors
  (implied by the tip tree simply containing both changes; `validateGoalState`
  doesn't inspect ancestry directly, only the resulting tree — which is
  sufficient here since there's no other way to reach that exact tree
  without reverting c3's deletion specifically).
- `head` — branch `main`.

No new `TargetStateDescriptor` field needed.

## Testing

- **Engine** (`revert.test.ts`): clean revert of `HEAD` (tip); clean revert
  of a non-HEAD ancestor with later unrelated commits on top; conflict case
  (revert collides with a later change to the same path) sets
  `mergeConflict` correctly and produces conflict-marker working-tree
  content identical in shape to `merge`'s; no-op on unresolvable `target`,
  dirty working tree, root commit, merge-commit target, mid-conflict;
  immutability.
- **`resolveThreeWayTree` extraction** (if pulled out of `merge.ts`): existing
  `merge.test.ts` cases continue to pass unmodified against the extracted
  helper (regression guard that the refactor is behavior-preserving).
- **Parser**: `git revert <target>` with a bare commit id, a branch name, and
  `HEAD~n`; bare `git revert` is a usage error.
- **Dispatch**: clean-revert output line; conflict output's two-line shape;
  each no-op path's specific error message.
- **Walkthrough validator**: `revert` equality case (`target`).
- **Content integrity** (`gitRevertLesson.test.ts`): every walkthrough
  step's command round-trips through `parseCommand`; the canonical
  walkthrough path executes cleanly against `walkthroughStartingState`;
  `git revert <c3-id>` against `challenge.startingState` satisfies
  `validateGoalState`.

## Non-goals

- `-n`/`--no-commit`, `-m` (merge-parent selection), `--continue`/`--abort`
  as separate commands — conflict resolution reuses the merge lesson's
  existing `checkout --ours/--theirs` + `add` + `commit` arc; `merge --abort`
  already covers the "back out entirely" escape hatch generically enough
  that a dedicated `revert --abort` isn't needed (both just clear
  `mergeConflict` and restore the pre-attempt tree — worth confirming
  `merge --abort`'s implementation doesn't assume a merge-only shape when
  this lands, but no design change anticipated).
- Reverting a merge commit — rejected outright, matching real git's need for
  an explicit `-m` disambiguation this lesson doesn't teach.
- A conflict-resolution beat in the challenge itself — deliberately kept
  conflict-free (see "Open risks" below); the merge lesson already teaches
  that arc and this lesson leans on it being familiar rather than repeating it.

## Open risks / decisions for a future reviewer

- Whether the challenge should force a conflict (reverting a commit whose
  change collides with something committed after it) to prove the
  resolution arc transfers to revert specifically, rather than leaving that
  implicit. Current recommendation: keep the challenge conflict-free — the
  walkthrough already demonstrates a clean revert, the challenge demonstrates
  targeting a non-HEAD commit, and stacking a third new idea (conflict
  resolution under a new command) into one challenge risks overloading a
  first `revert` lesson. A follow-up "revert with a twist" challenge variant
  is a reasonable future enhancement, not a blocker.
- Depends on `reset`'s `resolveRelativeRef` helper landing first. If
  sequencing changes and `revert` is built before `reset`, inline a duplicate
  minimal resolver here rather than blocking on `reset` — but prefer building
  `reset` first per the scope doc's suggested build order.
- The `mergeConflict.theirBranchName` field being repurposed to hold a
  revert-specific label (not a real branch name) is a small semantic stretch
  of an existing field's name. It works because every consumer only displays
  the value, but a future reviewer touching `MergeConflict` should confirm
  that's still true before relying on the field meaning "a branch" anywhere.
