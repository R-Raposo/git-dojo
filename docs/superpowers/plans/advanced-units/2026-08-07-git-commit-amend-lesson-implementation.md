# `git commit --amend` Lesson Implementation Plan (Issue #50)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Author a new Concept Lesson teaching `git commit --amend` (issue #50), and split `unit-1` ("Saving Your Work") into `unit-1a` ("Saving Your Work": init/add/commit/status/gitignore) and `unit-1b` ("Working with History": log/diff/amend), per the design sketch at `docs/superpowers/plans/advanced-units/2026-08-05-git-commit-amend-lesson.md`.

**Architecture:** Content-only work — `src/git-engine/operations/amend.ts` and the `'commit-amend'` `ParsedCommand`/dispatch in `executeCommand.ts` are already fully implemented and tested. This plan adds one new lesson file (`gitCommitAmendLesson.ts`) plus its content-integrity test, re-tags `unitId` on the existing `gitLogLesson`/`gitDiffLesson` files, and restructures `UNITS` in `src/lesson-content/units.ts` into two entries (`unit-1a`, `unit-1b`) in place of the current single `unit-1`. No lesson `id`s change, so `LESSONS`/routing (`/learn/:lessonId`) and saved progress (keyed by lesson id — see `src/progress/`) are unaffected.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies, no engine/command-parser/validation changes.

## Global Constraints

- No new npm dependencies, no engine/command-parser/validation changes — `amend` and `'commit-amend'` dispatch already exist and are tested (`src/git-engine/operations/amend.ts`, `src/git-engine/operations/amend.test.ts`, `executeCommand.ts` case `'commit-amend'`, `executeCommand.test.ts` describe block `'executeCommand — commit-amend'`).
- Fixtures use hand-authored commit ids/timestamps — never `crypto.randomUUID()`/`Date.now()` — matching every other lesson file. (The runtime-generated commit id `amend` itself produces via `crypto.randomUUID()` inside the engine is fine and expected — that's engine behavior at test-run time, not authored content.)
- `ConceptLesson.commandName` must be a `SupportedCommandName` (`src/command-parser/types.ts`'s `SUPPORTED_COMMAND_NAMES`). There is no dedicated `'amend'` entry in that list — reuse `'commit'`, the command whose behavior (`--amend` flag) this lesson teaches. This mirrors `gitignoreLesson` reusing `'add'`.
- Commit *messages* are never checked by `validateGoalState` anywhere in this game (a pre-existing, roster-wide limitation) — the challenge's target can only assert tree/HEAD/staging content, so the challenge prompt must ask for a content fix (a file the player forgot to include), not just a message fix, so there's something the validator can actually verify.
- The amend lesson must not foreshadow Unit 4's `reset`/`rebase` — keep the narration scoped to "fix your last save point," not "rewriting history" in general.
- `UNITS`/`LESSONS` restructuring must not change any lesson's `id`, must not duplicate any `id`, and every lesson's `unitId` must match the `Unit.id` it's nested under (enforced today by `deriveLessons` in `src/lesson-content/units.ts:62-80`, which throws otherwise).
- On this machine, `node`/`pnpm` are already on PATH in tool shell sessions (confirmed via `node -v` / `pnpm -v`) — no PATH prefix needed for commands in this plan.

---

## Task 1: Author `gitCommitAmendLesson` and its content-integrity test

**Files:**
- Create: `src/lesson-content/lessons/gitCommitAmendLesson.ts`
- Create: `src/lesson-content/lessons/gitCommitAmendLesson.test.ts`

**Interfaces:**
- Consumes: `ConceptLesson` from `../types`; `createEmptyRepo`, `Commit`, `RepoState` from `../../git-engine`; `parseCommand`/`executeCommand` from `../../command-parser`; `advanceWalkthrough`/`validateGoalState` from `../../validation`; `assertCommandMatchesAccepted` from `../testHelpers/assertCommandMatchesAccepted`.
- Produces (consumed by Task 2): `gitCommitAmendLesson: ConceptLesson` with `id: 'git-commit-amend'`, `unitId: 'unit-1b'`, `commandName: 'commit'`.

### Fixture design

Café-themed, all on `main`. The walkthrough's baseline commit has both a typo'd message and a menu missing one item (mirroring the two things `--amend` fixes at once: message and content), with the fix for the content already sitting unstaged in the working directory:

```ts
const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'

const baselineCommit: Commit = {
  id: 'typo-commit',
  parents: [],
  message: 'Add mneu items',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: { 'menu.txt': MENU_V1 },
  workingDirectory: { 'menu.txt': MENU_V2 },
}
```

The challenge's baseline commit is missing an entire file the player meant to add (`recipes.txt`), which is sitting untracked in the working directory — this is the checkable proxy for "you forgot to include a file," since the message typo itself can't be validated:

```ts
const RECIPES = 'Espresso: 18g in, 36g out\n'

const openingCommit: Commit = {
  id: 'opening-commit',
  parents: [],
  message: 'Open teh cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [openingCommit.id]: openingCommit },
  branches: { main: openingCommit.id },
  stagingArea: { 'menu.txt': MENU_V1 },
  workingDirectory: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES },
}
```

### Lesson content

```ts
export const gitCommitAmendLesson: ConceptLesson = {
  id: 'git-commit-amend',
  unitId: 'unit-1b',
  title: 'git commit --amend',
  commandName: 'commit',
  explainer: {
    explainerText:
      'A fresh commit always adds a new save point. `git commit --amend` is different: it replaces your most recent save point instead of adding another one. Stage whatever fix you need first — a corrected file, a forgotten one — then amend; the commit gets a new id, but the one before it is gone as if it never happened. This only ever touches the tip of your current branch, never anything further back.',
    metaphorText:
      "It's not a new shipment leaving the dock — it's calling the truck back before it's gone anywhere else, swapping the crate, and sending it out again under the same slot in the schedule. One truck left, not two.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'Yesterday\'s save point has a typo in its note. Check the ledger.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        "The menu itself was incomplete too — flat white never made it in. It's already fixed in the working directory, just not staged yet. Stage the fix.",
      command: 'git add menu.txt',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration:
        "Now redo the save point instead of making a new one — corrected message, corrected contents, same slot in the ledger.",
      command: 'git commit --amend -m "Add menu items"',
      accepted: [{ type: 'commit-amend', message: 'Add menu items' }],
    },
    {
      narration: 'Check the ledger again: still one entry, and it reads right now.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You staged a fix and used `git commit --amend` to correct your last save point's message and contents in place, without adding a second entry to the ledger. Now do it yourself.",
    promptText:
      "Your last commit has a typo in its message, and recipes.txt never made it in even though it's sitting right there. Fix both — without creating a second commit.",
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES } },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

### Content-integrity test

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitCommitAmendLesson } from './gitCommitAmendLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git log',
  'git add menu.txt',
  'git commit --amend -m "Add menu items"',
  'git log',
]

describe('gitCommitAmendLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitCommitAmendLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitCommitAmendLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitCommitAmendLesson.walkthrough,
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

  it('still has exactly one commit on main after amending, with the corrected message and tree', () => {
    let state = gitCommitAmendLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(Object.keys(state.commits)).toHaveLength(1)
    const tipId = state.branches['main']
    expect(tipId).toBeDefined()
    expect(state.commits[tipId].message).toBe('Add menu items')
    expect(state.commits[tipId].tree).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\nFlat white\n',
    })
  })
})

describe('gitCommitAmendLesson challenge', () => {
  const challenge = gitCommitAmendLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitCommitAmendLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by staging the forgotten file and amending, still with exactly one commit', () => {
    let state = run(challenge.startingState, 'git add recipes.txt')
    state = run(state, 'git commit --amend -m "Open the cafe"')
    expect(Object.keys(state.commits)).toHaveLength(1)
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved by staging the file without amending', () => {
    const state = run(challenge.startingState, 'git add recipes.txt')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
```

- [ ] **Step 1: Write `gitCommitAmendLesson.ts`** with the fixture design and lesson content above, saved to `src/lesson-content/lessons/gitCommitAmendLesson.ts`.

- [ ] **Step 2: Write `gitCommitAmendLesson.test.ts`** with the content above, saved to `src/lesson-content/lessons/gitCommitAmendLesson.test.ts`.

- [ ] **Step 3: Run the new test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitCommitAmendLesson.test.ts`
Expected: PASS (all cases green). If the walkthrough or challenge tests fail, re-check the fixture trees/messages against the exact strings used in `accepted`/`target` above — this is the most common source of a red test here.

- [ ] **Step 4: Commit**

```bash
git add src/lesson-content/lessons/gitCommitAmendLesson.ts src/lesson-content/lessons/gitCommitAmendLesson.test.ts
git commit -m "content: add git commit --amend lesson"
```

---

## Task 2: Split `unit-1` into `unit-1a`/`unit-1b` and register the new lesson

**Files:**
- Modify: `src/lesson-content/units.ts`
- Modify: `src/lesson-content/index.ts`
- Modify: `src/lesson-content/lessons/gitLogLesson.ts` (change `unitId` only)
- Modify: `src/lesson-content/lessons/gitDiffLesson.ts` (change `unitId` only)
- Modify: `src/lesson-content/units.test.ts` (update the assertions this split invalidates)

**Interfaces:**
- Consumes: `gitCommitAmendLesson` from `./lessons/gitCommitAmendLesson` (produced by Task 1); existing `gitInitLesson`/`gitAddLesson`/`gitCommitLesson`/`gitStatusLesson`/`gitignoreLesson`/`gitLogLesson`/`gitDiffLesson` imports already present in `units.ts`.
- Produces: `UNITS` with `unit-1a`/`unit-1b` in place of `unit-1`; `LESSONS` (unchanged shape, derived via existing `deriveLessons`) now includes `'git-commit-amend'`.

- [ ] **Step 1: Change `unitId` in `gitLogLesson.ts`**

In `src/lesson-content/lessons/gitLogLesson.ts`, change:

```ts
  id: 'git-log',
  unitId: 'unit-1',
```

to:

```ts
  id: 'git-log',
  unitId: 'unit-1b',
```

- [ ] **Step 2: Change `unitId` in `gitDiffLesson.ts`**

In `src/lesson-content/lessons/gitDiffLesson.ts`, change:

```ts
  id: 'git-diff',
  unitId: 'unit-1',
```

to:

```ts
  id: 'git-diff',
  unitId: 'unit-1b',
```

- [ ] **Step 3: Update `src/lesson-content/units.ts`**

Add the import for the new lesson (alongside the existing lesson imports at the top):

```ts
import { gitCommitAmendLesson } from './lessons/gitCommitAmendLesson'
```

Replace the single `unit-1` entry in `UNITS` with two entries:

```ts
export const UNITS: Unit[] = [
  {
    id: 'unit-1a',
    title: 'Saving Your Work',
    tagline:
      'Turn a folder into a repository and record your first save points.',
    lessons: [
      gitInitLesson,
      gitAddLesson,
      gitCommitLesson,
      gitStatusLesson,
      gitignoreLesson,
    ],
  },
  {
    id: 'unit-1b',
    title: 'Working with History',
    tagline: 'Read the record of your save points and fix the ones you got wrong.',
    lessons: [gitLogLesson, gitDiffLesson, gitCommitAmendLesson],
  },
  {
    id: 'unit-2',
    title: 'Branching Out',
    tagline:
      'Work on parallel lines of history and weave them back together.',
    lessons: [gitBranchLesson, gitCheckoutLesson, gitMergeLesson],
  },
  {
    id: 'unit-3',
    title: 'Working With Others',
    tagline: 'Share history through remotes: clone, push, pull, and fetch.',
    lessons: [
      gitRemoteLesson,
      gitCloneLesson,
      gitPushLesson,
      gitPullLesson,
      gitFetchLesson,
    ],
  },
]
```

Leave `deriveLessons`/`LESSONS` and everything below unchanged — they operate generically over `UNITS`.

- [ ] **Step 4: Re-export the new lesson from `src/lesson-content/index.ts`**

Add, next to the existing `gitDiffLesson` export line:

```ts
export { gitCommitAmendLesson } from './lessons/gitCommitAmendLesson'
```

- [ ] **Step 5: Update `src/lesson-content/units.test.ts`'s unit-shape assertions**

Replace the `'lists the three MVP units in design-spec order'` test (it now covers four units) — change:

```ts
  it('lists the three MVP units in design-spec order', () => {
    expect(UNITS.map((unit) => unit.id)).toEqual([
      'unit-1',
      'unit-2',
      'unit-3',
    ])
    expect(UNITS.map((unit) => unit.title)).toEqual([
      'Saving Your Work',
      'Branching Out',
      'Working With Others',
    ])
  })
```

to:

```ts
  it('lists the four units in design-spec order', () => {
    expect(UNITS.map((unit) => unit.id)).toEqual([
      'unit-1a',
      'unit-1b',
      'unit-2',
      'unit-3',
    ])
    expect(UNITS.map((unit) => unit.title)).toEqual([
      'Saving Your Work',
      'Working with History',
      'Branching Out',
      'Working With Others',
    ])
  })
```

And change the `"lists gitInitLesson as unit-1's first lesson"` test's description to match the renamed unit (behavior is unchanged — `git-init` is still `UNITS[0].lessons[0]`):

```ts
  it("lists gitInitLesson as unit-1a's first lesson", () => {
    expect(UNITS[0].lessons[0]?.id).toBe('git-init')
  })
```

Leave the rest of `units.test.ts` (the `LESSONS`/`deriveLessons` describe blocks) unchanged — they operate generically and don't hardcode `unit-1`'s old shape. (`deriveLessons`'s own two tests build ad hoc `Unit[]` fixtures locally with `unit-1`/`unit-2` ids that are unrelated to the real `UNITS` array — leave those as-is.)

- [ ] **Step 6: Run the full lesson-content test suite**

Run: `pnpm exec vitest run src/lesson-content`
Expected: PASS — every existing per-lesson content-integrity test, plus `units.test.ts`, plus the new `gitCommitAmendLesson.test.ts`.

- [ ] **Step 7: Commit**

```bash
git add src/lesson-content/units.ts src/lesson-content/units.test.ts src/lesson-content/index.ts src/lesson-content/lessons/gitLogLesson.ts src/lesson-content/lessons/gitDiffLesson.ts
git commit -m "feat: split unit-1 into unit-1a/unit-1b and register git-commit-amend lesson"
```

---

## Task 3: Full verification pass

**Files:** None (verification only).

- [ ] **Step 1: Run the full test suite**

Run: `pnpm vitest run`
Expected: PASS, 0 failures. In particular, check `src/routes/UnitListPage.test.tsx` (if it exists) and any other route/component test that renders `UNITS`/`LESSONS` for a hardcoded unit count or `unit-1` id — fix forward if the split above breaks one that wasn't caught by the grep already done during planning (a broad `grep -rn "unit-1"` across `src/` at implementation time turned up only `units.ts`, `units.test.ts`, `gitLogLesson.ts`/`gitDiffLesson.ts`/`gitignoreLesson.ts`/`gitStatusLesson.ts`/`gitInitLesson.ts` [all legitimate `unitId: 'unit-1'` literals needing no further change beyond Task 2's two edits], and `LessonPage.test.tsx` [three local test-fixture lessons using an arbitrary `unitId: 'unit-1'` string unrelated to the real `UNITS` registry — no change needed]).

- [ ] **Step 2: Run the TypeScript project build check**

Run: `pnpm exec tsc -b --noEmit`
Expected: PASS, no errors.

- [ ] **Step 3: Run lint**

Run: `pnpm run lint`
Expected: PASS. If it fails only due to the known pre-existing `.claude/worktrees/*` tsconfig-detection issue (confirmed in an earlier session to predate this work), note it in the report rather than treating it as a blocker — but any lint error specifically inside a file this plan touched (`gitCommitAmendLesson.ts`/`.test.ts`, `units.ts`, `units.test.ts`, `index.ts`, `gitLogLesson.ts`, `gitDiffLesson.ts`) must be fixed.

- [ ] **Step 4: Self-review against `CLAUDE.md` conventions**

Confirm: hand-authored ids/timestamps in the new fixture (no `crypto.randomUUID()`/`Date.now()` in content); café-themed fixture reused (menu/recipes vocabulary consistent with existing lessons); `commandName: 'commit'` chosen deliberately since `'amend'` isn't a `SupportedCommandName`; challenge target only asserts tree/HEAD (never a commit message); no engine/command-parser/validation files touched.

No commit for this task — it's verification-only. If Steps 1-3 surface a real bug (not the known lint issue), fix it, re-run the affected command, and fold the fix into a small follow-up commit before finishing.
