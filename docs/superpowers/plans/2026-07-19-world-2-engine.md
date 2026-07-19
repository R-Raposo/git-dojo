# World 2 Engine & Command Layer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement issue #16 — `branch`, `checkout`/`switch`, `merge` engine operations (fast-forward, clean 3-way, conflict detection *and* the resolution arc) plus command-layer wiring, so World 2 lessons are pure content.

**Architecture:** Four tasks. Task 1: data-model additions + `branch`/`listBranches`. Task 2: `checkout`/`checkoutSide` with the shared clean-tree helper. Task 3: `merge`/`mergeAbort` plus the `commit`/`status` conflict-awareness changes. Task 4: parser, dispatch, and walkthrough-equality wiring for all of it. Tasks are sequential.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies.

**Spec:** `docs/superpowers/specs/2026-07-19-world-2-engine-design.md`

## Global Constraints

- Engine conventions as everywhere: pure functions, invalid input = no-op (identity return, `===` the input), fresh top-level object + shallow-copied changed containers + structural sharing on success.
- `crypto.randomUUID()`/`Date.now()` allowed in engine ops (matches `commit`), never in lesson fixtures.
- Conflict markers follow the exact format in the spec (`<<<<<<< HEAD` / `=======` / `>>>>>>> <branch>`); file contents are assumed to end with `\n`.
- Dispatch (not the engine) is responsible for user-facing messages; the engine never throws.
- PATH prefix for every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`

---

## Task 1: Data model + branch/listBranches

**Files:**
- Modify: `src/git-engine/types.ts`
- Create: `src/git-engine/operations/branch.ts`
- Create: `src/git-engine/operations/branch.test.ts`
- Create: `src/git-engine/operations/listBranches.ts`
- Create: `src/git-engine/operations/listBranches.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Produces: `MergeConflict` interface; `RepoState.mergeConflict?: MergeConflict`; `FileStatus` incl. `'conflicted'`; `branch(repoState, branchName): RepoState`; `listBranches(repoState): BranchListEntry[]` with `BranchListEntry = { name: string; isCurrent: boolean }`. All exported from the barrel (types as type-exports).

- [ ] **Step 1: Extend the types**

In `src/git-engine/types.ts`:

Change the `FileStatus` line to:

```ts
export type FileStatus = 'untracked' | 'modified' | 'staged' | 'committed' | 'conflicted'
```

After the `Head` type, add:

```ts
/** Present only while a conflicted merge is in progress. */
export interface MergeConflict {
  theirBranchName: BranchName
  theirCommitId: CommitId
  conflictedPaths: FilePath[]
}
```

In `RepoState`, after `remoteTrackingBranches`, add:

```ts
  /** Set by a conflicted merge; cleared by the concluding commit or merge --abort. */
  mergeConflict?: MergeConflict
```

- [ ] **Step 2: Write the failing branch/listBranches tests**

Create `src/git-engine/operations/branch.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { branch } from './branch'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithOneCommit(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a' } },
    },
    branches: { main: 'c1' },
    stagingArea: { 'a.txt': 'a' },
    workingDirectory: { 'a.txt': 'a' },
  }
}

describe('branch', () => {
  it('creates a branch at the current HEAD commit without switching', () => {
    const repo = repoWithOneCommit()
    const result = branch(repo, 'feature')
    expect(result.branches).toEqual({ main: 'c1', feature: 'c1' })
    expect(result.head).toEqual({ type: 'branch', branchName: 'main' })
  })

  it('is a no-op when the branch already exists', () => {
    const repo = repoWithOneCommit()
    expect(branch(repo, 'main')).toBe(repo)
  })

  it('is a no-op for an empty name', () => {
    const repo = repoWithOneCommit()
    expect(branch(repo, '')).toBe(repo)
  })

  it('is a no-op before the first commit', () => {
    const repo = createEmptyRepo()
    expect(branch(repo, 'feature')).toBe(repo)
  })

  it('is a no-op during a merge conflict', () => {
    const repo: RepoState = {
      ...repoWithOneCommit(),
      mergeConflict: { theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: [] },
    }
    expect(branch(repo, 'feature')).toBe(repo)
  })

  it('shares untouched fields and does not mutate the input', () => {
    const repo = repoWithOneCommit()
    const before = structuredClone(repo)
    const result = branch(repo, 'feature')
    expect(result.commits).toBe(repo.commits)
    expect(result.workingDirectory).toBe(repo.workingDirectory)
    expect(repo).toEqual(before)
  })
})
```

Create `src/git-engine/operations/listBranches.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { listBranches } from './listBranches'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('listBranches', () => {
  it('lists branches sorted by name, marking the current one', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      branches: { main: 'c1', feature: 'c1' },
    }
    expect(listBranches(repo)).toEqual([
      { name: 'feature', isCurrent: false },
      { name: 'main', isCurrent: true },
    ])
  })

  it('marks nothing current on a detached HEAD', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      branches: { main: 'c1' },
      head: { type: 'detached', commitId: 'c1' },
    }
    expect(listBranches(repo)).toEqual([{ name: 'main', isCurrent: false }])
  })

  it('returns an empty list for a repo with no branches', () => {
    expect(listBranches(createEmptyRepo())).toEqual([])
  })
})
```

- [ ] **Step 3: Run to verify failure**

Run: `pnpm exec vitest run src/git-engine/operations/branch.test.ts src/git-engine/operations/listBranches.test.ts`
Expected: FAIL — modules do not exist.

- [ ] **Step 4: Implement**

Create `src/git-engine/operations/branch.ts`:

```ts
import { resolveHeadCommitId } from './resolveHead'
import type { BranchName, RepoState } from '../types'

export function branch(repoState: RepoState, branchName: BranchName): RepoState {
  if (branchName.length === 0) return repoState
  if (branchName in repoState.branches) return repoState
  if (repoState.mergeConflict !== undefined) return repoState
  const headCommitId = resolveHeadCommitId(repoState)
  if (headCommitId === undefined) return repoState
  return {
    ...repoState,
    branches: { ...repoState.branches, [branchName]: headCommitId },
  }
}
```

Create `src/git-engine/operations/listBranches.ts`:

```ts
import type { RepoState } from '../types'

export interface BranchListEntry {
  name: string
  isCurrent: boolean
}

export function listBranches(repoState: RepoState): BranchListEntry[] {
  return Object.keys(repoState.branches)
    .sort()
    .map((name) => ({
      name,
      isCurrent:
        repoState.head.type === 'branch' && repoState.head.branchName === name,
    }))
}
```

In `src/git-engine/index.ts`: ensure `MergeConflict` is exported from the types export line (add to the existing `export type { ... } from './types'` list), and after the `restore` export add:

```ts
export { branch } from './operations/branch'
export { listBranches } from './operations/listBranches'
export type { BranchListEntry } from './operations/listBranches'
```

- [ ] **Step 5: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (9 new tests).

```bash
git add src/git-engine/types.ts src/git-engine/operations/branch.ts src/git-engine/operations/branch.test.ts src/git-engine/operations/listBranches.ts src/git-engine/operations/listBranches.test.ts src/git-engine/index.ts
git commit -m "feat: add merge-conflict data model and branch/listBranches operations"
```

---

## Task 2: checkout + checkoutSide

**Files:**
- Create: `src/git-engine/operations/isClean.ts` (internal — NOT barrel-exported, like `resolveHead`)
- Create: `src/git-engine/operations/checkout.ts`
- Create: `src/git-engine/operations/checkout.test.ts`
- Create: `src/git-engine/operations/checkoutSide.ts`
- Create: `src/git-engine/operations/checkoutSide.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Produces: `checkout(repoState, target: string): RepoState`; `checkoutSide(repoState, side: 'ours' | 'theirs', filePaths: FilePath[]): RepoState`; internal `isWorkingTreeClean(repoState): boolean`.

- [ ] **Step 1: Write the failing tests**

Create `src/git-engine/operations/checkout.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { checkout } from './checkout'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithTwoBranches(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'v1' } },
      c2: { id: 'c2', parents: ['c1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'v2' } },
    },
    branches: { main: 'c1', feature: 'c2' },
    stagingArea: { 'a.txt': 'v1' },
    workingDirectory: { 'a.txt': 'v1' },
  }
}

describe('checkout', () => {
  it('switches to another branch and replaces working dir and staging with its tree', () => {
    const result = checkout(repoWithTwoBranches(), 'feature')
    expect(result.head).toEqual({ type: 'branch', branchName: 'feature' })
    expect(result.workingDirectory).toEqual({ 'a.txt': 'v2' })
    expect(result.stagingArea).toEqual({ 'a.txt': 'v2' })
  })

  it('detaches HEAD when the target is a commit id', () => {
    const result = checkout(repoWithTwoBranches(), 'c2')
    expect(result.head).toEqual({ type: 'detached', commitId: 'c2' })
    expect(result.workingDirectory).toEqual({ 'a.txt': 'v2' })
  })

  it('prefers a branch over a commit when a name is both', () => {
    const repo = repoWithTwoBranches()
    const withOddBranch: RepoState = {
      ...repo,
      branches: { ...repo.branches, c2: 'c1' },
    }
    const result = checkout(withOddBranch, 'c2')
    expect(result.head).toEqual({ type: 'branch', branchName: 'c2' })
  })

  it('moves only HEAD when the target points at the current commit, even with a dirty tree', () => {
    const repo = repoWithTwoBranches()
    const dirty: RepoState = {
      ...repo,
      branches: { ...repo.branches, twin: 'c1' },
      workingDirectory: { 'a.txt': 'edited' },
    }
    const result = checkout(dirty, 'twin')
    expect(result.head).toEqual({ type: 'branch', branchName: 'twin' })
    expect(result.workingDirectory).toBe(dirty.workingDirectory)
    expect(result.stagingArea).toBe(dirty.stagingArea)
  })

  it('is a no-op when the tree is dirty and the target is a different commit', () => {
    const dirty: RepoState = {
      ...repoWithTwoBranches(),
      workingDirectory: { 'a.txt': 'edited' },
    }
    expect(checkout(dirty, 'feature')).toBe(dirty)
  })

  it('is a no-op for an unknown target', () => {
    const repo = repoWithTwoBranches()
    expect(checkout(repo, 'nope')).toBe(repo)
  })

  it('is a no-op when already on the target branch', () => {
    const repo = repoWithTwoBranches()
    expect(checkout(repo, 'main')).toBe(repo)
  })

  it('is a no-op during a merge conflict', () => {
    const repo: RepoState = {
      ...repoWithTwoBranches(),
      mergeConflict: { theirBranchName: 'x', theirCommitId: 'c2', conflictedPaths: [] },
    }
    expect(checkout(repo, 'feature')).toBe(repo)
  })

  it('does not mutate the input', () => {
    const repo = repoWithTwoBranches()
    const before = structuredClone(repo)
    checkout(repo, 'feature')
    expect(repo).toEqual(before)
  })
})
```

Create `src/git-engine/operations/checkoutSide.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { checkoutSide } from './checkoutSide'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

const MARKERS =
  '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> other\n'

function conflictedRepo(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      base: { id: 'base', parents: [], message: 'base', timestamp: 1, tree: { 'a.txt': 'base\n' } },
      ours: { id: 'ours', parents: ['base'], message: 'ours', timestamp: 2, tree: { 'a.txt': 'ours\n' } },
      theirs: { id: 'theirs', parents: ['base'], message: 'theirs', timestamp: 3, tree: { 'a.txt': 'theirs\n' } },
    },
    branches: { main: 'ours', other: 'theirs' },
    stagingArea: {},
    workingDirectory: { 'a.txt': MARKERS },
    mergeConflict: {
      theirBranchName: 'other',
      theirCommitId: 'theirs',
      conflictedPaths: ['a.txt'],
    },
  }
}

describe('checkoutSide', () => {
  it('replaces working content with our side', () => {
    const result = checkoutSide(conflictedRepo(), 'ours', ['a.txt'])
    expect(result.workingDirectory['a.txt']).toBe('ours\n')
  })

  it('replaces working content with their side', () => {
    const result = checkoutSide(conflictedRepo(), 'theirs', ['a.txt'])
    expect(result.workingDirectory['a.txt']).toBe('theirs\n')
  })

  it('does not touch the staging area', () => {
    const repo = conflictedRepo()
    const result = checkoutSide(repo, 'theirs', ['a.txt'])
    expect(result.stagingArea).toBe(repo.stagingArea)
  })

  it('ignores paths that are not conflicted', () => {
    const repo: RepoState = {
      ...conflictedRepo(),
      workingDirectory: { 'a.txt': MARKERS, 'b.txt': 'clean\n' },
    }
    const result = checkoutSide(repo, 'ours', ['b.txt'])
    expect(result.workingDirectory['b.txt']).toBe('clean\n')
  })

  it('is a no-op without a merge conflict', () => {
    const repo: RepoState = { ...conflictedRepo(), mergeConflict: undefined }
    expect(checkoutSide(repo, 'ours', ['a.txt'])).toBe(repo)
  })

  it('does not mutate the input', () => {
    const repo = conflictedRepo()
    const before = structuredClone(repo)
    checkoutSide(repo, 'theirs', ['a.txt'])
    expect(repo).toEqual(before)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm exec vitest run src/git-engine/operations/checkout.test.ts src/git-engine/operations/checkoutSide.test.ts`
Expected: FAIL — modules do not exist.

- [ ] **Step 3: Implement**

Create `src/git-engine/operations/isClean.ts`:

```ts
import { status } from './status'
import type { RepoState } from '../types'

/** True when every known path is committed (working == staged == HEAD tree). */
export function isWorkingTreeClean(repoState: RepoState): boolean {
  return Object.values(status(repoState)).every(
    (fileStatus) => fileStatus === 'committed',
  )
}
```

Create `src/git-engine/operations/checkout.ts`:

```ts
import { isWorkingTreeClean } from './isClean'
import { resolveHeadCommitId } from './resolveHead'
import type { Head, RepoState } from '../types'

export function checkout(repoState: RepoState, target: string): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState

  const targetBranchCommitId = repoState.branches[target]
  const targetIsBranch = targetBranchCommitId !== undefined
  const targetCommit = targetIsBranch
    ? repoState.commits[targetBranchCommitId]
    : repoState.commits[target]
  if (targetCommit === undefined) return repoState

  if (repoState.head.type === 'branch' && repoState.head.branchName === target) {
    return repoState
  }

  const head: Head = targetIsBranch
    ? { type: 'branch', branchName: target }
    : { type: 'detached', commitId: target }

  if (resolveHeadCommitId(repoState) === targetCommit.id) {
    return { ...repoState, head }
  }

  if (!isWorkingTreeClean(repoState)) return repoState

  return {
    ...repoState,
    head,
    workingDirectory: { ...targetCommit.tree },
    stagingArea: { ...targetCommit.tree },
  }
}
```

Create `src/git-engine/operations/checkoutSide.ts`:

```ts
import { resolveHeadTree } from './resolveHead'
import type { FilePath, RepoState } from '../types'

export function checkoutSide(
  repoState: RepoState,
  side: 'ours' | 'theirs',
  filePaths: FilePath[],
): RepoState {
  const conflict = repoState.mergeConflict
  if (conflict === undefined) return repoState
  const theirsCommit = repoState.commits[conflict.theirCommitId]
  if (theirsCommit === undefined) return repoState

  const sourceTree = side === 'ours' ? resolveHeadTree(repoState) : theirsCommit.tree
  const workingDirectory = { ...repoState.workingDirectory }
  let changed = false
  for (const path of filePaths) {
    if (!conflict.conflictedPaths.includes(path)) continue
    changed = true
    if (path in sourceTree) {
      workingDirectory[path] = sourceTree[path]
    } else {
      delete workingDirectory[path]
    }
  }
  if (!changed) return repoState
  return { ...repoState, workingDirectory }
}
```

In `src/git-engine/index.ts`, after the `listBranches` exports add:

```ts
export { checkout } from './operations/checkout'
export { checkoutSide } from './operations/checkoutSide'
```

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (15 new tests).

```bash
git add src/git-engine/operations/isClean.ts src/git-engine/operations/checkout.ts src/git-engine/operations/checkout.test.ts src/git-engine/operations/checkoutSide.ts src/git-engine/operations/checkoutSide.test.ts src/git-engine/index.ts
git commit -m "feat: add checkout and conflict-side checkout operations"
```

---

## Task 3: merge + mergeAbort + commit/status conflict-awareness

**Files:**
- Create: `src/git-engine/operations/merge.ts`
- Create: `src/git-engine/operations/merge.test.ts`
- Create: `src/git-engine/operations/mergeAbort.ts`
- Modify: `src/git-engine/operations/commit.ts`
- Modify: `src/git-engine/operations/status.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Produces: `merge(repoState, branchName): RepoState`; `mergeAbort(repoState): RepoState`; `isAncestor(commits: CommitMap, ancestorId: CommitId, descendantId: CommitId): boolean` (barrel-exported read-only graph query — dispatch uses it to distinguish "already up to date" from "blocked: dirty"); conflict-aware `commit` and `status`.
- Conflict behavior contract (used by Task 4 and lesson content): on conflict, conflicted paths are **removed from staging**; working gets marker text; `status` reports `'conflicted'` while the path is missing from staging; resolution = replace working content (`checkoutSide` or nothing) → `add` → `commit` (creates the two-parent merge commit, clears `mergeConflict`).

- [ ] **Step 1: Write the failing tests**

Create `src/git-engine/operations/merge.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { add } from './add'
import { checkoutSide } from './checkoutSide'
import { commit } from './commit'
import { merge, isAncestor } from './merge'
import { mergeAbort } from './mergeAbort'
import { status } from './status'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function ffRepo(): RepoState {
  // main at c1; feature at c1 -> c2
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'v1\n' } },
      c2: { id: 'c2', parents: ['c1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'v2\n' } },
    },
    branches: { main: 'c1', feature: 'c2' },
    stagingArea: { 'a.txt': 'v1\n' },
    workingDirectory: { 'a.txt': 'v1\n' },
  }
}

function divergedRepo(): RepoState {
  // base c1 { a, b }; main adds c2 changing a; other adds c3 changing b — clean 3-way
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'base', timestamp: 1, tree: { 'a.txt': 'a1\n', 'b.txt': 'b1\n' } },
      c2: { id: 'c2', parents: ['c1'], message: 'ours', timestamp: 2, tree: { 'a.txt': 'a2\n', 'b.txt': 'b1\n' } },
      c3: { id: 'c3', parents: ['c1'], message: 'theirs', timestamp: 3, tree: { 'a.txt': 'a1\n', 'b.txt': 'b2\n' } },
    },
    branches: { main: 'c2', other: 'c3' },
    stagingArea: { 'a.txt': 'a2\n', 'b.txt': 'b1\n' },
    workingDirectory: { 'a.txt': 'a2\n', 'b.txt': 'b1\n' },
  }
}

function conflictRepo(): RepoState {
  // base c1 { a }; main c2 and other c3 both change a differently
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'base', timestamp: 1, tree: { 'a.txt': 'base\n' } },
      c2: { id: 'c2', parents: ['c1'], message: 'ours', timestamp: 2, tree: { 'a.txt': 'ours\n' } },
      c3: { id: 'c3', parents: ['c1'], message: 'theirs', timestamp: 3, tree: { 'a.txt': 'theirs\n' } },
    },
    branches: { main: 'c2', other: 'c3' },
    stagingArea: { 'a.txt': 'ours\n' },
    workingDirectory: { 'a.txt': 'ours\n' },
  }
}

describe('isAncestor', () => {
  it('finds direct and transitive ancestors', () => {
    const { commits } = ffRepo()
    expect(isAncestor(commits, 'c1', 'c2')).toBe(true)
    expect(isAncestor(commits, 'c1', 'c1')).toBe(true)
    expect(isAncestor(commits, 'c2', 'c1')).toBe(false)
  })
})

describe('merge: fast-forward', () => {
  it('moves the current branch ref without creating a commit', () => {
    const repo = ffRepo()
    const result = merge(repo, 'feature')
    expect(result.branches['main']).toBe('c2')
    expect(Object.keys(result.commits)).toHaveLength(2)
    expect(result.workingDirectory).toEqual({ 'a.txt': 'v2\n' })
    expect(result.stagingArea).toEqual({ 'a.txt': 'v2\n' })
  })

  it('is a no-op when already up to date', () => {
    const repo = ffRepo()
    const onFeature: RepoState = {
      ...repo,
      head: { type: 'branch', branchName: 'feature' },
      workingDirectory: { 'a.txt': 'v2\n' },
      stagingArea: { 'a.txt': 'v2\n' },
    }
    expect(merge(onFeature, 'main')).toBe(onFeature)
  })
})

describe('merge: clean 3-way', () => {
  it('creates a two-parent merge commit combining both changes', () => {
    const result = merge(divergedRepo(), 'other')
    const tipId = result.branches['main']
    const tip = result.commits[tipId]
    expect(tip.parents).toEqual(['c2', 'c3'])
    expect(tip.message).toBe("Merge branch 'other'")
    expect(tip.tree).toEqual({ 'a.txt': 'a2\n', 'b.txt': 'b2\n' })
    expect(result.workingDirectory).toEqual(tip.tree)
    expect(result.stagingArea).toEqual(tip.tree)
    expect(result.mergeConflict).toBeUndefined()
  })
})

describe('merge: conflict', () => {
  it('creates no commit, writes markers, and records the conflict', () => {
    const result = merge(conflictRepo(), 'other')
    expect(Object.keys(result.commits)).toHaveLength(3)
    expect(result.branches['main']).toBe('c2')
    expect(result.mergeConflict).toEqual({
      theirBranchName: 'other',
      theirCommitId: 'c3',
      conflictedPaths: ['a.txt'],
    })
    expect(result.workingDirectory['a.txt']).toBe(
      '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> other\n',
    )
    expect(result.stagingArea['a.txt']).toBeUndefined()
    expect(status(result)['a.txt']).toBe('conflicted')
  })

  it('resolution arc: checkoutSide + add + commit concludes the merge', () => {
    let state = merge(conflictRepo(), 'other')
    state = checkoutSide(state, 'theirs', ['a.txt'])
    state = add(state, ['a.txt'])
    state = commit(state, 'Merge other')
    const tipId = state.branches['main']
    const tip = state.commits[tipId]
    expect(tip.parents).toEqual(['c2', 'c3'])
    expect(tip.tree).toEqual({ 'a.txt': 'theirs\n' })
    expect(state.mergeConflict).toBeUndefined()
    expect(status(state)['a.txt']).toBe('committed')
  })

  it('commit is a no-op while conflicts are unresolved', () => {
    const state = merge(conflictRepo(), 'other')
    expect(commit(state, 'too early')).toBe(state)
  })

  it('commit is a no-op when marker text was staged', () => {
    let state = merge(conflictRepo(), 'other')
    state = add(state, ['a.txt'])
    expect(commit(state, 'markers staged')).toBe(state)
  })

  it('mergeAbort restores the pre-merge tree and clears the conflict', () => {
    const state = merge(conflictRepo(), 'other')
    const aborted = mergeAbort(state)
    expect(aborted.mergeConflict).toBeUndefined()
    expect(aborted.workingDirectory).toEqual({ 'a.txt': 'ours\n' })
    expect(aborted.stagingArea).toEqual({ 'a.txt': 'ours\n' })
    expect(aborted.branches).toEqual(state.branches)
  })

  it('mergeAbort is a no-op without a conflict', () => {
    const repo = conflictRepo()
    expect(mergeAbort(repo)).toBe(repo)
  })
})

describe('merge: no-ops', () => {
  it('no-ops on detached HEAD, unknown branch, self-merge, and dirty tree', () => {
    const repo = divergedRepo()
    const detached: RepoState = { ...repo, head: { type: 'detached', commitId: 'c2' } }
    expect(merge(detached, 'other')).toBe(detached)
    expect(merge(repo, 'nope')).toBe(repo)
    expect(merge(repo, 'main')).toBe(repo)
    const dirty: RepoState = { ...repo, workingDirectory: { ...repo.workingDirectory, 'a.txt': 'edited' } }
    expect(merge(dirty, 'other')).toBe(dirty)
  })

  it('does not mutate the input on a conflicted merge', () => {
    const repo = conflictRepo()
    const before = structuredClone(repo)
    merge(repo, 'other')
    expect(repo).toEqual(before)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm exec vitest run src/git-engine/operations/merge.test.ts`
Expected: FAIL — `./merge` does not exist.

- [ ] **Step 3: Implement merge and mergeAbort**

Create `src/git-engine/operations/merge.ts`:

```ts
import { isWorkingTreeClean } from './isClean'
import type {
  Commit,
  CommitId,
  CommitMap,
  FilePath,
  FileTree,
  RepoState,
} from '../types'

function collectAncestors(commits: CommitMap, startId: CommitId): Set<CommitId> {
  const seen = new Set<CommitId>()
  const queue = [startId]
  while (queue.length > 0) {
    const id = queue.shift() as CommitId
    if (seen.has(id)) continue
    seen.add(id)
    const commitEntry = commits[id]
    if (commitEntry !== undefined) queue.push(...commitEntry.parents)
  }
  return seen
}

/** True when ancestorId is reachable from descendantId (a commit is its own ancestor). */
export function isAncestor(
  commits: CommitMap,
  ancestorId: CommitId,
  descendantId: CommitId,
): boolean {
  return collectAncestors(commits, descendantId).has(ancestorId)
}

function findMergeBase(
  commits: CommitMap,
  oursId: CommitId,
  theirsId: CommitId,
): CommitId | undefined {
  const theirAncestors = collectAncestors(commits, theirsId)
  const seen = new Set<CommitId>()
  const queue = [oursId]
  while (queue.length > 0) {
    const id = queue.shift() as CommitId
    if (seen.has(id)) continue
    seen.add(id)
    if (theirAncestors.has(id)) return id
    const commitEntry = commits[id]
    if (commitEntry !== undefined) queue.push(...commitEntry.parents)
  }
  return undefined
}

export function merge(repoState: RepoState, branchName: string): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState
  if (repoState.head.type !== 'branch') return repoState
  const currentBranch = repoState.head.branchName
  if (branchName === currentBranch) return repoState

  const oursId = repoState.branches[currentBranch]
  const theirsId = repoState.branches[branchName]
  if (oursId === undefined || theirsId === undefined) return repoState
  const oursCommit = repoState.commits[oursId]
  const theirsCommit = repoState.commits[theirsId]
  if (oursCommit === undefined || theirsCommit === undefined) return repoState

  if (!isWorkingTreeClean(repoState)) return repoState

  if (isAncestor(repoState.commits, theirsId, oursId)) return repoState

  if (isAncestor(repoState.commits, oursId, theirsId)) {
    return {
      ...repoState,
      branches: { ...repoState.branches, [currentBranch]: theirsId },
      workingDirectory: { ...theirsCommit.tree },
      stagingArea: { ...theirsCommit.tree },
    }
  }

  const baseId = findMergeBase(repoState.commits, oursId, theirsId)
  const baseTree: FileTree = baseId !== undefined ? repoState.commits[baseId].tree : {}
  const oursTree = oursCommit.tree
  const theirsTree = theirsCommit.tree

  const allPaths = [
    ...new Set([
      ...Object.keys(baseTree),
      ...Object.keys(oursTree),
      ...Object.keys(theirsTree),
    ]),
  ].sort()

  const mergedTree: FileTree = {}
  const conflictedPaths: FilePath[] = []
  for (const path of allPaths) {
    const base = baseTree[path]
    const ours = oursTree[path]
    const theirs = theirsTree[path]
    if (ours === theirs) {
      if (ours !== undefined) mergedTree[path] = ours
    } else if (ours === base) {
      if (theirs !== undefined) mergedTree[path] = theirs
    } else if (theirs === base) {
      if (ours !== undefined) mergedTree[path] = ours
    } else {
      conflictedPaths.push(path)
    }
  }

  if (conflictedPaths.length === 0) {
    const mergeCommit: Commit = {
      id: crypto.randomUUID(),
      parents: [oursId, theirsId],
      message: `Merge branch '${branchName}'`,
      timestamp: Date.now(),
      tree: mergedTree,
    }
    return {
      ...repoState,
      commits: { ...repoState.commits, [mergeCommit.id]: mergeCommit },
      branches: { ...repoState.branches, [currentBranch]: mergeCommit.id },
      workingDirectory: { ...mergedTree },
      stagingArea: { ...mergedTree },
    }
  }

  const workingDirectory: FileTree = { ...mergedTree }
  const stagingArea: FileTree = { ...mergedTree }
  for (const path of conflictedPaths) {
    const ours = oursTree[path] ?? ''
    const theirs = theirsTree[path] ?? ''
    workingDirectory[path] = `<<<<<<< HEAD\n${ours}=======\n${theirs}>>>>>>> ${branchName}\n`
    delete stagingArea[path]
  }

  return {
    ...repoState,
    workingDirectory,
    stagingArea,
    mergeConflict: {
      theirBranchName: branchName,
      theirCommitId: theirsId,
      conflictedPaths,
    },
  }
}
```

Create `src/git-engine/operations/mergeAbort.ts`:

```ts
import { resolveHeadTree } from './resolveHead'
import type { RepoState } from '../types'

export function mergeAbort(repoState: RepoState): RepoState {
  if (repoState.mergeConflict === undefined) return repoState
  const headTree = resolveHeadTree(repoState)
  const next: RepoState = {
    ...repoState,
    workingDirectory: { ...headTree },
    stagingArea: { ...headTree },
  }
  delete next.mergeConflict
  return next
}
```

- [ ] **Step 4: Make commit and status conflict-aware**

In `src/git-engine/operations/commit.ts`, replace the whole file with:

```ts
import { resolveHeadCommitId, resolveHeadTree } from './resolveHead'
import type { Commit, FileTree, RepoState } from '../types'

function fileTreesEqual(a: FileTree, b: FileTree): boolean {
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  if (aKeys.length !== bKeys.length) return false
  return aKeys.every((key) => a[key] === b[key])
}

function containsConflictMarkers(tree: FileTree): boolean {
  return Object.values(tree).some((content) =>
    content.split('\n').some((line) => line.startsWith('<<<<<<<')),
  )
}

export function commit(repoState: RepoState, message: string): RepoState {
  const parentId = resolveHeadCommitId(repoState)
  const conflict = repoState.mergeConflict

  if (conflict !== undefined) {
    if (repoState.head.type !== 'branch' || parentId === undefined) return repoState
    const allResolved = conflict.conflictedPaths.every(
      (path) => repoState.stagingArea[path] !== undefined,
    )
    if (!allResolved || containsConflictMarkers(repoState.stagingArea)) {
      return repoState
    }
    const mergeCommit: Commit = {
      id: crypto.randomUUID(),
      parents: [parentId, conflict.theirCommitId],
      message,
      timestamp: Date.now(),
      tree: { ...repoState.stagingArea },
    }
    const workingDirectory = { ...repoState.workingDirectory }
    for (const path of conflict.conflictedPaths) {
      workingDirectory[path] = repoState.stagingArea[path]
    }
    const next: RepoState = {
      ...repoState,
      commits: { ...repoState.commits, [mergeCommit.id]: mergeCommit },
      branches: {
        ...repoState.branches,
        [repoState.head.branchName]: mergeCommit.id,
      },
      workingDirectory,
    }
    delete next.mergeConflict
    return next
  }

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
    return {
      ...repoState,
      commits,
      head: { type: 'detached', commitId: newCommit.id },
    }
  }

  const branches = {
    ...repoState.branches,
    [repoState.head.branchName]: newCommit.id,
  }
  return { ...repoState, commits, branches }
}
```

In `src/git-engine/operations/status.ts`, insert before the final `return result`:

```ts
  const conflict = repoState.mergeConflict
  if (conflict !== undefined) {
    for (const path of conflict.conflictedPaths) {
      if (stagingArea[path] === undefined) {
        result[path] = 'conflicted'
      }
    }
  }
```

In `src/git-engine/index.ts`, after the `checkoutSide` export add:

```ts
export { merge, isAncestor } from './operations/merge'
export { mergeAbort } from './operations/mergeAbort'
```

- [ ] **Step 5: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (13 new tests; all pre-existing commit/status tests still green).

```bash
git add src/git-engine/operations/merge.ts src/git-engine/operations/merge.test.ts src/git-engine/operations/mergeAbort.ts src/git-engine/operations/commit.ts src/git-engine/operations/status.ts src/git-engine/index.ts
git commit -m "feat: add merge with ff/3-way/conflict handling and conflict-aware commit/status"
```

---

## Task 4: Command layer for branch/checkout/switch/merge

**Files:**
- Modify: `src/command-parser/types.ts`
- Modify: `src/command-parser/parseCommand.ts`
- Modify: `src/command-parser/executeCommand.ts`
- Modify: `src/validation/validateWalkthroughStep.ts`
- Modify: `src/command-parser/parseCommand.test.ts` (append)
- Modify: `src/command-parser/executeCommand.test.ts` (append)
- Modify: `src/validation/validateWalkthroughStep.test.ts` (append)

**Interfaces:**
- Produces (used by World 2 lesson content): `ParsedCommand` variants `{ type: 'branch'; branchName?: string }`, `{ type: 'checkout'; target: string; createBranch: boolean }`, `{ type: 'checkout-side'; side: 'ours' | 'theirs'; filePaths: string[] }`, `{ type: 'merge'; branchName: string }`, `{ type: 'merge-abort' }`; command names `branch`, `checkout`, `switch`, `merge` (`switch` parses to `checkout` commands); dispatch messages exactly as specified in the spec's Command layer section.

- [ ] **Step 1: Append the failing parser tests**

Append to `src/command-parser/parseCommand.test.ts`:

```ts
describe('parseCommand: branch/checkout/switch/merge', () => {
  it('parses git branch (list) and git branch <name> (create)', () => {
    expect(parseCommand('git branch')).toEqual({
      ok: true,
      command: { type: 'branch' },
    })
    expect(parseCommand('git branch feature')).toEqual({
      ok: true,
      command: { type: 'branch', branchName: 'feature' },
    })
  })

  it('parses git checkout <target> and git checkout -b <name>', () => {
    expect(parseCommand('git checkout feature')).toEqual({
      ok: true,
      command: { type: 'checkout', target: 'feature', createBranch: false },
    })
    expect(parseCommand('git checkout -b feature')).toEqual({
      ok: true,
      command: { type: 'checkout', target: 'feature', createBranch: true },
    })
  })

  it('parses git checkout --ours/--theirs <file>...', () => {
    expect(parseCommand('git checkout --ours a.txt')).toEqual({
      ok: true,
      command: { type: 'checkout-side', side: 'ours', filePaths: ['a.txt'] },
    })
    expect(parseCommand('git checkout --theirs a.txt b.txt')).toEqual({
      ok: true,
      command: { type: 'checkout-side', side: 'theirs', filePaths: ['a.txt', 'b.txt'] },
    })
  })

  it('parses git switch as a checkout alias', () => {
    expect(parseCommand('git switch feature')).toEqual({
      ok: true,
      command: { type: 'checkout', target: 'feature', createBranch: false },
    })
    expect(parseCommand('git switch -c feature')).toEqual({
      ok: true,
      command: { type: 'checkout', target: 'feature', createBranch: true },
    })
  })

  it('parses git merge <branch> and git merge --abort', () => {
    expect(parseCommand('git merge feature')).toEqual({
      ok: true,
      command: { type: 'merge', branchName: 'feature' },
    })
    expect(parseCommand('git merge --abort')).toEqual({
      ok: true,
      command: { type: 'merge-abort' },
    })
  })

  it('rejects malformed forms with usage errors', () => {
    expect(parseCommand('git branch a b').ok).toBe(false)
    expect(parseCommand('git checkout').ok).toBe(false)
    expect(parseCommand('git checkout --ours').ok).toBe(false)
    expect(parseCommand('git switch').ok).toBe(false)
    expect(parseCommand('git switch --ours a.txt').ok).toBe(false)
    expect(parseCommand('git merge').ok).toBe(false)
  })
})
```

- [ ] **Step 2: Append the failing dispatch tests**

Append to `src/command-parser/executeCommand.test.ts`:

```ts
describe('executeCommand: branch/checkout/merge', () => {
  function branchedRepo(): RepoState {
    return {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'base', timestamp: 1, tree: { 'a.txt': 'base\n' } },
        c2: { id: 'c2', parents: ['c1'], message: 'ours', timestamp: 2, tree: { 'a.txt': 'ours\n' } },
        c3: { id: 'c3', parents: ['c1'], message: 'theirs', timestamp: 3, tree: { 'a.txt': 'theirs\n' } },
      },
      branches: { main: 'c2', other: 'c3' },
      stagingArea: { 'a.txt': 'ours\n' },
      workingDirectory: { 'a.txt': 'ours\n' },
    }
  }

  it('lists branches with the current one starred', () => {
    const result = executeCommand(branchedRepo(), { type: 'branch' })
    expect(result.output).toEqual(['* main', '  other'])
  })

  it('creates a branch silently and reports duplicates', () => {
    const created = executeCommand(branchedRepo(), { type: 'branch', branchName: 'wip' })
    expect(created.repoState.branches['wip']).toBe('c2')
    expect(created.output).toEqual([])
    const dup = executeCommand(branchedRepo(), { type: 'branch', branchName: 'main' })
    expect(dup.output).toEqual(["a branch named 'main' already exists"])
  })

  it('reports switches, new branches, and detached HEAD distinctly', () => {
    const sw = executeCommand(branchedRepo(), { type: 'checkout', target: 'other', createBranch: false })
    expect(sw.output).toEqual(["Switched to branch 'other'"])
    const nb = executeCommand(branchedRepo(), { type: 'checkout', target: 'wip', createBranch: true })
    expect(nb.output).toEqual(["Switched to a new branch 'wip'"])
    const det = executeCommand(branchedRepo(), { type: 'checkout', target: 'c1', createBranch: false })
    expect(det.output).toEqual(['HEAD is now at c1'])
  })

  it('blocks a dirty checkout with an explanation', () => {
    const dirty: RepoState = {
      ...branchedRepo(),
      workingDirectory: { 'a.txt': 'edited\n' },
    }
    const result = executeCommand(dirty, { type: 'checkout', target: 'other', createBranch: false })
    expect(result.repoState).toBe(dirty)
    expect(result.output[0]).toContain('your local changes would be overwritten')
  })

  it('reports a conflicted merge and blocks commit until resolved', () => {
    const conflicted = executeCommand(branchedRepo(), { type: 'merge', branchName: 'other' })
    expect(conflicted.output[0]).toContain('CONFLICT')
    expect(conflicted.repoState.mergeConflict).toBeDefined()
    const tooEarly = executeCommand(conflicted.repoState, { type: 'commit', message: 'nope' })
    expect(tooEarly.output[0]).toContain('unresolved conflicts')
  })

  it('resolves via checkout-side + add + commit', () => {
    let state = executeCommand(branchedRepo(), { type: 'merge', branchName: 'other' }).repoState
    state = executeCommand(state, { type: 'checkout-side', side: 'theirs', filePaths: ['a.txt'] }).repoState
    state = executeCommand(state, { type: 'add', filePaths: ['a.txt'] }).repoState
    const done = executeCommand(state, { type: 'commit', message: 'Merge other' })
    expect(done.repoState.mergeConflict).toBeUndefined()
    expect(done.repoState.commits[done.repoState.branches['main']].parents).toEqual(['c2', 'c3'])
  })

  it('aborts a merge and reports when there is nothing to abort', () => {
    const conflicted = executeCommand(branchedRepo(), { type: 'merge', branchName: 'other' }).repoState
    const aborted = executeCommand(conflicted, { type: 'merge-abort' })
    expect(aborted.output).toEqual(['Merge aborted'])
    expect(aborted.repoState.mergeConflict).toBeUndefined()
    const nothing = executeCommand(branchedRepo(), { type: 'merge-abort' })
    expect(nothing.output).toEqual(['error: no merge to abort'])
  })

  it('reports already up to date', () => {
    const repo = branchedRepo()
    const onOther: RepoState = {
      ...repo,
      commits: {
        ...repo.commits,
        c4: { id: 'c4', parents: ['c3'], message: 'more', timestamp: 4, tree: { 'a.txt': 'more\n' } },
      },
      branches: { main: 'c1', other: 'c4' },
      head: { type: 'branch', branchName: 'other' },
      stagingArea: { 'a.txt': 'more\n' },
      workingDirectory: { 'a.txt': 'more\n' },
    }
    const result = executeCommand(onOther, { type: 'merge', branchName: 'main' })
    expect(result.output).toEqual(['Already up to date'])
  })
})
```

- [ ] **Step 3: Append the failing equality tests**

Append to `src/validation/validateWalkthroughStep.test.ts`:

```ts
describe('validateWalkthroughStep: world-2 commands', () => {
  it('matches branch/checkout/merge commands on their fields', () => {
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'branch', branchName: 'x' }] },
        { type: 'branch', branchName: 'x' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'branch' }] },
        { type: 'branch', branchName: 'x' },
      ),
    ).toBe(false)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'checkout', target: 'x', createBranch: true }] },
        { type: 'checkout', target: 'x', createBranch: true },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'checkout', target: 'x', createBranch: false }] },
        { type: 'checkout', target: 'x', createBranch: true },
      ),
    ).toBe(false)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'checkout-side', side: 'ours', filePaths: ['a'] }] },
        { type: 'checkout-side', side: 'ours', filePaths: ['a'] },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'merge', branchName: 'x' }] },
        { type: 'merge', branchName: 'x' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'merge-abort' }] },
        { type: 'merge-abort' },
      ),
    ).toBe(true)
  })
})
```

- [ ] **Step 4: Run to verify failure**

Run: `pnpm exec vitest run src/command-parser src/validation/validateWalkthroughStep.test.ts`
Expected: FAIL on the new blocks.

- [ ] **Step 5: Implement**

In `src/command-parser/types.ts`: add to the `ParsedCommand` union (after the `restore` variant):

```ts
  | { type: 'branch'; branchName?: string }
  | { type: 'checkout'; target: string; createBranch: boolean }
  | { type: 'checkout-side'; side: 'ours' | 'theirs'; filePaths: string[] }
  | { type: 'merge'; branchName: string }
  | { type: 'merge-abort' }
```

and extend `SUPPORTED_COMMAND_NAMES` (after `'restore'`):

```ts
  'branch',
  'checkout',
  'switch',
  'merge',
```

In `src/command-parser/parseCommand.ts`, after `parseRestore` add:

```ts
function parseBranch(args: string[]): ParseResult {
  if (args.length === 0) return { ok: true, command: { type: 'branch' } }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'branch', branchName: args[0] } }
  }
  return { ok: false, error: 'Usage: git branch [<branch-name>]' }
}

function parseCheckout(args: string[]): ParseResult {
  if (args[0] === '-b' && args.length === 2) {
    return { ok: true, command: { type: 'checkout', target: args[1], createBranch: true } }
  }
  if ((args[0] === '--ours' || args[0] === '--theirs') && args.length >= 2) {
    return {
      ok: true,
      command: {
        type: 'checkout-side',
        side: args[0] === '--ours' ? 'ours' : 'theirs',
        filePaths: args.slice(1),
      },
    }
  }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'checkout', target: args[0], createBranch: false } }
  }
  return {
    ok: false,
    error:
      'Usage: git checkout <branch-or-commit> | git checkout -b <new-branch> | git checkout --ours|--theirs <file>...',
  }
}

function parseSwitch(args: string[]): ParseResult {
  if (args[0] === '-c' && args.length === 2) {
    return { ok: true, command: { type: 'checkout', target: args[1], createBranch: true } }
  }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'checkout', target: args[0], createBranch: false } }
  }
  return { ok: false, error: 'Usage: git switch <branch> | git switch -c <new-branch>' }
}

function parseMerge(args: string[]): ParseResult {
  if (args.length === 1 && args[0] === '--abort') {
    return { ok: true, command: { type: 'merge-abort' } }
  }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'merge', branchName: args[0] } }
  }
  return { ok: false, error: 'Usage: git merge <branch> (or git merge --abort)' }
}
```

and extend the bottom `switch` with:

```ts
    case 'branch':
      return parseBranch(args)
    case 'checkout':
      return parseCheckout(args)
    case 'switch':
      return parseSwitch(args)
    case 'merge':
      return parseMerge(args)
```

In `src/command-parser/executeCommand.ts`: extend the git-engine import to:

```ts
import {
  add,
  branch,
  checkout,
  checkoutSide,
  commit,
  diff,
  init,
  isAncestor,
  listBranches,
  log,
  merge,
  mergeAbort,
  restore,
  status,
} from '../git-engine'
```

Replace the `case 'commit'` block with:

```ts
    case 'commit': {
      const nextRepoState = commit(repoState, command.message)
      if (nextRepoState === repoState) {
        if (repoState.mergeConflict !== undefined) {
          return {
            repoState,
            output: ['error: unresolved conflicts — fix the files and git add them first'],
          }
        }
        return { repoState, output: ['nothing to commit, working tree clean'] }
      }
      return {
        repoState: nextRepoState,
        output: [`[${resolveBranchLabel(nextRepoState)}] ${command.message}`],
      }
    }
```

and add the new cases before the `case 'status'` line:

```ts
    case 'branch': {
      if (command.branchName === undefined) {
        return {
          repoState,
          output: listBranches(repoState).map(
            (entry) => `${entry.isCurrent ? '*' : ' '} ${entry.name}`,
          ),
        }
      }
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (command.branchName in repoState.branches) {
        return {
          repoState,
          output: [`a branch named '${command.branchName}' already exists`],
        }
      }
      const next = branch(repoState, command.branchName)
      if (next === repoState) {
        return { repoState, output: ['cannot create a branch before the first commit'] }
      }
      return { repoState: next, output: [] }
    }
    case 'checkout': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (command.createBranch) {
        if (command.target in repoState.branches) {
          return {
            repoState,
            output: [`a branch named '${command.target}' already exists`],
          }
        }
        const created = branch(repoState, command.target)
        if (created === repoState) {
          return { repoState, output: ['cannot create a branch before the first commit'] }
        }
        return {
          repoState: checkout(created, command.target),
          output: [`Switched to a new branch '${command.target}'`],
        }
      }
      if (repoState.head.type === 'branch' && repoState.head.branchName === command.target) {
        return { repoState, output: [`Already on '${command.target}'`] }
      }
      const targetIsBranch = command.target in repoState.branches
      if (!targetIsBranch && !(command.target in repoState.commits)) {
        return {
          repoState,
          output: [`error: '${command.target}' matched no branch or commit`],
        }
      }
      const next = checkout(repoState, command.target)
      if (next === repoState) {
        return {
          repoState,
          output: [
            'error: your local changes would be overwritten — commit them or take them off the dock first',
          ],
        }
      }
      return {
        repoState: next,
        output: [
          targetIsBranch
            ? `Switched to branch '${command.target}'`
            : `HEAD is now at ${command.target}`,
        ],
      }
    }
    case 'checkout-side': {
      if (repoState.mergeConflict === undefined) {
        return {
          repoState,
          output: ['error: --ours/--theirs only make sense during a merge conflict'],
        }
      }
      return {
        repoState: checkoutSide(repoState, command.side, command.filePaths),
        output: [],
      }
    }
    case 'merge': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (repoState.head.type !== 'branch') {
        return { repoState, output: ['error: cannot merge with a detached HEAD'] }
      }
      if (!(command.branchName in repoState.branches)) {
        return { repoState, output: [`error: branch '${command.branchName}' not found`] }
      }
      if (command.branchName === repoState.head.branchName) {
        return { repoState, output: ['Already up to date'] }
      }
      const currentBranchName = repoState.head.branchName
      const next = merge(repoState, command.branchName)
      if (next === repoState) {
        const oursId = repoState.branches[currentBranchName]
        if (oursId === undefined) {
          return { repoState, output: ['error: make a commit before merging'] }
        }
        if (isAncestor(repoState.commits, repoState.branches[command.branchName], oursId)) {
          return { repoState, output: ['Already up to date'] }
        }
        return {
          repoState,
          output: [
            'error: your local changes would be overwritten — commit them or take them off the dock first',
          ],
        }
      }
      if (next.mergeConflict !== undefined) {
        return {
          repoState: next,
          output: [
            `CONFLICT: both branches changed ${next.mergeConflict.conflictedPaths.join(', ')}`,
            'fix the files, git add them, then git commit to finish the merge (or git merge --abort)',
          ],
        }
      }
      const tip = next.commits[next.branches[currentBranchName]]
      if (tip.parents.length === 2) {
        return { repoState: next, output: [`Merge branch '${command.branchName}'`] }
      }
      return { repoState: next, output: ['Fast-forward'] }
    }
    case 'merge-abort': {
      if (repoState.mergeConflict === undefined) {
        return { repoState, output: ['error: no merge to abort'] }
      }
      return { repoState: mergeAbort(repoState), output: ['Merge aborted'] }
    }
```

In `src/validation/validateWalkthroughStep.ts`, add to `parsedCommandsEqual`'s switch (before the `status` cases):

```ts
    case 'branch':
      return a.branchName === (b as typeof a).branchName
    case 'checkout': {
      const other = b as typeof a
      return a.target === other.target && a.createBranch === other.createBranch
    }
    case 'checkout-side': {
      const other = b as typeof a
      return a.side === other.side && arraysEqual(a.filePaths, other.filePaths)
    }
    case 'merge':
      return a.branchName === (b as typeof a).branchName
    case 'merge-abort':
      return true
```

- [ ] **Step 6: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass.

```bash
git add src/command-parser/types.ts src/command-parser/parseCommand.ts src/command-parser/executeCommand.ts src/validation/validateWalkthroughStep.ts src/command-parser/parseCommand.test.ts src/command-parser/executeCommand.test.ts src/validation/validateWalkthroughStep.test.ts
git commit -m "feat: wire branch/checkout/switch/merge through the command layer"
```

---

## Not in scope

- `git rebase`, branch deletion/renaming, multiple merge bases beyond nearest-first, octopus merges.
- Carrying dirty changes across checkout (blocked by design).
- CommitGraph changes (renders DAGs already — verify, don't modify).
- README update (folded into the World 2 lessons plan, which completes the world).

## Verification

1. `pnpm exec vitest run` / `pnpm exec tsc -b` / `pnpm exec eslint .` — clean.
2. CommitGraph tests still pass untouched (DAG rendering claim).
3. Playground smoke (part of the batch's final e2e): init → commit → `git checkout -b x` → commit → `git checkout main` → `git merge x` shows a fast-forward in the graph.
