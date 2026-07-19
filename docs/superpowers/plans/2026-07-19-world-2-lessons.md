# World 2 Lessons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement issues #17–#19 — the `git branch`, `git checkout`/`git switch`, and `git merge` Concept Lessons — as pure content.

**Architecture:** Three content tasks, one per lesson, in pedagogical order. **Hard dependency:** the World 2 engine plan (`2026-07-19-world-2-engine.md`) must be fully implemented first — these lessons use `branch`/`checkout`/`checkout-side`/`merge`/`merge-abort` commands and the conflict model.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies.

**Spec:** `docs/superpowers/specs/2026-07-19-world-2-lessons-design.md`

## Global Constraints

- Content-only (files under `src/lesson-content/` plus these docs).
- Hand-authored commit ids/timestamps in fixtures.
- `git switch <x>` and `git checkout <x>` parse to the *same* `ParsedCommand`, so accepting `{ type: 'checkout', ... }` accepts both spellings automatically — no extra accepted entries needed for the alias.
- Lesson order in `WORLDS[1].lessons` after this plan: `[gitBranchLesson, gitCheckoutLesson, gitMergeLesson]`.
- PATH prefix for every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`

---

## Task 1: git branch lesson (#17)

**Files:**
- Create: `src/lesson-content/lessons/gitBranchLesson.ts`
- Create: `src/lesson-content/lessons/gitBranchLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitBranchLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'

const firstCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const secondCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const startingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: firstCommit, c2: secondCommit },
  branches: { main: secondCommit.id },
  stagingArea: { ...secondCommit.tree },
  workingDirectory: { ...secondCommit.tree },
}

export const gitBranchLesson: ConceptLesson = {
  id: 'git-branch',
  worldId: 'world-2',
  title: 'git branch',
  commandName: 'branch',
  explainer: {
    explainerText:
      "A branch is just a movable name pointing at a commit. Creating one adds a second name for \"here\" — it doesn't switch you to it, doesn't copy anything, and costs nothing. Commits you make later move only the branch you're on.",
    metaphorText:
      'Think of it as starting an alternate save file: a parallel timeline that begins exactly where you are now. Your current timeline keeps its name; the new one waits until you decide to play it.',
  },
  walkthroughStartingState: startingState,
  walkthrough: [
    {
      narration:
        'Every repository starts with one timeline. See yours — run git branch.',
      accepted: [{ type: 'branch' }],
    },
    {
      narration:
        'One branch, and the star marks where you are. Start a parallel timeline for weekend experiments — git branch weekend-menu.',
      accepted: [{ type: 'branch', branchName: 'weekend-menu' }],
    },
    {
      narration:
        'List them again — git branch. Two names now, but the star never moved: creating a branch is not the same as switching to it.',
      accepted: [{ type: 'branch' }],
    },
  ],
  challenge: {
    promptText:
      'Create a branch named experiment for trying out a new menu layout. Stay on main — just create the timeline.',
    startingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES } },
        experiment: { tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES } },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitBranchLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitBranchLesson } from './gitBranchLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git branch',
  'git branch weekend-menu',
  'git branch',
]

describe('gitBranchLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitBranchLesson.walkthrough,
        stepIndex,
        parsed.command,
      )
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('ends with weekend-menu at the same commit as main, HEAD unmoved', () => {
    let state = gitBranchLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.branches['weekend-menu']).toBe(state.branches['main'])
    expect(state.head).toEqual({ type: 'branch', branchName: 'main' })
  })
})

describe('gitBranchLesson challenge', () => {
  const challenge = gitBranchLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitBranchLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by creating the experiment branch', () => {
    const state = run(challenge.startingState, 'git branch experiment')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is also solved by checkout -b followed by switching back', () => {
    let state = run(challenge.startingState, 'git checkout -b experiment')
    expect(validateGoalState(state, challenge.target)).toBe(false)
    state = run(state, 'git switch main')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
```

- [ ] **Step 3: Register the lesson**

In `src/lesson-content/worlds.ts`: add `import { gitBranchLesson } from './lessons/gitBranchLesson'` and change world-2's `lessons: []` to `lessons: [gitBranchLesson]`.

In `src/lesson-content/index.ts`: add `export { gitBranchLesson } from './lessons/gitBranchLesson'`.

Note: `WorldListPage.test.tsx` asserts `'No lessons yet.'` appears exactly twice (Worlds 2 and 3). Registering the first World 2 lesson changes that to once — update that assertion from `toHaveLength(2)` to `toHaveLength(1)` as part of this task (the test encodes the old content state, not a behavior contract).

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (5 new tests; WorldListPage suite green after the assertion update).

```bash
git add src/lesson-content/lessons/gitBranchLesson.ts src/lesson-content/lessons/gitBranchLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts src/routes/WorldListPage.test.tsx
git commit -m "feat: author git branch lesson opening World 2"
```

---

## Task 2: git checkout / switch lesson (#18)

**Files:**
- Create: `src/lesson-content/lessons/gitCheckoutLesson.ts`
- Create: `src/lesson-content/lessons/gitCheckoutLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitCheckoutLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_WEEKEND = 'Espresso\nFilter coffee\nWeekend brunch\n'
const MENU_HOLIDAY = 'Espresso\nFilter coffee\nMulled wine\n'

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
  message: 'Try a weekend menu',
  timestamp: 2,
  tree: { 'menu.txt': MENU_WEEKEND },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: weekendCommit },
  branches: { main: baseCommit.id, 'weekend-menu': weekendCommit.id },
  stagingArea: { ...baseCommit.tree },
  workingDirectory: { ...baseCommit.tree },
}

const holidayCommit: Commit = {
  id: 'c3',
  parents: ['c1'],
  message: 'Draft the holiday menu',
  timestamp: 3,
  tree: { 'menu.txt': MENU_HOLIDAY },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c3: holidayCommit },
  branches: { main: baseCommit.id, 'holiday-menu': holidayCommit.id },
  stagingArea: { ...baseCommit.tree },
  workingDirectory: { ...baseCommit.tree },
}

export const gitCheckoutLesson: ConceptLesson = {
  id: 'git-checkout',
  worldId: 'world-2',
  title: 'git checkout / git switch',
  commandName: 'checkout',
  explainer: {
    explainerText:
      'git checkout moves HEAD — your "you are here" marker — to another branch, and your working directory reshapes itself to that timeline\'s contents. git switch is the modern, branches-only spelling of the same move, and checkout -b (or switch -c) creates a new branch and steps onto it in one go.',
    metaphorText:
      'Switching branches is stepping through a door into the alternate workshop: same building, but the benches rearrange themselves to exactly how that timeline left them.',
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'Two timelines exist here. See them — git branch.',
      accepted: [{ type: 'branch' }],
    },
    {
      narration:
        'Step into the other one — git checkout weekend-menu. Watch the HEAD label move in the graph, and menu.txt change under you.',
      accepted: [{ type: 'checkout', target: 'weekend-menu', createBranch: false }],
    },
    {
      narration:
        'This timeline has a save point main never made. See it — git log.',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        'Walk back with the modern spelling — git switch main. Same move, newer door.',
      accepted: [{ type: 'checkout', target: 'main', createBranch: false }],
    },
    {
      narration:
        'Now do both at once: create a timeline and step onto it — git checkout -b espresso-experiments (or git switch -c espresso-experiments).',
      accepted: [
        { type: 'checkout', target: 'espresso-experiments', createBranch: true },
      ],
    },
  ],
  challenge: {
    promptText:
      "The holiday-menu branch has a draft you want to build on — but not on that branch directly. End up on a new branch named spring-menu that starts from holiday-menu's latest save point. main must stay where it is.",
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU_V1 } },
        'holiday-menu': { tree: { 'menu.txt': MENU_HOLIDAY } },
        'spring-menu': { tree: { 'menu.txt': MENU_HOLIDAY } },
      },
      head: { type: 'branch', branchName: 'spring-menu' },
    },
  },
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitCheckoutLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitCheckoutLesson } from './gitCheckoutLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git branch',
  'git checkout weekend-menu',
  'git log',
  'git switch main',
  'git checkout -b espresso-experiments',
]

describe('gitCheckoutLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitCheckoutLesson.walkthrough,
        stepIndex,
        parsed.command,
      )
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('accepts git switch spellings for the checkout steps', () => {
    const viaSwitch = parseCommand('git switch weekend-menu')
    if (!viaSwitch.ok) throw new Error(viaSwitch.error)
    expect(
      advanceWalkthrough(gitCheckoutLesson.walkthrough, 1, viaSwitch.command)
        .outcome,
    ).toBe('matched')
  })

  it('ends on the new espresso-experiments branch at the base commit', () => {
    let state = gitCheckoutLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.head).toEqual({
      type: 'branch',
      branchName: 'espresso-experiments',
    })
    expect(state.branches['espresso-experiments']).toBe('c1')
    expect(state.workingDirectory).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\n',
    })
  })
})

describe('gitCheckoutLesson challenge', () => {
  const challenge = gitCheckoutLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitCheckoutLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by checkout then checkout -b', () => {
    let state = run(challenge.startingState, 'git checkout holiday-menu')
    state = run(state, 'git checkout -b spring-menu')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is solved by the switch spellings too', () => {
    let state = run(challenge.startingState, 'git switch holiday-menu')
    state = run(state, 'git switch -c spring-menu')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved by branching spring-menu off main', () => {
    const state = run(challenge.startingState, 'git checkout -b spring-menu')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
```

- [ ] **Step 3: Register the lesson**

`src/lesson-content/worlds.ts`: add `import { gitCheckoutLesson } from './lessons/gitCheckoutLesson'`; world-2 lessons → `[gitBranchLesson, gitCheckoutLesson]`.

`src/lesson-content/index.ts`: add `export { gitCheckoutLesson } from './lessons/gitCheckoutLesson'`.

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (7 new tests).

```bash
git add src/lesson-content/lessons/gitCheckoutLesson.ts src/lesson-content/lessons/gitCheckoutLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts
git commit -m "feat: author git checkout/switch lesson"
```

---

## Task 3: git merge lesson (#19)

**Files:**
- Create: `src/lesson-content/lessons/gitMergeLesson.ts`
- Create: `src/lesson-content/lessons/gitMergeLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitMergeLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_WEEKEND = 'Espresso\nFilter coffee\nWeekend brunch\n'
const MENU_WINTER = 'Espresso\nFilter coffee\nHot chocolate\n'
const MENU_HOLIDAY = 'Espresso\nFilter coffee\nMulled wine\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'
const RECIPES_V2 = 'Espresso: 18g in, 36g out, 27s\n'
const RECIPES_V3 = 'Espresso: 20g in, 40g out\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
}

const recipesUpdateCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Dial in the espresso timing',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V2 },
}

const weekendMenuCommit: Commit = {
  id: 'c3',
  parents: ['c1'],
  message: 'Add weekend brunch',
  timestamp: 3,
  tree: { 'menu.txt': MENU_WEEKEND, 'recipes.txt': RECIPES_V1 },
}

const priceHikeCommit: Commit = {
  id: 'c4',
  parents: ['c1'],
  message: 'Bigger doses',
  timestamp: 4,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V3 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    c1: baseCommit,
    c2: recipesUpdateCommit,
    c3: weekendMenuCommit,
    c4: priceHikeCommit,
  },
  branches: {
    main: baseCommit.id,
    'recipes-update': recipesUpdateCommit.id,
    'weekend-menu': weekendMenuCommit.id,
    'price-hike': priceHikeCommit.id,
  },
  stagingArea: { ...baseCommit.tree },
  workingDirectory: { ...baseCommit.tree },
}

const challengeBaseCommit: Commit = {
  id: 'cb',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const challengeWinterCommit: Commit = {
  id: 'cw',
  parents: ['cb'],
  message: 'Winter menu',
  timestamp: 2,
  tree: { 'menu.txt': MENU_WINTER },
}

const challengeHolidayCommit: Commit = {
  id: 'ch',
  parents: ['cb'],
  message: 'Holiday menu',
  timestamp: 3,
  tree: { 'menu.txt': MENU_HOLIDAY },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    cb: challengeBaseCommit,
    cw: challengeWinterCommit,
    ch: challengeHolidayCommit,
  },
  branches: { main: challengeWinterCommit.id, 'holiday-menu': challengeHolidayCommit.id },
  stagingArea: { ...challengeWinterCommit.tree },
  workingDirectory: { ...challengeWinterCommit.tree },
}

export const gitMergeLesson: ConceptLesson = {
  id: 'git-merge',
  worldId: 'world-2',
  title: 'git merge',
  commandName: 'merge',
  explainer: {
    explainerText:
      "git merge brings another branch's work into yours. Three things can happen: a fast-forward (your branch was simply behind, so it catches up), a merge commit (both sides changed different things — git combines them into a commit with two parents), or a conflict (both sides changed the same thing — git stops and asks you to choose).",
    metaphorText:
      'Merging is weaving two timelines back into one rope. A conflict is two writers editing the same sentence of the story — git refuses to guess, and someone has to pick the final wording.',
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        'Three branches split off main while you were away. Start easy: git merge recipes-update.',
      accepted: [{ type: 'merge', branchName: 'recipes-update' }],
    },
    {
      narration:
        'Fast-forward: main was simply behind, so it caught up — no new commit. Check with git log.',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        'Now a real weave: weekend-menu changed a different file than we did. Run git merge weekend-menu.',
      accepted: [{ type: 'merge', branchName: 'weekend-menu' }],
    },
    {
      narration:
        'A merge commit with two parents appeared — git combined both changes itself. One branch left: git merge price-hike.',
      accepted: [{ type: 'merge', branchName: 'price-hike' }],
    },
    {
      narration:
        'CONFLICT: both timelines rewrote recipes.txt. Git wrote both versions into the file between <<<<<<< and >>>>>>> markers. See where things stand — git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'recipes.txt is conflicted. Keep our espresso timing — git checkout --ours recipes.txt (git checkout --theirs would take the other side instead).',
      accepted: [{ type: 'checkout-side', side: 'ours', filePaths: ['recipes.txt'] }],
    },
    {
      narration: 'Mark it resolved by staging it — git add recipes.txt.',
      accepted: [
        { type: 'add', filePaths: ['recipes.txt'] },
        { type: 'add', filePaths: ['.'] },
      ],
    },
    {
      narration:
        'Finish the weave — git commit -m "Merge price-hike". (If a merge ever goes sideways, git merge --abort rewinds to before it started.)',
      accepted: [{ type: 'commit', message: 'Merge price-hike' }],
    },
  ],
  challenge: {
    promptText:
      'The holiday-menu branch and main have both rewritten menu.txt since they split. Merge holiday-menu into main and resolve the conflict keeping the holiday version, then finish the merge with any commit message. If it goes wrong, git merge --abort resets the attempt.',
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU_HOLIDAY } },
        'holiday-menu': { tree: { 'menu.txt': MENU_HOLIDAY } },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitMergeLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitMergeLesson } from './gitMergeLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git merge recipes-update',
  'git log',
  'git merge weekend-menu',
  'git merge price-hike',
  'git status',
  'git checkout --ours recipes.txt',
  'git add recipes.txt',
  'git commit -m "Merge price-hike"',
]

describe('gitMergeLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitMergeLesson.walkthrough,
        stepIndex,
        parsed.command,
      )
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('replays through ff, clean 3-way, and a resolved conflict', () => {
    let state = gitMergeLesson.walkthroughStartingState

    state = run(state, 'git merge recipes-update')
    expect(state.branches['main']).toBe('c2')

    state = run(state, 'git merge weekend-menu')
    const threeWayTip = state.commits[state.branches['main']]
    expect(threeWayTip.parents).toEqual(['c2', 'c3'])

    state = run(state, 'git merge price-hike')
    expect(state.mergeConflict).toBeDefined()
    expect(state.mergeConflict?.conflictedPaths).toEqual(['recipes.txt'])

    state = run(state, 'git checkout --ours recipes.txt')
    state = run(state, 'git add recipes.txt')
    state = run(state, 'git commit -m "Merge price-hike"')

    expect(state.mergeConflict).toBeUndefined()
    const finalTip = state.commits[state.branches['main']]
    expect(finalTip.parents).toEqual([threeWayTip.id, 'c4'])
    expect(finalTip.tree).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\nWeekend brunch\n',
      'recipes.txt': 'Espresso: 18g in, 36g out, 27s\n',
    })
  })
})

describe('gitMergeLesson challenge', () => {
  const challenge = gitMergeLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitMergeLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('starts with a genuine conflict', () => {
    const state = run(challenge.startingState, 'git merge holiday-menu')
    expect(state.mergeConflict?.conflictedPaths).toEqual(['menu.txt'])
  })

  it('is solved by resolving with --theirs and committing', () => {
    let state = run(challenge.startingState, 'git merge holiday-menu')
    state = run(state, 'git checkout --theirs menu.txt')
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Bring in the holiday menu"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved by resolving with --ours', () => {
    let state = run(challenge.startingState, 'git merge holiday-menu')
    state = run(state, 'git checkout --ours menu.txt')
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Keep winter"')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })

  it('stays recoverable via git merge --abort', () => {
    let state = run(challenge.startingState, 'git merge holiday-menu')
    state = run(state, 'git merge --abort')
    expect(state.mergeConflict).toBeUndefined()
    state = run(state, 'git merge holiday-menu')
    state = run(state, 'git checkout --theirs menu.txt')
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Second try"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
```

- [ ] **Step 3: Register the lesson**

`src/lesson-content/worlds.ts`: add `import { gitMergeLesson } from './lessons/gitMergeLesson'`; world-2 lessons → `[gitBranchLesson, gitCheckoutLesson, gitMergeLesson]`.

`src/lesson-content/index.ts`: add `export { gitMergeLesson } from './lessons/gitMergeLesson'`.

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (7 new tests).

```bash
git add src/lesson-content/lessons/gitMergeLesson.ts src/lesson-content/lessons/gitMergeLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts
git commit -m "feat: author git merge lesson with conflict-resolution walkthrough"
```

---

## Not in scope

- Rebase, branch deletion, detached-HEAD lesson content, multi-file conflicts.
- Engine/parser/validation/UI changes (all landed by the World 2 engine plan).

## Verification

1. `pnpm exec vitest run` / `pnpm exec tsc -b` / `pnpm exec eslint .` — clean; World 2 lists 3 lessons.
2. Batched e2e: play all three World 2 lessons in the browser, including the full conflict-resolution walkthrough and the `--theirs` challenge.
