# git cherry-pick Lesson — Design (Unit 4, lesson 3)

See `docs/superpowers/specs/2026-08-05-advanced-units-scope.md` for roster
context and `docs/superpowers/plans/advanced-units/2026-08-05-git-cherry-pick-lesson.md`
for the originating plan this design formalizes. Depends on the `git reset`
lesson (`docs/superpowers/specs/2026-08-05-git-reset-lesson-design.md`) for
the shared `resolveRelativeRef` helper, and shares a three-way tree-resolution
shape with the `git revert` lesson
(`docs/superpowers/specs/2026-08-05-git-revert-lesson-design.md`) — see
"Shared primitive" below for how the two coordinate.

## Goal

Author the `git cherry-pick` Concept Lesson teaching "copy one commit's
change onto your current branch" through a "copying one page out of someone
else's notebook, in your own handwriting" metaphor, as Unit 4's third lesson.
First lesson needing a "replay a commit's diff onto a different parent"
primitive.

## Scope summary

Three pieces of work:

1. **Engine**: a new `cherryPick` operation, reusing `reset`'s
   `resolveRelativeRef` and a three-way tree-resolution helper shared with
   (or extracted alongside) `revert`.
2. **Parser/dispatch**: `git cherry-pick <target>` support, including the
   conflict-output path and the already-applied no-op path.
3. **Content**: `gitCherryPickLesson` — explainer, walkthrough, and
   challenge.

No validation-layer changes — see "3. Validation" below.

## Prerequisite content note

Cherry-picking a commit only makes sense when it lives on a branch the
player isn't currently on, so this lesson needs at least two diverged
branches to be meaningful — a teaching-order dependency on Unit 2
(`branch`/`checkout`/`merge`), not a code dependency. `walkthroughStartingState`
starts with two branches already diverged.

## 1. Engine: `cherryPick` operation

`src/git-engine/operations/cherryPick.ts`, exported from the barrel:

```ts
export function cherryPick(repoState: RepoState, target: string): RepoState
```

- Resolves `target` via `resolveRelativeRef` (the `reset`-lesson helper —
  same acceptance as `reset`/`revert`: `HEAD`, `HEAD~n`, `<branch>~n`,
  literal commit id/branch name). Real git usually names a specific commit
  id rather than a branch tip directly; both resolve here the same way.
- No-op (returns `repoState` unchanged) when:
  - `target` doesn't resolve to a known commit.
  - `repoState.mergeConflict !== undefined` (must abort/resolve first — same
    precedent every other operation sets).
  - the working tree isn't clean (`isWorkingTreeClean`, same helper
    `checkout`/`merge`/`revert` already use).
  - `target.parents.length === 0` (the root commit has no parent diff to
    replay) or `target.parents.length > 1` (a merge commit — real git's `-m`
    disambiguates which parent to diff against; out of scope, same
    "no octopus/criss-cross subtlety" precedent `revert` already set).
  - `target` is already an ancestor of the current HEAD commit
    (`isAncestor(repoState.commits, target, headCommitId)`, reusing
    `merge.ts`'s existing exported `isAncestor` helper) — real git calls
    this "the previous cherry-pick is now empty" and no-ops; here it's a
    no-op with a dispatch message explaining why (see dispatch section).
- **Computing the forward patch**: let `base = commits[target.parents[0]].tree`
  (the tree *before* the target commit), `theirs = target.tree` (the tree
  *after* it — i.e. the change being copied), and `ours = resolveHeadTree(repoState)`
  (the tree right now, on the current branch). This is the exact same
  three-tree `(base, ours, theirs)` shape `merge.ts`'s per-path resolution
  loop already uses, and the same shape `revert` plugs into with different
  trees (`revert` passes the target's own parent/self trees as `base`/`theirs`
  reversed; `cherry-pick` passes them forward). **Extract `merge.ts`'s
  per-path loop into a shared, non-barrel-exported helper**
  (`resolveThreeWayTree(base, ours, theirs): { tree: FileTree; conflictedPaths: FilePath[] }`)
  the first time either `revert` or `cherry-pick` is implemented, and have
  the other reuse it — do not write a third copy of this loop. If `revert`
  lands first, this is a small refactor (swap `merge`'s inline loop for a
  call to the extracted helper, confirm `merge.test.ts` still passes
  unmodified), not a rewrite.
- **Conflict case**: any path where the three-way resolution can't cleanly
  pick a side is a real conflict, structurally identical to `merge`'s and
  `revert`'s. Reuses `RepoState.mergeConflict` verbatim — `theirBranchName`
  holds a human-readable label like `<shortTargetId> <target's message>`
  (not a real branch name, same repurposing `revert`'s design already
  established and flagged as an open risk there), `theirCommitId: target.id`,
  `conflictedPaths` as computed. `checkoutSide` and `commit`'s existing
  conflict-conclusion logic work unmodified.
- **Clean case**: creates a new commit — single parent (current HEAD's
  commit id), tree = the resolved merged tree, **message = target's original
  message unchanged** (this is cherry-pick's defining difference from a
  plain edit-and-commit — the message carries over by default, matching real
  git's `pick` behavior; no `-e`/edit-message flag needed for this lesson),
  fresh `id`/`timestamp`. Moves the current branch ref to it, and sets
  `stagingArea`/`workingDirectory` to the new tree (mirroring `commit`'s
  post-commit invariant that staging equals the tip, same as `revert`).

No new `RepoState` fields — reuses `mergeConflict` as-is, same as `revert`.

## 2. Parser and dispatch

`'cherry-pick'` joins `SUPPORTED_COMMAND_NAMES`; `ParsedCommand` gains:

```ts
| { type: 'cherry-pick'; target: string }
```

- Only `git cherry-pick <target>` parses — no `--continue`/`--abort`/`-n`/
  `-m`/`-e`. If a conflict happens, resolution is the exact same
  `checkout --ours/--theirs` + `add` + `commit` arc the merge lesson already
  teaches (same precedent `revert` set). An abort-equivalent isn't offered
  as a new alias because `mergeAbort` (`git merge --abort`) already works
  generically against `repoState.mergeConflict` regardless of which command
  set it — worth a one-line narration callout in the walkthrough/challenge
  prompt rather than a new `cherry-pick --abort` command, to avoid bloating
  the parser for a command real users rarely type this way in practice.
  Confirm `mergeAbort.ts` doesn't assume a merge-only shape when this lands
  (same confirmation `revert`'s design already flagged).
- Bare `git cherry-pick` (no target) is a usage error:
  `Usage: git cherry-pick <target>`.
- Dispatch (`executeCommand`'s `'cherry-pick'` case):
  - `cherryPick()` returns the same `repoState` reference ->
    - `repoState.mergeConflict` present ->
      `error: finish the merge first (git commit or git merge --abort)`.
    - working tree dirty -> `error: cannot cherry-pick — commit or restore your changes first`.
    - `target` unresolvable -> `error: unknown revision '<target>'`.
    - `target` is root or a merge commit -> `error: cannot cherry-pick <shortTarget> — no parent to diff against` /
      `error: cherry-picking a merge commit is not supported`.
    - `target` already an ancestor of HEAD ->
      `error: the previous cherry-pick is now empty` (real git's actual
      phrasing, reused verbatim since it's already clear once explained in
      the lesson's narration).
  - Clean success -> `output: ['[<branchLabel> <shortId>] <target's original message>']`
    (mirrors `commit`/`revert`'s existing dispatch output shape).
  - Conflict -> `output: ['CONFLICT: <shortTarget> conflicts with changes to <paths.join(", ")>', 'Fix the files, git add them, then git commit to conclude the cherry-pick.']`
    (reworded from `merge`'s/`revert`'s existing conflict output, same
    two-line shape).
- `parsedCommandsEqual` gains a `cherry-pick` case: `target` string equality,
  same as `checkout`/`revert`'s `target` comparison.

## 3. Validation

No new fields needed. The challenge below only needs `branches`/`head`, both
already supported by `TargetStateDescriptor` — same reasoning `reset` and
`revert`'s designs already established.

## 4. Lesson content

`src/lesson-content/lessons/gitCherryPickLesson.ts` exporting
`gitCherryPickLesson` (`id: 'git-cherry-pick'`, `unitId: 'unit-4'`,
`title: 'git cherry-pick'`, `commandName: 'cherry-pick'`), third lesson in
`UNITS[3].lessons`, immediately after `gitRevertLesson`.

### Explainer

- **Explainer text**: sometimes exactly one commit from a branch you're not
  ready to fully merge is worth having right now. `git cherry-pick` copies
  that one commit's change onto your current branch as a brand-new commit —
  same content, new id, new parent — without touching anything else on the
  branch it came from.
- **Metaphor text**: copying one entry out of someone else's notebook into
  yours, in your own handwriting. You take just that one page's content, not
  their whole notebook — it becomes a new entry in your notebook with a new
  date. Their original page is untouched.

### Walkthrough (café fixture)

Starting state: `main` at `c2` ("Open the cafe", "Add recipes"); a
`weekend-menu` branch diverged from `c2` with two further commits — `c3`
"Add weekend brunch special" and `c4` "Try a seasonal soup (unfinished)" —
so "just this one commit" is the actual lesson, not "just merge the branch."

| # | Narration beat | Command |
|---|-----------------|---------|
| 1 | Look at what's sitting on the other branch | `git checkout weekend-menu` |
| 2 | See both commits not yet on `main` | `git log` |
| 3 | Back on `main`, where the copy will land | `git checkout main` |
| 4 | Copy just the brunch-special commit across | `git cherry-pick <c3-id>` |
| 5 | Confirm: the brunch special is here, the unfinished soup commit isn't | `git log` |

Step 5's narration makes explicit that `main`'s new commit has a new id and
`main` as its only parent — it isn't the same commit object as `weekend-menu`'s
`c3`, even though the content and message match.

### Goal-state challenge

`walkthroughCompleteText`: "You just copied one commit's change onto `main`
without pulling in anything else from that branch. Now do it for real, on a
branch with a mix of things you do and don't want yet."

Prompt: "A hotfix commit landed on the `experiment` branch by mistake — it
needs to be on `main` right now, without pulling in `experiment`'s other,
unfinished work."

Starting state: `main` at `c2` ("Open the cafe", "Add recipes"); an
`experiment` branch diverged from `c2` with `c3` "Fix menu price typo" (the
hotfix) and `c4` "Draft new loyalty card idea (half-finished)".

Target descriptor:

- `branches.main.tree` — `c2`'s tree with the price-typo fix from `c3`
  layered on top; the loyalty-card draft from `c4` absent.
- `branches.experiment.tree` — unchanged (still its own two-commit tip),
  confirming the source branch was untouched.
- `head` — branch `main`.

Solvable with `git checkout main` (if not already there) followed by
`git cherry-pick <c3-id>` — the one meaningfully new skill this challenge
tests beyond the walkthrough is picking a non-tip-adjacent target id off a
branch the player isn't standing on.

## Testing

- **Engine** (`cherryPick.test.ts`): clean cherry-pick of a branch tip onto
  current HEAD; clean cherry-pick of a non-tip commit (leaving later commits
  on the source branch behind); conflict case (the copied change collides
  with something already on the current branch) sets `mergeConflict`
  correctly with conflict-marker working-tree content shaped like `merge`'s;
  no-op on unresolvable `target`, dirty working tree, root commit, merge
  commit target, mid-conflict, and already-an-ancestor target; message
  carries over unchanged from the target commit; immutability.
- **`resolveThreeWayTree` extraction** (if not already pulled out by
  `revert`): existing `merge.test.ts` cases continue to pass unmodified
  against the extracted helper (regression guard, same note `revert`'s
  design already makes).
- **Parser**: `git cherry-pick <target>` with a bare commit id, a branch
  name, and `HEAD~n`; bare `git cherry-pick` is a usage error.
- **Dispatch**: clean-pick output line (message carried over); conflict
  output's two-line shape; each no-op path's specific error message,
  including the already-an-ancestor "now empty" case.
- **Walkthrough validator**: `cherry-pick` equality case (`target`).
- **Content integrity** (`gitCherryPickLesson.test.ts`): every walkthrough
  step's command round-trips through `parseCommand`; the canonical
  walkthrough path executes cleanly against `walkthroughStartingState`;
  `git cherry-pick <c3-id>` against `challenge.startingState` satisfies
  `validateGoalState`.

## Non-goals

- `-n`/`--no-commit`, `-m` (merge-parent selection), `-e`/`--edit`,
  `--continue`/`--abort` as separate commands — conflict resolution reuses
  the merge lesson's existing arc; `merge --abort` covers the "back out
  entirely" escape hatch (same precedent `revert` set).
- Cherry-picking a merge commit or the root commit — rejected outright,
  matching real git's need for explicit disambiguation this lesson doesn't
  teach.
- Cherry-picking a range of commits (`git cherry-pick A..B`) — real git
  supports this; teaching it is deferred to (or subsumed by) the `rebase`
  lesson, which is explicitly framed as "take a whole range" versus this
  lesson's "take one commit."
- A conflict-resolution beat in the challenge itself — kept conflict-free,
  same reasoning `revert`'s design gives: the merge lesson already teaches
  that arc, and stacking it into a first `cherry-pick` challenge risks
  overloading it. A follow-up "cherry-pick with a twist" variant is a
  reasonable future enhancement, not a blocker.
- `log <branchName>` (viewing another branch's history without checking it
  out) — confirmed **not present** in the engine today (`log.ts` takes only
  `repoState`, always resolving from current HEAD via `resolveHeadCommitId`).
  The walkthrough above routes around this by checking out `weekend-menu`
  before reading its log (step 1-2), rather than adding a `log <branch>`
  engine extension — a smaller, content-only change consistent with keeping
  this lesson's engine surface to just `cherryPick`.

## Open risks / decisions for a future reviewer

- Shares the three-way resolution helper with `revert` — whichever lesson
  is implemented first should leave `merge.ts`'s loop extracted into
  `resolveThreeWayTree` (or equivalent) rather than each lesson vendoring
  its own copy; coordinate at implementation time, not before (YAGNI until
  one of them actually lands, per the scope doc's cross-cutting note).
- Depends on `reset`'s `resolveRelativeRef` helper landing first. If
  sequencing changes, inline a duplicate minimal resolver rather than
  blocking on `reset` — but prefer the scope doc's suggested build order
  (`reset` -> `revert` -> `cherry-pick`).
- The already-an-ancestor no-op's dispatch message ("the previous
  cherry-pick is now empty") is real git's actual phrasing, reused verbatim
  even though it reads a little oddly on a *first* cherry-pick attempt (real
  git's message assumes a `--continue` context that doesn't exist here).
  Reviewer should decide whether a lesson-friendlier rewording (e.g.
  `nothing to cherry-pick — <target> is already part of this branch`, the
  plan's original alternate phrasing) reads better for a learner encountering
  it for the first time with no prior cherry-pick attempt in progress.
- `mergeConflict.theirBranchName` is repurposed a second time here (after
  `revert`) to hold a non-branch label. Both repurposings only ever get
  displayed, never validated as a real branch — a future reviewer touching
  `MergeConflict` should confirm that invariant still holds before relying
  on the field meaning "a branch" anywhere (same flag `revert`'s design
  raises, now doubly relevant with two non-branch consumers).
