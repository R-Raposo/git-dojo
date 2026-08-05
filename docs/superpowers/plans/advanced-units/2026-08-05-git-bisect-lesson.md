# `git bisect` Lesson — Design & Plan

Unit 5 ("Recovery & Investigation"), lesson 3. Independent of every other Unit
4/5 lesson — needs nothing beyond `log`/`checkout`-equivalent primitives that
already exist. See `docs/superpowers/specs/2026-08-05-advanced-units-scope.md`
for roster context.

## Metaphor seed

A detective narrowing down a suspect list by asking half the room to sit down
at a time — instead of questioning every commit one by one, you jump to the
middle of the suspects and ask "guilty or innocent," then throw away half the
remaining pool each time. Binary search over history instead of a linear scan.

## Scope decision: this lesson doesn't need a new "run a test" concept

Real `git bisect` shines with `git bisect run <script>` (automated testing per
commit). This engine has no shell/script execution and shouldn't grow one for
one lesson — the scope doc already excludes `bisect run` for this reason. This
lesson teaches the **manual** loop only: `start`/`bad`/`good`, checking the
working tree by eye (or via a lesson-authored "was the bug present here"
narration prompt) at each step, `reset`. That manual loop is still the actual
skill real git users need most of the time.

## Engine changes (`src/git-engine/operations/bisect.ts`)

### Data model

```ts
export interface BisectState {
  badCommitId: CommitId
  goodCommitIds: CommitId[]
  /** Commits still under suspicion, ordered oldest-first along the first-parent chain between good and bad. */
  remainingCommitIds: CommitId[]
  /** The commit currently checked out for testing. */
  currentCommitId: CommitId
}
```

`RepoState.bisect?: BisectState` — present only mid-bisect, same optional/
absent-means-normal convention as `mergeConflict`/`rebaseInProgress`.

### Operations

```ts
export function bisectStart(repoState: RepoState): RepoState
export function bisectBad(repoState: RepoState, commitId?: CommitId): RepoState
export function bisectGood(repoState: RepoState, commitId?: CommitId): RepoState
export function bisectReset(repoState: RepoState): RepoState
```

- `bisectStart`: no-op if a bisect is already in progress or the tree is dirty
  (matches the project's existing dirty-block precedent for any
  checkout-adjacent operation). Sets `bisect` with `badCommitId` unset yet
  (real git's actual flow is `bisect start` then separate `bisect bad`/
  `bisect good <commit>` calls — model that faithfully rather than requiring
  both up front) — propose `badCommitId`/`goodCommitIds` start empty/undefined
  until the player names them, and `remainingCommitIds`/`currentCommitId` stay
  unset until both a bad and at least one good commit are known (mirrors real
  git, which doesn't check out a midpoint until it has both endpoints).
- `bisectBad(commitId?)`: with no argument, marks the *currently checked out*
  commit bad; with an argument (only valid as the very first call, right after
  `start`, mirroring real git's `git bisect bad <commit>` shorthand) marks that
  commit bad directly. Once both a bad commit and at least one good commit are
  known: computes the ordered first-parent chain strictly between the nearest
  good ancestor and the bad commit, sets `remainingCommitIds`, checks out the
  midpoint (`remainingCommitIds[Math.floor(length / 2)]`), sets
  `currentCommitId`.
- `bisectGood(commitId?)`: same argument shape as `bisectBad`, marks
  good instead. If this call causes the remaining range to collapse to zero
  candidates, bisection is **done** — sets a terminal marker (propose
  `bisect.remainingCommitIds = []` plus `bisect.currentCommitId` left pointing
  at the one identified first-bad commit) rather than a separate "done" boolean
  — dispatch detects `remainingCommitIds.length === 0` and prints the
  "first bad commit" result instead of checking out a new midpoint.
- Each `bad`/`good` call after the first (once midpoints are being visited)
  narrows `remainingCommitIds` around the current midpoint (half discarded
  toward good, half toward bad, per real git's actual bisection direction) and
  checks out the new midpoint — this is the actual binary-search loop.
- `bisectReset`: no-op unless `bisect` present. Checks out whatever branch/commit
  HEAD was on before `bisectStart` (needs one more field,
  `originalHead: Head`, captured at `start` time) and clears `bisect` — the
  same guaranteed-escape-hatch principle as `mergeAbort`/`rebaseAbort`.

No conflict concept, no working-tree mutation beyond what `checkout` already
does (bisect is fundamentally a sequence of checkouts with bookkeeping, not a
new kind of tree operation) — this keeps engine risk low relative to `rebase`/
`reflog`.

## Command parser

```ts
| { type: 'bisect-start' }
| { type: 'bisect-bad'; commitId?: string }
| { type: 'bisect-good'; commitId?: string }
| { type: 'bisect-reset' }
```

- `git bisect start`, `git bisect bad [<commit>]`, `git bisect good [<commit>]`,
  `git bisect reset`.
- Dispatch: `bad`/`good` while midpoints remain →
  `Bisecting: <n> revisions left to test after this (roughly <log2 n> steps)`
  (matches real git's actual reassuring step-count message) +
  `<shortCommitId> is the current commit under test`; done →
  `<shortBadCommitId> is the first bad commit` + a one-line summary of its
  message; `reset` → `Previous HEAD position was <shortId>` / back to original
  branch, matching `checkout`'s existing message style.

## Walkthrough sketch

Starting state: a linear history of ~7 commits on `main`, where a specific
mid-history commit introduced a bug (represented content-wise as a file whose
contents visibly change at that commit — e.g. `specials.txt` gaining an
obviously-wrong line — so the player can eyeball "is the bug here" at each
checked-out commit via `FileExplorer`, no separate "test runner" UI needed).

1. `git log --oneline` — orient: 7 commits, narration establishes "commit 7
   (today) has the bug; commit 1 (weeks ago) didn't."
2. `git bisect start`.
3. `git bisect bad` (currently on commit 7, the known-bad tip).
4. `git bisect good <commit-1-id>` — narration: engine checks out the midpoint
   (commit 4); player inspects the file via `FileExplorer` to see if the bug is
   present.
5. `git bisect good` or `git bisect bad` depending on what they observe at the
   midpoint (author both branches of the walkthrough script, or pick the
   deterministic one and only script that path — recommend picking one
   deterministic path for the guided walkthrough, same as every other lesson's
   single expected-step list, and let the challenge be where the player
   actually has to look and decide).
6. Repeat narrowing until `<n> is the first bad commit` result appears.

## Challenge sketch

Prompt: "Somewhere in the last several commits, the daily specials file broke.
Find the exact commit that introduced the problem." Starting state: a fresh
~8-commit history with the bug injected at a different (player-undiscovered-by-
narration) point than the walkthrough, so the player must actually inspect
working-tree content at each bisect step rather than recall the walkthrough's
answer. `validateGoalState` needs a way to check "the player correctly
identified commit X as first-bad" — propose this maps to a **HEAD check only**:
target `head: { type: 'detached', commitId: '<the-known-bad-commit-id>' }`
(bisect's real terminal state leaves HEAD detached at the first-bad commit,
exactly matching the existing `TargetHeadDescriptor` detached case) — no new
descriptor field needed, this one's a clean fit with what already exists.

## Open risks / decisions

- Deciding the walkthrough's good/bad narration path in advance (rather than
  branching content) is a minor authoring choice, not a design risk — flagged
  only so whoever writes the actual `WalkthroughStep[]` doesn't get stuck
  trying to handle both branches.
- `remainingCommitIds` bookkeeping (which half gets discarded, how the midpoint
  is chosen for an even-length remaining list) should exactly match real git's
  own behavior where reasonably possible, since this is a command experienced
  developers specifically reach for and would notice a wrong midpoint choice —
  worth cross-checking against real git's actual bisection algorithm during
  implementation rather than inventing one from scratch.
- Multi-parent (merge commit) histories complicate "the ordered chain between
  good and bad" — propose restricting this lesson's fixtures (and, like
  `reset`'s `HEAD~n` walk, the engine's traversal) to first-parent-chain/linear
  history only, consistent with the rest of this roster's "no octopus/
  criss-cross subtlety" precedent already set by `merge`.
