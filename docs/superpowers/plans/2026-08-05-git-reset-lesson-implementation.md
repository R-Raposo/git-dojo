# git reset Lesson Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the `git reset` Concept Lesson (Unit 4, lesson 1) end to end: engine operation, parser/dispatch support, and lesson content, per `docs/superpowers/specs/2026-08-05-git-reset-lesson-design.md`.

**Architecture:** Follows the existing four-layer split (git-engine -> command-parser -> validation -> lesson-content). No new `RepoState` fields and no validation-layer changes are needed — `reset` is a pure ref-move plus tree-replacement, structurally identical to what `checkout` already does, and the existing `TargetStateDescriptor` (`branches`, `stagingArea`, `head`) fully covers the challenge.

**Tech Stack:** TypeScript (strict), Vitest, pnpm.

## Global Constraints

- No new `RepoState` fields (per design doc "Engine" section).
- `reset` is a no-op (returns the same `repoState` reference) when: `target` doesn't resolve to a known commit, or `repoState.mergeConflict !== undefined`. Detached HEAD is explicitly **not** blocked.
- `resolveRelativeRef.ts` is **not** barrel-exported from `src/git-engine/index.ts` (same convention as `resolveHead.ts`).
- `--hard` must run the target tree through `withPreservedIgnoredFiles` (from `src/git-engine/operations/isIgnored.ts`) before assigning to `workingDirectory`/`stagingArea`.
- Bare `git reset` (no target at all) is a parse **error** (`Usage: git reset [--soft|--mixed|--hard] <target>`), not a no-op command.
- `soft`/`mixed` dispatch produces `output: []`; `hard` produces `output: ['HEAD is now at <commitId> <message>']`.
- Café-themed fixture universe, hand-authored commit ids/timestamps (never `crypto.randomUUID()`/`Date.now()` in lesson content — engine code implementing `reset` itself does no commit creation at all, so this constraint is moot for `reset.ts`, but applies to `gitResetLesson.ts`).
- Lesson registered as the **first** lesson of a new `unit-4` ("Rewriting History") in `src/lesson-content/units.ts`.
- Never commit directly to `main`/`master`. Each task lands as its own commit on `feature/reset-lesson`.

---

## File Structure

- Create: `src/git-engine/operations/resolveRelativeRef.ts` — shared relative-ref resolver (`HEAD`, `HEAD~n`, `<branch>~n`, literal commit id/branch name). Not barrel-exported.
- Create: `src/git-engine/operations/resolveRelativeRef.test.ts`
- Create: `src/git-engine/operations/reset.ts` — the `reset(repoState, target, mode)` operation. Barrel-exported.
- Create: `src/git-engine/operations/reset.test.ts`
- Modify: `src/git-engine/index.ts` — export `reset` and `ResetMode`.
- Modify: `src/command-parser/types.ts` — add `'reset'` to `SUPPORTED_COMMAND_NAMES`, add the `{ type: 'reset'; target: string; mode: 'soft' | 'mixed' | 'hard' }` variant to `ParsedCommand`.
- Modify: `src/command-parser/parseCommand.ts` — add `parseReset`, wire into the dispatch switch.
- Modify: `src/command-parser/parseCommand.test.ts` — parser tests for `reset`.
- Modify: `src/command-parser/executeCommand.ts` — add the `'reset'` case.
- Modify: `src/command-parser/executeCommand.test.ts` — dispatch tests for `reset`.
- Modify: `src/validation/validateWalkthroughStep.ts` — add the `reset` case to `parsedCommandsEqual`.
- Create: `src/lesson-content/lessons/gitResetLesson.ts` — the lesson content.
- Create: `src/lesson-content/lessons/gitResetLesson.test.ts` — content-integrity tests.
- Modify: `src/lesson-content/units.ts` — add `unit-4` ("Rewriting History") with `gitResetLesson` as its first (only, for now) lesson.

---

## Task 1: `resolveRelativeRef` helper

**Files:**
- Create: `src/git-engine/operations/resolveRelativeRef.ts`
- Test: `src/git-engine/operations/resolveRelativeRef.test.ts`

**Interfaces:**
- Consumes: `resolveHeadCommitId` from `./resolveHead.ts` (signature: `(repoState: RepoState) => CommitId | undefined`), `RepoState`/`CommitId` from `../types`.
- Produces: `resolveRelativeRef(repoState: RepoState, ref: string): CommitId | undefined` — consumed by Task 2's `reset.ts`. NOT exported from `src/git-engine/index.ts`.

Resolution rules:
- `ref === 'HEAD'` or `ref` matches `/^HEAD~(\d+)$/` -> base = `resolveHeadCommitId(repoState)`, walk `n` steps via `parents[0]`.
- `ref` matches `/^(.+)~(\d+)$/` where the prefix names a branch in `repoState.branches` -> base = that branch's commit id, walk `n` steps via `parents[0]`.
- Otherwise, fall back to treating `ref` as a literal commit id (`repoState.commits[ref]`) or a plain branch name (`repoState.branches[ref]`).
- The walk: at each step, look up `repoState.commits[currentId]`; if undefined or it has no `parents[0]`, return `undefined` (ran out of history before completing `n` steps). `~0` is a no-op walk (same commit as the base).

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest'
import { resolveRelativeRef } from './resolveRelativeRef'
import { createEmptyRepo } from '../createEmptyRepo'
import type { Commit, RepoState } from '../types'

const c1: Commit = { id: 'c1', parents: [], message: 'Open the cafe', timestamp: 1, tree: {} }
const c2: Commit = { id: 'c2', parents: ['c1'], message: 'Add recipes', timestamp: 2, tree: {} }
const c3: Commit = { id: 'c3', parents: ['c2'], message: 'Add specials', timestamp: 3, tree: {} }
const merge: Commit = {
  id: 'm1',
  parents: ['c3', 'c2'],
  message: 'Merge branch',
  timestamp: 4,
  tree: {},
}

function repoAt(head: RepoState['head']): RepoState {
  return {
    ...createEmptyRepo(),
    commits: { c1, c2, c3, m1: merge },
    branches: { main: 'c3', feature: 'c2' },
    head,
  }
}

describe('resolveRelativeRef', () => {
  it('resolves HEAD to the current branch tip', () => {
    expect(resolveRelativeRef(repoAt({ type: 'branch', branchName: 'main' }), 'HEAD')).toBe('c3')
  })

  it('resolves HEAD~0 to the same commit as HEAD', () => {
    expect(resolveRelativeRef(repoAt({ type: 'branch', branchName: 'main' }), 'HEAD~0')).toBe('c3')
  })

  it('resolves HEAD~n for various n', () => {
    const state = repoAt({ type: 'branch', branchName: 'main' })
    expect(resolveRelativeRef(state, 'HEAD~1')).toBe('c2')
    expect(resolveRelativeRef(state, 'HEAD~2')).toBe('c1')
  })

  it('resolves HEAD with a detached HEAD', () => {
    expect(resolveRelativeRef(repoAt({ type: 'detached', commitId: 'c2' }), 'HEAD~1')).toBe('c1')
  })

  it('resolves <branch>~n', () => {
    const state = repoAt({ type: 'branch', branchName: 'feature' })
    expect(resolveRelativeRef(state, 'main~1')).toBe('c2')
    expect(resolveRelativeRef(state, 'main~2')).toBe('c1')
  })

  it('resolves a plain commit id', () => {
    const state = repoAt({ type: 'branch', branchName: 'main' })
    expect(resolveRelativeRef(state, 'c1')).toBe('c1')
  })

  it('resolves a plain branch name', () => {
    const state = repoAt({ type: 'branch', branchName: 'main' })
    expect(resolveRelativeRef(state, 'feature')).toBe('c2')
  })

  it('returns undefined when the walk runs out of parents', () => {
    const state = repoAt({ type: 'branch', branchName: 'main' })
    expect(resolveRelativeRef(state, 'HEAD~5')).toBeUndefined()
  })

  it('returns undefined for an unresolvable ref', () => {
    const state = repoAt({ type: 'branch', branchName: 'main' })
    expect(resolveRelativeRef(state, 'nonexistent')).toBeUndefined()
  })

  it("follows a merge commit's first parent only for ~1", () => {
    const state = repoAt({ type: 'detached', commitId: 'm1' })
    expect(resolveRelativeRef(state, 'HEAD~1')).toBe('c3')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- resolveRelativeRef`
Expected: FAIL — `resolveRelativeRef.ts` does not exist yet.

- [ ] **Step 3: Write the implementation**

```ts
import { resolveHeadCommitId } from './resolveHead'
import type { CommitId, RepoState } from '../types'

function walkFirstParent(
  repoState: RepoState,
  startId: CommitId,
  steps: number,
): CommitId | undefined {
  let currentId: CommitId | undefined = startId
  for (let i = 0; i < steps; i++) {
    if (currentId === undefined) return undefined
    const commit = repoState.commits[currentId]
    if (commit === undefined) return undefined
    currentId = commit.parents[0]
  }
  return currentId
}

/**
 * Resolves `HEAD`, `HEAD~n`, `<branch>~n`, a literal commit id, or a plain
 * branch name to a commit id. Not barrel-exported — same convention as the
 * existing `resolveHead.ts` internal helper. `~n` walks `parents[0]` only
 * (first-parent, matching the "no octopus/criss-cross subtlety" precedent
 * `merge.ts` already sets).
 */
export function resolveRelativeRef(repoState: RepoState, ref: string): CommitId | undefined {
  const headMatch = /^HEAD(?:~(\d+))?$/.exec(ref)
  if (headMatch !== null) {
    const base = resolveHeadCommitId(repoState)
    if (base === undefined) return undefined
    const steps = headMatch[1] === undefined ? 0 : Number(headMatch[1])
    return walkFirstParent(repoState, base, steps)
  }

  const branchMatch = /^(.+)~(\d+)$/.exec(ref)
  if (branchMatch !== null) {
    const [, branchName, stepsText] = branchMatch
    const base = repoState.branches[branchName]
    if (base === undefined) return undefined
    return walkFirstParent(repoState, base, Number(stepsText))
  }

  if (ref in repoState.commits) return ref
  return repoState.branches[ref]
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- resolveRelativeRef`
Expected: PASS (all 10 tests)

- [ ] **Step 5: Commit**

```bash
git add src/git-engine/operations/resolveRelativeRef.ts src/git-engine/operations/resolveRelativeRef.test.ts
git commit -m "feat: add resolveRelativeRef for HEAD/branch ~n resolution"
```

---

## Task 2: `reset` engine operation

**Files:**
- Create: `src/git-engine/operations/reset.ts`
- Test: `src/git-engine/operations/reset.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Consumes: `resolveRelativeRef(repoState, ref)` from Task 1; `withPreservedIgnoredFiles(repoState, targetTree)` from `./isIgnored.ts` (signature: `(repoState: RepoState, targetTree: FileTree) => FileTree`).
- Produces: `export type ResetMode = 'soft' | 'mixed' | 'hard'` and `export function reset(repoState: RepoState, target: string, mode: ResetMode): RepoState` — consumed by Task 3's `executeCommand.ts` `'reset'` case. Both barrel-exported from `src/git-engine/index.ts`.

- [ ] **Step 1: Write the failing tests**

```ts
import { describe, expect, it } from 'vitest'
import { reset } from './reset'
import { createEmptyRepo } from '../createEmptyRepo'
import type { Commit, RepoState } from '../types'

const c1: Commit = { id: 'c1', parents: [], message: 'Open the cafe', timestamp: 1, tree: { 'menu.txt': 'v1' } }
const c2: Commit = { id: 'c2', parents: ['c1'], message: 'Add recipes', timestamp: 2, tree: { 'menu.txt': 'v1', 'recipes.txt': 'r1' } }
const c3: Commit = { id: 'c3', parents: ['c2'], message: 'Add specials', timestamp: 3, tree: { 'menu.txt': 'v1', 'recipes.txt': 'r1', 'specials.txt': 's1' } }

function baseState(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: { c1, c2, c3 },
    branches: { main: 'c3' },
    stagingArea: { ...c3.tree },
    workingDirectory: { ...c3.tree },
  }
}

describe('reset', () => {
  it('soft: moves the branch ref only, leaves staging and working directory untouched', () => {
    const state = { ...baseState(), stagingArea: { ...c3.tree, 'draft.txt': 'd1' }, workingDirectory: { ...c3.tree, 'draft.txt': 'd1' } }
    const next = reset(state, 'HEAD~1', 'soft')
    expect(next.branches.main).toBe('c2')
    expect(next.stagingArea).toEqual(state.stagingArea)
    expect(next.workingDirectory).toEqual(state.workingDirectory)
    expect(next.head).toEqual({ type: 'branch', branchName: 'main' })
  })

  it('mixed: moves the ref and resets staging to the target tree, leaves working directory untouched', () => {
    const state = { ...baseState(), workingDirectory: { ...c3.tree, 'draft.txt': 'd1' } }
    const next = reset(state, 'HEAD~1', 'mixed')
    expect(next.branches.main).toBe('c2')
    expect(next.stagingArea).toEqual(c2.tree)
    expect(next.workingDirectory).toEqual(state.workingDirectory)
  })

  it('hard: moves the ref and resets both staging and working directory to the target tree', () => {
    const state = baseState()
    const next = reset(state, 'HEAD~1', 'hard')
    expect(next.branches.main).toBe('c2')
    expect(next.stagingArea).toEqual(c2.tree)
    expect(next.workingDirectory).toEqual(c2.tree)
  })

  it('hard: preserves ignored/untracked files in the working directory', () => {
    const state = {
      ...baseState(),
      workingDirectory: { ...c3.tree, '.gitignore': '*.log\n', 'debug.log': 'log contents' },
    }
    const next = reset(state, 'HEAD~1', 'hard')
    expect(next.workingDirectory['debug.log']).toBe('log contents')
  })

  it('is a no-op when target does not resolve to a known commit', () => {
    const state = baseState()
    expect(reset(state, 'nonexistent', 'hard')).toBe(state)
  })

  it('is a no-op mid-conflict', () => {
    const state: RepoState = {
      ...baseState(),
      mergeConflict: { theirBranchName: 'feature', theirCommitId: 'c2', conflictedPaths: ['menu.txt'] },
    }
    expect(reset(state, 'HEAD~1', 'hard')).toBe(state)
  })

  it('resets a detached HEAD by moving head.commitId, not a branch', () => {
    const state: RepoState = { ...baseState(), head: { type: 'detached', commitId: 'c3' } }
    const next = reset(state, 'HEAD~1', 'soft')
    expect(next.head).toEqual({ type: 'detached', commitId: 'c2' })
    expect(next.branches.main).toBe('c3')
  })

  it('does not mutate the original repoState (immutability)', () => {
    const state = baseState()
    const snapshotBranches = { ...state.branches }
    reset(state, 'HEAD~1', 'hard')
    expect(state.branches).toEqual(snapshotBranches)
  })

  it('shares untouched top-level fields structurally on a soft reset', () => {
    const state = baseState()
    const next = reset(state, 'HEAD~1', 'soft')
    expect(next.stagingArea).toBe(state.stagingArea)
    expect(next.workingDirectory).toBe(state.workingDirectory)
    expect(next.commits).toBe(state.commits)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- reset.test`
Expected: FAIL — `reset.ts` does not exist yet.

- [ ] **Step 3: Write the implementation**

```ts
import { resolveRelativeRef } from './resolveRelativeRef'
import { withPreservedIgnoredFiles } from './isIgnored'
import type { Head, RepoState } from '../types'

export type ResetMode = 'soft' | 'mixed' | 'hard'

export function reset(repoState: RepoState, target: string, mode: ResetMode): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState

  const targetCommitId = resolveRelativeRef(repoState, target)
  if (targetCommitId === undefined) return repoState
  const targetCommit = repoState.commits[targetCommitId]
  if (targetCommit === undefined) return repoState

  const head: Head =
    repoState.head.type === 'detached'
      ? { type: 'detached', commitId: targetCommitId }
      : repoState.head

  const branches =
    repoState.head.type === 'branch'
      ? { ...repoState.branches, [repoState.head.branchName]: targetCommitId }
      : repoState.branches

  if (mode === 'soft') {
    return { ...repoState, head, branches }
  }

  if (mode === 'mixed') {
    return { ...repoState, head, branches, stagingArea: { ...targetCommit.tree } }
  }

  return {
    ...repoState,
    head,
    branches,
    stagingArea: { ...targetCommit.tree },
    workingDirectory: withPreservedIgnoredFiles(repoState, targetCommit.tree),
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- reset.test`
Expected: PASS (all 9 tests)

- [ ] **Step 5: Barrel-export `reset`**

In `src/git-engine/index.ts`, add near the other operation exports (after `mergeAbort`, alongside the branch/checkout group is fine — place it near `checkout`/`merge` since it's conceptually similar):

```ts
export { reset } from './operations/reset'
export type { ResetMode } from './operations/reset'
```

Do **not** export `resolveRelativeRef` — it stays internal, same as `resolveHead`.

- [ ] **Step 6: Run the full engine test suite**

Run: `pnpm test -- src/git-engine`
Expected: PASS, no regressions.

- [ ] **Step 7: Commit**

```bash
git add src/git-engine/operations/reset.ts src/git-engine/operations/reset.test.ts src/git-engine/index.ts
git commit -m "feat: add git-engine reset operation (soft/mixed/hard)"
```

---

## Task 3: Parser support for `git reset`

**Files:**
- Modify: `src/command-parser/types.ts`
- Modify: `src/command-parser/parseCommand.ts`
- Modify: `src/command-parser/parseCommand.test.ts`

**Interfaces:**
- Consumes: nothing new (pure string-array parsing, same shape as `parseBranch`/`parseCheckout`).
- Produces: `ParsedCommand` variant `{ type: 'reset'; target: string; mode: 'soft' | 'mixed' | 'hard' }`, consumed by Task 4 (`executeCommand.ts`) and Task 5 (`validateWalkthroughStep.ts`).

- [ ] **Step 1: Add the type and command name**

In `src/command-parser/types.ts`, add to the `ParsedCommand` union (after `| { type: 'tag'; tagName?: string }`):

```ts
  | { type: 'reset'; target: string; mode: 'soft' | 'mixed' | 'hard' }
```

Add `'reset'` to `SUPPORTED_COMMAND_NAMES` (after `'tag'`):

```ts
export const SUPPORTED_COMMAND_NAMES = [
  'init',
  'add',
  'restore',
  'commit',
  'status',
  'log',
  'diff',
  'branch',
  'checkout',
  'switch',
  'merge',
  'remote',
  'clone',
  'fetch',
  'push',
  'pull',
  'tag',
  'reset',
] as const
```

- [ ] **Step 2: Write the failing parser tests**

Add to `src/command-parser/parseCommand.test.ts` (match the file's existing `describe`/`it` style — inspect the top of the file for the exact `import`/structure before inserting):

```ts
describe('parseCommand: reset', () => {
  it('parses git reset --soft <target>', () => {
    const result = parseCommand('git reset --soft HEAD~1')
    expect(result).toEqual({ ok: true, command: { type: 'reset', target: 'HEAD~1', mode: 'soft' } })
  })

  it('parses git reset --mixed <target>', () => {
    const result = parseCommand('git reset --mixed HEAD~1')
    expect(result).toEqual({ ok: true, command: { type: 'reset', target: 'HEAD~1', mode: 'mixed' } })
  })

  it('parses git reset --hard <target>', () => {
    const result = parseCommand('git reset --hard HEAD~1')
    expect(result).toEqual({ ok: true, command: { type: 'reset', target: 'HEAD~1', mode: 'hard' } })
  })

  it('defaults bare git reset <target> to mixed', () => {
    const result = parseCommand('git reset HEAD~1')
    expect(result).toEqual({ ok: true, command: { type: 'reset', target: 'HEAD~1', mode: 'mixed' } })
  })

  it('rejects bare git reset with no target as a usage error', () => {
    const result = parseCommand('git reset')
    expect(result).toEqual({
      ok: false,
      error: 'Usage: git reset [--soft|--mixed|--hard] <target>',
    })
  })

  it('rejects an unknown flag', () => {
    const result = parseCommand('git reset --bogus HEAD~1')
    expect(result).toEqual({
      ok: false,
      error: 'Usage: git reset [--soft|--mixed|--hard] <target>',
    })
  })
})
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `pnpm test -- parseCommand`
Expected: FAIL — `reset` isn't a known command name / no `parseReset` yet.

- [ ] **Step 4: Implement `parseReset` and wire it in**

In `src/command-parser/parseCommand.ts`, add the function (place it near `parseTag`):

```ts
function parseReset(args: string[]): ParseResult {
  const usageError: ParseResult = {
    ok: false,
    error: 'Usage: git reset [--soft|--mixed|--hard] <target>',
  }
  if (args.length === 0) return usageError

  const flagArg = args[0]
  const isFlag = flagArg === '--soft' || flagArg === '--mixed' || flagArg === '--hard'
  const mode: 'soft' | 'mixed' | 'hard' = isFlag
    ? (flagArg.slice(2) as 'soft' | 'mixed' | 'hard')
    : 'mixed'
  const remaining = isFlag ? args.slice(1) : args

  if (remaining.length !== 1 || (isFlag === false && flagArg.startsWith('-'))) {
    return usageError
  }

  return { ok: true, command: { type: 'reset', target: remaining[0], mode } }
}
```

Wire it into the `switch (subcommand)` in `parseCommand`, after the `case 'tag':` branch:

```ts
    case 'reset':
      return parseReset(args)
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test -- parseCommand`
Expected: PASS

- [ ] **Step 6: Commit**

```bash
git add src/command-parser/types.ts src/command-parser/parseCommand.ts src/command-parser/parseCommand.test.ts
git commit -m "feat: parse git reset [--soft|--mixed|--hard] <target>"
```

---

## Task 4: Dispatch support in `executeCommand`

**Files:**
- Modify: `src/command-parser/executeCommand.ts`
- Modify: `src/command-parser/executeCommand.test.ts`

**Interfaces:**
- Consumes: `reset` from `../git-engine` (Task 2); `ParsedCommand`'s `'reset'` variant (Task 3).
- Produces: nothing new for downstream tasks — this is a leaf consumer.

- [ ] **Step 1: Write the failing dispatch tests**

Add to `src/command-parser/executeCommand.test.ts` (match existing style/imports — this file already imports helpers to build a small multi-commit `RepoState` fixture for other commands' tests; reuse that pattern or build a local one as below):

```ts
describe('executeCommand: reset', () => {
  function threeCommitState(): RepoState {
    const c1 = { id: 'c1', parents: [], message: 'Open the cafe', timestamp: 1, tree: { 'menu.txt': 'v1' } }
    const c2 = { id: 'c2', parents: ['c1'], message: 'Add recipes', timestamp: 2, tree: { 'menu.txt': 'v1', 'recipes.txt': 'r1' } }
    return {
      commits: { c1, c2 },
      branches: { main: 'c2' },
      head: { type: 'branch', branchName: 'main' },
      workingDirectory: { ...c2.tree },
      stagingArea: { ...c2.tree },
      remotes: {},
      remoteTrackingBranches: {},
    }
  }

  it('soft/mixed produce no output on success', () => {
    const state = threeCommitState()
    const soft = executeCommand(state, { type: 'reset', target: 'HEAD~1', mode: 'soft' })
    expect(soft.output).toEqual([])
    const mixed = executeCommand(state, { type: 'reset', target: 'HEAD~1', mode: 'mixed' })
    expect(mixed.output).toEqual([])
  })

  it('hard produces the HEAD is now at line', () => {
    const state = threeCommitState()
    const result = executeCommand(state, { type: 'reset', target: 'HEAD~1', mode: 'hard' })
    expect(result.output).toEqual(['HEAD is now at c1 Open the cafe'])
  })

  it('errors on an unresolvable target', () => {
    const state = threeCommitState()
    const result = executeCommand(state, { type: 'reset', target: 'nonexistent', mode: 'hard' })
    expect(result.repoState).toBe(state)
    expect(result.output).toEqual(["error: unknown revision 'nonexistent'"])
  })

  it('errors mid-conflict', () => {
    const state: RepoState = {
      ...threeCommitState(),
      mergeConflict: { theirBranchName: 'feature', theirCommitId: 'c1', conflictedPaths: ['menu.txt'] },
    }
    const result = executeCommand(state, { type: 'reset', target: 'HEAD~1', mode: 'hard' })
    expect(result.repoState).toBe(state)
    expect(result.output).toEqual(['error: finish the merge first (git commit or git merge --abort)'])
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- executeCommand`
Expected: FAIL — no `'reset'` case in the switch, and TypeScript will flag the switch as non-exhaustive.

- [ ] **Step 3: Implement the dispatch case**

In `src/command-parser/executeCommand.ts`, add `reset` to the import from `'../git-engine'` (alphabetical, after `remoteAdd`):

```ts
  remoteAdd,
  renameBranch,
  reset,
  restore,
```

Add the case to the `switch (command.type)` in `executeCommand`, after the `case 'tag':` block:

```ts
    case 'reset': {
      const next = reset(repoState, command.target, command.mode)
      if (next === repoState) {
        if (repoState.mergeConflict !== undefined) {
          return {
            repoState,
            output: ['error: finish the merge first (git commit or git merge --abort)'],
          }
        }
        return { repoState, output: [`error: unknown revision '${command.target}'`] }
      }
      if (command.mode !== 'hard') {
        return { repoState: next, output: [] }
      }
      const newTipId =
        next.head.type === 'detached' ? next.head.commitId : next.branches[next.head.branchName]
      const newTip = next.commits[newTipId]
      return {
        repoState: next,
        output: [`HEAD is now at ${newTip.id} ${newTip.message}`],
      }
    }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- executeCommand`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/command-parser/executeCommand.ts src/command-parser/executeCommand.test.ts
git commit -m "feat: dispatch git reset in executeCommand"
```

---

## Task 5: Walkthrough validator `reset` case

**Files:**
- Modify: `src/validation/validateWalkthroughStep.ts`

No new test file — this is covered indirectly by Task 6's lesson content-integrity tests (`advanceWalkthrough` exercising the `reset` steps), consistent with how other command cases in `parsedCommandsEqual` aren't unit-tested standalone either (they're exercised via lesson tests). Add a small direct test inline for safety since this is new logic.

**Interfaces:**
- Consumes: `ParsedCommand`'s `'reset'` variant (Task 3).
- Produces: nothing new downstream — `validateWalkthroughStep`'s existing exported signature is unchanged.

- [ ] **Step 1: Add a focused failing test**

Create `src/validation/validateWalkthroughStep.test.ts` if it doesn't already exist, or add to it if it does (check first with a Glob/Read before writing). Add:

```ts
it('reset case: matches only on same target and mode', () => {
  const step = {
    narration: '',
    command: 'git reset --soft HEAD~1',
    accepted: [{ type: 'reset' as const, target: 'HEAD~1', mode: 'soft' as const }],
  }
  expect(
    validateWalkthroughStep(step, { type: 'reset', target: 'HEAD~1', mode: 'soft' }),
  ).toBe(true)
  expect(
    validateWalkthroughStep(step, { type: 'reset', target: 'HEAD~1', mode: 'mixed' }),
  ).toBe(false)
  expect(
    validateWalkthroughStep(step, { type: 'reset', target: 'HEAD~2', mode: 'soft' }),
  ).toBe(false)
})
```

If a `validateWalkthroughStep.test.ts` file already exists, match its existing import/setup style rather than introducing a new one.

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- validateWalkthroughStep`
Expected: FAIL — TypeScript error, `parsedCommandsEqual`'s switch does not handle `'reset'` (non-exhaustive switch), or a false-negative at runtime.

- [ ] **Step 3: Add the `reset` case**

In `src/validation/validateWalkthroughStep.ts`, add to the `switch (a.type)` in `parsedCommandsEqual`, after the `case 'tag':` line:

```ts
    case 'reset': {
      const other = b as typeof a
      return a.target === other.target && a.mode === other.mode
    }
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- validateWalkthroughStep`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add src/validation/validateWalkthroughStep.ts src/validation/validateWalkthroughStep.test.ts
git commit -m "feat: add reset case to walkthrough command equality check"
```

---

## Task 6: `gitResetLesson` content + Unit 4 registration

**Files:**
- Create: `src/lesson-content/lessons/gitResetLesson.ts`
- Create: `src/lesson-content/lessons/gitResetLesson.test.ts`
- Modify: `src/lesson-content/units.ts`

**Interfaces:**
- Consumes: `ConceptLesson`/`WalkthroughStep`/`GoalStateChallenge`/`TargetStateDescriptor` from `../types`; `createEmptyRepo`/`Commit`/`RepoState` from `../../git-engine`; `assertCommandMatchesAccepted` from `../testHelpers/assertCommandMatchesAccepted`; `parseCommand`/`executeCommand` from `../../command-parser`; `advanceWalkthrough`/`validateGoalState` from `../../validation`.
- Produces: `export const gitResetLesson: ConceptLesson` — registered into `UNITS` as `unit-4`'s first lesson.

Café fixture for this lesson (per design doc): 3 commits on `main` — `c1` "Open the cafe" (`menu.txt`), `c2` "Add recipes" (`menu.txt` + `recipes.txt`), `c3` "Add weekend specials (typo in name)" (`specials.txt` with a typo). Walkthrough starting state has a corrected `specials.txt` already staged. Challenge starting state has `c3`'s tree staged (nothing pre-staged beyond what `c3` committed — "the challenge's fix isn't handed to the player").

- [ ] **Step 1: Write `gitResetLesson.ts`**

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const RECIPES = 'House blend: 18g in, 36g out, 28s.\n'
const SPECIALS_TYPO = 'Weeknd Special: Pumpkin Latte\n'
const SPECIALS_FIXED = 'Weekend Special: Pumpkin Latte\n'

const c1: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const c2: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const c3: Commit = {
  id: 'c3',
  parents: ['c2'],
  message: 'Add weekend specials (typo in name)',
  timestamp: 3,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES, 'specials.txt': SPECIALS_TYPO },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1, c2, c3 },
  branches: { main: 'c3' },
  stagingArea: { ...c3.tree, 'specials.txt': SPECIALS_FIXED },
  workingDirectory: { ...c3.tree, 'specials.txt': SPECIALS_FIXED },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1, c2, c3 },
  branches: { main: 'c3' },
  stagingArea: { ...c3.tree },
  workingDirectory: { ...c3.tree },
}

export const gitResetLesson: ConceptLesson = {
  id: 'git-reset',
  unitId: 'unit-4',
  title: 'git reset',
  commandName: 'reset',
  explainer: {
    explainerText:
      'Every commit is a save point. `git reset` moves your current branch back to an earlier one — you choose how much of the room you\'re standing in (the staging area, the working directory) gets rewound with it.',
    metaphorText:
      "Rewinding a save file. `--soft` only moves the save-point marker — the room stays exactly as you left it. `--mixed` (the default) also clears what's laid out on the loading dock (the staging area), but leaves the room itself untouched. `--hard` puts the room back exactly as it was at that save point too — the one mode that can lose work sitting out in the open.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'Three save points exist here, and a fix is already sitting on the loading dock.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        "Rewind the marker only. HEAD~1 means \"one save point before wherever HEAD is right now\" — the staged fix doesn't move with it.",
      command: 'git reset --soft HEAD~1',
      accepted: [{ type: 'reset', target: 'HEAD~1', mode: 'soft' }],
    },
    {
      narration: "Check the dock: the fix is still staged, untouched by the rewind.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'Rewind again, this time clearing the dock too. HEAD~1 still means "one before HEAD" — but HEAD moved, so this targets a different save point than last time.',
      command: 'git reset --mixed HEAD~1',
      accepted: [{ type: 'reset', target: 'HEAD~1', mode: 'mixed' }],
    },
    {
      narration:
        "Check again: the fix's edits are still in the room, just no longer on the dock.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've seen `--soft` and `--mixed` move the save marker while keeping different amounts of the room intact. Now put that to use.",
    promptText:
      "Your last commit accidentally got made before you finished editing — the specials file still needs work. Undo that commit, but keep your edits sitting out so you can finish them, then stage the real fix and commit properly.",
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES, 'specials.txt': SPECIALS_FIXED },
        },
      },
      stagingArea: { 'menu.txt': MENU, 'recipes.txt': RECIPES, 'specials.txt': SPECIALS_FIXED },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 2: Write `gitResetLesson.test.ts`**

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitResetLesson } from './gitResetLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git log',
  'git reset --soft HEAD~1',
  'git status',
  'git reset --mixed HEAD~1',
  'git status',
]

describe('gitResetLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitResetLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitResetLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitResetLesson.walkthrough,
        stepIndex,
        parsed.command,
        nextState !== state,
      )
      state = nextState
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('ends with the fix unstaged but still present in the working directory', () => {
    let state = gitResetLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.branches.main).toBe('c1')
    expect(state.stagingArea).toEqual({ 'menu.txt': 'Espresso\nFilter coffee\n' })
    expect(state.workingDirectory['specials.txt']).toBe('Weekend Special: Pumpkin Latte\n')
  })
})

describe('gitResetLesson challenge', () => {
  const challenge = gitResetLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitResetLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by the one-liner --mixed path', () => {
    let state = run(challenge.startingState, 'git reset --mixed HEAD~1')
    state = { ...state, workingDirectory: { ...state.workingDirectory, 'specials.txt': 'Weekend Special: Pumpkin Latte\n' } }
    state = run(state, 'git add specials.txt')
    state = run(state, 'git commit -m "Add weekend specials"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is solved by the --soft + restore --staged path', () => {
    let state = run(challenge.startingState, 'git reset --soft HEAD~1')
    state = run(state, 'git restore --staged specials.txt')
    state = { ...state, workingDirectory: { ...state.workingDirectory, 'specials.txt': 'Weekend Special: Pumpkin Latte\n' } }
    state = run(state, 'git add specials.txt')
    state = run(state, 'git commit -m "Add weekend specials"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
```

- [ ] **Step 3: Register Unit 4 in `units.ts`**

In `src/lesson-content/units.ts`, add the import (after the `gitFetchLesson` import):

```ts
import { gitResetLesson } from './lessons/gitResetLesson'
```

Add the new unit to the `UNITS` array, after `unit-3`:

```ts
  {
    id: 'unit-4',
    title: 'Rewriting History',
    tagline: 'Undo, redo, and reshape commits after the fact.',
    lessons: [gitResetLesson],
  },
```

- [ ] **Step 4: Run tests to verify everything passes**

Run: `pnpm test -- gitResetLesson`
Expected: PASS (all walkthrough + challenge tests)

Then run the full suite to check `units.ts`'s `deriveLessons` doesn't throw and nothing else regressed:

Run: `pnpm test`
Expected: PASS, no failures anywhere.

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitResetLesson.ts src/lesson-content/lessons/gitResetLesson.test.ts src/lesson-content/units.ts
git commit -m "feat: add git reset lesson content as Unit 4's opening lesson"
```

---

## Task 7: Full verification pass

**Files:** none (verification only).

- [ ] **Step 1: Run the full test suite**

Run: `pnpm test`
Expected: all tests pass, 0 failures.

- [ ] **Step 2: Typecheck**

Run: `pnpm build` (runs `tsc -b` first) — or, if a faster no-emit check is preferred, `npx tsc -b --noEmit` is not supported by this project's composite config, so use `pnpm build` and confirm it doesn't fail before the `vite build` step, or just let it run fully.
Expected: no TypeScript errors.

- [ ] **Step 3: Lint**

Run: `pnpm lint`
Expected: no errors.

- [ ] **Step 4: Format check**

Run: `pnpm run format:check`
Expected: no unformatted files (run `pnpm run format` and re-commit if it flags anything).

No commit for this task unless format/lint fixes are needed — in that case, commit those fixes separately with an appropriate message (e.g. `style: fix formatting`).

---

## Self-Review Notes (spec coverage check)

- Engine `reset` + `resolveRelativeRef`: Tasks 1–2. ✓
- Parser/dispatch `git reset [--soft|--mixed|--hard] <target>`: Tasks 3–4. ✓
- `parsedCommandsEqual` `reset` case: Task 5. ✓
- No validation-layer changes needed: confirmed, none added. ✓
- `gitResetLesson` content + Unit 4 registration: Task 6. ✓
- All "Testing" checklist items from the design doc are covered by Tasks 1, 2, 3, 4, 5, 6's test steps. ✓
- Non-goals (single-path form, `--keep`/`-p`, confirmation prompt, working-directory target field) are deliberately *not* implemented anywhere in this plan. ✓
