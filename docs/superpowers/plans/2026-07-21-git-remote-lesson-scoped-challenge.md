# Scope the git-remote Lesson Challenge to Taught Commands (Issue #36) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the `git-remote` lesson's challenge solvable using only commands the player has actually been taught by that point in the curriculum (World 1, World 2, and this lesson's own walkthrough), instead of requiring `clone`/`fetch`/`pull` from later lessons.

**Architecture:** Add a small existence-only check to the goal-state validator — `TargetStateDescriptor.remotes?: string[]` asserts that each named remote exists in `repoState.remotes`, ignoring its contents. Rewrite `gitRemoteLesson.ts`'s challenge to start from a repo with no remotes registered and require only `git remote add origin <url>` (which the walkthrough already teaches), dropping the fetch/clone requirement. This also resolves the secondary inconsistency flagged in #36: the starting state no longer pre-populates `origin`, so the prompt ("register it as origin") matches reality.

**Tech Stack:** TypeScript, Vitest.

## Global Constraints

- Follow the existing convention in `src/lesson-content/types.ts`: new `TargetStateDescriptor` fields are optional and documented with a one-line comment, matching `stagingArea`/`remoteBranches`.
- `validateGoalState` checks remain structural and order-independent; the new `remotes` check must ignore remote *content* entirely (existence only), per the issue.
- No command-gating is introduced anywhere — `Terminal` continues to expose every command regardless of lesson. The fix is scoping the *target*, not blocking commands.
- Test files follow the existing patterns in `validateGoalState.test.ts` (grouped `describe` blocks per field) and `gitRemoteLesson.test.ts` (walkthrough + challenge describe blocks).

---

### Task 1: Extend `TargetStateDescriptor` with a `remotes` existence check

**Files:**
- Modify: `src/lesson-content/types.ts:41-47` (`TargetStateDescriptor` interface)
- Modify: `src/validation/validateGoalState.ts`
- Test: `src/validation/validateGoalState.test.ts`

**Interfaces:**
- Consumes: nothing new — `RepoState.remotes: Record<string, Remote>` already exists (`src/git-engine/types.ts:54`).
- Produces: `TargetStateDescriptor.remotes?: string[]`, checked by `validateGoalState`. Later tasks (Task 2) consume this by setting it on `gitRemoteLesson`'s challenge target.

- [ ] **Step 1: Write the failing tests for the new field**

Add a new `describe` block at the end of `src/validation/validateGoalState.test.ts` (after the existing `describe('validateGoalState: remoteBranches', ...)` block):

```typescript
describe('validateGoalState: remotes', () => {
  const target: TargetStateDescriptor = {
    branches: {},
    head: { type: 'branch', branchName: 'main' },
    remotes: ['origin'],
  }

  it('passes when the named remote exists, regardless of its contents', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      remotes: { origin: { commits: {}, branches: {} } },
    }
    expect(validateGoalState(repo, target)).toBe(true)
  })

  it('fails when the named remote does not exist', () => {
    expect(validateGoalState(createEmptyRepo(), target)).toBe(false)
  })

  it('ignores remotes when the target omits the field', () => {
    expect(
      validateGoalState(createEmptyRepo(), {
        branches: {},
        head: { type: 'branch', branchName: 'main' },
      }),
    ).toBe(true)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/validation/validateGoalState.test.ts`
Expected: FAIL — `Property 'remotes' does not exist on type 'TargetStateDescriptor'` (TypeScript error) or, once you temporarily silence that, the "fails when the named remote does not exist" case will actually pass by accident (both sides have no `origin`) but "passes when the named remote exists" will pass too since there's no check yet — the real signal here is the **type error**, so don't skip straight to loosening types. Confirm the build fails on the type mismatch first.

- [ ] **Step 3: Add the `remotes` field to `TargetStateDescriptor`**

In `src/lesson-content/types.ts`, update the interface:

```typescript
export interface TargetStateDescriptor {
  branches: Record<string, TargetBranchDescriptor>
  head: TargetHeadDescriptor
  stagingArea?: Record<string, string>
  /** Keyed "origin/<branch>": asserts the remote's own branch tip tree. */
  remoteBranches?: Record<string, TargetBranchDescriptor>
  /** Names that must exist in repoState.remotes; existence only, contents are not checked. */
  remotes?: string[]
}
```

- [ ] **Step 4: Implement the check in `validateGoalState`**

In `src/validation/validateGoalState.ts`, add the check after the existing `remoteBranches` block (before the final `return true`):

```typescript
  if (target.remotes !== undefined) {
    for (const name of target.remotes) {
      if (repoState.remotes[name] === undefined) return false
    }
  }

  return true
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm vitest run src/validation/validateGoalState.test.ts`
Expected: PASS — all tests including the three new ones in `validateGoalState: remotes`.

- [ ] **Step 6: Commit**

```bash
git add src/lesson-content/types.ts src/validation/validateGoalState.ts src/validation/validateGoalState.test.ts
git commit -m "feat: add remotes existence check to goal-state validation"
```

---

### Task 2: Rewrite the git-remote lesson's challenge to match what's taught

**Files:**
- Modify: `src/lesson-content/lessons/gitRemoteLesson.ts`
- Modify: `src/lesson-content/lessons/gitRemoteLesson.test.ts`

**Interfaces:**
- Consumes: `TargetStateDescriptor.remotes?: string[]` from Task 1.
- Produces: nothing consumed elsewhere — this is a leaf content file.

- [ ] **Step 1: Update the failing/changed tests first**

In `src/lesson-content/lessons/gitRemoteLesson.test.ts`, replace the `gitRemoteLesson challenge` describe block:

```typescript
describe('gitRemoteLesson challenge', () => {
  const challenge = gitRemoteLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitRemoteLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('has no remotes registered in its starting state', () => {
    expect(challenge.startingState.remotes).toEqual({})
  })

  it('is solved by registering origin, using only a taught command', () => {
    const state = run(
      challenge.startingState,
      'git remote add origin https://cafe.example/menu.git',
    )
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/lesson-content/lessons/gitRemoteLesson.test.ts`
Expected: FAIL on `is not already satisfied by the starting state` and `is solved by registering origin` — the current `challengeStartingState` still pre-populates `origin` with content, and the current `target` still requires `main`'s tree to match the remote's, which a bare `remote add` doesn't produce.

- [ ] **Step 3: Rewrite the lesson's challenge**

In `src/lesson-content/lessons/gitRemoteLesson.ts`, replace the `originCommit`/`challengeStartingState` setup and the `challenge` block. The full new file:

```typescript
import { createEmptyRepo } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'

const walkthroughStartingState: RepoState = createEmptyRepo()

const challengeStartingState: RepoState = createEmptyRepo()

export const gitRemoteLesson: ConceptLesson = {
  id: 'git-remote',
  worldId: 'world-3',
  title: 'git remote',
  commandName: 'remote',
  explainer: {
    explainerText:
      "A remote is just a name for another copy of the repository living somewhere else. This game simulates one called origin. git remote lists the remotes you know about; git remote add introduces a new one. Nothing is copied yet — that's a job for clone or fetch.",
    metaphorText:
      "Think of origin as a shared mailbox: a drop point every location's laptop can read from and write to, separate from what's sitting on any one desk.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'A fresh repository knows about no remotes. Check — git remote.',
      accepted: [{ type: 'remote' }],
    },
    {
      narration:
        "Register head office's mailbox — git remote add origin https://cafe.example/menu.git.",
      accepted: [{ type: 'remote', addName: 'origin' }],
    },
    {
      narration: 'List again — git remote. origin is there, ready to sync with.',
      accepted: [{ type: 'remote' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've listed remotes with git remote and registered one with git remote add. Now do the same for a real mailbox address.",
    promptText:
      "Head office's mailbox is reachable at https://cafe.example/menu.git. Register it as origin.",
    startingState: challengeStartingState,
    target: {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
      remotes: ['origin'],
    },
  },
}
```

Note: `MENU` is now unused by the challenge but keep it — it's still referenced nowhere else in this file after the rewrite, so remove it too if the linter flags it as unused. Check with the build step next.

- [ ] **Step 4: Remove the now-unused `MENU` constant if flagged**

Run: `pnpm exec tsc --noEmit` and `pnpm lint` (or your project's equivalent — check `package.json` scripts) to confirm nothing references `MENU` anymore. If it's unused, delete the `const MENU = ...` line from the file.

- [ ] **Step 5: Run the lesson tests to verify they pass**

Run: `pnpm vitest run src/lesson-content/lessons/gitRemoteLesson.test.ts`
Expected: PASS — all tests, including the three in the rewritten `gitRemoteLesson challenge` block and the unchanged `gitRemoteLesson walkthrough` block.

- [ ] **Step 6: Run the full test suite to check for regressions**

Run: `pnpm vitest run`
Expected: PASS — no other file references `gitRemoteLesson`'s old `challengeStartingState` shape or `originCommit`.

- [ ] **Step 7: Commit**

```bash
git add src/lesson-content/lessons/gitRemoteLesson.ts src/lesson-content/lessons/gitRemoteLesson.test.ts
git commit -m "fix: scope git-remote lesson challenge to only require remote add"
```

---

### Task 3: Close out issue #36

**Files:** none (bookkeeping only)

- [ ] **Step 1: Verify acceptance criteria**

Confirm each criterion from the issue:
- The challenge is solvable using only `git remote add` (taught by this lesson's own walkthrough) — verified by Task 2's test.
- `gitRemoteLesson.test.ts` covers the scoped-down challenge's solvability — done in Task 2.
- `validateGoalState.test.ts` covers the new `remotes` field the same way `stagingArea`/`remoteBranches` were covered — done in Task 1.

- [ ] **Step 2: Close the issue**

Run: `gh issue close 36 --comment "Landed the scoped-down challenge direction: TargetStateDescriptor gained a remotes existence check, and gitRemoteLesson's challenge now only requires git remote add origin <url> (no forward reference to clone/fetch/pull)."`
