# `git stash` Lesson — Design & Plan

Unit 5 ("Recovery & Investigation"), lesson 1. Independent of every other
Unit 4/5 lesson — no shared primitives, can be built in any order, including
first. See `docs/superpowers/specs/2026-08-05-advanced-units-scope.md` for
roster context.

## Metaphor seed

A junk drawer for work in progress: you sweep everything off the desk into it
so the desk is clear for something more urgent, then pull it back out later
exactly as it was. Nothing is lost, nothing is committed — it's a side pocket,
not a save point.

## Engine changes (`src/git-engine/types.ts` + `src/git-engine/operations/stash.ts`)

### Data model

```ts
export interface StashEntry {
  id: string
  message: string
  /** Working directory contents at stash time. */
  workingDirectory: FileTree
  /** Staging area contents at stash time. */
  stagingArea: FileTree
  /** HEAD commit id at stash time, for context in `git stash list`. */
  baseCommitId: CommitId
}
```

`RepoState` gains `stashes?: StashEntry[]` (a stack, index 0 = most recent —
mirrors real git's `stash@{0}` numbering; absent/empty means no stashes,
following the "optional field, absent means normal" convention already used by
`mergeConflict`/`rebaseInProgress`/`tags`).

### Operations

```ts
export function stashPush(repoState: RepoState, message?: string): RepoState
export function stashPop(repoState: RepoState): RepoState
export function stashApply(repoState: RepoState): RepoState
export function stashDrop(repoState: RepoState): RepoState
export function listStashes(repoState: RepoState): StashEntry[] // read-only view
```

- `stashPush`: no-op if the working tree is already clean (nothing to stash —
  real git says "No local changes to save"), or if HEAD is unborn (no commit to
  stash relative to, matching the project's existing unborn-HEAD no-op
  precedent from `branch`). Otherwise: pushes a new `StashEntry` (capturing
  current `workingDirectory`/`stagingArea`/HEAD commit) onto the front of
  `stashes`, then **resets working directory and staging area to HEAD's tree**
  (the "clear the desk" half — this is what makes stash meaningfully different
  from just leaving the changes alone). Message defaults to something like
  `WIP on <branchName>: <shortHeadId> <headMessage>` matching real git's
  auto-message shape when none is given.
- `stashPop`: no-op if `stashes` is empty or absent, or if the tree is dirty
  (real git blocks pop on a dirty tree to avoid ambiguous merges of two sets of
  uncommitted changes — this engine has no uncommitted-changes-merge concept at
  all, so blocking is the honest simplification, same reasoning `checkout`
  already uses for its own dirty-block). Otherwise: applies the top entry's
  `workingDirectory`/`stagingArea` onto the current tree (since the tree is
  guaranteed clean at this point, this is a plain overwrite, not a merge) and
  removes it from `stashes`.
- `stashApply`: identical to `stashPop` but leaves the entry in `stashes`
  (real git's `apply`-vs-`pop` distinction — "use it again" vs "use and
  discard").
- `stashDrop`: no-op if `stashes` empty; otherwise removes the top entry without
  applying it (real git's "I don't need this anymore" case — teaching this
  alongside pop/apply, even briefly, closes the loop on "stash is not a
  black box, you can manage what's in it").
- No conflict concept at all — deliberately simpler than merge/rebase/
  cherry-pick, since stash never combines two sets of changes, only swaps one
  set out and back in against a clean tree. This keeps the lesson approachable
  as a "safety net" rather than another rewriting-history-with-conflicts lesson.

## Command parser

```ts
| { type: 'stash' }                          // == stash push, no message
| { type: 'stash-push'; message?: string }    // git stash push -m "..."
| { type: 'stash-pop' }
| { type: 'stash-apply' }
| { type: 'stash-drop' }
| { type: 'stash-list' }
```

- `git stash` (bare) and `git stash push` both map to push (real git's own
  shorthand); `git stash push -m "message"` carries a message.
- `git stash pop` / `git stash apply` / `git stash drop` / `git stash list`.
- Dispatch: push → `Saved working directory and index state <message>`; pop/apply
  → nothing printed on success (matches real git's terse success), or the
  restored files' status as a side effect visible via a follow-up `git status`;
  drop → `Dropped <message>`; list → one line per entry,
  `stash@{0}: <message>` newest first, or `No stashes found` when empty.

## Walkthrough sketch

Starting state: one commit, working directory has an uncommitted edit to
`specials.txt` (mid-experiment) — then a narration beat: "your manager needs a
typo fixed on the menu right now."

1. `git status` — orient: `specials.txt` modified, uncommitted.
2. `git stash` — narration: the edit is swept away into the stash; the tree is
   clean again.
3. `git status` — confirm clean.
4. (fix the urgent typo in `menu.txt` via `FileExplorer`, then) `git add` +
   `git commit` — the urgent fix, landed cleanly, unrelated to the stashed work.
5. `git stash pop` — the `specials.txt` experiment reappears exactly as left.
6. `git status` — confirm it's back, modified, uncommitted, ready to continue.

## Challenge sketch

Prompt: "You're mid-edit on the specials list when an urgent typo needs fixing
on main. Stash your work, fix and commit the typo, then bring your specials
work back." Target: `branches.main.tree` includes the typo fix (committed),
`workingDirectory`/`stagingArea` show the specials edit still uncommitted
(matches pre-stash state), `stashes` empty or absent (popped, not left sitting).
Note: `TargetStateDescriptor` has no field for asserting "stashes is empty" or
"working directory equals X" today (`stagingArea` exists; working-directory
content isn't directly asserted by the descriptor, only reachable indirectly via
committed branch trees) — **this lesson needs a new descriptor capability**:
propose adding `workingDirectory?: Record<string, string>` to
`TargetStateDescriptor`, checked the same way `stagingArea` already is
(exact-match against `repoState.workingDirectory`). This is the one lesson in
the whole roster whose challenge can't be expressed with existing validation
fields — flagging it prominently rather than burying it.

## Open risks / decisions

- **Validation gap**: needs `TargetStateDescriptor.workingDirectory` (new field)
  before this lesson's challenge is buildable — small, mechanical addition to
  `validateGoalState` (mirrors the existing `stagingArea` check), but it's a
  cross-cutting `src/lesson-content/types.ts` + `src/validation/` change, not
  purely this lesson's own file — call this out explicitly if picked up as a
  standalone issue.
- Whether to teach `stash list`/`drop` in the walkthrough too or leave them for
  the explainer prose only — current recommendation is explainer-only mention,
  walkthrough stays to push/pop (the two commands that matter 95% of the time),
  keeping the lesson tight like `git-branch`'s three-step walkthrough.
