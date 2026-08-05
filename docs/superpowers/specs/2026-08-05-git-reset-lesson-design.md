# git reset Lesson — Design (Unit 4, lesson 1)

See `docs/superpowers/specs/2026-08-05-advanced-units-scope.md` for roster
context and `docs/superpowers/plans/advanced-units/2026-08-05-git-reset-lesson.md`
for the originating plan this design formalizes.

## Goal

Author the `git reset` Concept Lesson teaching the three reset modes
(`--soft`/`--mixed`/`--hard`) against a commit, through a "rewinding a save
file" metaphor, as Unit 4's opening lesson. Reset is also the vehicle for
introducing `HEAD~<n>` relative-ref syntax, which three later Unit 4 lessons
(`revert`, `cherry-pick`, `rebase`) depend on.

## Scope summary

Four pieces of work, three enabling the fourth:

1. **Engine**: a new `reset` operation, plus a shared `resolveRelativeRef`
   helper for `HEAD`/`HEAD~n`/`<branch>~n` resolution.
2. **Parser/dispatch**: `git reset [--soft|--mixed|--hard] <target>` support.
3. **Validation**: none — existing `TargetStateDescriptor` fields
   (`branches`, `stagingArea`) already cover every checkable outcome.
4. **Content**: `gitResetLesson` — explainer, walkthrough, and challenge.

## Scope decision: which forms to teach

Real `git reset` has three modes and two forms (reset the branch to a commit;
reset a single path out of staging). This lesson teaches **all three modes
against a commit only** — the single-path form is already taught by the `add`
lesson's `git restore --staged <file>` (issue #11), and teaching the same
concept under two command names would confuse rather than reinforce.
`commandName` for this lesson is the new `'reset'`, distinct from `'restore'`.

## 1. Engine: `reset` operation

`src/git-engine/operations/reset.ts`, exported from the barrel:

```ts
export type ResetMode = 'soft' | 'mixed' | 'hard'

export function reset(repoState: RepoState, target: string, mode: ResetMode): RepoState
```

- Resolves `target` through `resolveRelativeRef` (below) rather than a bare
  `repoState.branches`/`repoState.commits` lookup, so `HEAD~n` works.
- No-op (returns `repoState` unchanged) when: `target` doesn't resolve to a
  known commit, `repoState.mergeConflict !== undefined` (must abort or resolve
  first — same precedent `checkout`/`merge`/`branch` already set), or
  `repoState.head.type !== 'branch'` is **not** blocked — real git allows
  resetting a detached HEAD, and there is no reason to special-case it here.
- **`soft`**: `{ ...repoState, branches: { ...repoState.branches, [currentBranch]: target } }`
  (or, if HEAD is detached, `head: { type: 'detached', commitId: target }`).
  Staging area and working directory are untouched — same shallow-copy
  discipline every other operation follows.
- **`mixed`** (default when no flag is given, matching real git): same ref
  move as `soft`, plus `stagingArea: { ...targetCommit.tree }`. Working
  directory untouched.
- **`hard`**: same ref move as `soft`, plus both `stagingArea` and
  `workingDirectory` set to `{ ...targetCommit.tree }` (run through
  `withPreservedIgnoredFiles`, the same helper `checkout`/`merge` already use,
  so ignored files aren't clobbered). This is the only mode that can discard
  uncommitted work.

No new `RepoState` fields — this is a pure ref-move plus tree-replacement,
structurally identical to what `checkout` already does when switching branches
with a clean tree.

### `resolveRelativeRef` — shared relative-ref resolver

`src/git-engine/operations/resolveRelativeRef.ts`, **not** exported from the
barrel (same convention as the existing non-exported `resolveHead.ts`):

```ts
export function resolveRelativeRef(repoState: RepoState, ref: string): CommitId | undefined
```

- Accepts `HEAD`, `HEAD~<n>`, `<branch>~<n>`, or falls back to treating `ref`
  as a literal commit id or branch name (delegating to the existing
  `resolveHeadCommitId`/`repoState.branches`/`repoState.commits` lookups for
  the base case).
- Walks `parents[0]` exactly `n` times from the resolved base commit
  (first-parent only — a merge commit's second parent is not addressable via
  `~n` here, consistent with the "no octopus/criss-cross subtlety" precedent
  `merge.ts` already sets). Returns `undefined` if the walk runs out of
  parents before `n` steps (e.g. `HEAD~5` on a 3-commit repo).
- Reused as-is by the `revert` lesson's engine work, and proposed for reuse by
  the not-yet-designed `cherry-pick`/`rebase` lessons.

## 2. Parser and dispatch

`'reset'` joins `SUPPORTED_COMMAND_NAMES`; `ParsedCommand` gains:

```ts
| { type: 'reset'; target: string; mode: 'soft' | 'mixed' | 'hard' }
```

- Accepted forms: `git reset --soft <target>`, `git reset --mixed <target>`,
  `git reset --hard <target>`, and bare `git reset <target>` (implicit
  `mixed`, matching real git's default).
- `git reset` with no target at all is a **usage error**, not a silent no-op:
  bare `git reset` in real git means "reset to HEAD, mixed" — a command that
  visibly does nothing when typed bare is more confusing to a learner than an
  explicit rejection. Error: `Usage: git reset [--soft|--mixed|--hard] <target>`.
- Dispatch (`executeCommand`'s `'reset'` case):
  - If `reset()` returns the same `repoState` reference: `repoState.mergeConflict`
    present -> `error: finish the merge first (git commit or git merge --abort)`;
    otherwise -> `error: unknown revision '<target>'`.
  - `soft`/`mixed` on success -> `output: []` (matches real git's silence).
  - `hard` on success -> `output: ['HEAD is now at <shortId> <message>']`
    (mirrors real git's actual confirmation line — this doubles as the "yes,
    this really happened" signal in place of a blocking confirmation prompt,
    consistent with this engine having no confirmation-prompt precedent
    anywhere).
- `parsedCommandsEqual` (walkthrough validator) gains a `reset` case: `target`
  and `mode` both compared, mirroring how `branch`/`checkout` compare their
  string fields today.

## 3. Validation

No new fields needed. A reset challenge is fully checkable with the existing
`TargetStateDescriptor`:

- `branches.main.tree` — asserts where the ref ended up (works for `soft`,
  `mixed`, and `hard` alike, since all three move the ref the same way).
- `stagingArea` — distinguishes `soft` (unchanged from before the reset) from
  `mixed`/`hard` (mirrors the target commit's tree).
- There's no field for asserting working-directory contents directly today
  (no lesson has needed one), so a challenge that hinges on `--hard` vs.
  `--mixed`'s working-tree difference isn't independently checkable — the
  challenge below is deliberately designed around `stagingArea`/`branches`
  instead, which is checkable. See "Open risks" below.

## 4. Lesson content

`src/lesson-content/lessons/gitResetLesson.ts` exporting `gitResetLesson`
(`id: 'git-reset'`, `unitId: 'unit-4'`, `title: 'git reset'`,
`commandName: 'reset'`), first lesson in `UNITS[3].lessons` (Unit 4,
"Rewriting History").

### Explainer

- **Explainer text**: every commit is a save point. `git reset` moves your
  current branch back to an earlier one — you choose how much of the room
  you're standing in (staging area, working directory) gets rewound with it.
- **Metaphor text**: rewinding a save file. `--soft` only moves the save-point
  marker — the room stays exactly as you left it. `--mixed` (the default)
  also clears what's laid out on the loading dock (the staging area), but
  leaves the room itself untouched. `--hard` puts the room back exactly as it
  was at that save point too — the one mode that can lose work sitting out
  in the open.

### Walkthrough (café fixture)

Starting state: 3 commits on `main` — `c1` "Open the cafe", `c2` "Add recipes",
`c3` "Add weekend specials (typo in name)" — with a corrected `specials.txt`
already sitting in the staging area (so `--mixed`'s effect on staging is
visible in step 3).

| # | Narration beat | Command |
|---|-----------------|---------|
| 1 | Orient: three commits, plus a fix already staged | `git log` |
| 2 | Rewind the marker only — the staged fix doesn't move | `git reset --soft HEAD~1` |
| 3 | Check: staging area still holds the fix, untouched by the rewind | `git status` |
| 4 | Rewind again, this time clearing the dock too | `git reset --mixed HEAD~1` |
| 5 | Check: the fix's edits are still in the working directory, just unstaged | `git status` |

Step 2/4 both target `HEAD~1` from the same starting state (step 4 continues
from step 2's result, one further `HEAD~1` relative to the *now-current*
HEAD) — narration makes explicit that `HEAD~1` always means "one before
wherever HEAD is right now," not a fixed commit.

### Goal-state challenge

`walkthroughCompleteText`: "You've seen `--soft` and `--mixed` move the save
marker while keeping different amounts of the room intact. Now put that to
use."

Prompt: "Your last commit accidentally got made before you finished editing —
the specials file still needs work. Undo that commit, but keep your edits
sitting out so you can finish them, then stage the real fix and commit
properly."

Starting state: 3 commits (`c1`/`c2`/`c3` as above, `c3` being the premature
commit), staging area mirroring `c3`'s tree (nothing pre-staged this time —
unlike the walkthrough, the challenge's fix isn't handed to the player).

Target descriptor:

- `branches.main.tree` — matches `c2`'s tree plus the corrected
  `specials.txt` content (i.e. a new commit exists on top of `c2`, and `c3`
  is gone from `main`'s history — reachable via `git reset --mixed HEAD~1`
  or `--soft` followed by a manual unstage, then edit + `git add` + `git commit`).
- `stagingArea` — mirrors the same corrected tree (post-commit, staging
  mirrors the tip, per the existing commit-leaves-staging-equal-to-tip
  convention every other lesson relies on).
- `head` — branch `main`.

This is solvable via either `git reset --mixed HEAD~1` (one command) or
`git reset --soft HEAD~1` followed by `git restore --staged specials.txt`
(reusing the `add` lesson's unstage command) — both paths converge on the
same checkable end state, which is deliberate: it lets the challenge validate
understanding of the *outcome* rather than forcing one specific mode.

## Testing

- **Engine** (`reset.test.ts`): each mode's ref/staging/working-directory
  effect in isolation; no-op on unresolvable `target`; no-op mid-conflict;
  detached-HEAD reset (`soft` moves `head.commitId`, not a branch);
  `withPreservedIgnoredFiles` respected on `--hard`; immutability (shallow
  copies, untouched fields shared).
- **`resolveRelativeRef.test.ts`**: `HEAD`, `HEAD~0` (same as `HEAD`), `HEAD~n`
  for various `n`, `<branch>~n`, plain commit id, plain branch name, `HEAD~n`
  walking past the root commit (`undefined`), a merge commit's `~1` (follows
  `parents[0]` only, ignores `parents[1]`).
- **Parser**: all three explicit-mode forms; bare `<target>` defaults to
  mixed; bare `git reset` with no target is a usage error, not a no-op.
- **Dispatch**: `soft`/`mixed` produce no output; `hard` produces the
  `HEAD is now at ...` line; unresolvable target and mid-conflict error paths.
- **Walkthrough validator**: `reset` equality case (`target` + `mode`).
- **Content integrity** (`gitResetLesson.test.ts`): every walkthrough step's
  command round-trips through `parseCommand`; the canonical walkthrough path
  executes cleanly against `walkthroughStartingState`; both challenge
  solutions (`--mixed` one-liner, and `--soft` + `restore --staged`) satisfy
  `validateGoalState` against `challenge.startingState`.

## Non-goals

- The single-path unstage form (`git reset <file>`) — already taught as
  `git restore --staged <file>` (issue #11); not duplicated under a second
  name.
- `git reset --keep`, `git reset -p`/patch mode, resetting to a range — not
  part of real git's reset semantics anyway, or too advanced for a first
  lesson.
- A blocking confirmation prompt before `--hard` — this engine has no
  confirmation-prompt precedent anywhere; the plain-text `HEAD is now at ...`
  output line is the only "yes this happened" signal, consistent with how
  every other destructive-looking action (e.g. `merge --abort`) already works.
- Asserting working-directory contents in `TargetStateDescriptor` — no
  challenge in this lesson needs it (see "Open risks" below); adding the
  field is deferred until a lesson actually requires it.

## Open risks / decisions for a future reviewer

- Whether `--hard`'s data-loss framing needs a stronger UI treatment (e.g. a
  distinct terminal-output color, following the existing metaphor-accent
  system from issue #41) than a plain output line. Deferred to implementation.
- The challenge is deliberately built around `stagingArea`/`branches` (both
  checkable today) rather than a scenario that hinges on `--hard`'s
  working-directory-discard behavior specifically, since
  `TargetStateDescriptor` has no working-directory-content field. If a
  reviewer wants a challenge that specifically forces `--hard` (as opposed to
  it being one of several valid paths), `TargetStateDescriptor` would need a
  new `workingDirectory?: Record<FilePath, FileContent>` field first — that's
  a small, additive change in the same shape as `stagingArea`, but out of
  scope for this design until a lesson actually needs it.
- `resolveRelativeRef` is new shared infrastructure three other planned
  lessons (`revert`, `cherry-pick`, `rebase`) depend on — review its
  first-parent-only walk and root-commit-underflow behavior carefully, since
  a bug here would propagate to all of them.
