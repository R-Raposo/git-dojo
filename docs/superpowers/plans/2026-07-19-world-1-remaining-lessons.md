# World 1 Remaining Lessons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement issues #12–#15 — the `git commit`, `git status`, `git log`, and `git diff` Concept Lessons — as pure content against the existing schema.

**Architecture:** Four independent content tasks, one per lesson, each registering its lesson in `WORLDS`/the barrel and carrying its own content-integrity tests. No engine/parser/validation/UI changes anywhere. Tasks may run in any order but are written in pedagogical order (commit → status → log → diff).

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies.

**Spec:** `docs/superpowers/specs/2026-07-19-world-1-remaining-lessons-design.md`

## Global Constraints

- Content-only: if a task seems to need a source change outside `src/lesson-content/`, stop — the design is wrong.
- Hand-authored commit ids/timestamps in fixtures; never `crypto.randomUUID()`/`Date.now()`.
- Walkthrough commit steps state the exact message in the narration (exact-match validator); challenge targets never constrain messages.
- Lesson order in `WORLDS[0].lessons` after this plan: `[gitInitLesson, gitAddLesson, gitCommitLesson, gitStatusLesson, gitLogLesson, gitDiffLesson]`.
- `log` and `diff` lessons have **no** challenge (read-only commands — issue-#30 precedent); `commit` and `status` do.
- PATH prefix for every shell command (node/pnpm not on PATH):
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`

---

## Task 1: git commit lesson (#12)

**Files:**
- Create: `src/lesson-content/lessons/gitCommitLesson.ts`
- Create: `src/lesson-content/lessons/gitCommitLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts` (import + array entry)
- Modify: `src/lesson-content/index.ts` (export line)

**Interfaces:**
- Consumes: `ConceptLesson`, `createEmptyRepo`, `RepoState` — all existing.
- Produces: `gitCommitLesson: ConceptLesson` (`id: 'git-commit'`), listed third in world-1.

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitCommitLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'
const SPECIALS = "Today's special: cardamom bun\n"

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  stagingArea: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
  workingDirectory: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  workingDirectory: { 'menu.txt': MENU, 'specials.txt': SPECIALS },
}

export const gitCommitLesson: ConceptLesson = {
  id: 'git-commit',
  worldId: 'world-1',
  title: 'git commit',
  commandName: 'commit',
  explainer: {
    explainerText:
      'Staging chooses what goes into the snapshot; git commit takes it. A commit is a permanent save point: the staged contents, a message describing them, and a link to the save point before it.',
    metaphorText:
      "A commit is a save point in a game. Once it's written, you can always get back to it — the truck leaves the loading dock, and the shipment is on the record for good.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        'Two files are already sitting on the dock, staged and ready. Check with git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'Ship them — take the snapshot with git commit -m "First save". The message is how future-you finds this save point.',
      accepted: [{ type: 'commit', message: 'First save' }],
    },
    {
      narration:
        "It's on the record. See your save point with git log.",
      accepted: [{ type: 'log' }],
    },
  ],
  challenge: {
    promptText:
      'A fresh repository with two brand-new files: menu.txt and specials.txt. Make your first save point containing both of them — any message you like. Remember: only what you stage goes in.',
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU, 'specials.txt': SPECIALS } },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitCommitLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitCommitLesson } from './gitCommitLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git status',
  'git commit -m "First save"',
  'git log',
]

describe('gitCommitLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitCommitLesson.walkthrough,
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

  it('produces one commit on main whose tree matches the staged files', () => {
    let state = gitCommitLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    const tipId = state.branches['main']
    expect(tipId).toBeDefined()
    expect(state.commits[tipId].tree).toEqual(
      gitCommitLesson.walkthroughStartingState.stagingArea,
    )
    expect(state.commits[tipId].message).toBe('First save')
  })
})

describe('gitCommitLesson challenge', () => {
  const challenge = gitCommitLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitCommitLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by staging everything and committing with any message', () => {
    let state = run(challenge.startingState, 'git add .')
    state = run(state, 'git commit -m "Open for business"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved by committing only one of the two files', () => {
    let state = run(challenge.startingState, 'git add menu.txt')
    state = run(state, 'git commit -m "Just the menu"')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
```

- [ ] **Step 3: Register the lesson**

In `src/lesson-content/worlds.ts`, add after the `gitAddLesson` import:

```ts
import { gitCommitLesson } from './lessons/gitCommitLesson'
```

and change world-1's lessons array to:

```ts
    lessons: [gitInitLesson, gitAddLesson, gitCommitLesson],
```

In `src/lesson-content/index.ts`, after the `gitAddLesson` export:

```ts
export { gitCommitLesson } from './lessons/gitCommitLesson'
```

- [ ] **Step 4: Run the tests, full suite, lint, typecheck**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitCommitLesson.test.ts`
Expected: PASS (5 tests). If not, fix the lesson data, not the tests.

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitCommitLesson.ts src/lesson-content/lessons/gitCommitLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts
git commit -m "feat: author git commit lesson with first-save challenge"
```

---

## Task 2: git status lesson (#13)

**Files:**
- Create: `src/lesson-content/lessons/gitStatusLesson.ts`
- Create: `src/lesson-content/lessons/gitStatusLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`

**Interfaces:**
- Consumes: existing schema, Task 3 of the git-add plan's `stagingArea` target field.
- Produces: `gitStatusLesson: ConceptLesson` (`id: 'git-status'`), listed fourth in world-1.

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitStatusLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const PRICES = 'Espresso: 2.50\nFilter coffee: 2.00\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'
const SPECIALS = "Today's special: cardamom bun\n"

const baselineCommit: Commit = {
  id: 'baseline',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'prices.txt': PRICES },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: {
    'menu.txt': MENU_V1,
    'prices.txt': PRICES,
    'recipes.txt': RECIPES,
  },
  workingDirectory: {
    'menu.txt': MENU_V2,
    'prices.txt': PRICES,
    'recipes.txt': RECIPES,
    'specials.txt': SPECIALS,
  },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: {
    'menu.txt': MENU_V1,
    'prices.txt': PRICES,
    'recipes.txt': RECIPES,
  },
  workingDirectory: {
    'menu.txt': MENU_V2,
    'prices.txt': PRICES,
    'recipes.txt': RECIPES,
    'specials.txt': SPECIALS,
  },
}

const CHALLENGE_CLEAN_TREE = {
  'menu.txt': MENU_V2,
  'prices.txt': PRICES,
  'recipes.txt': RECIPES,
  'specials.txt': SPECIALS,
}

export const gitStatusLesson: ConceptLesson = {
  id: 'git-status',
  worldId: 'world-1',
  title: 'git status',
  commandName: 'status',
  explainer: {
    explainerText:
      'git status answers "where is everything right now?" Every file is in one of four states: untracked (Git has never been told about it), modified (changed since it was last staged), staged (on the dock, going into the next commit), or clean (identical to the last save — status stays quiet about those).',
    metaphorText:
      "It's the packing checklist for the loading dock: before anything ships, you check what's new on the workshop floor, what's been changed since you packed it, and what's already boxed up on the dock.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        'This repository is mid-workday. Run git status and read the checklist.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "Three states at once: menu.txt is modified (changed since it was staged), recipes.txt is staged (on the dock), specials.txt is untracked (new on the floor) — and prices.txt is clean, so it isn't listed at all. Put the new menu on the dock: git add menu.txt.",
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Check the list again — git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'menu.txt moved to staged. Ship everything on the dock: git commit -m "Ship the dock".',
      accepted: [{ type: 'commit', message: 'Ship the dock' }],
    },
    {
      narration:
        'One last check — git status. Only untracked specials.txt is left; everything else is saved and clean.',
      accepted: [{ type: 'status' }],
    },
  ],
  challenge: {
    promptText:
      "Something's out of sync in this repository, but nobody will tell you what. Use git status to find out, then get every file saved — status should end up reporting a completely clean tree.",
    startingState: challengeStartingState,
    target: {
      branches: { main: { tree: CHALLENGE_CLEAN_TREE } },
      head: { type: 'branch', branchName: 'main' },
      stagingArea: CHALLENGE_CLEAN_TREE,
    },
  },
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitStatusLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { status } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitStatusLesson } from './gitStatusLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git status',
  'git add menu.txt',
  'git status',
  'git commit -m "Ship the dock"',
  'git status',
]

describe('gitStatusLesson walkthrough', () => {
  it('starts with all three visible states present at once', () => {
    const statuses = status(gitStatusLesson.walkthroughStartingState)
    expect(statuses['menu.txt']).toBe('modified')
    expect(statuses['recipes.txt']).toBe('staged')
    expect(statuses['specials.txt']).toBe('untracked')
    expect(statuses['prices.txt']).toBe('committed')
  })

  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitStatusLesson.walkthrough,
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

  it('ends with only specials.txt untracked after the canonical replay', () => {
    let state = gitStatusLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    const statuses = status(state)
    expect(statuses['specials.txt']).toBe('untracked')
    expect(statuses['menu.txt']).toBe('committed')
    expect(statuses['recipes.txt']).toBe('committed')
    expect(statuses['prices.txt']).toBe('committed')
  })
})

describe('gitStatusLesson challenge', () => {
  const challenge = gitStatusLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitStatusLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by staging everything and committing', () => {
    let state = run(challenge.startingState, 'git add .')
    state = run(state, 'git commit -m "Clean up"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
    const statuses = status(state)
    for (const fileStatus of Object.values(statuses)) {
      expect(fileStatus).toBe('committed')
    }
  })

  it('is not solved by committing without staging the untracked file', () => {
    let state = run(challenge.startingState, 'git add menu.txt')
    state = run(state, 'git commit -m "Partial"')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
```

- [ ] **Step 3: Register the lesson**

`src/lesson-content/worlds.ts`: add `import { gitStatusLesson } from './lessons/gitStatusLesson'` and extend world-1's array to `[gitInitLesson, gitAddLesson, gitCommitLesson, gitStatusLesson]`.

`src/lesson-content/index.ts`: add `export { gitStatusLesson } from './lessons/gitStatusLesson'`.

- [ ] **Step 4: Run the tests, full suite, lint, typecheck**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitStatusLesson.test.ts`
Expected: PASS (6 tests).

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitStatusLesson.ts src/lesson-content/lessons/gitStatusLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts
git commit -m "feat: author git status lesson with clean-tree challenge"
```

---

## Task 3: git log lesson (#14)

**Files:**
- Create: `src/lesson-content/lessons/gitLogLesson.ts`
- Create: `src/lesson-content/lessons/gitLogLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`

**Interfaces:**
- Produces: `gitLogLesson: ConceptLesson` (`id: 'git-log'`, **no challenge**), listed fifth in world-1.

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitLogLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'
const SPECIALS = "Today's special: cardamom bun\n"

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

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: firstCommit, c2: secondCommit },
  branches: { main: secondCommit.id },
  stagingArea: {
    'menu.txt': MENU,
    'recipes.txt': RECIPES,
    'specials.txt': SPECIALS,
  },
  workingDirectory: {
    'menu.txt': MENU,
    'recipes.txt': RECIPES,
    'specials.txt': SPECIALS,
  },
}

export const gitLogLesson: ConceptLesson = {
  id: 'git-log',
  worldId: 'world-1',
  title: 'git log',
  commandName: 'log',
  explainer: {
    explainerText:
      'git log lists your save points, newest first. Each entry is one commit: its identifier and the message that was written when it was saved. It reads history — it never changes anything.',
    metaphorText:
      "It's the shipping ledger: a record of every truck that ever left the dock, in order, with what the shipping note said. Flip it open any time; nothing in the warehouse moves.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        'This repository already has some history. Open the ledger — run git log.',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        "Two save points, newest first. There's a staged change waiting — write a new entry with git commit -m \"Add the specials\".",
      accepted: [{ type: 'commit', message: 'Add the specials' }],
    },
    {
      narration:
        'Read the ledger again — git log. Three entries now, and the newest one is yours.',
      accepted: [{ type: 'log' }],
    },
  ],
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitLogLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { log } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough } from '../../validation'
import { gitLogLesson } from './gitLogLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git log',
  'git commit -m "Add the specials"',
  'git log',
]

describe('gitLogLesson', () => {
  it('has no challenge — log is read-only', () => {
    expect(gitLogLesson.challenge).toBeUndefined()
  })

  it('starts with exactly two commits of history', () => {
    expect(log(gitLogLesson.walkthroughStartingState)).toHaveLength(2)
  })

  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitLogLesson.walkthrough,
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

  it('ends with three commits, newest being the walkthrough commit', () => {
    let state = gitLogLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    const entries = log(state)
    expect(entries).toHaveLength(3)
    expect(entries[0].message).toBe('Add the specials')
  })
})
```

- [ ] **Step 3: Register the lesson**

`src/lesson-content/worlds.ts`: add `import { gitLogLesson } from './lessons/gitLogLesson'` and extend world-1's array to `[gitInitLesson, gitAddLesson, gitCommitLesson, gitStatusLesson, gitLogLesson]`.

`src/lesson-content/index.ts`: add `export { gitLogLesson } from './lessons/gitLogLesson'`.

- [ ] **Step 4: Run the tests, full suite, lint, typecheck**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitLogLesson.test.ts`
Expected: PASS (4 tests).

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitLogLesson.ts src/lesson-content/lessons/gitLogLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts
git commit -m "feat: author git log lesson (walkthrough-only)"
```

---

## Task 4: git diff lesson (#15)

**Files:**
- Create: `src/lesson-content/lessons/gitDiffLesson.ts`
- Create: `src/lesson-content/lessons/gitDiffLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`

**Interfaces:**
- Produces: `gitDiffLesson: ConceptLesson` (`id: 'git-diff'`, **no challenge**), listed sixth in world-1.

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitDiffLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'

const baselineCommit: Commit = {
  id: 'baseline',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: { ...baselineCommit.tree },
  workingDirectory: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES },
}

export const gitDiffLesson: ConceptLesson = {
  id: 'git-diff',
  worldId: 'world-1',
  title: 'git diff',
  commandName: 'diff',
  explainer: {
    explainerText:
      'git status tells you which files changed; git diff shows what changed inside them — the difference between your working directory and the staging area. Like status, it only reads: nothing moves.',
    metaphorText:
      "It's holding the box up against the packing list: before anything goes on the dock, you compare what's in your hands with what the list says — and spot every difference.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        "You've edited the menu since it was last staged. See the difference — run git diff.",
      accepted: [{ type: 'diff' }],
    },
    {
      narration:
        'menu.txt differs from what is on the dock. Happy with the change? Stage it — git add menu.txt.',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration:
        'Compare again — git diff. No differences: the workshop matches the dock.',
      accepted: [{ type: 'diff' }],
    },
    {
      narration:
        "Careful, though — a clean diff doesn't mean saved. Run git status: menu.txt is staged, still waiting for a commit.",
      accepted: [{ type: 'status' }],
    },
  ],
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitDiffLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { diff, status } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough } from '../../validation'
import { gitDiffLesson } from './gitDiffLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git diff',
  'git add menu.txt',
  'git diff',
  'git status',
]

describe('gitDiffLesson', () => {
  it('has no challenge — diff is read-only', () => {
    expect(gitDiffLesson.challenge).toBeUndefined()
  })

  it('starts with exactly one modified file visible to diff', () => {
    const diffs = diff(gitDiffLesson.walkthroughStartingState)
    expect(diffs).toHaveLength(1)
    expect(diffs[0].path).toBe('menu.txt')
    expect(diffs[0].status).toBe('modified')
  })

  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitDiffLesson.walkthrough,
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

  it('ends with a clean diff but a staged, uncommitted menu.txt', () => {
    let state = gitDiffLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(diff(state)).toHaveLength(0)
    expect(status(state)['menu.txt']).toBe('staged')
  })
})
```

- [ ] **Step 3: Register the lesson**

`src/lesson-content/worlds.ts`: add `import { gitDiffLesson } from './lessons/gitDiffLesson'` and extend world-1's array to `[gitInitLesson, gitAddLesson, gitCommitLesson, gitStatusLesson, gitLogLesson, gitDiffLesson]`.

`src/lesson-content/index.ts`: add `export { gitDiffLesson } from './lessons/gitDiffLesson'`.

- [ ] **Step 4: Run the tests, full suite, lint, typecheck**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitDiffLesson.test.ts`
Expected: PASS (4 tests).

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitDiffLesson.ts src/lesson-content/lessons/gitDiffLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts
git commit -m "feat: author git diff lesson (walkthrough-only)"
```

---

## Not in scope

- Any change outside `src/lesson-content/` (and these docs).
- Challenges for `log`/`diff` (read-only commands — recorded decision).
- Metaphor illustrations, UI changes, locking.

## Verification

1. `pnpm exec vitest run` — all suites pass; World 1 has 6 registered lessons.
2. `pnpm exec tsc -b` and `pnpm exec eslint .` — clean.
3. End-to-end (batched with the rest of the lesson-batch branch): `/` lists all six World 1 lessons; each is playable start to finish; completing each shows its ✓ on return to `/`.
