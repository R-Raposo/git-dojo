# Branch Delete/Rename Lesson Implementation Plan (Issue #55)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Author a new Concept Lesson teaching `git branch -d` (delete) and `git branch -m` (rename), slotted into Unit 2 ("Branching Out") as the coda after `git-merge` — per issue #55, "clean up a branch once its work has landed." Content-only — issue #54 (`deleteBranch`/`renameBranch` engine ops, `-d`/`-D`/`-m` command-parser dispatch) already fully landed and needs no further engine, command-parser, or validation changes.

**Architecture:** One new lesson file (`gitBranchCleanupLesson.ts`) plus its content-integrity test, registered into `unit-2`'s lesson array after `gitMergeLesson`. The lesson reuses the existing café fixture universe (`menu.txt`/`recipes.txt`, hand-authored commit ids/timestamps) and the `commandName: 'branch'` reuse convention (there is no separate `SupportedCommandName` for delete/rename — same reasoning as `gitignoreLesson` reusing `'add'`).

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies, no UI/engine/command-parser/validation changes.

## Global Constraints

- No new npm dependencies, no UI/engine/command-parser/validation changes. This is purely additive content, exactly like every other lesson-content-only issue in this repo.
- Fixtures use hand-authored commit ids/timestamps — never `crypto.randomUUID()`/`Date.now()` — matching every other lesson file.
- `ConceptLesson.commandName` must be a `SupportedCommandName` (`src/command-parser/types.ts`'s `SUPPORTED_COMMAND_NAMES`). There is no dedicated delete/rename command name, so use `'branch'` (the base command both flags belong to).
- **Design-sketch deviation (judgment call, documented here and in the report):** the design sketch at `docs/superpowers/plans/advanced-units/2026-08-05-branch-delete-rename-lesson.md` flags a confirmed validator gap — `validateGoalState` only checks branches *listed* in `TargetStateDescriptor.branches`, never that an unlisted branch is *absent*, so a challenge cannot verify a branch was actually deleted. The sketch's recommendation (a) was to add a `deletedBranches?: string[]` field to the validator. That is a validation-layer change, which this issue's engine/content split (and this plan's Global Constraints above) explicitly rules out — issue #55 is content-only. **This plan follows the sketch's alternative (b) instead: the challenge is scoped to rename-only; delete is taught and demonstrated in the walkthrough but is not part of any graded challenge.** If a future issue wants a delete-verifying challenge, it should add the validator field first as its own issue.
- **Design-sketch deviation #2 (parser capability, not a judgment call — verified against actual code):** `src/command-parser/parseCommand.ts`'s `parseBranch` only recognizes the 3-argument rename form `git branch -m <old-name> <new-name>` (`args[0] === '-m' && args.length === 3`). There is no 2-argument "rename the branch I'm currently on" form (`git branch -m <new-name>`) implemented. The design sketch's "Open risks" section recommended teaching the 2-arg current-branch form in the walkthrough; that form does not exist in this codebase, so **both the walkthrough and the challenge use the 3-arg form** (`git branch -m <old-name> <new-name>`), renaming the current branch by naming it explicitly. The two beats still differ meaningfully: the walkthrough renames the branch HEAD is on, the challenge renames a branch HEAD is *not* on — exercising the same command syntax against both cases.
- `git branch -d`/`-D` are parsed identically (`parseCommand.ts`'s `(args[0] === '-d' || args[0] === '-D') && args.length === 2` both produce `{ type: 'branch-delete', branchName }` with no force flag tracked) — the engine's `deleteBranch` has no "already merged" safety check to model, so there is no scripted `-D` step; the walkthrough narrates `-D` as the force-delete escape hatch in prose only, per the design sketch.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: Author `gitBranchCleanupLesson` and its content-integrity test

**Files:**
- Create: `src/lesson-content/lessons/gitBranchCleanupLesson.ts`
- Create: `src/lesson-content/lessons/gitBranchCleanupLesson.test.ts`

**Interfaces:**
- Consumes: `ConceptLesson` from `../types`; `createEmptyRepo`, `Commit`, `RepoState` from `../../git-engine`; `parseCommand`/`executeCommand` from `../../command-parser`; `advanceWalkthrough`/`validateGoalState` from `../../validation`; `assertCommandMatchesAccepted` from `../testHelpers/assertCommandMatchesAccepted`.
- Produces (consumed by Task 2): `gitBranchCleanupLesson: ConceptLesson` with `id: 'git-branch-cleanup'`, `unitId: 'unit-2'`.

### Fixture design

Café history, walkthrough side — `main` already fast-forward-merged with `weekend-menu` (both branches point at the same commit, exactly the "already landed" state the design sketch calls for):

```ts
const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_WEEKEND = 'Espresso\nFilter coffee\nWeekend brunch\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const weekendCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add weekend brunch',
  timestamp: 2,
  tree: { 'menu.txt': MENU_WEEKEND },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: weekendCommit },
  branches: { main: weekendCommit.id, 'weekend-menu': weekendCommit.id },
  stagingArea: { ...weekendCommit.tree },
  workingDirectory: { ...weekendCommit.tree },
}
```

Challenge side — fresh commit ids/timestamps (per the project's per-lesson convention of not sharing a `RepoState` object between walkthrough and challenge), with a second file for a bit of texture and a branch to rename that HEAD is *not* on:

```ts
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'

const challengeBaseCommit: Commit = {
  id: 'cb',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { cb: challengeBaseCommit },
  branches: { main: challengeBaseCommit.id, 'daily-special': challengeBaseCommit.id },
  stagingArea: { ...challengeBaseCommit.tree },
  workingDirectory: { ...challengeBaseCommit.tree },
}
```

### Explainer

```ts
explainer: {
  explainerText:
    "Once a branch's work is folded into main (merged), the branch name itself is just clutter — `git branch -d <name>` deletes the label, not the history: every commit it pointed at is still reachable through main, since it's part of main's history now. git refuses to `-d` a branch with work main hasn't seen yet; `-D` forces it anyway. Renaming is a separate tool for a separate problem — `git branch -m <old-name> <new-name>` fixes a name chosen before the work took shape, and moves HEAD's label along with it if you're renaming the branch you're on.",
  metaphorText:
    "Deleting a merged branch is taking down a bookmark once you've copied out everything it marked — the pages themselves stay in the book. Renaming is just relabeling that bookmark's tab because you picked a bad name for it originally; nothing about the book changes either way.",
},
```

### Walkthrough (5 steps)

```ts
walkthrough: [
  {
    narration: "weekend-menu's work already landed on main. See both timelines before cleaning up.",
    command: 'git branch',
    accepted: [{ type: 'branch' }],
  },
  {
    narration:
      "Delete it — git refuses if main hadn't caught up yet (`git branch -D` would force it anyway), but here it's safe.",
    command: 'git branch -d weekend-menu',
    accepted: [{ type: 'branch-delete', branchName: 'weekend-menu' }],
  },
  {
    narration: 'Confirm the cleanup. Only main is left — and its history still has everything weekend-menu added.',
    command: 'git branch',
    accepted: [{ type: 'branch' }],
  },
  {
    narration: "Now the other tool: rename main itself to match the team's new convention.",
    command: 'git branch -m main trunk',
    accepted: [{ type: 'branch-rename', oldName: 'main', newName: 'trunk' }],
  },
  {
    narration: 'List once more. The new name shows up, star still on it — same commit, new label.',
    command: 'git branch',
    accepted: [{ type: 'branch' }],
  },
],
```

End state: `branches: { trunk: 'c2' }` (`weekend-menu` deleted, `main` renamed to `trunk`), `head: { type: 'branch', branchName: 'trunk' }`.

### Challenge

```ts
challenge: {
  walkthroughCompleteText:
    "You deleted a merged branch with `git branch -d` and renamed the branch you were on with `git branch -m`. Now rename a branch you're not standing on.",
  promptText:
    "daily-special was renamed to seasonal-special to match the new branding. Update the branch name to match — but stay on main, don't switch onto it.",
  startingState: challengeStartingState,
  target: {
    branches: {
      main: { tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 } },
      'seasonal-special': { tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 } },
    },
    head: { type: 'branch', branchName: 'main' },
  },
},
```

- [ ] **Step 1: Write `gitBranchCleanupLesson.ts`** per the design above (fixture consts, two commits for the walkthrough side, one commit for the challenge side, two starting states, explainer, 5-step walkthrough, challenge). Full assembled shape:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

// ...consts and starting states as above...

export const gitBranchCleanupLesson: ConceptLesson = {
  id: 'git-branch-cleanup',
  unitId: 'unit-2',
  title: 'git branch -d / -m',
  commandName: 'branch',
  explainer: { /* as above */ },
  walkthroughStartingState,
  walkthrough: [ /* as above */ ],
  challenge: { /* as above */ },
}
```

- [ ] **Step 2: Write the content-integrity test**

Create `src/lesson-content/lessons/gitBranchCleanupLesson.test.ts`, following `gitCheckoutLesson.test.ts`'s shape:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitBranchCleanupLesson } from './gitBranchCleanupLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git branch',
  'git branch -d weekend-menu',
  'git branch',
  'git branch -m main trunk',
  'git branch',
]

describe('gitBranchCleanupLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitBranchCleanupLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
    let state = gitBranchCleanupLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitBranchCleanupLesson.walkthrough,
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

  it('accepts -D as a delete equivalent for the same step', () => {
    const viaForce = parseCommand('git branch -D weekend-menu')
    if (!viaForce.ok) throw new Error(viaForce.error)
    const nextState = executeCommand(
      gitBranchCleanupLesson.walkthroughStartingState,
      viaForce.command,
    ).repoState
    expect(
      advanceWalkthrough(
        gitBranchCleanupLesson.walkthrough,
        1,
        viaForce.command,
        nextState !== gitBranchCleanupLesson.walkthroughStartingState,
      ).outcome,
    ).toBe('matched')
  })

  it('ends with only trunk remaining, pointing at the merged commit', () => {
    let state = gitBranchCleanupLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.branches).toEqual({ trunk: 'c2' })
    expect(state.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })
})

describe('gitBranchCleanupLesson challenge', () => {
  const challenge = gitBranchCleanupLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitBranchCleanupLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by renaming daily-special without switching to it', () => {
    const state = run(challenge.startingState, 'git branch -m daily-special seasonal-special')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved if daily-special is left unrenamed', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is not solved if the player switches onto the renamed branch', () => {
    let state = run(challenge.startingState, 'git branch -m daily-special seasonal-special')
    state = run(state, 'git checkout seasonal-special')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
```

- [ ] **Step 3: Run the new test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitBranchCleanupLesson.test.ts`
Expected: PASS. If any case fails, the lesson content (not the test) is wrong — adjust `gitBranchCleanupLesson.ts` until it does.

- [ ] **Step 4: Commit**

```bash
git add src/lesson-content/lessons/gitBranchCleanupLesson.ts src/lesson-content/lessons/gitBranchCleanupLesson.test.ts
git commit -m "feat: author git branch delete/rename lesson"
```

---

## Task 2: Register the lesson in Unit 2

**Files:**
- Modify: `src/lesson-content/units.ts`
- Modify: `src/lesson-content/index.ts`

**Interfaces:**
- Consumes: `gitBranchCleanupLesson` (Task 1).
- Produces: the lesson reachable at `/learn/git-branch-cleanup` (and `/learn/git-branch-cleanup/challenge`), listed in `UnitListPage`'s Unit 2 tile grid after `git-merge`.

- [ ] **Step 1: Add the import**

In `src/lesson-content/units.ts`, after `import { gitMergeLesson } from './lessons/gitMergeLesson'`, insert:

```ts
import { gitBranchCleanupLesson } from './lessons/gitBranchCleanupLesson'
```

- [ ] **Step 2: Append it to unit-2's lessons array**

Change:

```ts
    lessons: [gitBranchLesson, gitCheckoutLesson, gitMergeLesson],
```

to:

```ts
    lessons: [gitBranchLesson, gitCheckoutLesson, gitMergeLesson, gitBranchCleanupLesson],
```

(Note: a separate lesson — `git-detached-head` — is being authored concurrently in a different worktree and will also touch this same array, inserted between `gitCheckoutLesson` and `gitMergeLesson`. That is out of scope here; the coordinator resolves the merge conflict between the two edits afterward. This step only needs to append `gitBranchCleanupLesson` correctly within this worktree's own copy of the file.)

- [ ] **Step 3: Re-export from the lesson-content barrel**

In `src/lesson-content/index.ts`, after `export { gitMergeLesson } from './lessons/gitMergeLesson'`, add:

```ts
export { gitBranchCleanupLesson } from './lessons/gitBranchCleanupLesson'
```

- [ ] **Step 4: Run the full suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites — including `units.test.ts` (`deriveLessons`'s duplicate/misfiled-id checks now also cover this lesson) and `UnitListPage.test.tsx`.

Run: `pnpm exec tsc -b --noEmit`
Expected: no type errors.

Run: `pnpm run lint`
Expected: no new errors in files this plan touches. (A pre-existing tsconfig-detection issue under `.claude/worktrees/*` may produce unrelated lint noise — do not block on that, only on errors in `gitBranchCleanupLesson.ts`/`.test.ts`/`units.ts`/`index.ts`.)

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/units.ts src/lesson-content/index.ts
git commit -m "feat: register git branch delete/rename lesson in unit 2"
```

---

## Not in scope for this plan

- Any engine, command-parser, or validation change — `deleteBranch`, `renameBranch`, and their command-parser dispatch are already fully sufficient (issue #54, landed).
- A `deletedBranches?: string[]` addition to `TargetStateDescriptor`/`validateGoalState` — the design sketch's recommendation (a). Explicitly deferred; see the Global Constraints section's documented deviation. A future issue can add it if a delete-verifying challenge is wanted later.
- A scripted `-D` (force-delete) walkthrough step — the engine has no "already merged" safety check to demonstrate the contrast against, so `-D` stays a one-line prose mention only, per the design sketch.
- A 2-argument "rename the branch I'm on" parser form (`git branch -m <new-name>`) — not implemented in `parseCommand.ts`; out of scope for a content-only issue. Both lesson beats use the existing 3-arg form instead.
- Any `Terminal`/`CommitGraph`/UI change — nothing about branch delete/rename needs a new visualization; `git branch`'s existing terminal output and the commit graph's existing branch-label rendering already cover it.
- A README command-list update — delete/rename aren't new top-level commands, just new flags on the already-existing `branch` command.

## Verification

1. `pnpm exec vitest run` — all tests pass, including the new `gitBranchCleanupLesson.test.ts` (8 tests per the sketch above: 4 walkthrough, 4 challenge — final count may shift slightly once authored).
2. `pnpm exec tsc -b --noEmit` — no type errors (strict mode).
3. `pnpm run lint` — no new errors in files this plan touches.
4. End-to-end via the project verify skill (`.claude/skills/verify/SKILL.md`), if run: from `/learn`, Unit 2 lists `git-branch`, `git-checkout`, `git-merge`, `git branch -d / -m` in that order (barring the concurrent `git-detached-head` insertion elsewhere in the array, which this worktree doesn't see). Open the lesson, play the walkthrough through to "Start Challenge," confirm the challenge is solved by `git branch -m daily-special seasonal-special` while remaining on `main`, and confirm switching onto the renamed branch fails validation. Back on `/learn`, the lesson shows the checkmark once completed.
