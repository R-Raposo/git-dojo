# `git reflog` Lesson — Design & Plan

Unit 5 ("Recovery & Investigation"), lesson 2. Sequenced after Unit 4 so the
player has already done something "dangerous" (a `reset --hard`, a rebase) for
reflog to feel like a superpower, and needs the new `headHistory` engine
primitive flagged as the roster's biggest cross-cutting engine addition. See
`docs/superpowers/specs/2026-08-05-advanced-units-scope.md` for roster context.

## Metaphor seed

A security camera pointed at your own desk, always recording, that nobody
thinks to check until something goes missing. Every time HEAD moves — a commit,
a checkout, a reset, a rebase step — the camera logs it, whether or not any
branch still points there. Reflog is how you find a commit that a branch no
longer remembers.

## Engine changes: `RepoState.headHistory` (the roster's biggest new primitive)

This is genuinely new machinery — nothing in the engine today records *history
of state changes*, only current state. Every other Unit 4/5 addition is a
variation on "produce a new `RepoState`"; this one requires *every* mutating
operation to append to a log.

### Data model

```ts
export interface HeadHistoryEntry {
  /** The commit HEAD pointed at (or moved to) after this event. */
  commitId: CommitId
  /** Short label matching real git's reflog message style, e.g. "commit: Add recipes", "checkout: moving from main to feature", "reset: moving to HEAD~1", "rebase (finish): returning to refs/heads/feature". */
  description: string
  timestamp: number
}
```

`RepoState.headHistory: HeadHistoryEntry[]` — **not optional**, unlike every
other addition in this roster. Every repo has a reflog from the moment it's
created (even `createEmptyRepo()`'s starting entry, if any), so there's no
"absent means normal" case here; propose it starts as `[]` and
`createEmptyRepo()` is updated to include it. This is a genuine breaking change
to the `RepoState` shape (every existing hand-authored lesson fixture's
`RepoState` literal would need `headHistory: []` added) — unlike every other
proposed field in this roster, which was additive/optional. Flag this cost
explicitly: it touches every existing lesson fixture file, not just new ones.

### Population strategy: wrap at the dispatch boundary, not per-operation

Requiring every one of ~25 existing engine operations (`init`, `add`, `commit`,
`checkout`, `merge`, `reset`, etc.) to manually append a `HeadHistoryEntry`
would be invasive and error-prone (easy to forget one). Recommend instead: a
single wrapper in `executeCommand.ts` (the one place all engine operations are
already funneled through) that compares `repoState.head`/the current branch's
commit id *before* and *after* dispatch, and appends an entry **only when
HEAD's resolved commit actually changed** — with the entry's `description` text
supplied per-`ParsedCommand`-type via a small lookup (e.g. `commit` ->
`commit: <message>`, `checkout` -> `checkout: moving from <old> to <new>`,
`reset` -> `reset: moving to <target>`, etc.). This keeps every individual
operation function pure and untouched, and centralizes the one new piece of
bookkeeping in the one place that already sees every command. Existing
operations need zero changes beyond the `RepoState.headHistory: []` fixture
backfill above.

### Read-only view

```ts
export function reflog(repoState: RepoState): HeadHistoryEntry[]
```

Returns `headHistory` reversed (newest first, matching real git's `git reflog`
output order) with an index (`HEAD@{0}`, `HEAD@{1}`, ...) for display/parsing.

### Recovery: reusing `reset`

Real git's actual reflog-recovery move is just `git reset --hard <sha-from-reflog>`
— reflog itself doesn't need a special "restore" operation, since any commit it
names is (by definition) still in `repoState.commits` (commits are never deleted
in this engine, only unreferenced by any branch) and thus already a valid
target for the existing `reset` op from the Unit 4 lesson. This lesson's
challenge should lean on that directly rather than invent a `reflog-restore`
command real git doesn't have either.

## Command parser

```ts
| { type: 'reflog' }
```

- `git reflog` only (real git's `git reflog show <ref>` variants are out of
  scope — one global reflog view is enough for the teaching point).
- Dispatch output: one line per entry, `<shortCommitId> HEAD@{n}: <description>`,
  newest first — mirrors real git's actual format closely enough to transfer.

## Walkthrough sketch

Starting state: a repo with a few commits already made across the session
(reuse a fixture similar to other lessons' 3-commit café history), then the
walkthrough itself performs a `reset --hard` to an earlier commit as its
narrative hook — "oops, that dropped commit is gone from the branch, but is it
really *gone*?"

1. `git log` — three commits.
2. `git reset --hard HEAD~1` — narration: the branch pointer moves back;
   `log` now shows only two commits (this deliberately re-triggers the
   `reset` lesson's already-taught mechanics rather than teaching them again,
   since Unit 4 comes first).
3. `git log` — confirm the third commit is no longer reachable from `main`.
4. `git reflog` — narration: there it is, `HEAD@{0}` shows the reset event,
   `HEAD@{1}` still names the "lost" commit's id from before the reset.
5. `git reset --hard <that-commit-id-from-reflog>` — the branch pointer moves
   forward again; the "lost" commit is back.
6. `git log` — three commits again, recovered.

## Challenge sketch

Prompt: "You ran a rebase that went wrong and lost track of where your branch
used to be. Use the reflog to find your branch's commit from before the rebase
and get back to it." Starting state: pre-baked with `headHistory` already
containing a few entries simulating a rebase having just happened (branch tip
moved by the fixture's setup, not by the player performing the rebase live —
keeps this challenge focused on reflog reading + reset, not re-teaching
rebase). Target: `branches.<name>.tree` matches the pre-rebase commit's tree,
HEAD on that branch. No new `TargetStateDescriptor` field needed — this is a
plain tree/HEAD check identical in shape to the `reset` lesson's challenge.

## Open risks / decisions

- **Breaking change cost**: adding a required (non-optional) `headHistory`
  field to `RepoState` touches every existing hand-authored `RepoState` literal
  across all 15+ shipped lesson fixture files (each currently builds off
  `createEmptyRepo()`, so if `createEmptyRepo()` is updated to include
  `headHistory: []`, most call sites need *no* per-fixture change — only
  fixtures that construct a `RepoState` object literal from scratch without
  going through `createEmptyRepo()` would need a manual backfill). Audit call
  sites before implementation; this is a mechanical but wide-reaching change,
  the biggest "touches existing code" item in the whole roster.
- Whether the dispatch-boundary wrapper can correctly synthesize a good
  `description` string for every `ParsedCommand` variant without that logic
  becoming a large parallel switch statement mirroring `executeCommand`'s own
  dispatch — likely yes (it's the same shape of switch, just producing a string
  instead of calling an operation), but budget real implementation time for it,
  not just "one line per case" optimism.
- Real git's reflog also logs `HEAD@{n}` for the *reflog of a specific branch*
  (`git reflog show <branch>`), separate from `HEAD`'s own; this plan
  deliberately teaches only the single unified `HEAD` reflog view, which covers
  the "get my lost commit back" teaching goal without the added complexity of
  per-branch reflogs.
