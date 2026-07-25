# Branch delete/rename engine support Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** `src/git-engine/operations/branch.ts` only supports creation today. Add delete (`git branch -d`/`-D`) and rename (`git branch -m`) support end-to-end: two new pure engine operations, command-parser recognition of the new flags, and `executeCommand` dispatch with real-git-toned output/error messages — closing GitHub issue #54.

**Architecture:** Two new sibling files in `src/git-engine/operations/`, matching `branch.ts`'s shape exactly:
- `deleteBranch(repoState, branchName)` — removes one key from `repoState.branches`.
- `renameBranch(repoState, oldName, newName)` — renames one key in `repoState.branches`, and updates `repoState.head` if HEAD currently points at the renamed branch.

Both are pure `(RepoState, ...) -> RepoState`, follow the project's "invalid input is a no-op" convention (return the same `repoState` reference, not throw), and are barrel-exported from `src/git-engine/index.ts` alongside `branch`/`listBranches`. `ParsedCommand`'s existing `{ type: 'branch'; branchName?: string }` variant grows two sibling shapes for delete/rename; `parseBranch` in `src/command-parser/parseCommand.ts` recognizes `-d`/`-D`/`-m`; `executeCommand.ts`'s `case 'branch':` grows two new branches mirroring the existing create-path's error-message style (`error: ...` lowercase, quoted branch names with single quotes, matching real git's tone already used for "already exists" / "cannot create a branch before the first commit").

**Simplifications (per issue #54):**
- Deleting the branch HEAD currently points at is always blocked (matches real git's default refusal) — no force-delete-current-branch escape hatch, since real git doesn't offer one either (you'd have to check out something else first regardless of `-d` vs `-D`).
- `-d` and `-D` are treated as fully equivalent (both map to the same `deleteBranch` call) — this repo has no concept of "merged into HEAD" tracking to safely distinguish them, and no lesson currently needs that distinction taught. A single `type: 'branch-delete'` `ParsedCommand` variant covers both flags; the flag itself doesn't need to survive parsing.

**Tech Stack:** TypeScript (strict), Vitest.

## Global Constraints

- Both new operations must be pure and immutable: fresh top-level `RepoState` object, shallow-copied `branches`, structural sharing for every untouched field — same as `branch.ts`'s existing style (`{ ...repoState, branches: { ...repoState.branches, ... } }`).
- Invalid input is a no-op (return the same `repoState` reference), never a thrown exception. No-op conditions to cover:
  - `deleteBranch`: branch name doesn't exist in `repoState.branches`; branch name is the one HEAD currently points at (`repoState.head.type === 'branch' && repoState.head.branchName === branchName`); a merge conflict is in progress (`repoState.mergeConflict !== undefined`) — matches `branch.ts`'s existing conflict guard.
  - `renameBranch`: `oldName` doesn't exist in `repoState.branches`; `newName` already exists in `repoState.branches` (including `oldName === newName`, a no-op rename); `newName` is empty; a merge conflict is in progress.
- `remoteTrackingBranches` (e.g. `origin/main`) is a fully independent namespace from `repoState.branches` (confirmed by reading `types.ts` and `push.ts`) — deleting or renaming a local branch must never touch `remoteTrackingBranches` or `repoState.remotes`. No special handling needed; this is the same "independent namespace" precedent already established by World 3's `merge`/`push`/`pull` work.
- `head` handling on rename: if `repoState.head.type === 'branch' && repoState.head.branchName === oldName`, the new `head` must be `{ type: 'branch', branchName: newName }` so HEAD keeps following the renamed branch (matches real git's `git branch -m` behavior of updating the current branch pointer). If HEAD points at a *different* branch than the one being renamed, `head` is untouched (structural sharing).
- Error/output message tone must match existing `executeCommand.ts` conventions exactly: lowercase `error: ...` prefix, single-quoted branch names (e.g. `'${name}'`), no trailing punctuation — mirror the existing `` `a branch named '${command.branchName}' already exists` `` and `` `cannot create a branch before the first commit` `` strings already in that file.
- No changes to `git checkout`, `merge`, `push`, `pull`, or any other operation's behavior.

---

### Task 1: Add `deleteBranch` engine operation

**Files:**
- Create: `src/git-engine/operations/deleteBranch.ts`
- Create: `src/git-engine/operations/deleteBranch.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Consumes: `RepoState`, `BranchName` (`src/git-engine/types.ts`).
- Produces: `deleteBranch(repoState: RepoState, branchName: BranchName): RepoState`, barrel-exported from `src/git-engine/index.ts` — consumed by Task 3 (`executeCommand`).

- [ ] **Step 1: Write the failing tests**

Create `src/git-engine/operations/deleteBranch.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../createEmptyRepo'
import { commit } from './commit'
import { add } from './add'
import { branch } from './branch'
import { checkout } from './checkout'
import { deleteBranch } from './deleteBranch'

function repoWithTwoBranches() {
  let repo = createEmptyRepo()
  repo = { ...repo, workingDirectory: { 'a.txt': 'hello' } }
  repo = add(repo, ['a.txt'])
  repo = commit(repo, 'first commit')
  repo = branch(repo, 'feature')
  return repo
}

describe('deleteBranch', () => {
  it('removes an existing, non-current branch', () => {
    const repo = repoWithTwoBranches()
    const next = deleteBranch(repo, 'feature')
    expect(next.branches).not.toHaveProperty('feature')
    expect(next.branches).toHaveProperty('main')
  })

  it('is a no-op when the branch does not exist', () => {
    const repo = repoWithTwoBranches()
    const next = deleteBranch(repo, 'nonexistent')
    expect(next).toBe(repo)
  })

  it('is a no-op when deleting the branch HEAD currently points at', () => {
    const repo = repoWithTwoBranches()
    const next = deleteBranch(repo, 'main')
    expect(next).toBe(repo)
  })

  it('is a no-op when deleting the checked-out feature branch', () => {
    let repo = repoWithTwoBranches()
    repo = checkout(repo, 'feature')
    const next = deleteBranch(repo, 'feature')
    expect(next).toBe(repo)
  })

  it('is a no-op during an unresolved merge conflict', () => {
    const repo = { ...repoWithTwoBranches(), mergeConflict: { theirBranchName: 'feature', theirCommitId: 'x', conflictedPaths: ['a.txt'] } }
    const next = deleteBranch(repo, 'feature')
    expect(next).toBe(repo)
  })

  it('does not touch remoteTrackingBranches with the same base name', () => {
    let repo = repoWithTwoBranches()
    repo = { ...repo, remoteTrackingBranches: { 'origin/feature': repo.branches.feature } }
    const next = deleteBranch(repo, 'feature')
    expect(next.remoteTrackingBranches).toEqual({ 'origin/feature': repo.branches.feature })
  })

  it('leaves other RepoState fields structurally shared', () => {
    const repo = repoWithTwoBranches()
    const next = deleteBranch(repo, 'feature')
    expect(next.commits).toBe(repo.commits)
    expect(next.head).toBe(repo.head)
    expect(next.workingDirectory).toBe(repo.workingDirectory)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/git-engine/operations/deleteBranch.test.ts`
Expected: FAIL — `./deleteBranch` doesn't exist yet.

- [ ] **Step 3: Implement `deleteBranch`**

Create `src/git-engine/operations/deleteBranch.ts`:

```ts
import type { BranchName, RepoState } from '../types'

export function deleteBranch(repoState: RepoState, branchName: BranchName): RepoState {
  if (!(branchName in repoState.branches)) return repoState
  if (repoState.mergeConflict !== undefined) return repoState
  if (repoState.head.type === 'branch' && repoState.head.branchName === branchName) {
    return repoState
  }
  const branches = { ...repoState.branches }
  delete branches[branchName]
  return { ...repoState, branches }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/git-engine/operations/deleteBranch.test.ts`
Expected: PASS.

- [ ] **Step 5: Barrel-export `deleteBranch`**

In `src/git-engine/index.ts`, add directly after the existing `export { branch } from './operations/branch'` line:

```ts
export { deleteBranch } from './operations/deleteBranch'
```

- [ ] **Step 6: Run the full git-engine test suite**

Run: `pnpm vitest run src/git-engine`
Expected: PASS — no regressions.

- [ ] **Step 7: Commit**

```bash
git add src/git-engine/operations/deleteBranch.ts src/git-engine/operations/deleteBranch.test.ts src/git-engine/index.ts
git commit -m "feat: add deleteBranch engine operation"
```

---

### Task 2: Add `renameBranch` engine operation

**Files:**
- Create: `src/git-engine/operations/renameBranch.ts`
- Create: `src/git-engine/operations/renameBranch.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Consumes: `RepoState`, `BranchName` (`src/git-engine/types.ts`).
- Produces: `renameBranch(repoState: RepoState, oldName: BranchName, newName: BranchName): RepoState`, barrel-exported from `src/git-engine/index.ts` — consumed by Task 3 (`executeCommand`).

- [ ] **Step 1: Write the failing tests**

Create `src/git-engine/operations/renameBranch.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../createEmptyRepo'
import { commit } from './commit'
import { add } from './add'
import { branch } from './branch'
import { checkout } from './checkout'
import { renameBranch } from './renameBranch'

function repoWithTwoBranches() {
  let repo = createEmptyRepo()
  repo = { ...repo, workingDirectory: { 'a.txt': 'hello' } }
  repo = add(repo, ['a.txt'])
  repo = commit(repo, 'first commit')
  repo = branch(repo, 'feature')
  return repo
}

describe('renameBranch', () => {
  it('renames a non-current branch, preserving its commit', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'feature', 'feature-renamed')
    expect(next.branches).not.toHaveProperty('feature')
    expect(next.branches['feature-renamed']).toBe(repo.branches.feature)
  })

  it('renames the current branch and updates HEAD to follow it', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'main', 'trunk')
    expect(next.branches).not.toHaveProperty('main')
    expect(next.branches.trunk).toBe(repo.branches.main)
    expect(next.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })

  it('leaves HEAD untouched when renaming a branch HEAD is not on', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'feature', 'feature-renamed')
    expect(next.head).toBe(repo.head)
  })

  it('is a no-op when oldName does not exist', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'nonexistent', 'whatever')
    expect(next).toBe(repo)
  })

  it('is a no-op when newName already exists', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'feature', 'main')
    expect(next).toBe(repo)
  })

  it('is a no-op when oldName and newName are the same', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'feature', 'feature')
    expect(next).toBe(repo)
  })

  it('is a no-op when newName is empty', () => {
    const repo = repoWithTwoBranches()
    const next = renameBranch(repo, 'feature', '')
    expect(next).toBe(repo)
  })

  it('is a no-op during an unresolved merge conflict', () => {
    const repo = { ...repoWithTwoBranches(), mergeConflict: { theirBranchName: 'feature', theirCommitId: 'x', conflictedPaths: ['a.txt'] } }
    const next = renameBranch(repo, 'feature', 'feature-renamed')
    expect(next).toBe(repo)
  })

  it('does not touch remoteTrackingBranches', () => {
    let repo = repoWithTwoBranches()
    repo = { ...repo, remoteTrackingBranches: { 'origin/feature': repo.branches.feature } }
    const next = renameBranch(repo, 'feature', 'feature-renamed')
    expect(next.remoteTrackingBranches).toBe(repo.remoteTrackingBranches)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/git-engine/operations/renameBranch.test.ts`
Expected: FAIL — `./renameBranch` doesn't exist yet.

- [ ] **Step 3: Implement `renameBranch`**

Create `src/git-engine/operations/renameBranch.ts`:

```ts
import type { BranchName, Head, RepoState } from '../types'

export function renameBranch(
  repoState: RepoState,
  oldName: BranchName,
  newName: BranchName,
): RepoState {
  if (newName.length === 0) return repoState
  if (!(oldName in repoState.branches)) return repoState
  if (newName in repoState.branches) return repoState
  if (repoState.mergeConflict !== undefined) return repoState

  const branches = { ...repoState.branches }
  const commitId = branches[oldName]
  delete branches[oldName]
  branches[newName] = commitId

  const headOnRenamedBranch =
    repoState.head.type === 'branch' && repoState.head.branchName === oldName
  const head: Head = headOnRenamedBranch
    ? { type: 'branch', branchName: newName }
    : repoState.head

  return { ...repoState, branches, head }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/git-engine/operations/renameBranch.test.ts`
Expected: PASS.

- [ ] **Step 5: Barrel-export `renameBranch`**

In `src/git-engine/index.ts`, add directly after the `deleteBranch` export added in Task 1:

```ts
export { renameBranch } from './operations/renameBranch'
```

- [ ] **Step 6: Run the full git-engine test suite**

Run: `pnpm vitest run src/git-engine`
Expected: PASS — no regressions.

- [ ] **Step 7: Commit**

```bash
git add src/git-engine/operations/renameBranch.ts src/git-engine/operations/renameBranch.test.ts src/git-engine/index.ts
git commit -m "feat: add renameBranch engine operation"
```

---

### Task 3: Command-parser support for `-d`/`-D`/`-m`

**Files:**
- Modify: `src/command-parser/types.ts`
- Modify: `src/command-parser/parseCommand.ts`
- Modify: `src/command-parser/parseCommand.test.ts`

**Interfaces:**
- Consumes: none new.
- Produces: two new `ParsedCommand` variants — `{ type: 'branch-delete'; branchName: string }` and `{ type: 'branch-rename'; oldName: string; newName: string }` — consumed by Task 4 (`executeCommand`).

- [ ] **Step 1: Write the failing tests**

Add to `src/command-parser/parseCommand.test.ts` (find the existing `describe('parseCommand — branch', ...)` block — or the nearest branch-related describe — and add these cases alongside it; if no such block exists, add a new one near the other subcommand describes):

```ts
describe('parseCommand — git branch -d/-D/-m', () => {
  it('parses "git branch -d <name>" as a branch-delete command', () => {
    const result = parseCommand('git branch -d feature')
    expect(result).toEqual({
      ok: true,
      command: { type: 'branch-delete', branchName: 'feature' },
    })
  })

  it('parses "git branch -D <name>" as the same branch-delete command', () => {
    const result = parseCommand('git branch -D feature')
    expect(result).toEqual({
      ok: true,
      command: { type: 'branch-delete', branchName: 'feature' },
    })
  })

  it('parses "git branch -m <old> <new>" as a branch-rename command', () => {
    const result = parseCommand('git branch -m feature feature-renamed')
    expect(result).toEqual({
      ok: true,
      command: { type: 'branch-rename', oldName: 'feature', newName: 'feature-renamed' },
    })
  })

  it('rejects "git branch -d" with no branch name', () => {
    const result = parseCommand('git branch -d')
    expect(result.ok).toBe(false)
  })

  it('rejects "git branch -m" with only one name', () => {
    const result = parseCommand('git branch -m feature')
    expect(result.ok).toBe(false)
  })

  it('rejects "git branch -d" with more than one branch name', () => {
    const result = parseCommand('git branch -d one two')
    expect(result.ok).toBe(false)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/command-parser/parseCommand.test.ts`
Expected: FAIL — `parseBranch` doesn't recognize `-d`/`-D`/`-m` yet.

- [ ] **Step 3: Add the new `ParsedCommand` variants**

In `src/command-parser/types.ts`, add two variants directly after the existing `{ type: 'branch'; branchName?: string }` line:

```ts
  | { type: 'branch'; branchName?: string }
  | { type: 'branch-delete'; branchName: string }
  | { type: 'branch-rename'; oldName: string; newName: string }
```

- [ ] **Step 4: Update `parseBranch`**

In `src/command-parser/parseCommand.ts`, replace `parseBranch`:

```ts
function parseBranch(args: string[]): ParseResult {
  if (args.length === 0) return { ok: true, command: { type: 'branch' } }
  if ((args[0] === '-d' || args[0] === '-D') && args.length === 2) {
    return { ok: true, command: { type: 'branch-delete', branchName: args[1] } }
  }
  if (args[0] === '-m' && args.length === 3) {
    return {
      ok: true,
      command: { type: 'branch-rename', oldName: args[1], newName: args[2] },
    }
  }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'branch', branchName: args[0] } }
  }
  return {
    ok: false,
    error: 'Usage: git branch [<branch-name>] | git branch -d|-D <branch-name> | git branch -m <old-name> <new-name>',
  }
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm vitest run src/command-parser/parseCommand.test.ts`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/command-parser/types.ts src/command-parser/parseCommand.ts src/command-parser/parseCommand.test.ts
git commit -m "feat: parse git branch -d/-D/-m flags"
```

---

### Task 4: `executeCommand` dispatch and output formatting

**Files:**
- Modify: `src/command-parser/executeCommand.ts`
- Modify: `src/command-parser/executeCommand.test.ts`

**Interfaces:**
- Consumes: `deleteBranch`, `renameBranch` (Tasks 1–2, from `../git-engine`); `ParsedCommand` variants `branch-delete`/`branch-rename` (Task 3).
- Produces: no new exports — `executeCommand` handles the two new `command.type` cases.

- [ ] **Step 1: Write the failing tests**

Add to `src/command-parser/executeCommand.test.ts`, near the existing `describe('executeCommand — branch', ...)`-style block (find it by searching for `case 'branch':` coverage — likely titled `describe('executeCommand — branch', ...)`):

```ts
describe('executeCommand — branch delete', () => {
  it('deletes an existing non-current branch', () => {
    let repo = createEmptyRepo()
    repo = { ...repo, workingDirectory: { 'a.txt': 'x' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = branch(repo, 'feature')

    const result = executeCommand(repo, { type: 'branch-delete', branchName: 'feature' })
    expect(result.output).toEqual([`Deleted branch feature`])
    expect(result.repoState.branches).not.toHaveProperty('feature')
  })

  it('errors when the branch does not exist', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'branch-delete', branchName: 'nope' })
    expect(result.output).toEqual([`error: branch 'nope' not found`])
    expect(result.repoState).toBe(repo)
  })

  it('errors when deleting the current branch', () => {
    let repo = createEmptyRepo()
    repo = { ...repo, workingDirectory: { 'a.txt': 'x' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')

    const result = executeCommand(repo, { type: 'branch-delete', branchName: 'main' })
    expect(result.output).toEqual([
      `error: cannot delete branch 'main' — it's the branch you're currently on`,
    ])
    expect(result.repoState).toBe(repo)
  })

  it('errors during an unresolved merge conflict', () => {
    let repo = createEmptyRepo()
    repo = {
      ...repo,
      mergeConflict: { theirBranchName: 'feature', theirCommitId: 'x', conflictedPaths: ['a.txt'] },
    }
    const result = executeCommand(repo, { type: 'branch-delete', branchName: 'feature' })
    expect(result.output).toEqual([
      'error: finish the merge first (git commit or git merge --abort)',
    ])
    expect(result.repoState).toBe(repo)
  })
})

describe('executeCommand — branch rename', () => {
  it('renames an existing branch', () => {
    let repo = createEmptyRepo()
    repo = { ...repo, workingDirectory: { 'a.txt': 'x' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = branch(repo, 'feature')

    const result = executeCommand(repo, {
      type: 'branch-rename',
      oldName: 'feature',
      newName: 'feature-renamed',
    })
    expect(result.output).toEqual([])
    expect(result.repoState.branches).not.toHaveProperty('feature')
    expect(result.repoState.branches['feature-renamed']).toBeDefined()
  })

  it('errors when oldName does not exist', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, {
      type: 'branch-rename',
      oldName: 'nope',
      newName: 'whatever',
    })
    expect(result.output).toEqual([`error: branch 'nope' not found`])
    expect(result.repoState).toBe(repo)
  })

  it('errors when newName already exists', () => {
    let repo = createEmptyRepo()
    repo = { ...repo, workingDirectory: { 'a.txt': 'x' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    repo = branch(repo, 'feature')

    const result = executeCommand(repo, {
      type: 'branch-rename',
      oldName: 'feature',
      newName: 'main',
    })
    expect(result.output).toEqual([`a branch named 'main' already exists`])
    expect(result.repoState).toBe(repo)
  })

  it('errors during an unresolved merge conflict', () => {
    let repo = createEmptyRepo()
    repo = {
      ...repo,
      mergeConflict: { theirBranchName: 'feature', theirCommitId: 'x', conflictedPaths: ['a.txt'] },
    }
    const result = executeCommand(repo, {
      type: 'branch-rename',
      oldName: 'main',
      newName: 'trunk',
    })
    expect(result.output).toEqual([
      'error: finish the merge first (git commit or git merge --abort)',
    ])
    expect(result.repoState).toBe(repo)
  })
})
```

(Add any missing imports — `branch`, `add`, `commit`, `createEmptyRepo` — the existing top of `executeCommand.test.ts` almost certainly already imports these for the sibling `branch`/`checkout` describe blocks; reuse them rather than re-importing.)

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/command-parser/executeCommand.test.ts`
Expected: FAIL — TS error (unhandled `ParsedCommand` variants in the `switch`) until Step 3 lands, then behavioral failures.

- [ ] **Step 3: Wire up dispatch in `executeCommand`**

In `src/command-parser/executeCommand.ts`, add `deleteBranch` and `renameBranch` to the import from `'../git-engine'` (alongside the existing `branch`, `listBranches`, etc.), then add two new cases to the `switch`, placed directly after the existing `case 'branch': { ... }` block:

```ts
    case 'branch-delete': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (!(command.branchName in repoState.branches)) {
        return { repoState, output: [`error: branch '${command.branchName}' not found`] }
      }
      if (
        repoState.head.type === 'branch' &&
        repoState.head.branchName === command.branchName
      ) {
        return {
          repoState,
          output: [
            `error: cannot delete branch '${command.branchName}' — it's the branch you're currently on`,
          ],
        }
      }
      return {
        repoState: deleteBranch(repoState, command.branchName),
        output: [`Deleted branch ${command.branchName}`],
      }
    }
    case 'branch-rename': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (!(command.oldName in repoState.branches)) {
        return { repoState, output: [`error: branch '${command.oldName}' not found`] }
      }
      if (command.newName in repoState.branches) {
        return {
          repoState,
          output: [`a branch named '${command.newName}' already exists`],
        }
      }
      return {
        repoState: renameBranch(repoState, command.oldName, command.newName),
        output: [],
      }
    }
```

Note: the guard order matters — check "not found" before "already on this branch" for delete, and "not found" before "target already exists" for rename, so the more fundamental error wins when multiple conditions could apply (e.g. renaming a nonexistent branch to an existing one reports "not found," not "already exists") — matches the existing `case 'branch':` block's guard ordering (conflict check, then existence check, then the operation).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/command-parser/executeCommand.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/command-parser/executeCommand.ts src/command-parser/executeCommand.test.ts
git commit -m "feat: dispatch git branch -d/-D/-m to the engine"
```

---

### Task 5: Full verification pass

**Files:** none (verification only).

- [ ] **Step 1: Run the full test suite**

Run: `pnpm test`
Expected: PASS — no regressions in any existing lesson, Terminal, or Playground test (none of them exercise `-d`/`-D`/`-m`, so none should be affected).

- [ ] **Step 2: Run lint**

Run: `pnpm lint`
Expected: PASS.

- [ ] **Step 3: Run the type checker**

Run: `pnpm exec tsc -b`
Expected: PASS — no type errors, and the `ParsedCommand` switch in `executeCommand.ts` is exhaustive (TS would flag a missing case for `branch-delete`/`branch-rename` if the switch has no `default`).

- [ ] **Step 4: Manually verify in the browser**

Run: `pnpm dev`, go to `/playground`, and confirm:
- `git init`, commit once, `git branch feature`, then `git branch -d feature` deletes it and `git branch` no longer lists it.
- `git branch -d main` (the current branch) fails with the "currently on" error and leaves `main` intact.
- `git branch -m feature renamed-feature` (after recreating `feature`) renames it; `git branch` shows `renamed-feature`, not `feature`.
- `git branch -m main trunk` while on `main` renames the current branch and HEAD follows — `git log`/`git status` still work and `git branch` shows `* trunk`.
- `git branch -d nonexistent` and `git branch -m nonexistent whatever` both produce the "not found" error without changing state.

## Out of scope (explicitly not part of this issue)

- No lesson content changes — issue #54 is an engine-layer gap fix, not new lesson authoring. Whether any lesson later teaches `-d`/`-m` is a separate content decision.
- No distinction between `-d` (safe, merged-only) and `-D` (force) — both map to the same unconditional delete, per the issue's stated simplification.
- No `git switch -m`-equivalent or `git checkout -b` interaction changes — this plan only touches `git branch`'s own subcommand surface.
