# World 3 Remote Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement issue #20 — simulated-remote engine operations (`remoteAdd`/`listRemotes`/`clone`/`fetch`/`push`/`pull`), the shared-merge-core refactor that lets `pull` and `git merge origin/<b>` reuse the World 2 merge machinery, the `remoteBranches` goal-state extension, and command-layer wiring.

**Architecture:** Four sequential tasks: (1) remoteAdd/listRemotes/clone/fetch, (2) merge-core refactor + push + pull, (3) `remoteBranches` validation extension, (4) parser/dispatch/equality wiring. **Depends on the World 2 engine plan being implemented.**

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies.

**Spec:** `docs/superpowers/specs/2026-07-19-world-3-engine-design.md`

## Global Constraints

- Single usable remote: `origin`. Engine conventions as everywhere (pure, no-op on invalid input, immutability incl. never mutating the input's `remotes` objects).
- PATH prefix for every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`

---

## Task 1: remoteAdd, listRemotes, clone, fetch

**Files:**
- Create: `src/git-engine/operations/remoteAdd.ts`, `listRemotes.ts`, `clone.ts`, `fetch.ts` + a test file for each
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Produces: `remoteAdd(repoState, name): RepoState`; `listRemotes(repoState): string[]`; `clone(repoState): RepoState`; `fetch(repoState): RepoState` — all barrel-exported.

- [ ] **Step 1: Write the failing tests**

Create `src/git-engine/operations/remoteAdd.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { listRemotes } from './listRemotes'
import { remoteAdd } from './remoteAdd'
import { createEmptyRepo } from '../createEmptyRepo'

describe('remoteAdd / listRemotes', () => {
  it('registers an empty remote', () => {
    const result = remoteAdd(createEmptyRepo(), 'origin')
    expect(result.remotes['origin']).toEqual({ commits: {}, branches: {} })
  })

  it('is a no-op for duplicates and empty names', () => {
    const repo = remoteAdd(createEmptyRepo(), 'origin')
    expect(remoteAdd(repo, 'origin')).toBe(repo)
    expect(remoteAdd(repo, '')).toBe(repo)
  })

  it('lists remote names sorted', () => {
    let repo = remoteAdd(createEmptyRepo(), 'upstream')
    repo = remoteAdd(repo, 'origin')
    expect(listRemotes(repo)).toEqual(['origin', 'upstream'])
  })

  it('does not mutate the input', () => {
    const repo = createEmptyRepo()
    const before = structuredClone(repo)
    remoteAdd(repo, 'origin')
    expect(repo).toEqual(before)
  })
})
```

Create `src/git-engine/operations/clone.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { clone } from './clone'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function emptyLocalWithOrigin(): RepoState {
  return {
    ...createEmptyRepo(),
    remotes: {
      origin: {
        commits: {
          r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
          r2: { id: 'r2', parents: ['r1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'a2\n' } },
        },
        branches: { main: 'r2' },
      },
    },
  }
}

describe('clone', () => {
  it('copies history, checks out the default branch, and sets tracking refs', () => {
    const result = clone(emptyLocalWithOrigin())
    expect(Object.keys(result.commits).sort()).toEqual(['r1', 'r2'])
    expect(result.branches).toEqual({ main: 'r2' })
    expect(result.head).toEqual({ type: 'branch', branchName: 'main' })
    expect(result.workingDirectory).toEqual({ 'a.txt': 'a2\n' })
    expect(result.stagingArea).toEqual({ 'a.txt': 'a2\n' })
    expect(result.remoteTrackingBranches).toEqual({ 'origin/main': 'r2' })
  })

  it('is a no-op without origin, with local history, or with an empty origin', () => {
    expect(clone(createEmptyRepo())).toBe(clone(createEmptyRepo()))
    const withHistory: RepoState = {
      ...emptyLocalWithOrigin(),
      commits: { c1: { id: 'c1', parents: [], message: 'local', timestamp: 1, tree: {} } },
      branches: { main: 'c1' },
    }
    expect(clone(withHistory)).toBe(withHistory)
    const emptyOrigin: RepoState = {
      ...createEmptyRepo(),
      remotes: { origin: { commits: {}, branches: {} } },
    }
    expect(clone(emptyOrigin)).toBe(emptyOrigin)
  })

  it('does not mutate the input', () => {
    const repo = emptyLocalWithOrigin()
    const before = structuredClone(repo)
    clone(repo)
    expect(repo).toEqual(before)
  })
})
```

Create `src/git-engine/operations/fetch.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { fetch } from './fetch'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function localBehindOrigin(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
    },
    branches: { main: 'r1' },
    stagingArea: { 'a.txt': 'a1\n' },
    workingDirectory: { 'a.txt': 'a1\n' },
    remoteTrackingBranches: { 'origin/main': 'r1' },
    remotes: {
      origin: {
        commits: {
          r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
          r2: { id: 'r2', parents: ['r1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'a2\n' } },
        },
        branches: { main: 'r2' },
      },
    },
  }
}

describe('fetch', () => {
  it('unions commits and moves tracking refs without touching local branches', () => {
    const repo = localBehindOrigin()
    const result = fetch(repo)
    expect(Object.keys(result.commits).sort()).toEqual(['r1', 'r2'])
    expect(result.remoteTrackingBranches).toEqual({ 'origin/main': 'r2' })
    expect(result.branches).toEqual({ main: 'r1' })
    expect(result.workingDirectory).toBe(repo.workingDirectory)
  })

  it('is a no-op without origin', () => {
    const repo = createEmptyRepo()
    expect(fetch(repo)).toBe(repo)
  })

  it('does not mutate the input', () => {
    const repo = localBehindOrigin()
    const before = structuredClone(repo)
    fetch(repo)
    expect(repo).toEqual(before)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm exec vitest run src/git-engine/operations/remoteAdd.test.ts src/git-engine/operations/clone.test.ts src/git-engine/operations/fetch.test.ts`
Expected: FAIL — modules missing.

- [ ] **Step 3: Implement**

`src/git-engine/operations/remoteAdd.ts`:

```ts
import type { RepoState } from '../types'

export function remoteAdd(repoState: RepoState, name: string): RepoState {
  if (name.length === 0) return repoState
  if (name in repoState.remotes) return repoState
  return {
    ...repoState,
    remotes: { ...repoState.remotes, [name]: { commits: {}, branches: {} } },
  }
}
```

`src/git-engine/operations/listRemotes.ts`:

```ts
import type { RepoState } from '../types'

export function listRemotes(repoState: RepoState): string[] {
  return Object.keys(repoState.remotes).sort()
}
```

`src/git-engine/operations/clone.ts`:

```ts
import type { CommitId, RepoState } from '../types'

export function clone(repoState: RepoState): RepoState {
  const origin = repoState.remotes['origin']
  if (origin === undefined) return repoState
  if (Object.keys(repoState.commits).length > 0) return repoState
  if (Object.keys(repoState.branches).length > 0) return repoState

  const remoteBranchNames = Object.keys(origin.branches).sort()
  if (remoteBranchNames.length === 0) return repoState
  const defaultBranch = 'main' in origin.branches ? 'main' : remoteBranchNames[0]
  const tipId = origin.branches[defaultBranch]
  const tipCommit = origin.commits[tipId]
  if (tipCommit === undefined) return repoState

  const remoteTrackingBranches: Record<string, CommitId> = {}
  for (const name of remoteBranchNames) {
    remoteTrackingBranches[`origin/${name}`] = origin.branches[name]
  }

  return {
    ...repoState,
    commits: { ...origin.commits },
    branches: { [defaultBranch]: tipId },
    head: { type: 'branch', branchName: defaultBranch },
    workingDirectory: { ...tipCommit.tree },
    stagingArea: { ...tipCommit.tree },
    remoteTrackingBranches,
  }
}
```

`src/git-engine/operations/fetch.ts`:

```ts
import type { RepoState } from '../types'

export function fetch(repoState: RepoState): RepoState {
  const origin = repoState.remotes['origin']
  if (origin === undefined) return repoState
  const remoteTrackingBranches = { ...repoState.remoteTrackingBranches }
  for (const [name, commitId] of Object.entries(origin.branches)) {
    remoteTrackingBranches[`origin/${name}`] = commitId
  }
  return {
    ...repoState,
    commits: { ...repoState.commits, ...origin.commits },
    remoteTrackingBranches,
  }
}
```

In `src/git-engine/index.ts`, after the `mergeAbort` export add:

```ts
export { remoteAdd } from './operations/remoteAdd'
export { listRemotes } from './operations/listRemotes'
export { clone } from './operations/clone'
export { fetch } from './operations/fetch'
```

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (10 new tests).

```bash
git add src/git-engine/operations/remoteAdd.ts src/git-engine/operations/remoteAdd.test.ts src/git-engine/operations/listRemotes.ts src/git-engine/operations/clone.ts src/git-engine/operations/clone.test.ts src/git-engine/operations/fetch.ts src/git-engine/operations/fetch.test.ts src/git-engine/index.ts
git commit -m "feat: add remoteAdd/listRemotes/clone/fetch engine operations"
```

---

## Task 2: Merge-core refactor + push + pull

**Files:**
- Modify: `src/git-engine/operations/merge.ts`
- Create: `src/git-engine/operations/push.ts` + `push.test.ts`
- Create: `src/git-engine/operations/pull.ts` + `pull.test.ts`
- Modify: `src/git-engine/operations/merge.test.ts` (append), `src/git-engine/index.ts`, `src/command-parser/executeCommand.ts` (merge-dispatch branch check)

**Interfaces:**
- Produces: `push(repoState, branchName?): RepoState`; `pull(repoState): RepoState` (barrel-exported); `mergeHeadWithCommit(repoState, theirsId, label, mergeMessage)` internal to the engine (exported from `merge.ts`, NOT the barrel); `merge(state, name)` now also resolves `name` from `remoteTrackingBranches` (so `git merge origin/main` works).

- [ ] **Step 1: Refactor merge.ts**

In `src/git-engine/operations/merge.ts`, replace the existing `export function merge(...)` with the following two functions (keep `collectAncestors`, `isAncestor`, `findMergeBase` as they are):

```ts
export function merge(repoState: RepoState, name: string): RepoState {
  if (repoState.head.type === 'branch' && name === repoState.head.branchName) {
    return repoState
  }
  const theirsId = repoState.branches[name] ?? repoState.remoteTrackingBranches[name]
  if (theirsId === undefined) return repoState
  return mergeHeadWithCommit(repoState, theirsId, name, `Merge branch '${name}'`)
}

/** Shared merge core used by merge and pull. Not exported from the barrel. */
export function mergeHeadWithCommit(
  repoState: RepoState,
  theirsId: CommitId,
  label: string,
  mergeMessage: string,
): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState
  if (repoState.head.type !== 'branch') return repoState
  const currentBranch = repoState.head.branchName

  const oursId = repoState.branches[currentBranch]
  if (oursId === undefined) return repoState
  const oursCommit = repoState.commits[oursId]
  const theirsCommit = repoState.commits[theirsId]
  if (oursCommit === undefined || theirsCommit === undefined) return repoState
  if (oursId === theirsId) return repoState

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
      message: mergeMessage,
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
    workingDirectory[path] = `<<<<<<< HEAD\n${ours}=======\n${theirs}>>>>>>> ${label}\n`
    delete stagingArea[path]
  }

  return {
    ...repoState,
    workingDirectory,
    stagingArea,
    mergeConflict: {
      theirBranchName: label,
      theirCommitId: theirsId,
      conflictedPaths,
    },
  }
}
```

(The `merge()` self-merge check moves ahead of everything so `git merge <current>` stays an identity no-op.)

- [ ] **Step 2: Append merge-extension test**

Append to `src/git-engine/operations/merge.test.ts`:

```ts
describe('merge: remote-tracking names', () => {
  it('merges origin/<branch> after a fetch-shaped state', () => {
    const repo = ffRepo()
    const tracked: RepoState = {
      ...repo,
      branches: { main: 'c1' },
      remoteTrackingBranches: { 'origin/main': 'c2' },
    }
    const result = merge(tracked, 'origin/main')
    expect(result.branches['main']).toBe('c2')
  })
})
```

- [ ] **Step 3: Write the failing push/pull tests**

Create `src/git-engine/operations/push.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { push } from './push'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function localAheadOfOrigin(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
      c2: { id: 'c2', parents: ['r1'], message: 'local work', timestamp: 2, tree: { 'a.txt': 'a2\n' } },
    },
    branches: { main: 'c2' },
    stagingArea: { 'a.txt': 'a2\n' },
    workingDirectory: { 'a.txt': 'a2\n' },
    remoteTrackingBranches: { 'origin/main': 'r1' },
    remotes: {
      origin: {
        commits: {
          r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
        },
        branches: { main: 'r1' },
      },
    },
  }
}

describe('push', () => {
  it('fast-forwards the remote branch and tracking ref', () => {
    const result = push(localAheadOfOrigin())
    expect(result.remotes['origin'].branches['main']).toBe('c2')
    expect(result.remotes['origin'].commits['c2']).toBeDefined()
    expect(result.remoteTrackingBranches['origin/main']).toBe('c2')
  })

  it('creates a remote branch that did not exist', () => {
    const repo = localAheadOfOrigin()
    const withBranch: RepoState = {
      ...repo,
      branches: { ...repo.branches, feature: 'c2' },
    }
    const result = push(withBranch, 'feature')
    expect(result.remotes['origin'].branches['feature']).toBe('c2')
  })

  it('is a no-op when up to date or rejected on divergence', () => {
    const upToDate = push(push(localAheadOfOrigin()))
    expect(push(upToDate)).toBe(upToDate)
    const repo = localAheadOfOrigin()
    const diverged: RepoState = {
      ...repo,
      remotes: {
        origin: {
          commits: {
            ...repo.remotes['origin'].commits,
            r3: { id: 'r3', parents: ['r1'], message: 'someone else', timestamp: 3, tree: { 'a.txt': 'a3\n' } },
          },
          branches: { main: 'r3' },
        },
      },
    }
    expect(push(diverged)).toBe(diverged)
  })

  it('does not mutate the input state or its remote', () => {
    const repo = localAheadOfOrigin()
    const before = structuredClone(repo)
    push(repo)
    expect(repo).toEqual(before)
  })
})
```

Create `src/git-engine/operations/pull.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { pull } from './pull'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function localBehind(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
    },
    branches: { main: 'r1' },
    stagingArea: { 'a.txt': 'a1\n' },
    workingDirectory: { 'a.txt': 'a1\n' },
    remoteTrackingBranches: { 'origin/main': 'r1' },
    remotes: {
      origin: {
        commits: {
          r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
          r2: { id: 'r2', parents: ['r1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'a2\n' } },
        },
        branches: { main: 'r2' },
      },
    },
  }
}

describe('pull', () => {
  it('fetches and fast-forwards the current branch', () => {
    const result = pull(localBehind())
    expect(result.branches['main']).toBe('r2')
    expect(result.workingDirectory).toEqual({ 'a.txt': 'a2\n' })
    expect(result.remoteTrackingBranches['origin/main']).toBe('r2')
  })

  it('merges divergent history, conflicting when both changed the same file', () => {
    const repo = localBehind()
    const diverged: RepoState = {
      ...repo,
      commits: {
        ...repo.commits,
        c2: { id: 'c2', parents: ['r1'], message: 'local', timestamp: 3, tree: { 'a.txt': 'local\n' } },
      },
      branches: { main: 'c2' },
      stagingArea: { 'a.txt': 'local\n' },
      workingDirectory: { 'a.txt': 'local\n' },
    }
    const result = pull(diverged)
    expect(result.mergeConflict).toBeDefined()
    expect(result.mergeConflict?.theirBranchName).toBe('origin/main')
    expect(result.mergeConflict?.conflictedPaths).toEqual(['a.txt'])
  })

  it('only fetches when origin does not know the current branch', () => {
    const repo = localBehind()
    const onFeature: RepoState = {
      ...repo,
      branches: { ...repo.branches, feature: 'r1' },
      head: { type: 'branch', branchName: 'feature' },
    }
    const result = pull(onFeature)
    expect(result.branches['feature']).toBe('r1')
    expect(result.remoteTrackingBranches['origin/main']).toBe('r2')
  })

  it('is a no-op without origin and does not mutate the input', () => {
    const empty = createEmptyRepo()
    expect(pull(empty)).toBe(empty)
    const repo = localBehind()
    const before = structuredClone(repo)
    pull(repo)
    expect(repo).toEqual(before)
  })
})
```

- [ ] **Step 4: Run to verify failure, then implement**

Run: `pnpm exec vitest run src/git-engine/operations/push.test.ts src/git-engine/operations/pull.test.ts src/git-engine/operations/merge.test.ts`
Expected: push/pull FAIL (missing modules); merge suite passes after the refactor (if it fails, fix the refactor before proceeding).

Create `src/git-engine/operations/push.ts`:

```ts
import { isAncestor } from './merge'
import type { BranchName, RepoState, Remote } from '../types'

export function push(repoState: RepoState, branchName?: BranchName): RepoState {
  const origin = repoState.remotes['origin']
  if (origin === undefined) return repoState
  const branch =
    branchName ??
    (repoState.head.type === 'branch' ? repoState.head.branchName : undefined)
  if (branch === undefined) return repoState
  const localTip = repoState.branches[branch]
  if (localTip === undefined) return repoState

  const remoteTip = origin.branches[branch]
  if (remoteTip !== undefined) {
    if (remoteTip === localTip) return repoState
    if (
      !(remoteTip in repoState.commits) ||
      !isAncestor(repoState.commits, remoteTip, localTip)
    ) {
      return repoState
    }
  }

  const updatedOrigin: Remote = {
    commits: { ...origin.commits, ...repoState.commits },
    branches: { ...origin.branches, [branch]: localTip },
  }
  return {
    ...repoState,
    remotes: { ...repoState.remotes, origin: updatedOrigin },
    remoteTrackingBranches: {
      ...repoState.remoteTrackingBranches,
      [`origin/${branch}`]: localTip,
    },
  }
}
```

Create `src/git-engine/operations/pull.ts`:

```ts
import { fetch } from './fetch'
import { isWorkingTreeClean } from './isClean'
import { mergeHeadWithCommit } from './merge'
import type { RepoState } from '../types'

export function pull(repoState: RepoState): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState
  if (repoState.head.type !== 'branch') return repoState
  if (repoState.remotes['origin'] === undefined) return repoState

  const branchName = repoState.head.branchName
  const fetched = fetch(repoState)
  const trackingId = fetched.remoteTrackingBranches[`origin/${branchName}`]
  if (trackingId === undefined) return fetched

  const oursId = fetched.branches[branchName]
  if (oursId === undefined) {
    const tip = fetched.commits[trackingId]
    if (tip === undefined || !isWorkingTreeClean(fetched)) return fetched
    return {
      ...fetched,
      branches: { ...fetched.branches, [branchName]: trackingId },
      workingDirectory: { ...tip.tree },
      stagingArea: { ...tip.tree },
    }
  }

  return mergeHeadWithCommit(
    fetched,
    trackingId,
    `origin/${branchName}`,
    `Merge branch 'origin/${branchName}'`,
  )
}
```

In `src/git-engine/index.ts` add:

```ts
export { push } from './operations/push'
export { pull } from './operations/pull'
```

In `src/command-parser/executeCommand.ts`, in the `case 'merge'` block, change the branch-existence check to also accept remote-tracking names:

```ts
      if (
        !(command.branchName in repoState.branches) &&
        !(command.branchName in repoState.remoteTrackingBranches)
      ) {
        return { repoState, output: [`error: branch '${command.branchName}' not found`] }
      }
```

and inside the same block, the "Already up to date" fallback lookup similarly:

```ts
        const theirTip =
          repoState.branches[command.branchName] ??
          repoState.remoteTrackingBranches[command.branchName]
        if (theirTip !== undefined && isAncestor(repoState.commits, theirTip, oursId)) {
          return { repoState, output: ['Already up to date'] }
        }
```

- [ ] **Step 5: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (9 new tests + refactor-stable merge suite).

```bash
git add src/git-engine/operations/merge.ts src/git-engine/operations/merge.test.ts src/git-engine/operations/push.ts src/git-engine/operations/push.test.ts src/git-engine/operations/pull.ts src/git-engine/operations/pull.test.ts src/git-engine/index.ts src/command-parser/executeCommand.ts
git commit -m "feat: add push/pull with shared merge core and remote-tracking merges"
```

---

## Task 3: remoteBranches goal-state extension

**Files:**
- Modify: `src/lesson-content/types.ts`, `src/validation/validateGoalState.ts`, `src/validation/validateGoalState.test.ts` (append)

- [ ] **Step 1: Append the failing tests**

Append to `src/validation/validateGoalState.test.ts`:

```ts
describe('validateGoalState: remoteBranches', () => {
  function repoWithOrigin(remoteTipTree: Record<string, string>): RepoState {
    return {
      ...createEmptyRepo(),
      remotes: {
        origin: {
          commits: {
            r1: { id: 'r1', parents: [], message: 'remote', timestamp: 1, tree: remoteTipTree },
          },
          branches: { main: 'r1' },
        },
      },
    }
  }

  const target: TargetStateDescriptor = {
    branches: {},
    head: { type: 'branch', branchName: 'main' },
    remoteBranches: { 'origin/main': { tree: { 'a.txt': 'a' } } },
  }

  it('passes when the remote branch tip tree matches', () => {
    expect(validateGoalState(repoWithOrigin({ 'a.txt': 'a' }), target)).toBe(true)
  })

  it('fails on wrong tree, missing branch, or missing remote', () => {
    expect(validateGoalState(repoWithOrigin({ 'a.txt': 'wrong' }), target)).toBe(false)
    expect(
      validateGoalState(createEmptyRepo(), target),
    ).toBe(false)
  })

  it('ignores remotes when the target omits the field', () => {
    expect(
      validateGoalState(repoWithOrigin({ 'x.txt': 'y' }), {
        branches: {},
        head: { type: 'branch', branchName: 'main' },
      }),
    ).toBe(true)
  })
})
```

- [ ] **Step 2: Implement**

In `src/lesson-content/types.ts`, add to `TargetStateDescriptor`:

```ts
  /** Keyed "origin/<branch>": asserts the remote's own branch tip tree. */
  remoteBranches?: Record<string, TargetBranchDescriptor>
```

In `src/validation/validateGoalState.ts`, before the final `return true`:

```ts
  if (target.remoteBranches !== undefined) {
    for (const [key, descriptor] of Object.entries(target.remoteBranches)) {
      const slashIndex = key.indexOf('/')
      if (slashIndex === -1) return false
      const remote = repoState.remotes[key.slice(0, slashIndex)]
      if (remote === undefined) return false
      const commitId = remote.branches[key.slice(slashIndex + 1)]
      if (commitId === undefined) return false
      const remoteCommit = remote.commits[commitId]
      if (remoteCommit === undefined) return false
      if (!treesEqual(remoteCommit.tree, descriptor.tree)) return false
    }
  }
```

- [ ] **Step 3: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass.

```bash
git add src/lesson-content/types.ts src/validation/validateGoalState.ts src/validation/validateGoalState.test.ts
git commit -m "feat: allow goal-state targets to assert remote branch trees"
```

---

## Task 4: Command layer for remote/clone/fetch/push/pull

**Files:**
- Modify: `src/command-parser/types.ts`, `parseCommand.ts`, `executeCommand.ts`, `src/validation/validateWalkthroughStep.ts` + the three matching test files (append)

- [ ] **Step 1: Append the failing tests**

Append to `src/command-parser/parseCommand.test.ts`:

```ts
describe('parseCommand: remote commands', () => {
  it('parses remote list/add, clone, fetch, push, pull', () => {
    expect(parseCommand('git remote')).toEqual({ ok: true, command: { type: 'remote' } })
    expect(parseCommand('git remote add origin https://example.test/cafe.git')).toEqual({
      ok: true,
      command: { type: 'remote', addName: 'origin' },
    })
    expect(parseCommand('git clone')).toEqual({ ok: true, command: { type: 'clone' } })
    expect(parseCommand('git clone https://example.test/cafe.git')).toEqual({
      ok: true,
      command: { type: 'clone' },
    })
    expect(parseCommand('git fetch')).toEqual({ ok: true, command: { type: 'fetch' } })
    expect(parseCommand('git fetch origin')).toEqual({ ok: true, command: { type: 'fetch' } })
    expect(parseCommand('git push')).toEqual({ ok: true, command: { type: 'push' } })
    expect(parseCommand('git push origin')).toEqual({ ok: true, command: { type: 'push' } })
    expect(parseCommand('git push origin main')).toEqual({
      ok: true,
      command: { type: 'push', branchName: 'main' },
    })
    expect(parseCommand('git pull')).toEqual({ ok: true, command: { type: 'pull' } })
    expect(parseCommand('git pull origin')).toEqual({ ok: true, command: { type: 'pull' } })
  })

  it('rejects malformed remote commands', () => {
    expect(parseCommand('git remote add').ok).toBe(false)
    expect(parseCommand('git clone a b').ok).toBe(false)
    expect(parseCommand('git fetch upstream').ok).toBe(false)
    expect(parseCommand('git push upstream main').ok).toBe(false)
    expect(parseCommand('git pull upstream').ok).toBe(false)
  })
})
```

Append to `src/command-parser/executeCommand.test.ts`:

```ts
describe('executeCommand: remote commands', () => {
  function cloneReady(): RepoState {
    return {
      ...createEmptyRepo(),
      remotes: {
        origin: {
          commits: {
            r1: { id: 'r1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
          },
          branches: { main: 'r1' },
        },
      },
    }
  }

  it('lists and adds remotes', () => {
    const empty = executeCommand(createEmptyRepo(), { type: 'remote' })
    expect(empty.output).toEqual([])
    const added = executeCommand(createEmptyRepo(), { type: 'remote', addName: 'origin' })
    expect(added.repoState.remotes['origin']).toEqual({ commits: {}, branches: {} })
    const listed = executeCommand(added.repoState, { type: 'remote' })
    expect(listed.output).toEqual(['origin'])
  })

  it('clones with a friendly message and errors without origin', () => {
    const ok = executeCommand(cloneReady(), { type: 'clone' })
    expect(ok.output).toEqual(['Cloned from origin', "Switched to branch 'main'"])
    const noOrigin = executeCommand(createEmptyRepo(), { type: 'clone' })
    expect(noOrigin.output).toEqual(['error: no remote named origin'])
  })

  it('pushes, reports up-to-date, and reports rejection', () => {
    let state = executeCommand(cloneReady(), { type: 'clone' }).repoState
    state = { ...state, stagingArea: { 'a.txt': 'a2\n' }, workingDirectory: { 'a.txt': 'a2\n' } }
    state = executeCommand(state, { type: 'commit', message: 'local work' }).repoState
    const pushed = executeCommand(state, { type: 'push' })
    expect(pushed.output[0]).toBe('Pushed main to origin')
    const again = executeCommand(pushed.repoState, { type: 'push' })
    expect(again.output).toEqual(['Everything up-to-date'])
  })

  it('pulls with a fast-forward and reports already up to date', () => {
    const cloned = executeCommand(cloneReady(), { type: 'clone' }).repoState
    const upToDate = executeCommand(cloned, { type: 'pull' })
    expect(upToDate.output).toEqual(['Already up to date'])
    const behind: RepoState = {
      ...cloned,
      remotes: {
        origin: {
          commits: {
            ...cloned.remotes['origin'].commits,
            r2: { id: 'r2', parents: ['r1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'a2\n' } },
          },
          branches: { main: 'r2' },
        },
      },
    }
    const pulled = executeCommand(behind, { type: 'pull' })
    expect(pulled.output).toEqual(['Fast-forward'])
    expect(pulled.repoState.branches['main']).toBe('r2')
  })

  it('fetch updates tracking refs and reports it', () => {
    const cloned = executeCommand(cloneReady(), { type: 'clone' }).repoState
    const result = executeCommand(cloned, { type: 'fetch' })
    expect(result.output).toEqual(['Fetched from origin — remote-tracking branches updated'])
  })
})
```

Append to `src/validation/validateWalkthroughStep.test.ts`:

```ts
describe('validateWalkthroughStep: remote commands', () => {
  it('matches remote/push on fields and clone/fetch/pull as singletons', () => {
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'remote', addName: 'origin' }] },
        { type: 'remote', addName: 'origin' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'remote' }] },
        { type: 'remote', addName: 'origin' },
      ),
    ).toBe(false)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'push' }] },
        { type: 'push' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'clone' }] },
        { type: 'clone' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'fetch' }] },
        { type: 'pull' },
      ),
    ).toBe(false)
  })
})
```

- [ ] **Step 2: Run to verify failure, then implement**

Run: `pnpm exec vitest run src/command-parser src/validation/validateWalkthroughStep.test.ts`
Expected: new blocks FAIL.

In `src/command-parser/types.ts`: add to `ParsedCommand` (after `merge-abort`):

```ts
  | { type: 'remote'; addName?: string }
  | { type: 'clone' }
  | { type: 'fetch' }
  | { type: 'push'; branchName?: string }
  | { type: 'pull' }
```

and to `SUPPORTED_COMMAND_NAMES` (after `'merge'`): `'remote', 'clone', 'fetch', 'push', 'pull',`

In `src/command-parser/parseCommand.ts`, after `parseMerge` add:

```ts
function parseRemote(args: string[]): ParseResult {
  if (args.length === 0) return { ok: true, command: { type: 'remote' } }
  if (args[0] === 'add' && (args.length === 2 || args.length === 3)) {
    return { ok: true, command: { type: 'remote', addName: args[1] } }
  }
  return { ok: false, error: 'Usage: git remote (or git remote add <name> [url])' }
}

function parseClone(args: string[]): ParseResult {
  if (args.length <= 1) return { ok: true, command: { type: 'clone' } }
  return { ok: false, error: 'Usage: git clone [url]' }
}

function parseFetch(args: string[]): ParseResult {
  if (args.length === 0 || (args.length === 1 && args[0] === 'origin')) {
    return { ok: true, command: { type: 'fetch' } }
  }
  return { ok: false, error: 'Usage: git fetch [origin] — origin is the only remote here' }
}

function parsePush(args: string[]): ParseResult {
  if (args.length === 0) return { ok: true, command: { type: 'push' } }
  if (args[0] === 'origin' && args.length === 1) return { ok: true, command: { type: 'push' } }
  if (args[0] === 'origin' && args.length === 2) {
    return { ok: true, command: { type: 'push', branchName: args[1] } }
  }
  return { ok: false, error: 'Usage: git push [origin [branch]]' }
}

function parsePull(args: string[]): ParseResult {
  if (args.length === 0 || (args.length === 1 && args[0] === 'origin')) {
    return { ok: true, command: { type: 'pull' } }
  }
  return { ok: false, error: 'Usage: git pull [origin] — origin is the only remote here' }
}
```

and extend the bottom switch:

```ts
    case 'remote':
      return parseRemote(args)
    case 'clone':
      return parseClone(args)
    case 'fetch':
      return parseFetch(args)
    case 'push':
      return parsePush(args)
    case 'pull':
      return parsePull(args)
```

In `src/command-parser/executeCommand.ts`: extend the git-engine import with `clone, fetch as fetchOp, listRemotes, pull, push, remoteAdd` (alias `fetch` to avoid shadowing the global), then add cases before `case 'status'`:

```ts
    case 'remote': {
      if (command.addName === undefined) {
        return { repoState, output: listRemotes(repoState) }
      }
      if (command.addName in repoState.remotes) {
        return { repoState, output: [`a remote named '${command.addName}' already exists`] }
      }
      return { repoState: remoteAdd(repoState, command.addName), output: [] }
    }
    case 'clone': {
      if (!('origin' in repoState.remotes)) {
        return { repoState, output: ['error: no remote named origin'] }
      }
      const next = clone(repoState)
      if (next === repoState) {
        if (
          Object.keys(repoState.commits).length > 0 ||
          Object.keys(repoState.branches).length > 0
        ) {
          return {
            repoState,
            output: ['error: this repository already has history — clone into an empty one'],
          }
        }
        return { repoState, output: ['error: origin has nothing to clone'] }
      }
      const label = next.head.type === 'branch' ? next.head.branchName : 'main'
      return { repoState: next, output: ['Cloned from origin', `Switched to branch '${label}'`] }
    }
    case 'fetch': {
      if (!('origin' in repoState.remotes)) {
        return { repoState, output: ['error: no remote named origin'] }
      }
      return {
        repoState: fetchOp(repoState),
        output: ['Fetched from origin — remote-tracking branches updated'],
      }
    }
    case 'push': {
      if (!('origin' in repoState.remotes)) {
        return { repoState, output: ['error: no remote named origin'] }
      }
      const pushBranch =
        command.branchName ??
        (repoState.head.type === 'branch' ? repoState.head.branchName : undefined)
      if (pushBranch === undefined || repoState.branches[pushBranch] === undefined) {
        return { repoState, output: ['error: nothing to push — make a commit first'] }
      }
      const next = push(repoState, pushBranch)
      if (next === repoState) {
        if (repoState.remotes['origin'].branches[pushBranch] === repoState.branches[pushBranch]) {
          return { repoState, output: ['Everything up-to-date'] }
        }
        return {
          repoState,
          output: ["error: rejected — origin has commits you don't have. Fetch (or pull) first"],
        }
      }
      return { repoState: next, output: [`Pushed ${pushBranch} to origin`] }
    }
    case 'pull': {
      if (!('origin' in repoState.remotes)) {
        return { repoState, output: ['error: no remote named origin'] }
      }
      if (repoState.head.type !== 'branch') {
        return { repoState, output: ['error: cannot pull with a detached HEAD'] }
      }
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      const pullBranch = repoState.head.branchName
      const next = pull(repoState)
      if (!(pullBranch in repoState.remotes['origin'].branches)) {
        return {
          repoState: next,
          output: [`error: origin doesn't know branch '${pullBranch}' yet — push it first`],
        }
      }
      if (next.mergeConflict !== undefined) {
        return {
          repoState: next,
          output: [
            `CONFLICT: both sides changed ${next.mergeConflict.conflictedPaths.join(', ')}`,
            'fix the files, git add them, then git commit to finish the merge (or git merge --abort)',
          ],
        }
      }
      const prevTip = repoState.branches[pullBranch]
      const newTip = next.branches[pullBranch]
      if (newTip === prevTip) {
        const trackingId = next.remoteTrackingBranches[`origin/${pullBranch}`]
        if (
          trackingId !== undefined &&
          prevTip !== undefined &&
          isAncestor(next.commits, trackingId, prevTip)
        ) {
          return { repoState: next, output: ['Already up to date'] }
        }
        return {
          repoState: next,
          output: [
            'error: your local changes would be overwritten — commit them or take them off the dock first',
          ],
        }
      }
      if (next.commits[newTip].parents.length === 2) {
        return { repoState: next, output: [`Merge branch 'origin/${pullBranch}'`] }
      }
      return { repoState: next, output: ['Fast-forward'] }
    }
```

In `src/validation/validateWalkthroughStep.ts`, add cases:

```ts
    case 'remote':
      return a.addName === (b as typeof a).addName
    case 'push':
      return a.branchName === (b as typeof a).branchName
    case 'clone':
    case 'fetch':
    case 'pull':
      return true
```

- [ ] **Step 3: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass.

```bash
git add src/command-parser/types.ts src/command-parser/parseCommand.ts src/command-parser/executeCommand.ts src/validation/validateWalkthroughStep.ts src/command-parser/parseCommand.test.ts src/command-parser/executeCommand.test.ts src/validation/validateWalkthroughStep.test.ts
git commit -m "feat: wire remote/clone/fetch/push/pull through the command layer"
```

---

## Not in scope

- Multiple usable remotes, remove/rename, refspecs, force-push, upstream config, prune, shallow clones, auth.

## Verification

1. `pnpm exec vitest run` / `pnpm exec tsc -b` / `pnpm exec eslint .` — clean.
2. Batched e2e covers the World 3 lessons once authored.
