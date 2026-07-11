# Git-Engine Repo State Model Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Define the core TypeScript data model for the simulated git engine (GitHub issue #2) — commits, branches, HEAD, working tree/staging area, and a simulated remote — as a UI-agnostic module, plus a `createEmptyRepo()` construction helper with unit tests.

**Architecture:** Pure data modeling, no operations. `src/git-engine/types.ts` defines the object model (`Commit`, `Head`, `RepoState`, `Remote`, etc.) as plain `interface`/`type` declarations — no classes, no enums (this repo's `tsconfig` has `erasableSyntaxOnly: true`, which forbids non-erasable syntax like TS `enum`s). `src/git-engine/createEmptyRepo.ts` provides the one construction helper the issue asks for. `src/git-engine/index.ts` re-exports both, giving later issues (starting with #3, which implements `init`/`add`/`commit`/`status`/`log`/`diff`) a single import path.

**Tech Stack:** TypeScript (strict mode, already enabled repo-wide), Vitest (already configured repo-wide). No new dependencies.

## Global Constraints

- Tech stack is React + TypeScript + Vite, pnpm-managed, TypeScript strict mode — all already configured (issue #1); this issue adds no new dependencies and touches no config files.
- The git-engine module must have **zero UI dependencies** — no import of `react`, `react-dom`, or `react-router-dom` anywhere under `src/git-engine/` (per design spec: "UI-agnostic and independently testable").
- This repo's `tsconfig.app.json` has `"erasableSyntaxOnly": true` — do not use TS `enum`s, parameter properties, or namespaces. Use string-union types (e.g. `'untracked' | 'modified'`) instead of enums.
- This repo's `tsconfig.app.json` has `"verbatimModuleSyntax": true` — any import or re-export that is types-only must use `import type` / `export type`, not a plain `import`/`export`.
- This is pure data modeling — no engine operations (`init`, `add`, `commit`, etc.) belong in this issue. Those are issue #3's scope.
- No real SHA-1/byte-for-byte git compatibility is required — `CommitId` is just an opaque `string` (how IDs get generated is issue #3's concern, not this one's).

---

### Task 1: Define core repo-state types

**Files:**
- Create: `src/git-engine/types.ts`

**Interfaces:**
- Produces (all exported from this file, consumed by Task 2 and by future issues): `CommitId`, `BranchName`, `FilePath`, `FileContent`, `FileTree`, `Commit`, `CommitMap`, `BranchMap`, `Head`, `FileStatus`, `RemoteRepoState`, `Remote`, `RepoState`.

- [ ] **Step 1: Write the types file**

Create `src/git-engine/types.ts`:

```ts
export type CommitId = string
export type BranchName = string
export type FilePath = string
export type FileContent = string

/** A snapshot of file contents, keyed by path. Used for commit trees, the working directory, and the staging area. */
export type FileTree = Record<FilePath, FileContent>

export interface Commit {
  id: CommitId
  /** Zero parents for a root commit, one for a normal commit, two or more for a merge commit. */
  parents: CommitId[]
  message: string
  timestamp: number
  tree: FileTree
}

/** Every commit a repo (local or remote) knows about, keyed by id. */
export type CommitMap = Record<CommitId, Commit>

/** Every branch a repo (local or remote) knows about, mapping its name to the commit it points at. */
export type BranchMap = Record<BranchName, CommitId>

/** HEAD points either at a branch (which may not have a commit yet — an "unborn" branch) or, when detached, directly at a commit. */
export type Head =
  | { type: 'branch'; branchName: BranchName }
  | { type: 'detached'; commitId: CommitId }

/** Per-file working-tree/staging status. Computing this from a RepoState is out of scope for this issue. */
export type FileStatus = 'untracked' | 'modified' | 'staged' | 'committed'

/** A simulated remote is a second, bare repo instance: it has commits and branches, but no HEAD, working directory, or staging area of its own. */
export interface RemoteRepoState {
  commits: CommitMap
  branches: BranchMap
}

export interface Remote {
  name: string
  repo: RemoteRepoState
}

export interface RepoState {
  commits: CommitMap
  branches: BranchMap
  head: Head
  workingDirectory: FileTree
  stagingArea: FileTree
  remotes: Record<string, Remote>
  /** Remote-tracking refs, keyed like `"origin/main"`, updated by fetch/pull/clone/push without touching local branches. */
  remoteTrackingBranches: Record<string, CommitId>
}
```

- [ ] **Step 2: Verify it compiles under strict mode**

```bash
pnpm exec tsc -b
```

Expected: no output (no errors). This is the only meaningful verification for a file with no runtime behavior — a syntax or type error (e.g. accidentally using `enum`, which `erasableSyntaxOnly` forbids) would fail here.

- [ ] **Step 3: Verify lint passes**

```bash
pnpm run lint
```

Expected: no output (no errors).

- [ ] **Step 4: Commit**

```bash
git add src/git-engine/types.ts
git commit -m "feat: define git-engine repo state types"
```

---

### Task 2: Implement `createEmptyRepo()` and the git-engine barrel export

**Files:**
- Create: `src/git-engine/createEmptyRepo.ts`, `src/git-engine/createEmptyRepo.test.ts`, `src/git-engine/index.ts`

**Interfaces:**
- Consumes: `RepoState`, `BranchName` from `./types` (Task 1).
- Produces: `createEmptyRepo(initialBranchName?: BranchName): RepoState` — the construction helper. `initialBranchName` defaults to `'main'`, mirroring real git's configurable initial branch name (`git init -b <name>` / `init.defaultBranch`, default `main` since Git 2.28). `src/git-engine/index.ts` re-exports every type from Task 1 plus `createEmptyRepo`, so later issues import via `from '../git-engine'` (or `'./git-engine'` depending on caller location) instead of reaching into individual files.

- [ ] **Step 1: Write the failing test**

Create `src/git-engine/createEmptyRepo.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from './createEmptyRepo'

describe('createEmptyRepo', () => {
  it('returns a repo with no commits and no branches', () => {
    const repo = createEmptyRepo()
    expect(repo.commits).toEqual({})
    expect(repo.branches).toEqual({})
  })

  it('points HEAD at an unborn main branch', () => {
    const repo = createEmptyRepo()
    expect(repo.head).toEqual({ type: 'branch', branchName: 'main' })
  })

  it('has an empty working directory and staging area', () => {
    const repo = createEmptyRepo()
    expect(repo.workingDirectory).toEqual({})
    expect(repo.stagingArea).toEqual({})
  })

  it('has no remotes or remote-tracking branches', () => {
    const repo = createEmptyRepo()
    expect(repo.remotes).toEqual({})
    expect(repo.remoteTrackingBranches).toEqual({})
  })

  it('returns a fresh object on each call, not shared mutable state', () => {
    const repoA = createEmptyRepo()
    const repoB = createEmptyRepo()
    repoA.branches['main'] = 'abc123'
    expect(repoB.branches).toEqual({})
  })

  it('points HEAD at a custom initial branch name when given one', () => {
    const repo = createEmptyRepo('trunk')
    expect(repo.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/git-engine/createEmptyRepo.test.ts
```

Expected: FAIL — `Failed to resolve import "./createEmptyRepo"` (the module doesn't exist yet).

- [ ] **Step 3: Implement `createEmptyRepo()`**

Create `src/git-engine/createEmptyRepo.ts`:

```ts
import type { BranchName, RepoState } from './types'

export function createEmptyRepo(initialBranchName: BranchName = 'main'): RepoState {
  return {
    commits: {},
    branches: {},
    head: { type: 'branch', branchName: initialBranchName },
    workingDirectory: {},
    stagingArea: {},
    remotes: {},
    remoteTrackingBranches: {},
  }
}
```

`initialBranchName` is a plain optional parameter (defaulting to `'main'`), not an options object — there is only one configurable value here, so an options object would add a destructuring layer with no benefit.

- [ ] **Step 4: Run the test to verify it passes**

```bash
pnpm exec vitest run src/git-engine/createEmptyRepo.test.ts
```

Expected: `Test Files  1 passed (1)` / `Tests  6 passed (6)`.

- [ ] **Step 5: Add the barrel export**

Create `src/git-engine/index.ts`:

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
  RemoteRepoState,
  Remote,
  RepoState,
} from './types'

export { createEmptyRepo } from './createEmptyRepo'
```

- [ ] **Step 6: Run full verification**

```bash
pnpm exec tsc -b
pnpm run lint
pnpm run format:check
pnpm test
```

Expected: `tsc -b` and `lint` produce no output; `pnpm test` shows `Test Files  3 passed (3)` / `Tests  8 passed (8)` (the existing `WorldListPage.test.tsx` and `LessonPage.test.tsx` plus this task's new `createEmptyRepo.test.ts`, now with 6 cases). `format:check` should report the 3 new files under `src/git-engine/` as clean — if it also warns about unrelated pre-existing files (e.g. `README.md`, `vite.config.ts`), that's a known environment quirk on Windows checkouts with `core.autocrlf=true` (CRLF vs. Prettier's LF expectation), not something this task introduced or needs to fix; don't run a blanket `pnpm run format` to "fix" it, since Step 7 only commits `src/git-engine` anyway.

- [ ] **Step 7: Commit**

```bash
git add src/git-engine
git commit -m "feat: implement createEmptyRepo and git-engine barrel export"
```

---

## Self-Review Notes

- **Spec coverage:** all three acceptance criteria are covered — types/interfaces defined and exported (Task 1, re-exported via Task 2's `index.ts`); zero UI dependencies (Global Constraints + no `react`/`react-dom`/`react-router-dom` import anywhere in either task's files — verifiable by inspection); `createEmptyRepo()` with unit tests (Task 2, TDD).
- **Placeholder scan:** no TBD/hand-waved steps — every step has exact file content or exact commands.
- **Type consistency:** `createEmptyRepo.ts`'s return object shape (`commits`, `branches`, `head`, `workingDirectory`, `stagingArea`, `remotes`, `remoteTrackingBranches`) matches `RepoState`'s field names exactly from Task 1; `index.ts`'s re-export list matches every type Task 1 actually defines, with no name mismatches.
- **No repo-level name field:** `RepoState` intentionally has no `name` property. Real git stores no such thing internally — a repo's "name" is just its containing directory, a filesystem detail outside git's object/ref model — so adding one would model something git itself doesn't track. `Remote.name` (e.g. `"origin"`) is different and already correct: it's a local alias the repo itself assigns to a connection, matching `git remote add origin <url>`. A display name for a lesson's local repo, if ever needed, belongs in that lesson's content data, not in `RepoState`.
