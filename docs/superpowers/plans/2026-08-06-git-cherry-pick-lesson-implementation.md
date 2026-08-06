# git cherry-pick Lesson Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the `git cherry-pick` Concept Lesson (Unit 4, lesson 3) end to end: engine operation, command-parser/dispatch support, and lesson content, per `docs/superpowers/plans/advanced-units/2026-08-05-git-cherry-pick-lesson.md`.

**Architecture:** Mirrors `revert` exactly. A new pure `cherryPick(repoState, target)` operation in `src/git-engine/operations/cherryPick.ts` reuses the existing (not barrel-exported) `resolveRelativeRef` and `resolveThreeWayTree` helpers, applying `target`'s diff forward onto HEAD instead of `revert`'s inverse-onto-HEAD. A new `{ type: 'cherry-pick'; target: string }` `ParsedCommand` variant is parsed and dispatched in `executeCommand`, reusing the existing `mergeConflict` conflict machinery verbatim. Content is one new `ConceptLesson` (`gitCherryPickLesson`), registered as Unit 4's third lesson, with two diverged branches in its starting states so cherry-picking a single commit is a meaningful, non-mergeable-in-full choice.

**Tech Stack:** TypeScript (strict), Vitest, existing project conventions (pure `(RepoState) -> RepoState` engine functions, immutable updates, café-fixture lesson content).

## Global Constraints

- No new `RepoState` fields (per plan doc).
- No `--continue`/`--abort`/`-n` cherry-pick flags — only `git cherry-pick <target>`.
- Conflict resolution reuses `checkout --ours/--theirs` + `add` + `commit` + `merge --abort` verbatim — no new commands.
- Clean-case commit message = target's *original* message (cherry-pick's defining behavior — no `-e` support needed).
- No-op (return same `repoState` reference) when: `target` doesn't resolve, working tree is dirty, a conflict is already in progress, `target` is a merge commit, or `target` is already an ancestor of HEAD.
- Dispatch output strings: clean → `` `[<branch> <shortId>] <original message>` ``; conflict → `` `CONFLICT: cherry-pick of <shortTarget> conflicts with changes to <paths>` `` + the same two-line fix/add/commit guidance revert's dispatch uses, reworded; already-ancestor no-op → `` `error: nothing to cherry-pick — <target> is already part of this branch` ``; unresolvable target → `` `error: unknown revision '<target>'` `` (matches `revert`'s wording); dirty tree → `` `error: cannot cherry-pick — commit or restore your changes first` `` (matches `revert`'s wording); merge-commit target → `` `error: cherry-picking a merge commit is not supported` `` (matches `revert`'s wording); conflict-in-progress → `` `error: finish the merge first (git commit or git merge --abort)` `` (matches the existing pattern used everywhere else in `executeCommand`).
- Never `crypto.randomUUID()`/`Date.now()` in lesson *content* (engine code still uses them, unchanged).
- Café-fixture universe (menu.txt/recipes.txt/specials.txt), hand-authored commit ids/timestamps.
- Every lesson file gets a matching content-integrity test (same shape as `gitResetLesson.test.ts`/`gitRevertLesson.test.ts`).
- Check whether the challenge needs hand-editing a file in `FileExplorer`; if so set `allowsFileEditing: true`. (Current plan doc's challenge sketch is a pure cherry-pick, no file editing — but re-verify this once the challenge is actually authored in Task 3, and flip the flag if the authored version ends up needing it.)
- Create a new commit per task, following Conventional Commits style matching this repo's existing history (`feat: ...`, `test: ...`).

---

### Task 1: `cherryPick` engine operation

**Files:**
- Create: `src/git-engine/operations/cherryPick.ts`
- Create: `src/git-engine/operations/cherryPick.test.ts`
- Modify: `src/git-engine/index.ts` (barrel export)

**Interfaces:**
- Consumes: `resolveRelativeRef(repoState, ref): CommitId | undefined` (`src/git-engine/operations/resolveRelativeRef.ts`), `resolveThreeWayTree(base, ours, theirs): { tree: FileTree; conflictedPaths: FilePath[] }` (`src/git-engine/operations/resolveThreeWayTree.ts`), `resolveHeadCommitId(repoState): CommitId | undefined` and `resolveHeadTree(repoState): FileTree` (`src/git-engine/operations/resolveHead.ts`), `isWorkingTreeClean(repoState): boolean` (`src/git-engine/operations/isClean.ts`), `withPreservedIgnoredFiles(repoState, tree): FileTree` (`src/git-engine/operations/isIgnored.ts`), `isAncestor(commits, ancestorId, descendantId): boolean` (`src/git-engine/operations/merge.ts`, already barrel-exported).
- Produces: `export function cherryPick(repoState: RepoState, target: string): RepoState` — barrel-exported from `src/git-engine/index.ts` as `cherryPick`.

- [ ] **Step 1: Write the failing tests**

Create `src/git-engine/operations/cherryPick.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { cherryPick } from './cherryPick'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

// main: c1 -> c2. weekend-menu diverges from c1: c1 -> w1 (adds 'brunch.txt').
function divergedRepo(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'base\n' } },
      c2: {
        id: 'c2',
        parents: ['c1'],
        message: 'second on main',
        timestamp: 2,
        tree: { 'a.txt': 'base\n', 'b.txt': 'new on main\n' },
      },
      w1: {
        id: 'w1',
        parents: ['c1'],
        message: 'Add brunch special',
        timestamp: 2,
        tree: { 'a.txt': 'base\n', 'brunch.txt': 'brunch\n' },
      },
    },
    branches: { main: 'c2', 'weekend-menu': 'w1' },
    stagingArea: { 'a.txt': 'base\n', 'b.txt': 'new on main\n' },
    workingDirectory: { 'a.txt': 'base\n', 'b.txt': 'new on main\n' },
  }
}

// main: c1 -> c2 (edits a.txt to 'X'). side: c1 -> s1 (edits a.txt to 'Y', same line).
function conflictingRepo(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'base\n' } },
      c2: { id: 'c2', parents: ['c1'], message: 'set to X', timestamp: 2, tree: { 'a.txt': 'X\n' } },
      s1: { id: 's1', parents: ['c1'], message: 'set to Y', timestamp: 2, tree: { 'a.txt': 'Y\n' } },
    },
    branches: { main: 'c2', side: 's1' },
    stagingArea: { 'a.txt': 'X\n' },
    workingDirectory: { 'a.txt': 'X\n' },
  }
}

describe('cherryPick: clean case', () => {
  it('creates a single-parent commit on HEAD carrying the target commit change and message', () => {
    const repo = divergedRepo()
    const result = cherryPick(repo, 'w1')

    const tipId = result.branches['main']
    expect(tipId).not.toBe('c2')
    expect(tipId).not.toBe('w1')
    const tip = result.commits[tipId]
    expect(tip.parents).toEqual(['c2'])
    expect(tip.message).toBe('Add brunch special')
    expect(tip.tree).toEqual({ 'a.txt': 'base\n', 'b.txt': 'new on main\n', 'brunch.txt': 'brunch\n' })
    expect(result.workingDirectory).toEqual(tip.tree)
    expect(result.stagingArea).toEqual(tip.tree)
    expect(result.mergeConflict).toBeUndefined()
    // weekend-menu itself is untouched.
    expect(result.branches['weekend-menu']).toBe('w1')
    expect(result.commits['w1']).toEqual(repo.commits['w1'])
  })

  it('resolves a branch-tip name as the target', () => {
    const repo = divergedRepo()
    const result = cherryPick(repo, 'weekend-menu')
    expect(result.commits[result.branches['main']].message).toBe('Add brunch special')
  })
})

describe('cherryPick: conflict', () => {
  it('sets mergeConflict and writes conflict markers instead of committing', () => {
    const repo = conflictingRepo()
    const before = Object.keys(repo.commits).length
    const result = cherryPick(repo, 's1')

    expect(Object.keys(result.commits)).toHaveLength(before)
    expect(result.branches['main']).toBe('c2')
    expect(result.mergeConflict).toEqual({
      theirBranchName: 'set to Y',
      theirCommitId: 's1',
      conflictedPaths: ['a.txt'],
    })
    expect(result.workingDirectory['a.txt']).toBe(
      '<<<<<<< HEAD\nX\n=======\nY\n>>>>>>> set to Y\n',
    )
    expect(result.stagingArea['a.txt']).toBeUndefined()
  })
})

describe('cherryPick: no-ops', () => {
  it('no-ops on an unresolvable target', () => {
    const repo = divergedRepo()
    expect(cherryPick(repo, 'nope')).toBe(repo)
  })

  it('no-ops on a dirty working tree', () => {
    const repo = divergedRepo()
    const dirty: RepoState = { ...repo, workingDirectory: { ...repo.workingDirectory, 'a.txt': 'edited' } }
    expect(cherryPick(dirty, 'w1')).toBe(dirty)
  })

  it('no-ops while a conflict is already in progress', () => {
    const repo = divergedRepo()
    const withConflict: RepoState = {
      ...repo,
      mergeConflict: { theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: ['a.txt'] },
    }
    expect(cherryPick(withConflict, 'w1')).toBe(withConflict)
  })

  it('no-ops on a merge-commit target', () => {
    const repo = divergedRepo()
    const mergeCommit = {
      id: 'm1',
      parents: ['c2', 'w1'],
      message: 'a merge',
      timestamp: 3,
      tree: {},
    }
    const withMerge: RepoState = { ...repo, commits: { ...repo.commits, m1: mergeCommit } }
    expect(cherryPick(withMerge, 'm1')).toBe(withMerge)
  })

  it('no-ops when target is already an ancestor of HEAD', () => {
    const repo = divergedRepo()
    expect(cherryPick(repo, 'c1')).toBe(repo)
    expect(cherryPick(repo, 'c2')).toBe(repo)
  })
})

describe('cherryPick: detached HEAD', () => {
  it('moves the detached commitId without touching any branch', () => {
    const repo: RepoState = { ...divergedRepo(), head: { type: 'detached', commitId: 'c2' } }
    const result = cherryPick(repo, 'w1')
    expect(result.head.type).toBe('detached')
    expect(result.branches['main']).toBe('c2')
    if (result.head.type === 'detached') {
      expect(result.commits[result.head.commitId].message).toBe('Add brunch special')
    }
  })
})

describe('cherryPick: immutability', () => {
  it('does not mutate the input repoState', () => {
    const repo = divergedRepo()
    const before = structuredClone(repo)
    cherryPick(repo, 'w1')
    expect(repo).toEqual(before)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/git-engine/operations/cherryPick.test.ts`
Expected: FAIL — `cherryPick.ts` doesn't exist yet (module not found).

- [ ] **Step 3: Implement `cherryPick`**

Create `src/git-engine/operations/cherryPick.ts`:

```ts
import { isWorkingTreeClean } from './isClean'
import { withPreservedIgnoredFiles } from './isIgnored'
import { isAncestor } from './merge'
import { resolveHeadCommitId, resolveHeadTree } from './resolveHead'
import { resolveRelativeRef } from './resolveRelativeRef'
import { resolveThreeWayTree } from './resolveThreeWayTree'
import type { Commit, FileTree, RepoState } from '../types'

/**
 * Creates a new commit on HEAD that carries `target`'s change, keeping
 * `target`'s original commit message. No-op when: mid-conflict, the working
 * tree isn't clean, `target` doesn't resolve to a known commit, `target` is
 * a merge commit (real git's `-m` disambiguation is out of scope here), or
 * `target` is already an ancestor of HEAD (nothing to pick).
 */
export function cherryPick(repoState: RepoState, target: string): RepoState {
  if (repoState.mergeConflict !== undefined) return repoState
  if (!isWorkingTreeClean(repoState)) return repoState

  const targetId = resolveRelativeRef(repoState, target)
  if (targetId === undefined) return repoState
  const targetCommit = repoState.commits[targetId]
  if (targetCommit === undefined) return repoState
  if (targetCommit.parents.length === 0) return repoState
  if (targetCommit.parents.length > 1) return repoState

  const headId = resolveHeadCommitId(repoState)
  if (headId === undefined) return repoState

  if (isAncestor(repoState.commits, targetId, headId)) return repoState

  const parentCommit = repoState.commits[targetCommit.parents[0]]
  if (parentCommit === undefined) return repoState

  const headTree = resolveHeadTree(repoState)

  // Same three-tree shape as revert's inverse-patch, applied forward:
  // target's own parent tree is the base to diff against, target's tree is
  // "theirs" (the change being replayed), and the current HEAD tree is
  // "ours" — so a path target changed gets that change applied onto HEAD, a
  // path target never touched is left alone, and a path that diverged from
  // target's edit in an incompatible way conflicts.
  const { tree: resolvedTree, conflictedPaths } = resolveThreeWayTree(
    parentCommit.tree,
    headTree,
    targetCommit.tree,
  )

  const label = targetCommit.message

  if (conflictedPaths.length === 0) {
    const pickedCommit: Commit = {
      id: crypto.randomUUID(),
      parents: [headId],
      message: label,
      timestamp: Date.now(),
      tree: resolvedTree,
    }
    const commits = { ...repoState.commits, [pickedCommit.id]: pickedCommit }
    const workingDirectory = withPreservedIgnoredFiles(repoState, resolvedTree)
    const stagingArea = { ...resolvedTree }

    if (repoState.head.type === 'detached') {
      return {
        ...repoState,
        commits,
        head: { type: 'detached', commitId: pickedCommit.id },
        workingDirectory,
        stagingArea,
      }
    }
    return {
      ...repoState,
      commits,
      branches: { ...repoState.branches, [repoState.head.branchName]: pickedCommit.id },
      workingDirectory,
      stagingArea,
    }
  }

  const workingDirectory: FileTree = withPreservedIgnoredFiles(repoState, resolvedTree)
  const stagingArea: FileTree = { ...resolvedTree }
  for (const path of conflictedPaths) {
    const ours = headTree[path] ?? ''
    const theirs = targetCommit.tree[path] ?? ''
    workingDirectory[path] = `<<<<<<< HEAD\n${ours}=======\n${theirs}>>>>>>> ${label}\n`
    delete stagingArea[path]
  }

  return {
    ...repoState,
    workingDirectory,
    stagingArea,
    mergeConflict: {
      theirBranchName: label,
      theirCommitId: targetId,
      conflictedPaths,
    },
  }
}
```

Modify `src/git-engine/index.ts`: add `export { cherryPick } from './operations/cherryPick'` after the `revert` export line.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run src/git-engine/operations/cherryPick.test.ts`
Expected: PASS (all cases above).

- [ ] **Step 5: Commit**

```bash
git add src/git-engine/operations/cherryPick.ts src/git-engine/operations/cherryPick.test.ts src/git-engine/index.ts
git commit -m "feat: add git-engine cherry-pick operation"
```

---

### Task 2: Command parser + `executeCommand` dispatch + walkthrough-equality case

**Files:**
- Modify: `src/command-parser/types.ts`
- Modify: `src/command-parser/parseCommand.ts`
- Modify: `src/command-parser/parseCommand.test.ts`
- Modify: `src/command-parser/executeCommand.ts`
- Modify: `src/command-parser/executeCommand.test.ts`
- Modify: `src/validation/validateWalkthroughStep.ts`

**Interfaces:**
- Consumes: `cherryPick(repoState, target): RepoState` from Task 1 (barrel-exported from `../git-engine`); `resolveRelativeRef` (already imported in `executeCommand.ts` from `../git-engine/operations/resolveRelativeRef`); `isWorkingTreeClean` (already imported).
- Produces: `ParsedCommand` variant `{ type: 'cherry-pick'; target: string }`; `'cherry-pick'` added to `SUPPORTED_COMMAND_NAMES`/`SupportedCommandName`.

- [ ] **Step 1: Write the failing parser tests**

Add to `src/command-parser/parseCommand.test.ts` (find the existing `describe('git revert', ...)` block and add a sibling block after it, matching that block's structure):

```ts
describe('git cherry-pick', () => {
  it('parses a target', () => {
    expect(parseCommand('git cherry-pick abc123')).toEqual({
      ok: true,
      command: { type: 'cherry-pick', target: 'abc123' },
    })
  })

  it('rejects missing target', () => {
    const result = parseCommand('git cherry-pick')
    expect(result.ok).toBe(false)
  })

  it('rejects a flag-looking target', () => {
    const result = parseCommand('git cherry-pick --continue')
    expect(result.ok).toBe(false)
  })

  it('rejects extra arguments', () => {
    const result = parseCommand('git cherry-pick abc123 def456')
    expect(result.ok).toBe(false)
  })
})
```

(Read the existing `git revert` describe block first with the Read tool to confirm exact import/setup at the top of the file before adding this — match its style, e.g. whether `parseCommand` is imported directly or via a helper.)

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/command-parser/parseCommand.test.ts`
Expected: FAIL — `'cherry-pick'` isn't a known command name yet, `type: 'cherry-pick'` doesn't exist on `ParsedCommand`.

- [ ] **Step 3: Add the type and parser**

In `src/command-parser/types.ts`, add after the `revert` line in `ParsedCommand`:

```ts
  | { type: 'cherry-pick'; target: string }
```

Add `'cherry-pick'` to `SUPPORTED_COMMAND_NAMES` array, after `'revert'`:

```ts
  'cherry-pick',
```

In `src/command-parser/parseCommand.ts`, add a `parseCherryPick` function right after `parseRevert`:

```ts
function parseCherryPick(args: string[]): ParseResult {
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'cherry-pick', target: args[0] } }
  }
  return { ok: false, error: 'Usage: git cherry-pick <target>' }
}
```

In the `switch (subcommand)` in `parseCommand`, add a case after `case 'revert': return parseRevert(args)`:

```ts
    case 'cherry-pick':
      return parseCherryPick(args)
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run src/command-parser/parseCommand.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the failing dispatch tests**

Add to `src/command-parser/executeCommand.test.ts` (find the existing `describe('revert', ...)` or equivalent dispatch-level block for `revert` and add a sibling `describe('cherry-pick', ...)` block after it, reusing whatever repo-fixture-building pattern that block already uses — read it first). Cover, at minimum:

```ts
describe('cherry-pick', () => {
  it('reports the new commit on a clean pick', () => {
    // Build a repoState with main at c2 and a divergent branch tip w1
    // carrying a distinct message, matching the fixture-building style
    // already used by the neighboring 'revert' describe block in this file.
    // Then:
    // const result = executeCommand(repoState, { type: 'cherry-pick', target: 'w1' })
    // expect(result.output[0]).toMatch(/^\[main [0-9a-f-]+\] Add brunch special$/)
  })

  it('reports a CONFLICT line and resolution guidance on a colliding pick', () => {
    // Using a conflicting-edit fixture like conflictingRepo() from Task 1's
    // engine test, assert result.output[0] matches
    // /^CONFLICT: cherry-pick of [0-9a-f-]+ conflicts with changes to a\.txt$/
    // and result.output[1] mentions git add / git commit / git merge --abort.
  })

  it('reports an error for an unresolvable target', () => {
    // expect(result.output).toEqual([`error: unknown revision 'nope'`])
  })

  it('reports an error when the target is already an ancestor of HEAD', () => {
    // expect(result.output).toEqual([`error: nothing to cherry-pick — c1 is already part of this branch`])
  })

  it('reports an error on a dirty working tree', () => {
    // expect(result.output).toEqual(['error: cannot cherry-pick — commit or restore your changes first'])
  })

  it('reports an error when a conflict is already in progress', () => {
    // expect(result.output).toEqual(['error: finish the merge first (git commit or git merge --abort)'])
  })
})
```

Read the existing `revert` block in this file first and write the actual fixture setup/assertions in the same style (don't leave the comments above as placeholders — replace them with real repoState fixtures and real `expect` calls modeled on the `revert` block's own fixtures).

- [ ] **Step 6: Run tests to verify they fail**

Run: `pnpm exec vitest run src/command-parser/executeCommand.test.ts`
Expected: FAIL — no `'cherry-pick'` case in `executeCommand`'s switch (TypeScript compile error / missing case).

- [ ] **Step 7: Implement the dispatch case**

In `src/command-parser/executeCommand.ts`:
1. Add `cherryPick` to the import from `'../git-engine'` (alphabetical, next to `checkoutSide`/`clone`/`commit` etc. — insert as `cherryPick,` in the existing import block).
2. Add a case after the `case 'revert': { ... }` block, right before the closing `}` of the switch:

```ts
    case 'cherry-pick': {
      if (repoState.mergeConflict !== undefined) {
        return {
          repoState,
          output: ['error: finish the merge first (git commit or git merge --abort)'],
        }
      }
      if (!isWorkingTreeClean(repoState)) {
        return {
          repoState,
          output: ['error: cannot cherry-pick — commit or restore your changes first'],
        }
      }
      const targetId = resolveRelativeRef(repoState, command.target)
      if (targetId === undefined) {
        return { repoState, output: [`error: unknown revision '${command.target}'`] }
      }
      const targetCommit = repoState.commits[targetId]
      if (targetCommit.parents.length > 1) {
        return { repoState, output: ['error: cherry-picking a merge commit is not supported'] }
      }
      const headId =
        repoState.head.type === 'detached'
          ? repoState.head.commitId
          : repoState.branches[repoState.head.branchName]
      if (headId !== undefined && isAncestor(repoState.commits, targetId, headId)) {
        return {
          repoState,
          output: [`error: nothing to cherry-pick — ${command.target} is already part of this branch`],
        }
      }
      const next = cherryPick(repoState, command.target)
      if (next.mergeConflict !== undefined) {
        return {
          repoState: next,
          output: [
            `CONFLICT: cherry-pick of ${shortId(targetId)} conflicts with changes to ${next.mergeConflict.conflictedPaths.join(', ')}`,
            'Fix the files, git add them, then git commit to conclude the cherry-pick (or git merge --abort).',
          ],
        }
      }
      const newTipId =
        next.head.type === 'detached' ? next.head.commitId : next.branches[next.head.branchName]
      return {
        repoState: next,
        output: [
          `[${resolveBranchLabel(next)} ${shortId(newTipId)}] ${next.commits[newTipId].message}`,
        ],
      }
    }
```

Note: `isAncestor` is already imported in this file (used by `merge`/`pull` cases). `resolveRelativeRef` and `isWorkingTreeClean` are already imported too.

- [ ] **Step 8: Run tests to verify they pass**

Run: `pnpm exec vitest run src/command-parser/executeCommand.test.ts`
Expected: PASS.

- [ ] **Step 9: Add the walkthrough-equality case**

In `src/validation/validateWalkthroughStep.ts`, add a case in `parsedCommandsEqual`'s switch, after `case 'revert': return a.target === (b as typeof a).target`:

```ts
    case 'cherry-pick':
      return a.target === (b as typeof a).target
```

No test file changes needed here — this is exercised indirectly by the lesson content-integrity test in Task 3 (same as `revert`'s case wasn't separately unit-tested in `validateWalkthroughStep.test.ts` per the existing pattern; verify this assumption by checking `src/validation/validateWalkthroughStep.test.ts` for a `revert` case first — if one exists, mirror it for `cherry-pick`).

- [ ] **Step 10: Full check**

Run: `pnpm exec vitest run src/command-parser src/validation` and `pnpm exec tsc -b`
Expected: PASS, no type errors.

- [ ] **Step 11: Commit**

```bash
git add src/command-parser/types.ts src/command-parser/parseCommand.ts src/command-parser/parseCommand.test.ts src/command-parser/executeCommand.ts src/command-parser/executeCommand.test.ts src/validation/validateWalkthroughStep.ts
git commit -m "feat: parse and dispatch git cherry-pick"
```

---

### Task 3: `gitCherryPickLesson` content + Unit 4 registration

**Files:**
- Create: `src/lesson-content/lessons/gitCherryPickLesson.ts`
- Create: `src/lesson-content/lessons/gitCherryPickLesson.test.ts`
- Modify: `src/lesson-content/units.ts`

**Interfaces:**
- Consumes: `ConceptLesson`, `WalkthroughStep`, `GoalStateChallenge`, `TargetStateDescriptor` (`src/lesson-content/types.ts`); `createEmptyRepo`, `RepoState`, `Commit` (`../../git-engine`); `parseCommand`, `executeCommand` (`../../command-parser`); `advanceWalkthrough`, `validateGoalState` (`../../validation`); `assertCommandMatchesAccepted` (`../testHelpers/assertCommandMatchesAccepted`); `cherryPick(repoState, target)` from Task 1.
- Produces: `export const gitCherryPickLesson: ConceptLesson` with `id: 'git-cherry-pick'`, `unitId: 'unit-4'`, `commandName: 'cherry-pick'`.

- [ ] **Step 1: Read the reference lesson and helper first**

Before writing, read `src/lesson-content/lessons/gitRevertLesson.ts` (already read above — reuse its exact fixture-authoring style: hand-authored commit ids like `c1`/`c2`/`c3`, `timestamp` as small integers, café filenames) and `src/lesson-content/testHelpers/assertCommandMatchesAccepted.ts` to confirm its exact signature before using it in the test file.

- [ ] **Step 2: Write the lesson content file**

Create `src/lesson-content/lessons/gitCherryPickLesson.ts`:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_BASE = 'Espresso\nFilter coffee\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'
const SPECIALS_BRUNCH = 'Weekend Brunch Special: Avocado Toast\n'
const SPECIALS_HALF_DONE = 'Weekend Brunch Special: Avocado Toast\nTBD: seasonal soup\n'

const openCafeCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_BASE },
}

const addRecipesCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU_BASE, 'recipes.txt': RECIPES_V1 },
}

const weekendBrunchCommit: Commit = {
  id: 'w1',
  parents: ['c2'],
  message: 'Add weekend brunch special',
  timestamp: 3,
  tree: { 'menu.txt': MENU_BASE, 'recipes.txt': RECIPES_V1, 'specials.txt': SPECIALS_BRUNCH },
}

const weekendUnfinishedCommit: Commit = {
  id: 'w2',
  parents: ['w1'],
  message: 'WIP: start seasonal soup special',
  timestamp: 4,
  tree: {
    'menu.txt': MENU_BASE,
    'recipes.txt': RECIPES_V1,
    'specials.txt': SPECIALS_HALF_DONE,
  },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    c1: openCafeCommit,
    c2: addRecipesCommit,
    w1: weekendBrunchCommit,
    w2: weekendUnfinishedCommit,
  },
  branches: { main: addRecipesCommit.id, 'weekend-menu': weekendUnfinishedCommit.id },
  stagingArea: { ...addRecipesCommit.tree },
  workingDirectory: { ...addRecipesCommit.tree },
}

const challengeOpenCafeCommit: Commit = {
  id: 'd1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_BASE },
}

const challengeAddRecipesCommit: Commit = {
  id: 'd2',
  parents: ['d1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU_BASE, 'recipes.txt': RECIPES_V1 },
}

const challengeHotfixCommit: Commit = {
  id: 'e1',
  parents: ['d2'],
  message: 'Fix wrong espresso price on menu',
  timestamp: 3,
  tree: {
    'menu.txt': 'Espresso ($3)\nFilter coffee\n',
    'recipes.txt': RECIPES_V1,
  },
}

const challengeUnfinishedCommit: Commit = {
  id: 'e2',
  parents: ['e1'],
  message: 'WIP: draft new seasonal menu',
  timestamp: 4,
  tree: {
    'menu.txt': 'Espresso ($3)\nFilter coffee\nDraft: ???\n',
    'recipes.txt': RECIPES_V1,
  },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    d1: challengeOpenCafeCommit,
    d2: challengeAddRecipesCommit,
    e1: challengeHotfixCommit,
    e2: challengeUnfinishedCommit,
  },
  branches: { main: challengeAddRecipesCommit.id, experiment: challengeUnfinishedCommit.id },
  stagingArea: { ...challengeAddRecipesCommit.tree },
  workingDirectory: { ...challengeAddRecipesCommit.tree },
}

export const gitCherryPickLesson: ConceptLesson = {
  id: 'git-cherry-pick',
  unitId: 'unit-4',
  title: 'git cherry-pick',
  commandName: 'cherry-pick',
  explainer: {
    explainerText:
      "Sometimes you want just *one* commit from another branch — not everything else that's happened there. `git cherry-pick` copies a single commit's change onto your current branch as a brand-new commit, leaving the original branch and everything else on it untouched.",
    metaphorText:
      "Copying one page out of someone else's notebook into yours, in your own handwriting. You take just that one entry's content, not their whole notebook — it becomes a new entry of your own with a new date. The original page in their notebook is untouched.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        "The weekend-menu branch has two commits main doesn't: a finished brunch special, and an unfinished WIP soup idea. See weekend-menu's history first.",
      command: 'git checkout weekend-menu',
      accepted: [{ type: 'checkout', target: 'weekend-menu', createBranch: false }],
    },
    {
      narration:
        "That's the brunch special commit, and the unfinished one after it. Only the brunch special is ready. Switch back to main — you'll bring over just that one.",
      command: 'git checkout main',
      accepted: [{ type: 'checkout', target: 'main', createBranch: false }],
    },
    {
      narration:
        'Copy just the brunch special commit onto main, leaving the unfinished soup work behind on weekend-menu.',
      command: 'git cherry-pick w1',
      accepted: [{ type: 'cherry-pick', target: 'w1' }],
    },
    {
      narration:
        "A new commit appeared on main with the same message and change, but a new id and a new parent — main's own history, not weekend-menu's. Confirm the soup WIP never came along.",
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You just copied one finished commit from another branch onto main, leaving that branch's unfinished work behind. Now do the same thing again, from scratch.",
    promptText:
      "A hotfix commit landed on the experiment branch by mistake — it should also be on main right now, without pulling in experiment's other, unfinished commit.",
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: { 'menu.txt': 'Espresso ($3)\nFilter coffee\n', 'recipes.txt': RECIPES_V1 },
        },
        experiment: {
          tree: challengeUnfinishedCommit.tree,
        },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 3: Write the content-integrity test**

Create `src/lesson-content/lessons/gitCherryPickLesson.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitCherryPickLesson } from './gitCherryPickLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git checkout weekend-menu',
  'git checkout main',
  'git cherry-pick w1',
  'git log',
]

describe('gitCherryPickLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitCherryPickLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitCherryPickLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitCherryPickLesson.walkthrough,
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

  it('ends with the brunch special on main but the unfinished soup WIP left on weekend-menu', () => {
    let state = gitCherryPickLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.head).toEqual({ type: 'branch', branchName: 'main' })
    const mainTip = state.commits[state.branches['main']]
    expect(mainTip.message).toBe('Add weekend brunch special')
    expect(mainTip.tree['specials.txt']).toBe('Weekend Brunch Special: Avocado Toast\n')
    // weekend-menu's own tip is untouched.
    expect(state.branches['weekend-menu']).toBe('w2')
    expect(state.commits['w2'].tree['specials.txt']).toBe(
      'Weekend Brunch Special: Avocado Toast\nTBD: seasonal soup\n',
    )
  })

  it('does not require file editing', () => {
    expect(gitCherryPickLesson.allowsFileEditing).toBeUndefined()
  })
})

describe('gitCherryPickLesson challenge', () => {
  const challenge = gitCherryPickLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitCherryPickLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by checking out main and cherry-picking the hotfix', () => {
    let state = run(challenge.startingState, 'git checkout main')
    state = run(state, 'git cherry-pick e1')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is solved by cherry-picking directly from main without an explicit checkout', () => {
    // startingState's HEAD is already on main per its own repoState.
    const state = run(challenge.startingState, 'git cherry-pick e1')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
```

- [ ] **Step 4: Register the lesson in Unit 4**

Modify `src/lesson-content/units.ts`:
1. Add `import { gitCherryPickLesson } from './lessons/gitCherryPickLesson'` after the `gitRevertLesson` import.
2. In the `unit-4` entry's `lessons` array, change `[gitResetLesson, gitRevertLesson]` to `[gitResetLesson, gitRevertLesson, gitCherryPickLesson]`.

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitCherryPickLesson.test.ts src/lesson-content`
Expected: PASS. If the "ends with..." or challenge tests fail because `challenge.startingState`'s HEAD isn't already on `main` as assumed (double-check `createEmptyRepo()`'s default HEAD, and that `branches: { main: ..., experiment: ... }` alone doesn't guarantee HEAD points at `main` — it should, per `createEmptyRepo`'s convention of defaulting HEAD to `{ type: 'branch', branchName: 'main' }`, but verify by reading `src/git-engine/createEmptyRepo.ts` if this test fails), fix the fixture or the test expectation accordingly rather than special-casing the lesson.

- [ ] **Step 6: Full verification sweep**

Run in order:
1. `pnpm exec vitest run`
2. `pnpm exec tsc -b`
3. `pnpm lint`

Expected: all tests pass; no new type errors; no new lint errors (the two pre-existing failures in `src/hooks/useIsMobile.ts` and `src/routes/RootLayout.tsx` are known and out of scope — confirm the failure count/files match exactly those two, nothing more).

- [ ] **Step 7: Commit**

```bash
git add src/lesson-content/lessons/gitCherryPickLesson.ts src/lesson-content/lessons/gitCherryPickLesson.test.ts src/lesson-content/units.ts
git commit -m "feat: add the git cherry-pick Concept Lesson (Unit 4, lesson 3)"
```

---

## Post-implementation

After Task 3 lands, use `superpowers:finishing-a-development-branch` to reach a clean, fully-committed final state on this feature branch — do not merge into `main` or push to any remote; a human integrates this branch later. Update `CLAUDE.md`'s Unit 4 paragraph to mention `git-cherry-pick` alongside `git-reset`/`git-revert`, following the existing style of that paragraph (only if the finishing workflow calls for a docs update — check its own steps first).
