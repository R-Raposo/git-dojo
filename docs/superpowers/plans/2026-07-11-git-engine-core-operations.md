# Git-Engine Core Operations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement World 1's six git-engine operations (GitHub issue #3) — `init`, `add`, `commit`, `status`, `log`, `diff` — as pure functions on top of the `RepoState` model from issue #2, with unit tests covering the specified edge cases.

**Architecture:** Each operation is its own file exporting one function with a specific, typed signature (e.g. `add(repoState, filePaths)`), not a generic `(repoState, command)` dispatcher — that generic shape from the design spec describes the engine's overall architectural style, but issue #2 already established specific per-operation signatures (`createEmptyRepo(initialBranchName?)`), and the future command-input layer (issue #4) is the piece responsible for parsing terminal syntax and dispatching to these specific functions. `init`/`add`/`commit` mutate-and-return a new `RepoState`; `status`/`log`/`diff` are read-only computed views that don't touch `RepoState` at all. A small internal helper module (`resolveHead.ts`, not part of the public API) centralizes "what commit/tree does HEAD currently point at," since `commit`, `status`, and `log` all need it and duplicating that logic three times would be the kind of drift the Task 1/#2 code review already flagged once (`Remote.name` vs. the `remotes` map key).

**Tech Stack:** TypeScript (strict mode), Vitest — both already configured repo-wide. No new dependencies; commit IDs are generated with the built-in `crypto.randomUUID()` (available in the browser, in Node 24, and in the project's jsdom ^29 test environment — no polyfill needed).

## Global Constraints

- Tech stack is React + TypeScript + Vite, pnpm-managed, TypeScript strict mode — all already configured; this issue adds no new dependencies and touches no config files.
- The git-engine module must have **zero UI dependencies** — no import of `react`, `react-dom`, or `react-router-dom` anywhere under `src/git-engine/`.
- `tsconfig.app.json` has `"erasableSyntaxOnly": true` — no TS `enum`s, parameter properties, or namespaces.
- `tsconfig.app.json` has `"verbatimModuleSyntax": true` — any import/re-export that is types-only must use `import type` / `export type`.
- **Immutability contract:** every operation returns a *new* top-level `RepoState` object (via `{ ...repoState, ... }`); any nested container being changed (`workingDirectory`, `stagingArea`, `commits`, `branches`) must itself be shallow-copied before modification — never mutate `repoState` or its nested containers in place. Fields an operation doesn't touch may keep the same object reference as the input (structural sharing) — that's intentional, not a bug, and mirrors how `createEmptyRepo` was already tested to return fresh objects.
- **No exceptions in this layer.** These are pure functions with no error/exception machinery. When given input that doesn't correspond to real state (e.g. `add()` on a path absent from the working directory, `commit()` with nothing staged), the operation is a no-op for that input rather than throwing. Validating/rejecting bad terminal input is the future command-input layer's job (issue #4), not this one's.
- **`git diff` semantics:** plain `diff()` (no flags) compares the working directory to the staging area — matching real `git diff`'s actual behavior, not a comparison to the last commit. Untracked files (present in `workingDirectory`, absent from `stagingArea`) are correctly excluded from diff output, same as real git.
- **`git commit` does not clear the staging area.** After a commit, `stagingArea` continues to mirror the new commit's tree (this matches real git's index behavior — the index isn't emptied by commit, it already equals HEAD). A second `commit()` call with no further edits is therefore correctly a no-op, without any special-casing beyond "compare staged tree to HEAD's tree."
- No merge-commit / multi-parent handling needed yet — only linear history exists at this stage (every commit has 0 or 1 parent). Branching and merging are issue #16's scope.
- No file-deletion command (`git rm`) is in scope. `status`/`diff` don't crash on a path that's staged/committed but absent from the working directory (they classify it reasonably), but no dedicated "deleted" status/edge case is required by this issue.

---

### Task 1: Shared HEAD-resolution helpers

**Files:**
- Create: `src/git-engine/resolveHead.ts`
- Test: `src/git-engine/resolveHead.test.ts`

**Interfaces:**
- Consumes: `CommitId`, `FileTree`, `RepoState` from `./types` (already defined, issue #2).
- Produces: `resolveHeadCommitId(repoState: RepoState): CommitId | undefined`, `resolveHeadTree(repoState: RepoState): FileTree`. **Not exported from `index.ts`** — internal implementation detail consumed directly by Task 4 (`commit`), Task 5 (`status`), and Task 6 (`log`) via relative import.

- [ ] **Step 1: Write the failing test**

Create `src/git-engine/resolveHead.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { resolveHeadCommitId, resolveHeadTree } from './resolveHead'
import { createEmptyRepo } from './createEmptyRepo'
import type { RepoState } from './types'

describe('resolveHeadCommitId', () => {
  it('returns undefined for an unborn branch', () => {
    const repo = createEmptyRepo()
    expect(resolveHeadCommitId(repo)).toBeUndefined()
  })

  it('returns the commit id the current branch points at', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
    }
    expect(resolveHeadCommitId(repo)).toBe('c1')
  })

  it('returns the detached commit id when HEAD is detached', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
      head: { type: 'detached', commitId: 'c1' },
    }
    expect(resolveHeadCommitId(repo)).toBe('c1')
  })
})

describe('resolveHeadTree', () => {
  it('returns an empty tree for an unborn branch', () => {
    const repo = createEmptyRepo()
    expect(resolveHeadTree(repo)).toEqual({})
  })

  it("returns the current commit's tree", () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: {
          id: 'c1',
          parents: [],
          message: 'first',
          timestamp: 1,
          tree: { 'a.txt': 'hello' },
        },
      },
      branches: { main: 'c1' },
    }
    expect(resolveHeadTree(repo)).toEqual({ 'a.txt': 'hello' })
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/git-engine/resolveHead.test.ts
```

Expected: FAIL — `Failed to resolve import "./resolveHead"`.

- [ ] **Step 3: Implement the helpers**

Create `src/git-engine/resolveHead.ts`:

```ts
import type { CommitId, FileTree, RepoState } from './types'

export function resolveHeadCommitId(repoState: RepoState): CommitId | undefined {
  if (repoState.head.type === 'detached') {
    return repoState.head.commitId
  }
  return repoState.branches[repoState.head.branchName]
}

export function resolveHeadTree(repoState: RepoState): FileTree {
  const commitId = resolveHeadCommitId(repoState)
  if (commitId === undefined) return {}
  return repoState.commits[commitId].tree
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
pnpm exec vitest run src/git-engine/resolveHead.test.ts
```

Expected: `Test Files  1 passed (1)` / `Tests  5 passed (5)`.

- [ ] **Step 5: Verify types and lint**

```bash
pnpm exec tsc -b
pnpm run lint
```

Expected: no output from either command.

- [ ] **Step 6: Commit**

```bash
git add src/git-engine/resolveHead.ts src/git-engine/resolveHead.test.ts
git commit -m "feat: add shared HEAD-resolution helpers to git-engine"
```

---

### Task 2: `init` operation

**Files:**
- Create: `src/git-engine/init.ts`, `src/git-engine/init.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Consumes: `createEmptyRepo` from `./createEmptyRepo` (issue #2); `BranchName`, `RepoState` from `./types`.
- Produces: `init(repoState: RepoState, initialBranchName?: BranchName): RepoState`, exported from `index.ts`.

- [ ] **Step 1: Write the failing test**

Create `src/git-engine/init.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { init } from './init'
import { createEmptyRepo } from './createEmptyRepo'
import type { RepoState } from './types'

describe('init', () => {
  it('preserves the existing working directory', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'readme.md': 'hello' },
    }
    const result = init(repo)
    expect(result.workingDirectory).toEqual({ 'readme.md': 'hello' })
  })

  it('resets commits, branches, and the staging area to empty', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'old', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
      stagingArea: { 'a.txt': 'staged' },
    }
    const result = init(repo)
    expect(result.commits).toEqual({})
    expect(result.branches).toEqual({})
    expect(result.stagingArea).toEqual({})
  })

  it('points HEAD at an unborn main branch by default', () => {
    const result = init(createEmptyRepo())
    expect(result.head).toEqual({ type: 'branch', branchName: 'main' })
  })

  it('points HEAD at a custom initial branch name when given one', () => {
    const result = init(createEmptyRepo(), 'trunk')
    expect(result.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })

  it('does not mutate the input repoState', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hi' },
    }
    const before = structuredClone(repo)
    init(repo)
    expect(repo).toEqual(before)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/git-engine/init.test.ts
```

Expected: FAIL — `Failed to resolve import "./init"`.

- [ ] **Step 3: Implement `init`**

Create `src/git-engine/init.ts`:

```ts
import { createEmptyRepo } from './createEmptyRepo'
import type { BranchName, RepoState } from './types'

export function init(repoState: RepoState, initialBranchName: BranchName = 'main'): RepoState {
  return {
    ...createEmptyRepo(initialBranchName),
    workingDirectory: repoState.workingDirectory,
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
pnpm exec vitest run src/git-engine/init.test.ts
```

Expected: `Test Files  1 passed (1)` / `Tests  5 passed (5)`.

- [ ] **Step 5: Add `init` to the barrel export**

Replace the contents of `src/git-engine/index.ts` with:

```ts
export type {
  CommitId,
  BranchName,
  FilePath,
  FileContent,
  FileTree,
  Commit,
  CommitMap,
  BranchMap,
  Head,
  FileStatus,
  Remote,
  RepoState,
} from './types'

export { createEmptyRepo } from './createEmptyRepo'
export { init } from './init'
```

- [ ] **Step 6: Verify types and lint**

```bash
pnpm exec tsc -b
pnpm run lint
```

Expected: no output from either command.

- [ ] **Step 7: Commit**

```bash
git add src/git-engine/init.ts src/git-engine/init.test.ts src/git-engine/index.ts
git commit -m "feat: implement git-engine init operation"
```

---

### Task 3: `add` operation

**Files:**
- Create: `src/git-engine/add.ts`, `src/git-engine/add.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Consumes: `FilePath`, `RepoState` from `./types`.
- Produces: `add(repoState: RepoState, filePaths: FilePath[]): RepoState`, exported from `index.ts`.

- [ ] **Step 1: Write the failing test**

Create `src/git-engine/add.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { add } from './add'
import { createEmptyRepo } from './createEmptyRepo'
import type { RepoState } from './types'

describe('add', () => {
  it('stages an untracked file', () => {
    const repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    const result = add(repo, ['a.txt'])
    expect(result.stagingArea).toEqual({ 'a.txt': 'hello' })
  })

  it('stages the new content of an already-staged, further-modified file', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v2' },
      stagingArea: { 'a.txt': 'v1' },
    }
    const result = add(repo, ['a.txt'])
    expect(result.stagingArea).toEqual({ 'a.txt': 'v2' })
  })

  it('stages multiple files in one call', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'a', 'b.txt': 'b' },
    }
    const result = add(repo, ['a.txt', 'b.txt'])
    expect(result.stagingArea).toEqual({ 'a.txt': 'a', 'b.txt': 'b' })
  })

  it('ignores a path that does not exist in the working directory', () => {
    const repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    const result = add(repo, ['missing.txt'])
    expect(result.stagingArea).toEqual({})
  })

  it('leaves the working directory unchanged', () => {
    const repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    const result = add(repo, ['a.txt'])
    expect(result.workingDirectory).toEqual({ 'a.txt': 'hello' })
  })

  it('does not mutate the input repoState', () => {
    const repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    const before = structuredClone(repo)
    add(repo, ['a.txt'])
    expect(repo).toEqual(before)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/git-engine/add.test.ts
```

Expected: FAIL — `Failed to resolve import "./add"`.

- [ ] **Step 3: Implement `add`**

Create `src/git-engine/add.ts`:

```ts
import type { FilePath, RepoState } from './types'

export function add(repoState: RepoState, filePaths: FilePath[]): RepoState {
  const stagingArea = { ...repoState.stagingArea }
  for (const path of filePaths) {
    if (path in repoState.workingDirectory) {
      stagingArea[path] = repoState.workingDirectory[path]
    }
  }
  return { ...repoState, stagingArea }
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
pnpm exec vitest run src/git-engine/add.test.ts
```

Expected: `Test Files  1 passed (1)` / `Tests  6 passed (6)`.

- [ ] **Step 5: Add `add` to the barrel export**

In `src/git-engine/index.ts`, add this line after `export { init } from './init'`:

```ts
export { add } from './add'
```

- [ ] **Step 6: Verify types and lint**

```bash
pnpm exec tsc -b
pnpm run lint
```

Expected: no output from either command.

- [ ] **Step 7: Commit**

```bash
git add src/git-engine/add.ts src/git-engine/add.test.ts src/git-engine/index.ts
git commit -m "feat: implement git-engine add operation"
```

---

### Task 4: `commit` operation

**Files:**
- Create: `src/git-engine/commit.ts`, `src/git-engine/commit.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Consumes: `resolveHeadCommitId`, `resolveHeadTree` from `./resolveHead` (Task 1); `add` from `./add` (Task 3, test setup only); `Commit`, `FileTree`, `RepoState` from `./types`.
- Produces: `commit(repoState: RepoState, message: string): RepoState`, exported from `index.ts`.

- [ ] **Step 1: Write the failing test**

Create `src/git-engine/commit.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { commit } from './commit'
import { add } from './add'
import { createEmptyRepo } from './createEmptyRepo'
import type { RepoState } from './types'

describe('commit', () => {
  it('does nothing when there is nothing staged', () => {
    const repo = createEmptyRepo()
    const result = commit(repo, 'empty commit attempt')
    expect(result).toEqual(repo)
    expect(Object.keys(result.commits)).toHaveLength(0)
  })

  it('creates a root commit with no parents from staged content', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    repo = add(repo, ['a.txt'])
    const result = commit(repo, 'first commit')

    const commitIds = Object.keys(result.commits)
    expect(commitIds).toHaveLength(1)
    const newCommit = result.commits[commitIds[0]]
    expect(newCommit.parents).toEqual([])
    expect(newCommit.message).toBe('first commit')
    expect(newCommit.tree).toEqual({ 'a.txt': 'hello' })
    expect(result.branches['main']).toBe(newCommit.id)
  })

  it('creates a second commit whose parent is the previous commit', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'v1' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    const firstCommitId = repo.branches['main']

    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    repo = add(repo, ['a.txt'])
    const result = commit(repo, 'second')

    const secondCommitId = result.branches['main']
    expect(secondCommitId).not.toBe(firstCommitId)
    expect(result.commits[secondCommitId].parents).toEqual([firstCommitId])
    expect(Object.keys(result.commits)).toHaveLength(2)
  })

  it('does not clear the staging area after committing', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    repo = add(repo, ['a.txt'])
    const result = commit(repo, 'first commit')
    expect(result.stagingArea).toEqual({ 'a.txt': 'hello' })
  })

  it('is a no-op on a second call with no further changes', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first commit')
    const result = commit(repo, 'second attempt, nothing changed')
    expect(result).toEqual(repo)
    expect(Object.keys(result.commits)).toHaveLength(1)
  })

  it('updates HEAD.commitId directly on a detached HEAD, without moving the branch', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'v1' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    const firstCommitId = repo.branches['main']

    repo = {
      ...repo,
      head: { type: 'detached', commitId: firstCommitId },
      workingDirectory: { 'a.txt': 'v2' },
    }
    repo = add(repo, ['a.txt'])
    const result = commit(repo, 'detached commit')

    expect(result.head.type).toBe('detached')
    expect(result.head).not.toEqual({ type: 'detached', commitId: firstCommitId })
    expect(result.branches['main']).toBe(firstCommitId)
  })

  it('does not mutate the input repoState', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    repo = add(repo, ['a.txt'])
    const before = structuredClone(repo)
    commit(repo, 'first commit')
    expect(repo).toEqual(before)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/git-engine/commit.test.ts
```

Expected: FAIL — `Failed to resolve import "./commit"`.

- [ ] **Step 3: Implement `commit`**

Create `src/git-engine/commit.ts`:

```ts
import { resolveHeadCommitId, resolveHeadTree } from './resolveHead'
import type { Commit, FileTree, RepoState } from './types'

function fileTreesEqual(a: FileTree, b: FileTree): boolean {
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => a[key] === b[key])
}

export function commit(repoState: RepoState, message: string): RepoState {
  const parentId = resolveHeadCommitId(repoState)
  const parentTree = resolveHeadTree(repoState)

  if (fileTreesEqual(repoState.stagingArea, parentTree)) {
    return repoState
  }

  const newCommit: Commit = {
    id: crypto.randomUUID(),
    parents: parentId === undefined ? [] : [parentId],
    message,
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

- [ ] **Step 4: Run the test to verify it passes**

```bash
pnpm exec vitest run src/git-engine/commit.test.ts
```

Expected: `Test Files  1 passed (1)` / `Tests  7 passed (7)`.

- [ ] **Step 5: Add `commit` to the barrel export**

In `src/git-engine/index.ts`, add this line after `export { add } from './add'`:

```ts
export { commit } from './commit'
```

- [ ] **Step 6: Verify types and lint**

```bash
pnpm exec tsc -b
pnpm run lint
```

Expected: no output from either command.

- [ ] **Step 7: Commit**

```bash
git add src/git-engine/commit.ts src/git-engine/commit.test.ts src/git-engine/index.ts
git commit -m "feat: implement git-engine commit operation"
```

---

### Task 5: `status` operation

**Files:**
- Modify: `src/git-engine/types.ts` (add `StatusMap`)
- Create: `src/git-engine/status.ts`, `src/git-engine/status.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Consumes: `resolveHeadTree` from `./resolveHead` (Task 1); `add`, `commit` from Tasks 3-4 (test setup only); `FilePath`, `FileStatus`, `RepoState` from `./types`.
- Produces: `StatusMap` type (`Record<FilePath, FileStatus>`) added to `./types`; `status(repoState: RepoState): StatusMap`, both exported from `index.ts`.

- [ ] **Step 1: Write the failing test**

Create `src/git-engine/status.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { status } from './status'
import { add } from './add'
import { commit } from './commit'
import { createEmptyRepo } from './createEmptyRepo'
import type { RepoState } from './types'

describe('status', () => {
  it('returns an empty map for a fresh empty repo', () => {
    expect(status(createEmptyRepo())).toEqual({})
  })

  it('marks a new file with no staged or committed history as untracked', () => {
    const repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    expect(status(repo)).toEqual({ 'a.txt': 'untracked' })
  })

  it('marks a newly staged file (not yet committed) as staged', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    repo = add(repo, ['a.txt'])
    expect(status(repo)).toEqual({ 'a.txt': 'staged' })
  })

  it('marks a clean, committed file as committed', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hello' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    expect(status(repo)).toEqual({ 'a.txt': 'committed' })
  })

  it('marks a committed file edited again in the working directory as modified', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'v1' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    expect(status(repo)).toEqual({ 'a.txt': 'modified' })
  })

  it('marks a staged edit to an already-committed file as staged', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'v1' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    repo = add(repo, ['a.txt'])
    expect(status(repo)).toEqual({ 'a.txt': 'staged' })
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/git-engine/status.test.ts
```

Expected: FAIL — `Failed to resolve import "./status"`.

- [ ] **Step 3: Add `StatusMap` to the type model**

In `src/git-engine/types.ts`, add this after the existing `FileStatus` type definition (after line 30, before the `Remote` interface):

```ts
/** Per-file status for every path known to a repo (working directory, staging area, or last commit). */
export type StatusMap = Record<FilePath, FileStatus>
```

- [ ] **Step 4: Implement `status`**

Create `src/git-engine/status.ts`:

```ts
import { resolveHeadTree } from './resolveHead'
import type { FileStatus, RepoState, StatusMap } from './types'

export function status(repoState: RepoState): StatusMap {
  const committedTree = resolveHeadTree(repoState)
  const { workingDirectory, stagingArea } = repoState
  const allPaths = new Set([
    ...Object.keys(committedTree),
    ...Object.keys(stagingArea),
    ...Object.keys(workingDirectory),
  ])

  const result: StatusMap = {}
  for (const path of allPaths) {
    const workingContent = workingDirectory[path]
    const stagedContent = stagingArea[path]
    const committedContent = committedTree[path]

    let fileStatus: FileStatus
    if (workingContent !== stagedContent) {
      fileStatus =
        stagedContent === undefined && committedContent === undefined ? 'untracked' : 'modified'
    } else if (stagedContent !== committedContent) {
      fileStatus = 'staged'
    } else {
      fileStatus = 'committed'
    }
    result[path] = fileStatus
  }
  return result
}
```

- [ ] **Step 5: Run the test to verify it passes**

```bash
pnpm exec vitest run src/git-engine/status.test.ts
```

Expected: `Test Files  1 passed (1)` / `Tests  6 passed (6)`.

- [ ] **Step 6: Add `StatusMap` and `status` to the barrel export**

In `src/git-engine/index.ts`, add `StatusMap` to the `export type { ... }` list (after `FileStatus,`), and add this line after `export { commit } from './commit'`:

```ts
export { status } from './status'
```

The type export block should now read:

```ts
export type {
  CommitId,
  BranchName,
  FilePath,
  FileContent,
  FileTree,
  Commit,
  CommitMap,
  BranchMap,
  Head,
  FileStatus,
  StatusMap,
  Remote,
  RepoState,
} from './types'
```

- [ ] **Step 7: Verify types and lint**

```bash
pnpm exec tsc -b
pnpm run lint
```

Expected: no output from either command.

- [ ] **Step 8: Commit**

```bash
git add src/git-engine/types.ts src/git-engine/status.ts src/git-engine/status.test.ts src/git-engine/index.ts
git commit -m "feat: implement git-engine status operation"
```

---

### Task 6: `log` operation

**Files:**
- Create: `src/git-engine/log.ts`, `src/git-engine/log.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Consumes: `resolveHeadCommitId` from `./resolveHead` (Task 1); `add`, `commit` from Tasks 3-4 (test setup only); `Commit`, `RepoState` from `./types`.
- Produces: `log(repoState: RepoState): Commit[]`, exported from `index.ts`. Returns commits newest-first (the commit HEAD points at, then walking `parents[0]` back to the root).

- [ ] **Step 1: Write the failing test**

Create `src/git-engine/log.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { log } from './log'
import { add } from './add'
import { commit } from './commit'
import { createEmptyRepo } from './createEmptyRepo'
import type { RepoState } from './types'

describe('log', () => {
  it('returns an empty array for a repo with no commits', () => {
    expect(log(createEmptyRepo())).toEqual([])
  })

  it('returns a single commit for a repo with one commit', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'v1' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')

    const result = log(repo)
    expect(result).toHaveLength(1)
    expect(result[0].message).toBe('first')
  })

  it('returns commits newest-first for a repo with multiple commits', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'v1' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'second')

    const result = log(repo)
    expect(result.map((c) => c.message)).toEqual(['second', 'first'])
  })

  it('walks from the detached commit when HEAD is detached', () => {
    let repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'v1' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    const firstCommitId = repo.branches['main']

    repo = { ...repo, head: { type: 'detached', commitId: firstCommitId } }
    const result = log(repo)
    expect(result.map((c) => c.message)).toEqual(['first'])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/git-engine/log.test.ts
```

Expected: FAIL — `Failed to resolve import "./log"`.

- [ ] **Step 3: Implement `log`**

Create `src/git-engine/log.ts`:

```ts
import { resolveHeadCommitId } from './resolveHead'
import type { Commit, RepoState } from './types'

export function log(repoState: RepoState): Commit[] {
  const result: Commit[] = []
  let currentId = resolveHeadCommitId(repoState)
  while (currentId !== undefined) {
    const currentCommit = repoState.commits[currentId]
    result.push(currentCommit)
    currentId = currentCommit.parents[0]
  }
  return result
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
pnpm exec vitest run src/git-engine/log.test.ts
```

Expected: `Test Files  1 passed (1)` / `Tests  4 passed (4)`.

- [ ] **Step 5: Add `log` to the barrel export**

In `src/git-engine/index.ts`, add this line after `export { status } from './status'`:

```ts
export { log } from './log'
```

- [ ] **Step 6: Verify types and lint**

```bash
pnpm exec tsc -b
pnpm run lint
```

Expected: no output from either command.

- [ ] **Step 7: Commit**

```bash
git add src/git-engine/log.ts src/git-engine/log.test.ts src/git-engine/index.ts
git commit -m "feat: implement git-engine log operation"
```

---

### Task 7: `diff` operation

**Files:**
- Modify: `src/git-engine/types.ts` (add `DiffStatus`, `FileDiff`)
- Create: `src/git-engine/diff.ts`, `src/git-engine/diff.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Consumes: `FilePath`, `FileContent`, `RepoState` from `./types`.
- Produces: `DiffStatus` (`'modified' | 'removed'`) and `FileDiff` types added to `./types`; `diff(repoState: RepoState): FileDiff[]`, both exported from `index.ts`.

- [ ] **Step 1: Write the failing test**

Create `src/git-engine/diff.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { diff } from './diff'
import { createEmptyRepo } from './createEmptyRepo'
import type { RepoState } from './types'

describe('diff', () => {
  it('returns an empty array when nothing has changed', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
      stagingArea: { 'a.txt': 'hello' },
    }
    expect(diff(repo)).toEqual([])
  })

  it('reports a modified file whose working content differs from staged content', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v2' },
      stagingArea: { 'a.txt': 'v1' },
    }
    expect(diff(repo)).toEqual([
      { path: 'a.txt', status: 'modified', workingContent: 'v2', stagedContent: 'v1' },
    ])
  })

  it('reports a removed file that is staged but missing from the working directory', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: {},
      stagingArea: { 'a.txt': 'v1' },
    }
    expect(diff(repo)).toEqual([
      { path: 'a.txt', status: 'removed', workingContent: undefined, stagedContent: 'v1' },
    ])
  })

  it('excludes untracked files (present in working directory but never staged)', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello', 'new.txt': 'brand new' },
      stagingArea: { 'a.txt': 'hello' },
    }
    expect(diff(repo)).toEqual([])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/git-engine/diff.test.ts
```

Expected: FAIL — `Failed to resolve import "./diff"`.

- [ ] **Step 3: Add `DiffStatus` and `FileDiff` to the type model**

In `src/git-engine/types.ts`, add this at the end of the file (after the `RepoState` interface):

```ts
export type DiffStatus = 'modified' | 'removed'

export interface FileDiff {
  path: FilePath
  status: DiffStatus
  workingContent: FileContent | undefined
  stagedContent: FileContent
}
```

- [ ] **Step 4: Implement `diff`**

Create `src/git-engine/diff.ts`:

```ts
import type { DiffStatus, FileDiff, RepoState } from './types'

export function diff(repoState: RepoState): FileDiff[] {
  const { workingDirectory, stagingArea } = repoState
  const result: FileDiff[] = []

  for (const path of Object.keys(stagingArea)) {
    const workingContent = workingDirectory[path]
    const stagedContent = stagingArea[path]
    if (workingContent === stagedContent) continue

    const status: DiffStatus = workingContent === undefined ? 'removed' : 'modified'
    result.push({ path, status, workingContent, stagedContent })
  }

  return result
}
```

- [ ] **Step 5: Run the test to verify it passes**

```bash
pnpm exec vitest run src/git-engine/diff.test.ts
```

Expected: `Test Files  1 passed (1)` / `Tests  4 passed (4)`.

- [ ] **Step 6: Add the new types and `diff` to the barrel export**

Replace the contents of `src/git-engine/index.ts` with:

```ts
export type {
  CommitId,
  BranchName,
  FilePath,
  FileContent,
  FileTree,
  Commit,
  CommitMap,
  BranchMap,
  Head,
  FileStatus,
  StatusMap,
  DiffStatus,
  FileDiff,
  Remote,
  RepoState,
} from './types'

export { createEmptyRepo } from './createEmptyRepo'
export { init } from './init'
export { add } from './add'
export { commit } from './commit'
export { status } from './status'
export { log } from './log'
export { diff } from './diff'
```

- [ ] **Step 7: Verify types, lint, and the full suite**

```bash
pnpm exec tsc -b
pnpm run lint
pnpm run format:check
pnpm test
```

Expected: `tsc -b` and `lint` produce no output. `pnpm test` shows all git-engine test files passing (`createEmptyRepo`, `resolveHead`, `init`, `add`, `commit`, `status`, `log`, `diff` — 8 files) plus the pre-existing `WorldListPage`/`LessonPage` route tests, all green. `format:check` should report the new/changed files under `src/git-engine/` as clean.

- [ ] **Step 8: Commit**

```bash
git add src/git-engine/types.ts src/git-engine/diff.ts src/git-engine/diff.test.ts src/git-engine/index.ts
git commit -m "feat: implement git-engine diff operation"
```

---

## Self-Review Notes

- **Spec coverage:** all of issue #3's acceptance criteria are covered — `init`/`add`/`commit`/`status`/`log`/`diff` implemented and unit tested (Tasks 2-7); the three named edge cases are explicitly tested (`commit` with nothing staged — Task 4 tests 1 and 5; `add` of untracked vs. modified files — Task 3 tests 1 and 2; `diff` with no changes — Task 7 test 1); "no UI/rendering code" holds — every new file lives under `src/git-engine/` with zero `react`/`react-dom`/`react-router-dom` imports.
- **Placeholder scan:** no TBD/hand-waved steps — every step has exact file content or exact commands; no step says "similar to Task N" without repeating the actual code.
- **Type consistency:** `resolveHeadCommitId`/`resolveHeadTree` signatures (Task 1) match their call sites in `commit.ts` (Task 4), `status.ts` (Task 5), and `log.ts` (Task 6) exactly. `StatusMap` (Task 5) and `DiffStatus`/`FileDiff` (Task 7) are defined once in `types.ts` and consumed only by their own operation's file. Each task's barrel-export step matches exactly what that task's own file defines — no name mismatches, and Task 7's final `index.ts` listing is the complete, correct union of every prior task's additions.
- **Immutability contract, checked per operation:** `init` reuses the input's `workingDirectory` reference (untouched field, safe structural sharing) while getting fresh `commits`/`branches`/`stagingArea`/`head` from `createEmptyRepo`. `add` shallow-copies `stagingArea` before writing to it. `commit` shallow-copies `commits` and (when applicable) `branches`; on the no-op path it returns the original `repoState` unchanged, which is correct since nothing was produced. `status` and `diff` are pure read-only views that never construct or return a `RepoState` at all. All four write-adjacent operations (`init`, `add`, `commit`) have an explicit "does not mutate the input repoState" test using `structuredClone`.
