# Goal-State Challenge Validator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement GitHub issue #8 — a structural, order-independent comparison between a `RepoState` and a lesson's `TargetStateDescriptor`, used to grade goal-state challenges.

**Architecture:** One pure function, `validateGoalState`, in `src/validation/`, implementing the `ValidateGoalState` contract issue #6 already defined in `src/validation/types.ts`. It checks each target branch's tip tree for an exact content match and checks HEAD position, ignoring any branches not named in the target.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies.

## Global Constraints

- No new npm dependencies.
- New files live in `src/validation/`.
- Import `RepoState`/`FileTree` from the `../git-engine` barrel, `TargetStateDescriptor` from the `../lesson-content` barrel, `init`/`add`/`commit` from `../git-engine` for building test fixtures — never from their internal `types.ts`/`operations/` files directly.
- Only branches named in `target.branches` are checked; branches present in `repoState.branches` but absent from `target.branches` never cause a failure.
- A listed branch's tip tree must match `descriptor.tree` **exactly** — same set of paths, same content for each. Extra files or missing files both fail.
- A `target.branches` entry naming a branch that doesn't exist yet in `repoState.branches` (unborn/never-committed) fails — there is no tree to compare.
- `{type: 'detached'}` in `target.head` matches any detached HEAD, regardless of which commit it's detached at (the schema has no `commitId` field for this case — not a bug, a known issue-#6 schema limit).
- `validateGoalState` never throws — it's a pure, total function of its two arguments.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: `validateGoalState`

**Files:**
- Create: `src/validation/validateGoalState.ts`
- Test: `src/validation/validateGoalState.test.ts`
- Modify: `src/validation/index.ts` (add export)

**Interfaces:**
- Consumes: `ValidateGoalState` (`src/validation/types.ts`, already exists); `RepoState`, `FileTree`, `init`, `add`, `commit` (`../git-engine` barrel); `TargetStateDescriptor` (`../lesson-content` barrel).
- Produces: `validateGoalState: ValidateGoalState`, exported from `src/validation/validateGoalState.ts` and re-exported from `src/validation/index.ts`.

- [ ] **Step 1: Write the failing tests**

Create `src/validation/validateGoalState.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { validateGoalState } from './validateGoalState'
import { add, commit, createEmptyRepo, init } from '../git-engine'
import type { RepoState } from '../git-engine'
import type { TargetStateDescriptor } from '../lesson-content'

describe('validateGoalState', () => {
  describe('World-1-shaped: single branch, real engine output', () => {
    function buildInitializedRepo(): RepoState {
      let repo = init(createEmptyRepo())
      repo = { ...repo, workingDirectory: { 'readme.md': 'hello' } }
      repo = add(repo, ['readme.md'])
      repo = commit(repo, 'add readme')
      return repo
    }

    it('passes when the branch tip tree and HEAD match the target exactly', () => {
      const repo = buildInitializedRepo()
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'readme.md': 'hello' } } },
        head: { type: 'branch', branchName: 'main' },
      }
      expect(validateGoalState(repo, target)).toBe(true)
    })

    it('fails when the branch tip tree has different file content', () => {
      const repo = buildInitializedRepo()
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'readme.md': 'goodbye' } } },
        head: { type: 'branch', branchName: 'main' },
      }
      expect(validateGoalState(repo, target)).toBe(false)
    })

    it('fails when HEAD is on the wrong branch', () => {
      const repo = buildInitializedRepo()
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'readme.md': 'hello' } } },
        head: { type: 'branch', branchName: 'other' },
      }
      expect(validateGoalState(repo, target)).toBe(false)
    })
  })

  describe('structural, sequence-independent pass', () => {
    it('passes for two different command sequences that reach the same final tree', () => {
      let repoA = init(createEmptyRepo('main'))
      repoA = { ...repoA, workingDirectory: { 'a.txt': '1', 'b.txt': '2' } }
      repoA = add(repoA, ['a.txt', 'b.txt'])
      repoA = commit(repoA, 'first commit')

      let repoB = init(createEmptyRepo('main'))
      repoB = { ...repoB, workingDirectory: { 'b.txt': '2' } }
      repoB = add(repoB, ['b.txt'])
      repoB = commit(repoB, 'add b')
      repoB = { ...repoB, workingDirectory: { ...repoB.workingDirectory, 'a.txt': '1' } }
      repoB = add(repoB, ['a.txt'])
      repoB = commit(repoB, 'add a')

      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'a.txt': '1', 'b.txt': '2' } } },
        head: { type: 'branch', branchName: 'main' },
      }

      expect(validateGoalState(repoA, target)).toBe(true)
      expect(validateGoalState(repoB, target)).toBe(true)
    })
  })

  describe('World-2-shaped: hand-built multi-branch fixtures', () => {
    function twoBranchRepo(): RepoState {
      const base = createEmptyRepo('main')
      return {
        ...base,
        commits: {
          'commit-main': {
            id: 'commit-main',
            parents: [],
            message: 'on main',
            timestamp: 0,
            tree: { 'shared.txt': 'from main' },
          },
          'commit-feature': {
            id: 'commit-feature',
            parents: [],
            message: 'on feature',
            timestamp: 0,
            tree: { 'shared.txt': 'from feature' },
          },
        },
        branches: { main: 'commit-main', feature: 'commit-feature' },
        head: { type: 'branch', branchName: 'feature' },
      }
    }

    it('passes when target names only one of the two branches', () => {
      const repo = twoBranchRepo()
      const target: TargetStateDescriptor = {
        branches: { feature: { tree: { 'shared.txt': 'from feature' } } },
        head: { type: 'branch', branchName: 'feature' },
      }
      expect(validateGoalState(repo, target)).toBe(true)
    })

    it('passes when target names both branches with correct trees', () => {
      const repo = twoBranchRepo()
      const target: TargetStateDescriptor = {
        branches: {
          main: { tree: { 'shared.txt': 'from main' } },
          feature: { tree: { 'shared.txt': 'from feature' } },
        },
        head: { type: 'branch', branchName: 'feature' },
      }
      expect(validateGoalState(repo, target)).toBe(true)
    })

    it('passes when an extra, unlisted branch is present', () => {
      const repo: RepoState = {
        ...twoBranchRepo(),
        branches: { main: 'commit-main', feature: 'commit-feature', scratch: 'commit-main' },
      }
      const target: TargetStateDescriptor = {
        branches: { feature: { tree: { 'shared.txt': 'from feature' } } },
        head: { type: 'branch', branchName: 'feature' },
      }
      expect(validateGoalState(repo, target)).toBe(true)
    })
  })

  describe('failure cases', () => {
    it('fails when the branch tip tree has an extra file not in the target', () => {
      const repo = init(createEmptyRepo('main'))
      const withCommit = commit(
        add({ ...repo, workingDirectory: { 'a.txt': '1', 'extra.txt': 'x' } }, ['a.txt', 'extra.txt']),
        'commit',
      )
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'a.txt': '1' } } },
        head: { type: 'branch', branchName: 'main' },
      }
      expect(validateGoalState(withCommit, target)).toBe(false)
    })

    it('fails when the target names a branch that does not exist', () => {
      const repo = init(createEmptyRepo('main'))
      const target: TargetStateDescriptor = {
        branches: { 'never-created': { tree: {} } },
        head: { type: 'branch', branchName: 'main' },
      }
      expect(validateGoalState(repo, target)).toBe(false)
    })

    it('fails when HEAD is detached but target wants a branch', () => {
      const repo = init(createEmptyRepo('main'))
      const withCommit = commit(
        add({ ...repo, workingDirectory: { 'a.txt': '1' } }, ['a.txt']),
        'commit',
      )
      const detached: RepoState = {
        ...withCommit,
        head: { type: 'detached', commitId: withCommit.branches['main'] },
      }
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'a.txt': '1' } } },
        head: { type: 'branch', branchName: 'main' },
      }
      expect(validateGoalState(detached, target)).toBe(false)
    })

    it('fails when HEAD is on a branch but target wants detached', () => {
      const repo = init(createEmptyRepo('main'))
      const withCommit = commit(
        add({ ...repo, workingDirectory: { 'a.txt': '1' } }, ['a.txt']),
        'commit',
      )
      const target: TargetStateDescriptor = {
        branches: { main: { tree: { 'a.txt': '1' } } },
        head: { type: 'detached' },
      }
      expect(validateGoalState(withCommit, target)).toBe(false)
    })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/validation/validateGoalState.test.ts`
Expected: FAIL — `validateGoalState.ts` doesn't exist yet (module not found).

- [ ] **Step 3: Write the implementation**

Create `src/validation/validateGoalState.ts`:

```ts
import type { FileTree } from '../git-engine'
import type { ValidateGoalState } from './types'

function treesEqual(actual: FileTree, expected: FileTree): boolean {
  const actualKeys = Object.keys(actual)
  const expectedKeys = Object.keys(expected)
  if (actualKeys.length !== expectedKeys.length) return false
  return expectedKeys.every((path) => actual[path] === expected[path])
}

export const validateGoalState: ValidateGoalState = (repoState, target) => {
  for (const [branchName, descriptor] of Object.entries(target.branches)) {
    const commitId = repoState.branches[branchName]
    if (commitId === undefined) return false
    const commit = repoState.commits[commitId]
    if (commit === undefined) return false
    if (!treesEqual(commit.tree, descriptor.tree)) return false
  }

  if (target.head.type === 'detached') {
    if (repoState.head.type !== 'detached') return false
  } else {
    if (repoState.head.type !== 'branch') return false
    if (repoState.head.branchName !== target.head.branchName) return false
  }

  return true
}
```

- [ ] **Step 4: Add the export to the barrel**

Modify `src/validation/index.ts` to:

```ts
export type { ValidateWalkthroughStep, ValidateGoalState } from './types'
export { validateWalkthroughStep } from './validateWalkthroughStep'
export { advanceWalkthrough } from './advanceWalkthrough'
export type { WalkthroughAdvanceResult } from './advanceWalkthrough'
export { validateGoalState } from './validateGoalState'
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm exec vitest run src/validation/validateGoalState.test.ts`
Expected: PASS (13 tests)

- [ ] **Step 6: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites green (includes all pre-existing `src/validation` tests).

Run: `pnpm exec eslint src/validation`
Expected: no errors.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 7: Commit**

```bash
git add src/validation/validateGoalState.ts src/validation/validateGoalState.test.ts src/validation/index.ts
git commit -m "feat: implement goal-state challenge validator"
```

---

## Not in scope for this plan

- Any Terminal/LessonPage UI wiring that calls `validateGoalState` — future issue, same as #26 is for the walkthrough validator.
- Widening `TargetHeadDescriptor`'s detached variant to require a specific commit, or an "exact branch set" mode — both deferred per the design spec's Open Questions.

## Verification

1. `pnpm exec vitest run` — all tests pass, including the 13 new `validateGoalState` tests.
2. `pnpm exec tsc -b` — no type errors (strict mode).
3. `pnpm exec eslint .` — no lint errors.
