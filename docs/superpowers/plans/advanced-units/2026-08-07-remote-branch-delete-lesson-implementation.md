# Remote Branch Delete Lesson Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `git push origin --delete <branch>` Concept Lesson (GitHub issue #57) to Unit 3 ("Working With Others"), slotted after `gitPushLesson`, teaching that deleting a branch's remote-tracked copy leaves local branches and history untouched.

**Architecture:** Content-only for the lesson itself (a new `ConceptLesson` object plus its content-integrity test, registered in `units.ts`/the barrel), following the exact shape and authoring conventions of `gitPushLesson.ts`. One small, self-contained validation-layer addition is required first: `validateGoalState`'s existing fields can only assert that named things *exist* (`remoteBranches`, `remotes`, `tags`) — none can assert that something was *deleted*, which is the entire point of this lesson's challenge. A new `TargetStateDescriptor.deletedRemoteBranches?: string[]` field (keyed `"origin/<branch>"`, same convention as `remoteBranches`) closes that gap, checked as "must NOT exist in `repoState.remotes`."

**Tech Stack:** TypeScript, Vitest. No new dependencies.

## Global Constraints

- Content-only for the lesson itself: no `git-engine` or `command-parser` changes — `deleteRemoteBranch` and `git push origin --delete <branch>` parsing/dispatch are already fully implemented and tested (confirmed by reading `src/git-engine/operations/deleteRemoteBranch.ts` and `src/command-parser/executeCommand.ts`'s `push-delete` case).
- One narrow, justified validation-layer addition is in scope (see Task 1) — everything else in `src/validation/` is untouched.
- Café-themed fixture universe, hand-authored commit ids/timestamps (`c1`, `c2`, ... ; small integer timestamps) — never `crypto.randomUUID()` / `Date.now()`.
- Lesson id: `git-push-delete`. `unitId: 'unit-3'`. `commandName: 'push'` (reusing the base command, same convention as `git-detached-head` reusing `checkout` and `gitignore` reusing `add` — `'push-delete'` is not itself a member of `SupportedCommandName`).
- Slot the lesson into `UNITS[2].lessons` (`unit-3`) immediately after `gitPushLesson`, i.e. between `gitPushLesson` and `gitPullLesson`.
- Match `gitPushLesson.ts`'s exact `ConceptLesson` shape: `explainer.explainerText`/`metaphorText`, `walkthroughStartingState`, `walkthrough: WalkthroughStep[]` (each with `narration`, `command`, `accepted`, optional `allowNoOp`), and (since this is a mutating command, not a read-only one like `log`/`diff`) a `challenge: GoalStateChallenge` with `walkthroughCompleteText`, `promptText`, `startingState`, `target`.

---

### Task 1: Add `deletedRemoteBranches` to the goal-state validator

**Files:**
- Modify: `src/lesson-content/types.ts` (`TargetStateDescriptor` interface, around line 51-61)
- Modify: `src/validation/validateGoalState.ts`
- Test: `src/validation/validateGoalState.test.ts`

**Interfaces:**
- Consumes: existing `TargetStateDescriptor`, `ValidateGoalState`, `RepoState.remotes` (`Record<string, Remote>`), `Remote.branches` (`Record<string, string>`).
- Produces: `TargetStateDescriptor.deletedRemoteBranches?: string[]`, entries formatted `"<remoteName>/<branchName>"` (e.g. `"origin/experiment"`) — same key format as the existing `remoteBranches` field. Consumed by Task 3's lesson content.

- [ ] **Step 1: Write the failing tests**

Add this `describe` block to the end of `src/validation/validateGoalState.test.ts` (after the existing `describe('validateGoalState: remotes', ...)` block — check the file's current ending first with Read, then append):

```ts
describe('validateGoalState: deletedRemoteBranches', () => {
  function repoWithOrigin(branches: Record<string, string>): RepoState {
    return {
      ...createEmptyRepo(),
      remotes: {
        origin: {
          commits: {},
          branches,
        },
      },
    }
  }

  it('passes when the named remote branch is absent', () => {
    const repo = repoWithOrigin({ main: 'c1' })
    const target: TargetStateDescriptor = {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
      deletedRemoteBranches: ['origin/experiment'],
    }
    expect(validateGoalState(repo, target)).toBe(true)
  })

  it('fails when the named remote branch still exists', () => {
    const repo = repoWithOrigin({ main: 'c1', experiment: 'c1' })
    const target: TargetStateDescriptor = {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
      deletedRemoteBranches: ['origin/experiment'],
    }
    expect(validateGoalState(repo, target)).toBe(false)
  })

  it('passes when the named remote does not exist at all', () => {
    const repo: RepoState = { ...createEmptyRepo() }
    const target: TargetStateDescriptor = {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
      deletedRemoteBranches: ['origin/experiment'],
    }
    expect(validateGoalState(repo, target)).toBe(true)
  })

  it('ignores deletedRemoteBranches when the target omits the field', () => {
    const repo = repoWithOrigin({ main: 'c1', experiment: 'c1' })
    const target: TargetStateDescriptor = {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
    }
    expect(validateGoalState(repo, target)).toBe(true)
  })
})
```

Note: `head: { type: 'branch', branchName: 'main' }` is included in every target here only because `TargetStateDescriptor.head` is required — these tests don't exercise HEAD matching, but `validateGoalState` checks it unconditionally, and `createEmptyRepo()`'s default HEAD is `{ type: 'branch', branchName: 'main' }` (confirm this default by reading `src/git-engine/types.ts`'s `createEmptyRepo` before writing the test; adjust the branch name literal here if the default differs).

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run src/validation/validateGoalState.test.ts`
Expected: FAIL — `deletedRemoteBranches` does not exist on type `TargetStateDescriptor` (a TypeScript error surfaced through Vitest), or a runtime assertion failure once that's stubbed. Either way, red before the implementation.

- [ ] **Step 3: Add the field to `TargetStateDescriptor`**

In `src/lesson-content/types.ts`, add a new optional field to `TargetStateDescriptor`, next to `remoteBranches`:

```ts
export interface TargetStateDescriptor {
  branches: Record<string, TargetBranchDescriptor>
  head: TargetHeadDescriptor
  stagingArea?: Record<string, string>
  /** Keyed "origin/<branch>": asserts the remote's own branch tip tree. */
  remoteBranches?: Record<string, TargetBranchDescriptor>
  /**
   * Keyed "origin/<branch>": asserts the named branch does NOT exist on that
   * remote. A remote that doesn't exist at all also satisfies this (nothing
   * to delete counts as already deleted).
   */
  deletedRemoteBranches?: string[]
  /** Names that must exist in repoState.remotes; existence only, contents are not checked. */
  remotes?: string[]
  /** Names that must exist in repoState.tags; existence only — which commit it points at is not checked. */
  tags?: string[]
}
```

- [ ] **Step 4: Implement the check in `validateGoalState`**

In `src/validation/validateGoalState.ts`, add a new block after the existing `remoteBranches` block (after its closing `}` around line 46), before the `target.remotes` block:

```ts
  if (target.deletedRemoteBranches !== undefined) {
    for (const key of target.deletedRemoteBranches) {
      const slashIndex = key.indexOf('/')
      if (slashIndex === -1) return false
      const remote = repoState.remotes[key.slice(0, slashIndex)]
      if (remote === undefined) continue
      if (key.slice(slashIndex + 1) in remote.branches) return false
    }
  }
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm exec vitest run src/validation/validateGoalState.test.ts`
Expected: PASS, all tests including the 4 new ones.

- [ ] **Step 6: Commit**

```bash
git add src/lesson-content/types.ts src/validation/validateGoalState.ts src/validation/validateGoalState.test.ts
git commit -m "feat: add deletedRemoteBranches goal-state check for remote branch deletion challenges"
```

---

### Task 2: Author the `git-push-delete` lesson content

**Files:**
- Create: `src/lesson-content/lessons/gitPushDeleteLesson.ts`

**Interfaces:**
- Consumes: `ConceptLesson`, `TargetStateDescriptor` (with `deletedRemoteBranches` from Task 1) from `../types`; `createEmptyRepo`, `Commit`, `RepoState` from `../../git-engine`.
- Produces: `export const gitPushDeleteLesson: ConceptLesson` with `id: 'git-push-delete'`, consumed by Task 3.

- [ ] **Step 1: Write the lesson file**

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const flatWhiteCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: flatWhiteCommit },
  branches: { main: flatWhiteCommit.id, feature: flatWhiteCommit.id },
  stagingArea: { ...flatWhiteCommit.tree },
  workingDirectory: { ...flatWhiteCommit.tree },
  remoteTrackingBranches: {
    'origin/main': flatWhiteCommit.id,
    'origin/feature': flatWhiteCommit.id,
  },
  remotes: {
    origin: {
      commits: { c1: baseCommit, c2: flatWhiteCommit },
      branches: { main: flatWhiteCommit.id, feature: flatWhiteCommit.id },
    },
  },
}

const challengeBaseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const oatMilkCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add oat milk latte',
  timestamp: 2,
  tree: { 'menu.txt': 'Espresso\nFilter coffee\nOat milk latte\n' },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: challengeBaseCommit, c2: oatMilkCommit },
  branches: { main: oatMilkCommit.id, experiment: oatMilkCommit.id },
  stagingArea: { ...oatMilkCommit.tree },
  workingDirectory: { ...oatMilkCommit.tree },
  remoteTrackingBranches: {
    'origin/main': oatMilkCommit.id,
    'origin/experiment': oatMilkCommit.id,
  },
  remotes: {
    origin: {
      commits: { c1: challengeBaseCommit, c2: oatMilkCommit },
      branches: { main: oatMilkCommit.id, experiment: oatMilkCommit.id },
    },
  },
}

export const gitPushDeleteLesson: ConceptLesson = {
  id: 'git-push-delete',
  unitId: 'unit-3',
  title: 'Deleting a remote branch',
  commandName: 'push',
  explainer: {
    explainerText:
      "`git push origin --delete <branch>` tells the remote to stop keeping its copy of a branch name. It only reaches into the shared mailbox: your own local branch, if you still have one, is untouched, and every commit stays reachable through whatever history already includes it.",
    metaphorText:
      "It's telling head office to take a finished project's label off their filing cabinet — the pages inside (the commits) stay wherever they already got filed, only the label at the front is gone.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        "The flat white work on `feature` is already merged into `main`, and both branches are pushed to origin. See what's still hanging around.",
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
    {
      narration: "feature's job is done. Tell origin to drop its copy.",
      command: 'git push origin --delete feature',
      accepted: [{ type: 'push-delete', branchName: 'feature' }],
    },
    {
      narration: 'Clean up your own local copy too, now that both sides agree the branch is gone.',
      command: 'git branch -d feature',
      accepted: [{ type: 'branch-delete', branchName: 'feature' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You deleted origin's copy of `feature` with `git push origin --delete`, then cleaned up your own local copy with `git branch -d`. Now do the same for a different finished branch.",
    promptText:
      "The `experiment` branch's work has landed on `main` and it's pushed to origin. Remove it from the shared remote now that it's done.",
    startingState: challengeStartingState,
    target: {
      branches: { main: { tree: oatMilkCommit.tree } },
      head: { type: 'branch', branchName: 'main' },
      remoteBranches: { 'origin/main': { tree: oatMilkCommit.tree } },
      deletedRemoteBranches: ['origin/experiment'],
    },
  },
}
```

- [ ] **Step 2: Sanity-check with a scratch run (no test file yet)**

Run: `pnpm exec tsc -b --noEmit`
Expected: no new errors from this file (it isn't imported anywhere yet, so this mainly checks the file's own internal types compile).

- [ ] **Step 3: Commit**

```bash
git add src/lesson-content/lessons/gitPushDeleteLesson.ts
git commit -m "feat: author the git-push-delete lesson content"
```

---

### Task 3: Register the lesson in `units.ts` and the barrel

**Files:**
- Modify: `src/lesson-content/units.ts`
- Modify: `src/lesson-content/index.ts`

**Interfaces:**
- Consumes: `gitPushDeleteLesson` from `./lessons/gitPushDeleteLesson` (Task 2).
- Produces: `gitPushDeleteLesson` reachable through `UNITS`/`LESSONS['git-push-delete']` and the `src/lesson-content` barrel, for `LessonPage`/`UnitListPage`/Task 4's test.

- [ ] **Step 1: Add the import and slot it into `unit-3`**

In `src/lesson-content/units.ts`, add the import alongside the other Unit 3 lesson imports (after the `gitPushLesson` import):

```ts
import { gitPushLesson } from './lessons/gitPushLesson'
import { gitPushDeleteLesson } from './lessons/gitPushDeleteLesson'
import { gitPullLesson } from './lessons/gitPullLesson'
```

And update the `unit-3` `lessons` array so `gitPushDeleteLesson` sits between `gitPushLesson` and `gitPullLesson`:

```ts
    lessons: [
      gitRemoteLesson,
      gitCloneLesson,
      gitPushLesson,
      gitPushDeleteLesson,
      gitPullLesson,
      gitFetchLesson,
    ],
```

- [ ] **Step 2: Re-export from the barrel**

In `src/lesson-content/index.ts`, add an export line next to `gitPushLesson`'s:

```ts
export { gitPushLesson } from './lessons/gitPushLesson'
export { gitPushDeleteLesson } from './lessons/gitPushDeleteLesson'
export { gitPullLesson } from './lessons/gitPullLesson'
```

- [ ] **Step 3: Run the full test suite to catch registration errors early**

Run: `pnpm exec vitest run`
Expected: no failures related to duplicate lesson ids or misfiled `unitId` (would throw at module load from `deriveLessons` if wrong) — Task 4 adds the lesson's own dedicated tests next, but this step catches wiring mistakes immediately.

- [ ] **Step 4: Commit**

```bash
git add src/lesson-content/units.ts src/lesson-content/index.ts
git commit -m "feat: register the git-push-delete lesson in unit-3"
```

---

### Task 4: Content-integrity test for the new lesson

**Files:**
- Create: `src/lesson-content/lessons/gitPushDeleteLesson.test.ts`

**Interfaces:**
- Consumes: `gitPushDeleteLesson` (Task 2/3), `parseCommand`/`executeCommand` from `../../command-parser`, `advanceWalkthrough`/`validateGoalState` from `../../validation`, `assertCommandMatchesAccepted` from `../testHelpers/assertCommandMatchesAccepted`. Mirrors `gitPushLesson.test.ts`'s structure exactly.

- [ ] **Step 1: Write the test file**

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitPushDeleteLesson } from './gitPushDeleteLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git branch',
  'git push origin --delete feature',
  'git branch -d feature',
]

describe('gitPushDeleteLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitPushDeleteLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitPushDeleteLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitPushDeleteLesson.walkthrough,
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

  it('ends with feature gone from both origin and the local branches', () => {
    let state = gitPushDeleteLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.remotes['origin'].branches['feature']).toBeUndefined()
    expect(state.branches['feature']).toBeUndefined()
    expect(state.remoteTrackingBranches['origin/feature']).toBeUndefined()
    // main is untouched throughout
    expect(state.branches['main']).toBe(gitPushDeleteLesson.walkthroughStartingState.branches['main'])
  })
})

describe('gitPushDeleteLesson challenge', () => {
  const challenge = gitPushDeleteLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitPushDeleteLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by deleting the remote branch', () => {
    const state = run(challenge.startingState, 'git push origin --delete experiment')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is NOT solved by leaving the remote branch in place', () => {
    // Sanity check that deletedRemoteBranches is actually load-bearing here:
    // doing nothing must not satisfy the challenge.
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })
})
```

- [ ] **Step 2: Run the test file to verify it passes**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitPushDeleteLesson.test.ts`
Expected: PASS, all tests.

If `is not already satisfied by the starting state` fails (i.e. it's unexpectedly already `true`), it means the challenge's `target` is too weak to be a real goal — re-check that `deletedRemoteBranches: ['origin/experiment']` is genuinely unmet by `challengeStartingState` (it should be, since that starting state has `experiment` present in `remotes.origin.branches`).

- [ ] **Step 3: Run the full suite and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, no failures anywhere (existing lessons/tests untouched).

Run: `pnpm exec tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 4: Commit**

```bash
git add src/lesson-content/lessons/gitPushDeleteLesson.test.ts
git commit -m "test: cover the git-push-delete lesson's walkthrough and challenge"
```

---

### Task 5: Final verification pass

**Files:** none (verification only)

- [ ] **Step 1: Full test suite**

Run: `pnpm exec vitest run`
Expected: all green.

- [ ] **Step 2: Typecheck**

Run: `pnpm exec tsc -b --noEmit`
Expected: no errors.

- [ ] **Step 3: Lint**

Run: `pnpm run lint`
Expected: clean, or only the known pre-existing `.claude/worktrees/*` tsconfig-detection issue (not caused by this work) — do not treat that as a blocker; do treat any new lint error in `src/lesson-content/**` or `src/validation/**` as a blocker to fix.

- [ ] **Step 4: Self-review against CLAUDE.md conventions**

Confirm: hand-authored commit ids/timestamps (no `crypto.randomUUID()`/`Date.now()`); café-themed fixture; lesson slotted correctly in `unit-3` after `gitPushLesson`; `commandName` reuses an existing `SupportedCommandName` (`'push'`); challenge target is genuinely unsatisfied by its own starting state; walkthrough's `command` field on each step is itself accepted (checked mechanically by `assertCommandMatchesAccepted` in Task 4).
