# `git tag` Lesson Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the `git tag` Concept Lesson (issue #52) as content-only work: a new `ConceptLesson` object, its content-integrity test, and registration into `unit-1b` right after `git-commit-amend`.

**Architecture:** Follow the exact shape of `src/lesson-content/lessons/gitCommitAmendLesson.ts` and its sibling test. No `git-engine` or `command-parser` changes — `tag`/`listTags` operations, the `{ type: 'tag'; tagName?: string }` parsed command, and `TargetStateDescriptor.tags?: string[]` all already exist and are already tested at the engine/parser layer. This lesson only needs: hand-authored `Commit`/`RepoState` fixtures, a walkthrough that creates a tag and shows it doesn't move when `main` advances, and an existence-only challenge target (`tags: ['v1.0']`), matching the `remotes` pattern.

**Tech Stack:** TypeScript, Vitest, existing `src/lesson-content` and `src/validation` modules — no new dependencies.

## Global Constraints

- Content-only: do not modify `src/git-engine/`, `src/command-parser/`, or `src/validation/`.
- Only touch files under `src/lesson-content/` (plus this plan file under `docs/superpowers/plans/`).
- Café-themed fixture universe, hand-authored commit ids/timestamps — never `crypto.randomUUID()`/`Date.now()`.
- Lesson id: `git-tag`, `unitId: 'unit-1b'`, `commandName: 'tag'` (already a valid `SupportedCommandName`, verified in `src/command-parser/types.ts:23,49`).
- Walkthrough steps require a `command` field verified via `assertCommandMatchesAccepted` (issue #58 convention).
- Challenge target uses `tags: ['v1.0']` — existence-only, per `TargetStateDescriptor.tags` (`src/lesson-content/types.ts`) and the design sketch's own recommendation. No new descriptor field needed.
- Register the lesson in `src/lesson-content/units.ts` (`unit-1b` lessons array, after `gitCommitAmendLesson`) and export it from `src/lesson-content/index.ts`, matching every existing lesson's two-registration-point convention.
- Metaphor: labeled bookmark on a specific save point, explicitly contrasted with `branch` (already taught) — a branch moves forward as you commit, a tag never moves once placed.

---

### Task 1: Author the `gitTagLesson` content

**Files:**
- Create: `src/lesson-content/lessons/gitTagLesson.ts`
- Test: `src/lesson-content/lessons/gitTagLesson.test.ts`

**Interfaces:**
- Consumes: `ConceptLesson`, `WalkthroughStep`, `GoalStateChallenge`, `TargetStateDescriptor` from `../types`; `createEmptyRepo`, `Commit`, `RepoState` from `../../git-engine`; `parseCommand`/`executeCommand` from `../../command-parser`; `advanceWalkthrough`/`validateGoalState` from `../../validation`; `assertCommandMatchesAccepted` from `../testHelpers/assertCommandMatchesAccepted`.
- Produces: `export const gitTagLesson: ConceptLesson` with `id: 'git-tag'`, consumed by Task 2 (`units.ts`) and Task 3 (`index.ts`).

Fixture plan (café theme, mirrors `gitCommitAmendLesson`'s two-independent-states shape):

Walkthrough starting state — 3 commits already on `main` (per the design sketch), tip is a "ready to ship" state:

```typescript
const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const MENU_V3 = 'Espresso\nFilter coffee\nFlat white\nOat milt latte\n'
```

Wait — no typos needed here (this lesson isn't about fixing mistakes); use clean, deliberate copy. Use these three commits:

```typescript
const openCommit: Commit = {
  id: 'open-commit',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const recipesCommit: Commit = {
  id: 'recipes-commit',
  parents: ['open-commit'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES },
}

const launchCommit: Commit = {
  id: 'launch-commit',
  parents: ['recipes-commit'],
  message: 'Finalize weekend menu for launch',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    [openCommit.id]: openCommit,
    [recipesCommit.id]: recipesCommit,
    [launchCommit.id]: launchCommit,
  },
  branches: { main: launchCommit.id },
  stagingArea: { ...launchCommit.tree },
  workingDirectory: { ...launchCommit.tree },
}
```

Walkthrough steps (4, per design sketch's recommended 3-4 step length):

1. `git log` — orient on three commits, tip (`launch-commit`) is the one worth marking. `accepted: [{ type: 'log' }]`.
2. `git tag v1.0` — narration: a fixed label on the current commit, distinct from `main`, which will keep moving. `accepted: [{ type: 'tag', tagName: 'v1.0' }]`.
3. One more commit moving `main` forward — stage and commit a small change (add oat milk latte to the menu) — narration explicitly calls out that `v1.0` did not move. Use `git add menu.txt` then... but that's two commands for one step; `WalkthroughStep` is one command per step, so split into two steps: `git add menu.txt` (`accepted: [{ type: 'add', filePaths: ['menu.txt'] }]`), then `git commit -m "Add oat milk latte"` (`accepted: [{ type: 'commit', message: 'Add oat milk latte' }]`). This makes 5 steps total, not 4 — acceptable, still within the "single-concept lesson" length precedent (`git-branch` has 3, `git-commit-amend` has 4; 5 is still short). Before this step's `git add`, the working directory must already contain the oat-milk-latte change — extend `workingDirectory` in `walkthroughStartingState` to `MENU_V3` while staging area stays at `launchCommit.tree` (mirrors `gitCommitAmendLesson`'s staged/working-directory split), OR keep it simpler: seed `workingDirectory` with `{ 'menu.txt': MENU_V3, 'recipes.txt': RECIPES }` and `stagingArea` with `launchCommit.tree` (so the diff being staged is exactly the oat-milk-latte line).
4. `git log` — `v1.0` still names the older commit (`launch-commit`), `main` is now ahead of it (points at the new commit). `accepted: [{ type: 'log' }]`.

Final walkthrough step list (5 steps):
```typescript
walkthrough: [
  {
    narration: 'Three save points so far, and the last one is ready to ship. Check the ledger.',
    command: 'git log',
    accepted: [{ type: 'log' }],
  },
  {
    narration:
      "Mark this exact save point as the v1.0 release, separate from `main` — a fixed label, not a name that keeps up with new work.",
    command: 'git tag v1.0',
    accepted: [{ type: 'tag', tagName: 'v1.0' }],
  },
  {
    narration: 'Work keeps going after a release. Stage the next change.',
    command: 'git add menu.txt',
    accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
  },
  {
    narration: 'Commit it. `main` moves to this new save point — `v1.0` does not follow.',
    command: 'git commit -m "Add oat milk latte"',
    accepted: [{ type: 'commit', message: 'Add oat milk latte' }],
  },
  {
    narration: 'Check the ledger again: `main` is ahead by one, and `v1.0` still names the release commit, exactly where you left it.',
    command: 'git log',
    accepted: [{ type: 'log' }],
  },
],
```

Explainer:
```typescript
explainer: {
  explainerText:
    "A tag is a name for one specific commit — a fixed label, not a moving pointer. `git tag <name>` marks whatever commit HEAD is on right now. Unlike a branch, nothing ever commits onto a tag: once placed, it always names that same save point, no matter how much further work happens on any branch.",
  metaphorText:
    "A branch is a bookmark that travels with you, sliding forward one page at a time as you write. A tag is a sticky note on one specific page — 'the version we shipped.' You can keep writing past it; the sticky note stays right where you put it.",
},
```

Challenge:
```typescript
const releaseCommit: Commit = {
  id: 'release-commit',
  parents: [],
  message: 'Finalize weekend menu for launch',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [releaseCommit.id]: releaseCommit },
  branches: { main: releaseCommit.id },
  stagingArea: { ...releaseCommit.tree },
  workingDirectory: { ...releaseCommit.tree },
}

challenge: {
  walkthroughCompleteText:
    "You marked a save point with `git tag` and watched `main` move past it while the tag itself stayed put. Now do it yourself.",
  promptText:
    'Mark the current commit as a release checkpoint named v1.0 before continuing work.',
  startingState: challengeStartingState,
  target: {
    branches: {
      main: { tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES } },
    },
    head: { type: 'branch', branchName: 'main' },
    tags: ['v1.0'],
  },
},
```

Full lesson object:
```typescript
export const gitTagLesson: ConceptLesson = {
  id: 'git-tag',
  unitId: 'unit-1b',
  title: 'git tag',
  commandName: 'tag',
  explainer: { /* as above */ },
  walkthroughStartingState,
  walkthrough: [ /* as above */ ],
  challenge: { /* as above */ },
}
```

- [ ] **Step 1: Write `src/lesson-content/lessons/gitTagLesson.ts`**

Write the full file combining every fixture/object above (imports at top: `createEmptyRepo`, `Commit`, `RepoState` from `'../../git-engine'`; `ConceptLesson` type from `'../types'`). Use `RECIPES = 'Espresso: 18g in, 36g out\n'` matching the shared café universe. Double-check `MENU_V3`'s literal text is `'Espresso\nFilter coffee\nFlat white\nOat milt latte\n'` — no, fix the typo: use `'Oat milk latte\n'` (the plan's scratch note above had a typo; do not carry it into the file). Final `MENU_V3 = 'Espresso\nFilter coffee\nFlat white\nOat milk latte\n'`. Note `MENU_V2` already contains `Flat white` per the shared fixture reused for `launchCommit`/`releaseCommit` — this is fine, it's just reusing the same "finalized" menu text as the amend lesson's baseline, no cross-file coupling since each lesson file is self-contained with its own local constants.

- [ ] **Step 2: Write `src/lesson-content/lessons/gitTagLesson.test.ts`**

```typescript
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitTagLesson } from './gitTagLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git log',
  'git tag v1.0',
  'git add menu.txt',
  'git commit -m "Add oat milk latte"',
  'git log',
]

describe('gitTagLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitTagLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitTagLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitTagLesson.walkthrough,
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

  it('tags the current tip, then leaves the tag behind once main advances', () => {
    let state = gitTagLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.tags).toEqual({ 'v1.0': 'launch-commit' })
    const mainTip = state.branches['main']
    expect(mainTip).toBeDefined()
    expect(mainTip).not.toBe('launch-commit')
    expect(state.commits[mainTip].parents).toEqual(['launch-commit'])
  })
})

describe('gitTagLesson challenge', () => {
  const challenge = gitTagLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitTagLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by tagging the current commit v1.0', () => {
    const state = run(challenge.startingState, 'git tag v1.0')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved by tagging under a different name', () => {
    const state = run(challenge.startingState, 'git tag v0.9')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
```

- [ ] **Step 3: Run the new test file and verify it passes**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitTagLesson.test.ts`
Expected: all tests PASS. If the "tags the current tip" test fails on the exact commit id `main` advances to (ids are assigned by `commit`'s id-generation logic, not hardcoded), replace that assertion's approach: instead of asserting a literal new id, assert only `mainTip !== 'launch-commit'` and `state.commits[mainTip].parents` equals `['launch-commit']` — the plan's test code above already does this (no literal new id asserted), so this should pass on the first run. If `commit`'s id generation is non-deterministic (e.g. timestamp/random-based) rather than content-based, this assertion still holds since it only checks parentage, not the id value itself.

- [ ] **Step 4: Commit**

```bash
git add src/lesson-content/lessons/gitTagLesson.ts src/lesson-content/lessons/gitTagLesson.test.ts
git commit -m "feat: add git tag lesson content"
```

---

### Task 2: Register the lesson in `unit-1b` and the content barrel

**Files:**
- Modify: `src/lesson-content/units.ts`
- Modify: `src/lesson-content/index.ts`

**Interfaces:**
- Consumes: `gitTagLesson` from `./lessons/gitTagLesson` (Task 1's export).
- Produces: `gitTagLesson` reachable via `UNITS`/`LESSONS`/the `src/lesson-content` barrel, for `LessonPage`/`UnitListPage` to pick up automatically (no changes needed in either — both already iterate `UNITS`/`LESSONS` generically).

- [ ] **Step 1: Add the import and array entry in `units.ts`**

In `src/lesson-content/units.ts`, add after the `gitCommitAmendLesson` import:
```typescript
import { gitTagLesson } from './lessons/gitTagLesson'
```
And change the `unit-1b` lessons array from:
```typescript
    lessons: [gitLogLesson, gitDiffLesson, gitCommitAmendLesson],
```
to:
```typescript
    lessons: [gitLogLesson, gitDiffLesson, gitCommitAmendLesson, gitTagLesson],
```

- [ ] **Step 2: Add the barrel export in `index.ts`**

In `src/lesson-content/index.ts`, add after `export { gitCommitAmendLesson } from './lessons/gitCommitAmendLesson'`:
```typescript
export { gitTagLesson } from './lessons/gitTagLesson'
```

- [ ] **Step 3: Run the full lesson-content test suite**

Run: `pnpm exec vitest run src/lesson-content`
Expected: all tests PASS, including `units.test.ts`/`worlds.test.ts`-equivalent content-integrity tests (`deriveLessons` must not throw — confirms no duplicate id and `unitId` matches).

- [ ] **Step 4: Commit**

```bash
git add src/lesson-content/units.ts src/lesson-content/index.ts
git commit -m "feat: register git-tag lesson in unit-1b"
```

---

### Task 3: Full verification pass

**Files:** none (verification only).

- [ ] **Step 1: Run the full test suite**

Run: `pnpm vitest run`
Expected: all tests PASS, no failures anywhere in the repo (this lesson is purely additive content, so nothing else should be affected).

- [ ] **Step 2: Run the TypeScript project build check**

Run: `pnpm exec tsc -b --noEmit`
Expected: no type errors.

- [ ] **Step 3: Run lint**

Run: `pnpm run lint`
Expected: no new lint errors in `src/lesson-content/lessons/gitTagLesson.ts`, `gitTagLesson.test.ts`, `units.ts`, or `index.ts`. Pre-existing failures unrelated to these files (e.g. a known `.claude/worktrees/*` tsconfig-detection issue) are not blocking.

- [ ] **Step 4: Self-review against `CLAUDE.md` conventions**

Confirm: café-themed fixtures with hand-authored ids/timestamps (no `crypto.randomUUID()`/`Date.now()`); two-registration-point convention followed (`units.ts` + `index.ts`); `commandName: 'tag'` matches an existing `SupportedCommandName` with no reuse trick needed; challenge target uses existence-only `tags: ['v1.0']` per the `remotes` precedent; walkthrough step count (5) stays within the project's established single-concept lesson length; no `git-engine`/`command-parser`/`src/validation` files were touched.
