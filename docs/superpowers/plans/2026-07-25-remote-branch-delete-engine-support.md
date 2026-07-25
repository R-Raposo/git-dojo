# Remote Branch Delete Engine Support (Issue #56) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Model `git push origin --delete <branch>` — deleting a branch on the simulated remote. This removes the branch from `Remote.branches` and its corresponding `remoteTrackingBranches` entry (e.g. `origin/feature-x`), leaving local branches and commits (local and remote) untouched. No upstream-tracking-configuration modeling is needed — `push()` already implicitly syncs `remoteTrackingBranches` on every push, so there's no separate "-u"/tracking concept to add alongside this.

**Architecture:** A new, barrel-exported operation `src/git-engine/operations/deleteRemoteBranch.ts` (`deleteRemoteBranch(repoState, branchName)`) rather than a change to `push.ts` itself — see "Why a separate operation" below. `parsePush` (`src/command-parser/parseCommand.ts`) grows a `--delete` branch that yields a new `ParsedCommand` variant, `'push-delete'`, following the exact precedent `parseCheckout` already set for `checkout` vs. `checkout-side` (one subcommand's parse function can yield more than one command type depending on flags). `executeCommand.ts` gets a new `case 'push-delete':` dispatching to `deleteRemoteBranch`.

**Why a separate operation, not a `push.ts` change:** `push()`'s logic (fast-forward/divergence checking, copying local commits into `origin.commits`, moving the branch ref forward) is entirely about *advancing* a remote branch to a local tip. Deleting a branch shares none of that — no commit is moved, no ancestor check applies, and the direction of intent (removing a ref, not advancing one) is different enough that folding it into `push()`'s signature (e.g. `push(repoState, branchName, { delete: true })`) would mean every `push()` call site and test would need to reason about a mode flag that changes the function's entire behavior. A small sibling operation matches this codebase's existing convention (`remoteAdd.ts`, `listRemotes.ts`, `mergeAbort.ts` are all separate single-purpose files rather than modes bolted onto `branch.ts`/`merge.ts`).

**Tech Stack:** TypeScript (strict), Vitest.

## Global Constraints

- Follow the existing "invalid input is a no-op" convention (see `push.ts`, `remoteAdd.ts`): deleting a branch that doesn't exist on `origin`, or when no remote named `origin` exists at all, must return the input `repoState` unchanged (`===` identity, not just a deep-equal copy) rather than throwing.
- Local state is never touched: `repoState.branches`, `repoState.commits`, and `repoState.head` are untouched by this operation. Deleting a remote branch never deletes or affects the corresponding local branch — matches real git.
- `origin.commits` is untouched too. Real git prunes now-unreachable commit objects via GC after a remote branch delete; this engine does not model garbage collection anywhere else (dangling commits already persist after other operations, e.g. an aborted/rewritten merge), so leaving `origin.commits` as-is is the consistent, conceptually-faithful-not-byte-for-byte choice — no new pruning logic should be introduced here.
- `remoteTrackingBranches` must drop the matching `origin/<branch>` entry when the remote branch is deleted. Leaving a stale tracking ref pointing at a branch that no longer exists remotely would be actively misleading (e.g. a subsequent `git merge origin/<branch>` should stop resolving).
- Only one usable remote (`origin`) exists in this engine (per issue #20's landed scope) — `deleteRemoteBranch` and its command-parser/executeCommand plumbing hard-code `origin`, matching every other remote-touching operation (`push`, `pull`, `fetch`).
- Immutability conventions apply as everywhere else in `git-engine`: fresh top-level `RepoState` object, shallow-copied nested containers, structural sharing for untouched fields (don't deep-clone `origin.commits` or `repoState.branches` — pass them through by reference).
- No `TargetStateDescriptor`/`validateGoalState` changes — this issue is engine + command-parser only. No lesson content changes (the existing `git-remote` lesson doesn't teach `--delete`, and adding that is a separate content decision, out of scope here).
- No `CommitGraph`/visualization changes.

---

### Task 1: Add the `deleteRemoteBranch` engine operation

**Files:**
- Add: `src/git-engine/operations/deleteRemoteBranch.ts`
- Add: `src/git-engine/operations/deleteRemoteBranch.test.ts`
- Modify: `src/git-engine/index.ts` (barrel export)

**Interfaces:**
- Produces: `deleteRemoteBranch(repoState: RepoState, branchName: BranchName): RepoState`. Consumed by Task 4 (`executeCommand.ts`).

- [ ] **Step 1: Write the failing tests**

Create `src/git-engine/operations/deleteRemoteBranch.test.ts`:

```typescript
import { describe, expect, it } from 'vitest'
import { deleteRemoteBranch } from './deleteRemoteBranch'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithRemoteBranch(): RepoState {
  return {
    ...createEmptyRepo(),
    branches: { main: 'c1' },
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
    },
    remoteTrackingBranches: { 'origin/main': 'c1', 'origin/feature-x': 'c1' },
    remotes: {
      origin: {
        commits: {
          c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
        },
        branches: { main: 'c1', 'feature-x': 'c1' },
      },
    },
  }
}

describe('deleteRemoteBranch', () => {
  it('removes the branch from the remote and its tracking ref', () => {
    const result = deleteRemoteBranch(repoWithRemoteBranch(), 'feature-x')
    expect(result.remotes['origin'].branches).toEqual({ main: 'c1' })
    expect(result.remoteTrackingBranches).toEqual({ 'origin/main': 'c1' })
  })

  it('leaves origin.commits untouched (no GC modeling)', () => {
    const result = deleteRemoteBranch(repoWithRemoteBranch(), 'feature-x')
    expect(result.remotes['origin'].commits).toEqual({
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a1\n' } },
    })
  })

  it('leaves local branches, commits, and HEAD untouched', () => {
    const repo = repoWithRemoteBranch()
    const result = deleteRemoteBranch(repo, 'feature-x')
    expect(result.branches).toBe(repo.branches)
    expect(result.commits).toBe(repo.commits)
    expect(result.head).toBe(repo.head)
  })

  it('is a no-op when no remote named origin exists', () => {
    const repo: RepoState = { ...createEmptyRepo(), remotes: {} }
    expect(deleteRemoteBranch(repo, 'feature-x')).toBe(repo)
  })

  it('is a no-op when the branch does not exist on origin', () => {
    const repo = repoWithRemoteBranch()
    expect(deleteRemoteBranch(repo, 'nonexistent')).toBe(repo)
  })

  it('does not mutate the input state or its remote', () => {
    const repo = repoWithRemoteBranch()
    const before = structuredClone(repo)
    deleteRemoteBranch(repo, 'feature-x')
    expect(repo).toEqual(before)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/git-engine/operations/deleteRemoteBranch.test.ts`
Expected: FAIL — `./deleteRemoteBranch` doesn't exist yet.

- [ ] **Step 3: Implement `deleteRemoteBranch.ts`**

```typescript
import type { BranchName, RepoState, Remote } from '../types'

function omitKey<T extends Record<string, unknown>>(obj: T, key: string): T {
  return Object.fromEntries(Object.entries(obj).filter(([k]) => k !== key)) as T
}

/** Deletes `branchName` from the simulated `origin` remote and its local remote-tracking ref.
 * No-op if there is no `origin` remote, or if it doesn't have this branch.
 * Never touches local branches/commits/HEAD, and never prunes `origin.commits` — this
 * engine doesn't model GC, so now-unreachable commit objects simply persist, same as
 * everywhere else (e.g. after a merge --abort). */
export function deleteRemoteBranch(repoState: RepoState, branchName: BranchName): RepoState {
  const origin = repoState.remotes['origin']
  if (origin === undefined) return repoState
  if (!(branchName in origin.branches)) return repoState

  const updatedOrigin: Remote = {
    commits: origin.commits,
    branches: omitKey(origin.branches, branchName),
  }
  return {
    ...repoState,
    remotes: { ...repoState.remotes, origin: updatedOrigin },
    remoteTrackingBranches: omitKey(repoState.remoteTrackingBranches, `origin/${branchName}`),
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/git-engine/operations/deleteRemoteBranch.test.ts`
Expected: PASS — all cases green.

- [ ] **Step 5: Add the barrel export**

In `src/git-engine/index.ts`, add (near the other remote-touching operations, after `push`):

```typescript
export { deleteRemoteBranch } from './operations/deleteRemoteBranch'
```

- [ ] **Step 6: Commit**

```bash
git add src/git-engine/operations/deleteRemoteBranch.ts src/git-engine/operations/deleteRemoteBranch.test.ts src/git-engine/index.ts
git commit -m "feat: add deleteRemoteBranch engine operation"
```

---

### Task 2: Command-parser support for `git push origin --delete <branch>`

**Files:**
- Modify: `src/command-parser/types.ts`
- Modify: `src/command-parser/parseCommand.ts`
- Modify: `src/command-parser/parseCommand.test.ts`

**Interfaces:**
- Produces: a new `ParsedCommand` variant `{ type: 'push-delete'; branchName: string }`. Consumed by Task 3 (`executeCommand.ts`).

- [ ] **Step 1: Write the failing tests**

Add to `src/command-parser/parseCommand.test.ts`, alongside the existing push-parsing tests:

```typescript
describe('parseCommand: git push --delete', () => {
  it('parses "git push origin --delete <branch>" as push-delete', () => {
    const result = parseCommand('git push origin --delete feature-x')
    expect(result).toEqual({ ok: true, command: { type: 'push-delete', branchName: 'feature-x' } })
  })

  it('parses "git push --delete <branch>" (origin implied) as push-delete', () => {
    const result = parseCommand('git push --delete feature-x')
    expect(result).toEqual({ ok: true, command: { type: 'push-delete', branchName: 'feature-x' } })
  })

  it('rejects --delete with no branch name', () => {
    const result = parseCommand('git push origin --delete')
    expect(result.ok).toBe(false)
  })

  it('still parses a normal "git push origin <branch>" as push', () => {
    const result = parseCommand('git push origin main')
    expect(result).toEqual({ ok: true, command: { type: 'push', branchName: 'main' } })
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/command-parser/parseCommand.test.ts`
Expected: FAIL — `--delete` currently falls through to `parsePush`'s final `ok: false` branch (treated as an unrecognized branch name shape), and `'push-delete'` isn't a valid `ParsedCommand` type yet.

- [ ] **Step 3: Add the `push-delete` type**

In `src/command-parser/types.ts`, add the variant next to `push` in the `ParsedCommand` union (do not add `'push-delete'` to `SUPPORTED_COMMAND_NAMES` — that list is subcommand names as typed after `git`, i.e. `'push'`, and stays a single entry; `push-delete` is a parse-time distinction within the same subcommand, exactly like `'checkout'` vs. `'checkout-side'` under the `'checkout'` subcommand):

```typescript
  | { type: 'push'; branchName?: string }
  | { type: 'push-delete'; branchName: string }
```

- [ ] **Step 4: Update `parsePush`**

In `src/command-parser/parseCommand.ts`, replace `parsePush`:

```typescript
function parsePush(args: string[]): ParseResult {
  if (args.length === 0) return { ok: true, command: { type: 'push' } }
  if (args[0] === 'origin' && args.length === 1) return { ok: true, command: { type: 'push' } }
  if (args[0] === 'origin' && args.length === 2) {
    return { ok: true, command: { type: 'push', branchName: args[1] } }
  }
  if (args[0] === 'origin' && args[1] === '--delete' && args[2] !== undefined && args.length === 3) {
    return { ok: true, command: { type: 'push-delete', branchName: args[2] } }
  }
  if (args[0] === '--delete' && args[1] !== undefined && args.length === 2) {
    return { ok: true, command: { type: 'push-delete', branchName: args[1] } }
  }
  return {
    ok: false,
    error: 'Usage: git push [origin [branch]] | git push origin --delete <branch>',
  }
}
```

(`parseCommand`'s `switch` doesn't need a change — it already dispatches the `'push'` subcommand to `parsePush(args)` regardless of which `ParsedCommand` type comes back, same as `'checkout'` already dispatching to both `'checkout'` and `'checkout-side'` via `parseCheckout`.)

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm vitest run src/command-parser/parseCommand.test.ts`
Expected: PASS — all cases including the four new ones.

- [ ] **Step 6: Commit**

```bash
git add src/command-parser/types.ts src/command-parser/parseCommand.ts src/command-parser/parseCommand.test.ts
git commit -m "feat: parse git push --delete as a push-delete command"
```

---

### Task 3: `executeCommand.ts` dispatch and output formatting

**Files:**
- Modify: `src/command-parser/executeCommand.ts`
- Modify: `src/command-parser/executeCommand.test.ts`

**Interfaces:**
- Consumes: `deleteRemoteBranch` (Task 1, barrel-exported so this import stays `from '../git-engine'` like every other operation import in this file — no exception needed, unlike the `isIgnored` precedent).
- Produces: no new exports — a new `case 'push-delete':` branch in the existing `executeCommand` switch.

- [ ] **Step 1: Write the failing tests**

Add to `src/command-parser/executeCommand.test.ts`, in a new `describe('executeCommand — push-delete', ...)` block (reuse whatever repo-fixture helper the existing `push`/`remote` describe blocks in this file already use for a repo with commits pushed to `origin`):

```typescript
describe('executeCommand — push-delete', () => {
  it('deletes an existing remote branch and its tracking ref', () => {
    const repo = /* ...repo with origin having branches: { main, 'feature-x' } and
                    remoteTrackingBranches including 'origin/feature-x' — build via
                    the same push()-based fixture setup neighboring push tests use */
    const result = executeCommand(repo, { type: 'push-delete', branchName: 'feature-x' })
    expect(result.repoState.remotes['origin'].branches).not.toHaveProperty('feature-x')
    expect(result.repoState.remoteTrackingBranches).not.toHaveProperty('origin/feature-x')
    expect(result.output).toEqual([" - [deleted]         feature-x"])
  })

  it('errors when there is no remote named origin', () => {
    const repo: RepoState = { ...createEmptyRepo(), remotes: {} }
    const result = executeCommand(repo, { type: 'push-delete', branchName: 'feature-x' })
    expect(result.output).toEqual(['error: no remote named origin'])
    expect(result.repoState).toBe(repo)
  })

  it('errors when the branch does not exist on origin', () => {
    const repo = /* repo with origin registered but branches: {} */
    const result = executeCommand(repo, { type: 'push-delete', branchName: 'nonexistent' })
    expect(result.output).toEqual(["error: remote branch 'nonexistent' not found on origin"])
    expect(result.repoState).toBe(repo)
  })
})
```

(Fill in the two `/* ... */` fixtures using the same construction pattern as this file's existing `push`/`remote`/`pull` describe blocks — do not invent a new fixture style; match whatever's already there, e.g. building through `init`/`add`/`commit`/`remoteAdd`/`push` calls or an inline `RepoState` literal, whichever this file already prefers.)

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/command-parser/executeCommand.test.ts`
Expected: FAIL — `'push-delete'` isn't handled by the `executeCommand` switch yet (TypeScript will also flag the switch as non-exhaustive once the `ParsedCommand` union grows, which is a useful forcing function here).

- [ ] **Step 3: Add the `push-delete` case**

In `src/command-parser/executeCommand.ts`, import `deleteRemoteBranch` alongside the other named imports from `'../git-engine'` at the top of the file, then add a new case (placed directly after the existing `case 'push':` block, before `case 'pull':`):

```typescript
case 'push-delete': {
  if (!('origin' in repoState.remotes)) {
    return { repoState, output: ['error: no remote named origin'] }
  }
  if (!(command.branchName in repoState.remotes['origin'].branches)) {
    return {
      repoState,
      output: [`error: remote branch '${command.branchName}' not found on origin`],
    }
  }
  const next = deleteRemoteBranch(repoState, command.branchName)
  return { repoState: next, output: [` - [deleted]         ${command.branchName}`] }
}
```

(Output format loosely echoes real git's `git push origin --delete` summary line for familiarity; exact spacing isn't load-bearing, but keep it a single line so lesson/Terminal output stays simple.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/command-parser/executeCommand.test.ts`
Expected: PASS — all cases including the three new ones.

- [ ] **Step 5: Commit**

```bash
git add src/command-parser/executeCommand.ts src/command-parser/executeCommand.test.ts
git commit -m "feat: dispatch push-delete to deleteRemoteBranch in executeCommand"
```

---

### Task 4: Full verification pass and close out issue #56

**Files:** none (verification and bookkeeping only).

- [ ] **Step 1: Run the full test suite**

Run: `pnpm test`
Expected: PASS — no existing test assumed the `ParsedCommand`/`executeCommand` switches were exhaustive in a way this addition breaks (both switches are TypeScript `switch` statements over a discriminated union; adding a case is additive, not a signature change to any existing function).

- [ ] **Step 2: Run lint and the type checker**

Run: `pnpm lint` and `pnpm exec tsc -b`
Expected: PASS. Pay particular attention to `executeCommand.ts`'s switch — if it relies on exhaustiveness checking (e.g. a `never`-typed default), confirm the new `'push-delete'` case satisfies it; if it doesn't already rely on exhaustiveness, consider (optionally, not required by this issue) whether adding one is worth a follow-up, but don't scope-creep it into this change.

- [ ] **Step 3: Manually verify in Playground**

Run: `pnpm dev`, go to `/playground`. `git init`, make a commit, `git remote add origin <url>`, `git push`, `git branch feature-x` + a commit on it + `git push origin feature-x`. Confirm:
- `git remote` still just lists `origin` (unaffected).
- `git push origin --delete feature-x` removes it — a subsequent `git push origin feature-x` should push it again as a brand-new remote branch (i.e. confirm the delete truly cleared remote state, not just hid it).
- The local `feature-x` branch (`git branch`) is still present and checkoutable after the remote delete.
- `git push origin --delete nonexistent-branch` shows the "not found on origin" error and changes nothing.

- [ ] **Step 4: Confirm acceptance criteria against the issue body**

- `push.ts` (indirectly, via the new sibling `deleteRemoteBranch.ts`) now supports modeling `git push origin --delete <branch>` — Task 1.
- Deletion removes the branch from `Remote.branches` and the corresponding `remoteTrackingBranches` entry — Task 1, verified by its tests.
- No upstream-tracking-configuration ("-u") modeling was added — confirmed, none introduced anywhere in this plan.

- [ ] **Step 5: Close the issue**

Run: `gh issue close 56 --comment "Landed: a new deleteRemoteBranch engine operation (src/git-engine/operations/deleteRemoteBranch.ts) removes a branch from the simulated origin remote and its remoteTrackingBranches entry, leaving local branches/commits untouched and origin.commits unpruned (no GC modeling, consistent with the rest of the engine). git push origin --delete <branch> (and origin-implied git push --delete <branch>) parses to a new push-delete ParsedCommand, dispatched in executeCommand.ts with no-op-on-invalid-input semantics (no origin remote, or branch not found on origin, both no-op with an error message rather than throwing)."`
