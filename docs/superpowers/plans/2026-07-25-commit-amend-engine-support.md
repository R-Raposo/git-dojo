# `git commit --amend` engine support — Design + Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

Tracks: GitHub issue #49.

## Problem

`src/git-engine/operations/commit.ts` only ever creates a brand-new commit on top of HEAD. There is no way to replace the tip commit's message and/or tree in place — the real-git `commit --amend` operation. The design spec's non-goals exclude rebase/reflog/cherry-pick/bisect entirely, but amend-the-tip is explicitly in scope per issue #49 (it's not history-rewriting in the rebase sense — it only ever touches the one commit currently at a ref).

## Decided semantics (MVP scope)

- Amend **always operates on the current tip** — the commit HEAD (branch or detached) currently resolves to. No support for amending a non-tip commit; that's rebase territory and stays out of scope.
- **Tree**: sourced from the current staging area, exactly like a normal commit (`{ ...repoState.stagingArea }`). This gives the two cases the issue asks for "for free," with no extra bookkeeping to detect "did an `add` happen since":
  - If nothing was staged since the last commit, `stagingArea` still equals the old tip's tree, so the new commit's tree is identical — a message-only amend.
  - If `git add` happened since, `stagingArea` differs, so the new commit's tree picks up the change — a tree-amend.
- **Message**: `--amend` alone keeps the old tip's message; `--amend -m "<new message>"` replaces it. (`-m` and `--amend` may appear in either order on the command line.)
- **Parents**: always exactly the old tip commit's `parents` array, unchanged — this is what distinguishes amend from a normal commit (which would parent onto the old tip).
- **Ref movement**: the new commit object gets a new id (`crypto.randomUUID()`) and a new `timestamp`. The branch HEAD points at (or the detached `head.commitId`) moves to the new commit's id. The old tip commit is *not* deleted from `repoState.commits` — it's simply orphaned (unreachable via traversal from any ref that pointed only at it). This matches the existing convention: no operation in this engine ever deletes from `commits`, `branches`, etc. If another branch happens to also point at the old tip (created via `git branch` before the amend), that branch correctly keeps pointing at the old commit — same as real git, which only moves the ref amend was run against.
- **No-op (invalid input) conditions**, per this engine's "invalid input is a no-op" convention:
  - No commits reachable from HEAD yet (`resolveHeadCommitId` returns `undefined`) — nothing to amend.
  - A merge conflict is in progress (`repoState.mergeConflict !== undefined`) — must resolve (`commit`) or abort (`merge --abort`) first, same rule the regular `commit` path already enforces before allowing a normal commit.
  - An explicitly-empty message (`--amend -m ""`) — same validation `parseCommit` already applies to plain `-m`.

No engine change is needed for the "detached HEAD" case beyond what already exists: `resolveHeadCommitId` already handles `head.type === 'detached'` by reading `head.commitId` directly, and moving HEAD after amend is just replacing that `commitId`.

## Why a new `amend.ts` file, not folding into `commit.ts`

Following the precedent set by `restore.ts` (issue #11: a related-but-distinct staged-only operation split out from `add`/`commit` rather than added as a branch inside an existing function) and by `merge.ts`/`mergeAbort.ts` (distinct top-level operations for the "normal" and "abort" paths of the same command family): `amend` is semantically a different write path from `commit` (it moves a ref to replace a commit rather than appending one), not a flag-shaped tweak of the same code path. A new `src/git-engine/operations/amend.ts` exporting `amend(repoState, message?: string): RepoState`, barrel-exported from `src/git-engine/index.ts` alongside `commit`, keeps `commit.ts` unchanged (lower regression risk on the most heavily-tested operation in the engine) and keeps each file's job single-purpose. `amend.ts` will share the same `resolveHeadCommitId`/`resolveHeadTree` internal helper as `commit.ts` (not barrel-exported, same convention as today).

## Command-parser changes

**`src/command-parser/types.ts`** — add a new `ParsedCommand` variant, mirroring the `merge` / `merge-abort` split (a new command *type*, not a widened `commit` variant, so the existing `{ type: 'commit'; message: string }` shape and every existing caller/test stays untouched):

```ts
| { type: 'commit'; message: string }
| { type: 'commit-amend'; message?: string }
```

Add `'commit'` remains the only string in `SUPPORTED_COMMAND_NAMES` needed for both (amend is a flag on the same `git commit` subcommand, not a new top-level git command — same pattern as `merge --abort` still being dispatched through `parseMerge`, not a separate `SUPPORTED_COMMAND_NAMES` entry).

**`src/command-parser/parseCommand.ts`** — extend `parseCommit`:

```ts
function parseCommit(args: string[]): ParseResult {
  const amendIndex = args.indexOf('--amend')
  if (amendIndex !== -1) {
    const rest = [...args.slice(0, amendIndex), ...args.slice(amendIndex + 1)]
    const flagIndex = rest.indexOf('-m')
    if (flagIndex === -1) {
      return { ok: true, command: { type: 'commit-amend' } }
    }
    const message = rest[flagIndex + 1]
    if (message === undefined || message.trim().length === 0) {
      return {
        ok: false,
        error: 'Commit message cannot be empty. Usage: git commit --amend [-m "<message>"]',
      }
    }
    return { ok: true, command: { type: 'commit-amend', message } }
  }

  const flagIndex = args.indexOf('-m')
  if (flagIndex === -1) {
    return { ok: false, error: 'Usage: git commit -m "<message>"' }
  }
  const message = args[flagIndex + 1]
  if (message === undefined || message.trim().length === 0) {
    return {
      ok: false,
      error: 'Commit message cannot be empty. Usage: git commit -m "<message>"',
    }
  }
  return { ok: true, command: { type: 'commit', message } }
}
```

This accepts `--amend`, `--amend -m "msg"`, and `-m "msg" --amend` (order-independent), matching real git's flag parsing looseness elsewhere in this file (e.g. `checkout`'s `--ours`/`--theirs` handling).

## `commit.ts` / new `amend.ts`

`src/git-engine/operations/amend.ts`:

```ts
import { resolveHeadCommitId } from './resolveHead'
import type { Commit, RepoState } from '../types'

export function amend(repoState: RepoState, message?: string): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState

  const tipId = resolveHeadCommitId(repoState)
  if (tipId === undefined) return repoState

  const tip = repoState.commits[tipId]
  const newCommit: Commit = {
    id: crypto.randomUUID(),
    parents: tip.parents,
    message: message ?? tip.message,
    timestamp: Date.now(),
    tree: { ...repoState.stagingArea },
  }

  const commits = { ...repoState.commits, [newCommit.id]: newCommit }

  if (repoState.head.type === 'detached') {
    return { ...repoState, commits, head: { type: 'detached', commitId: newCommit.id } }
  }

  const branches = { ...repoState.branches, [repoState.head.branchName]: newCommit.id }
  return { ...repoState, commits, branches }
}
```

No change to `commit.ts` itself.

**`src/git-engine/index.ts`** — add `export { amend } from './operations/amend'` next to the `commit` export.

## `executeCommand.ts` dispatch

Add a `'commit-amend'` case, modeled on the existing `'commit'` case's no-op/error handling:

```ts
case 'commit-amend': {
  const nextRepoState = amend(repoState, command.message)
  if (nextRepoState === repoState) {
    if (repoState.mergeConflict !== undefined) {
      return {
        repoState,
        output: ['error: unresolved conflicts — fix the files and git add them first'],
      }
    }
    return { repoState, output: ['error: nothing to amend — make a commit first'] }
  }
  const newTipId =
    nextRepoState.head.type === 'detached'
      ? nextRepoState.head.commitId
      : nextRepoState.branches[nextRepoState.head.branchName]
  return {
    repoState: nextRepoState,
    output: [`[${resolveBranchLabel(nextRepoState)}] ${nextRepoState.commits[newTipId].message}`],
  }
}
```

(Reading the message back off `nextRepoState.commits[newTipId].message` rather than `command.message` handles the "kept the old message" case cleanly, since `command.message` may be `undefined`.)

Import `amend` alongside the other git-engine imports at the top of the file.

## `TargetStateDescriptor` / `validateGoalState`

**No changes needed.** Confirmed by reading `src/validation/validateGoalState.ts`: it resolves each named branch's tip commit id (`repoState.branches[branchName]`) and compares that commit's tree/message-independent shape against the descriptor — it has no concept of commit *count* or history shape, only "what tree does this branch's tip currently point at" (and the equivalent for `remoteBranches`/HEAD). Since amend's entire effect is "the tip commit object this ref points at changed identity," a goal-state challenge that currently passes after a normal commit at some tip will pass identically after an amend that produces the same tree/message at that tip. No lesson currently needs an amend-based challenge as part of this issue — this plan only adds engine + command-parser support, not a new lesson.

## Test plan

**New `src/git-engine/operations/amend.test.ts`** (new file, following `commit.test.ts`'s structure — `createEmptyRepo`, `add`, `commit` as fixtures):

1. No-op when there are no commits yet (`amend(createEmptyRepo(), 'msg')` returns the same reference).
2. No-op when `repoState.mergeConflict` is set (construct a repo with a `mergeConflict` field present and a tip commit; assert `amend` returns the same reference).
3. Message-only amend: commit `a.txt: 'v1'`, don't touch staging, call `amend(repo, 'new message')` — asserts: new commit id differs from old tip id, `parents` unchanged (`[]` for a root commit), `tree` unchanged (`{ 'a.txt': 'v1' }`), `message` is `'new message'`, `branches['main']` now points at the new id, old commit id still present (but unreferenced) in `result.commits`.
4. Tree-amend with no message change: commit `a.txt: 'v1'`, then `add(repo, ...)` a changed working directory (`a.txt: 'v2'`) into staging, call `amend(repo)` with no message arg — asserts new tip's `tree` is `{ 'a.txt': 'v2' }`, `message` is unchanged from the original commit's message, `parents` unchanged.
5. Amend a non-root commit: two commits deep, amend the second — asserts `parents` is still `[firstCommitId]` (not `[secondCommitId]`, which a normal `commit()` call would have produced).
6. Detached HEAD: checkout to a commit id (detached), amend — asserts `head.commitId` moves to the new commit id and no branch ref changes.
7. A second branch pointing at the same old tip is left untouched: create branch `other` before amending `main` — assert `branches['other']` still equals the old tip id after amending `main`.

**`src/command-parser/parseCommand.test.ts`** — add cases alongside the existing `commit` describe block:
- `git commit --amend` -> `{ type: 'commit-amend' }` (no `message` key, or `message: undefined`).
- `git commit --amend -m "new"` -> `{ type: 'commit-amend', message: 'new' }`.
- `git commit -m "new" --amend` (flag order reversed) -> same result.
- `git commit --amend -m ""` -> parse error (empty message).

**`src/command-parser/executeCommand.test.ts`** — add cases alongside the existing `executeCommand — commit` describe block:
- Amending the tip's message only: seed a repo with one commit, run `{ type: 'commit-amend', message: 'reworded' }`, assert output is `['[main] reworded']` and the branch tip's commit message changed with the same tree/parents.
- Amending after a further `add`: stage a change, then amend with no message — assert the new tip's tree reflects the staged change and the message is unchanged.
- No commits yet: `{ type: 'commit-amend', message: 'x' }` against a repo with no commits — assert output `['error: nothing to amend — make a commit first']` and `repoState` is unchanged (`toBe`, not `toEqual`).
- Mid-merge-conflict: seed `repoState.mergeConflict`, run `commit-amend` — assert output `['error: unresolved conflicts — fix the files and git add them first']` and `repoState` unchanged.

## Explicitly out of scope for this issue

- Amending a non-tip commit (rebase territory, per the design spec's non-goals).
- Any lesson content teaching `--amend` (no unit/lesson currently references it; this is purely engine + command-parser plumbing, matching how #16/#20 landed engine work ahead of the content that would eventually use it).
- Any `Terminal`/UI affordance beyond what typing `git commit --amend ...` already gets for free through the existing command-input pipeline.

## Task breakdown (for execution)

- [ ] **Task 1**: Add `amend` to `src/git-engine/operations/amend.ts`, barrel-export it from `src/git-engine/index.ts`, write `src/git-engine/operations/amend.test.ts` (cases 1–7 above). TDD: write the failing tests first against the not-yet-existing `amend` export, then implement.
- [ ] **Task 2**: Add the `commit-amend` `ParsedCommand` variant to `src/command-parser/types.ts`, extend `parseCommit` in `src/command-parser/parseCommand.ts`, add the `parseCommand.test.ts` cases. TDD: failing tests first.
- [ ] **Task 3**: Add the `'commit-amend'` case to `src/command-parser/executeCommand.ts`, import `amend`, add the `executeCommand.test.ts` cases. TDD: failing tests first.
- [ ] **Task 4**: Full verification — `pnpm test`, `pnpm lint`, `pnpm exec tsc -b` all green. No manual browser check strictly required (no lesson/UI surface touched), but exercising `git commit --amend` in `/playground` is a reasonable sanity check since Playground exposes every supported command unconditionally.

Each task should end with its own commit, per this repo's usual per-task commit convention (see e.g. `docs/superpowers/plans/2026-07-24-uninitialized-repo-gating.md`).
