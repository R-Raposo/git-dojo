# World 3 Lessons Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement issues #21–#25 — the `git remote`, `git clone`, `git push`, `git pull`, `git fetch` Concept Lessons — as pure content, completing World 3 and the MVP's three-world scope.

**Architecture:** Five content tasks in pedagogical order. **Hard dependency:** the World 3 engine plan (`2026-07-19-world-3-engine.md`) must be fully implemented first.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies.

**Spec:** `docs/superpowers/specs/2026-07-19-world-3-lessons-design.md`

## Global Constraints

- Content-only (files under `src/lesson-content/` plus these docs).
- Every fixture with a remote hand-constructs `remotes: { origin: { commits, branches } }` directly — never by chaining engine calls in the fixture file.
- URL used everywhere: `https://cafe.example/menu.git` (cosmetic, discarded by the parser).
- Lesson order in `WORLDS[2].lessons` after this plan: `[gitRemoteLesson, gitCloneLesson, gitPushLesson, gitPullLesson, gitFetchLesson]`.
- PATH prefix for every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`

---

## Task 1: git remote lesson (#21)

**Files:**
- Create: `src/lesson-content/lessons/gitRemoteLesson.ts`, `gitRemoteLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitRemoteLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const URL = 'https://cafe.example/menu.git'

const walkthroughStartingState: RepoState = createEmptyRepo()

const originCommit: Commit = {
  id: 'origin-c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  remotes: {
    origin: {
      commits: { [originCommit.id]: originCommit },
      branches: { main: originCommit.id },
    },
  },
}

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
    promptText:
      "Head office's mailbox is reachable at https://cafe.example/menu.git and already has history. Register it as origin, then bring that history down so your repository matches it.",
    startingState: challengeStartingState,
    target: {
      branches: { main: { tree: { 'menu.txt': MENU } } },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitRemoteLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitRemoteLesson } from './gitRemoteLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git remote',
  'git remote add origin https://cafe.example/menu.git',
  'git remote',
]

describe('gitRemoteLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitRemoteLesson.walkthrough,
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

  it('ends with origin registered and empty', () => {
    let state = gitRemoteLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.remotes['origin']).toEqual({ commits: {}, branches: {} })
  })
})

describe('gitRemoteLesson challenge', () => {
  const challenge = gitRemoteLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitRemoteLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by registering origin and cloning', () => {
    let state = run(
      challenge.startingState,
      'git remote add origin https://cafe.example/menu.git',
    )
    state = run(state, 'git clone')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
```

- [ ] **Step 3: Register the lesson**

`src/lesson-content/worlds.ts`: add `import { gitRemoteLesson } from './lessons/gitRemoteLesson'`; change world-3's `lessons: []` to `lessons: [gitRemoteLesson]`.

`src/lesson-content/index.ts`: add `export { gitRemoteLesson } from './lessons/gitRemoteLesson'`.

Note: as in the World 2 branch-lesson task, `WorldListPage.test.tsx`'s `'No lessons yet.'` count assertion needs updating — from whatever the World 2 lessons plan left it at, subtract one more for World 3's first lesson.

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (5 new tests).

```bash
git add src/lesson-content/lessons/gitRemoteLesson.ts src/lesson-content/lessons/gitRemoteLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts src/routes/WorldListPage.test.tsx
git commit -m "feat: author git remote lesson opening World 3"
```

---

## Task 2: git clone lesson (#22)

**Files:**
- Create: `src/lesson-content/lessons/gitCloneLesson.ts`, `gitCloneLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitCloneLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'
const SPECIALS = "Today's special: cardamom bun\n"

const walkthroughFirstCommit: Commit = {
  id: 'origin-c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const walkthroughSecondCommit: Commit = {
  id: 'origin-c2',
  parents: ['origin-c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  remotes: {
    origin: {
      commits: { 'origin-c1': walkthroughFirstCommit, 'origin-c2': walkthroughSecondCommit },
      branches: { main: walkthroughSecondCommit.id },
    },
  },
}

const challengeFirstCommit: Commit = {
  id: 'origin-c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const challengeSecondCommit: Commit = {
  id: 'origin-c2',
  parents: ['origin-c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const challengeThirdCommit: Commit = {
  id: 'origin-c3',
  parents: ['origin-c2'],
  message: "Add today's special",
  timestamp: 3,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES, 'specials.txt': SPECIALS },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  remotes: {
    origin: {
      commits: {
        'origin-c1': challengeFirstCommit,
        'origin-c2': challengeSecondCommit,
        'origin-c3': challengeThirdCommit,
      },
      branches: { main: challengeThirdCommit.id },
    },
  },
}

export const gitCloneLesson: ConceptLesson = {
  id: 'git-clone',
  worldId: 'world-3',
  title: 'git clone',
  commandName: 'clone',
  explainer: {
    explainerText:
      "git clone downloads a remote's entire history into a brand-new, empty local repository in a single step: it registers the remote, copies every commit, and checks out its default branch, all at once. It only works into a repository with no commits of its own yet.",
    metaphorText:
      "It's bringing home a full photocopy of head office's ledger for a brand-new desk — every page, in order, ready to keep working from.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        "Register head office's mailbox — git remote add origin https://cafe.example/menu.git. Clone needs somewhere to clone from.",
      accepted: [{ type: 'remote', addName: 'origin' }],
    },
    {
      narration: 'Now copy its whole history — git clone.',
      accepted: [{ type: 'clone' }],
    },
    {
      narration: 'Check your ledger — git log. Both of head office\'s save points are now yours.',
      accepted: [{ type: 'log' }],
    },
  ],
  challenge: {
    promptText:
      "head office's mailbox at https://cafe.example/menu.git has three save points, including today's special. Get a full local copy that matches it exactly.",
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES, 'specials.txt': SPECIALS },
        },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitCloneLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitCloneLesson } from './gitCloneLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git remote add origin https://cafe.example/menu.git',
  'git clone',
  'git log',
]

describe('gitCloneLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitCloneLesson.walkthrough,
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

  it('ends with both origin commits present locally', () => {
    let state = gitCloneLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(Object.keys(state.commits).sort()).toEqual(['origin-c1', 'origin-c2'])
    expect(state.branches['main']).toBe('origin-c2')
  })
})

describe('gitCloneLesson challenge', () => {
  const challenge = gitCloneLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitCloneLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by cloning', () => {
    const state = run(challenge.startingState, 'git clone')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
```

- [ ] **Step 3: Register the lesson**

`src/lesson-content/worlds.ts`: add `import { gitCloneLesson } from './lessons/gitCloneLesson'`; world-3 lessons → `[gitRemoteLesson, gitCloneLesson]`.

`src/lesson-content/index.ts`: add `export { gitCloneLesson } from './lessons/gitCloneLesson'`.

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (5 new tests).

```bash
git add src/lesson-content/lessons/gitCloneLesson.ts src/lesson-content/lessons/gitCloneLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts
git commit -m "feat: author git clone lesson"
```

---

## Task 3: git push lesson (#23)

**Files:**
- Create: `src/lesson-content/lessons/gitPushLesson.ts`, `gitPushLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitPushLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const MENU_V3 = 'Espresso\nFilter coffee\nFlat white\nCold brew\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const localCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: localCommit },
  branches: { main: localCommit.id },
  stagingArea: { ...localCommit.tree },
  workingDirectory: { ...localCommit.tree },
  remoteTrackingBranches: { 'origin/main': baseCommit.id },
  remotes: {
    origin: {
      commits: { c1: baseCommit },
      branches: { main: baseCommit.id },
    },
  },
}

const challengeSecondCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const challengeThirdCommit: Commit = {
  id: 'c3',
  parents: ['c2'],
  message: 'Add cold brew',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V3 },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: challengeSecondCommit, c3: challengeThirdCommit },
  branches: { main: challengeThirdCommit.id },
  stagingArea: { ...challengeThirdCommit.tree },
  workingDirectory: { ...challengeThirdCommit.tree },
  remoteTrackingBranches: { 'origin/main': baseCommit.id },
  remotes: {
    origin: {
      commits: { c1: baseCommit },
      branches: { main: baseCommit.id },
    },
  },
}

export const gitPushLesson: ConceptLesson = {
  id: 'git-push',
  worldId: 'world-3',
  title: 'git push',
  commandName: 'push',
  explainer: {
    explainerText:
      "git push sends your local commits to the remote, moving its branch to match yours — the remote learns about work it didn't have. It only succeeds if the remote is a straight ancestor of what you're sending; if it isn't, push is rejected and you fetch or pull first.",
    metaphorText:
      "It's dropping a filled-in ledger page into the shared mailbox for head office to file — as long as nobody else's page is already sitting where yours would go.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'You added a flat white locally. Check the state — git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration: "Ship it to head office — git push.",
      accepted: [{ type: 'push' }],
    },
    {
      narration: 'Push again — git push. Nothing new to send, so nothing happens.',
      accepted: [{ type: 'push' }],
    },
  ],
  challenge: {
    promptText:
      'Two new save points exist only on your laptop. Send them to origin so head office is caught up.',
    startingState: challengeStartingState,
    target: {
      branches: { main: { tree: { 'menu.txt': MENU_V3 } } },
      head: { type: 'branch', branchName: 'main' },
      remoteBranches: { 'origin/main': { tree: { 'menu.txt': MENU_V3 } } },
    },
  },
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitPushLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitPushLesson } from './gitPushLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = ['git status', 'git push', 'git push']

describe('gitPushLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(gitPushLesson.walkthrough, stepIndex, parsed.command)
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('ends with origin matching the local branch', () => {
    let state = gitPushLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.remotes['origin'].branches['main']).toBe(state.branches['main'])
  })
})

describe('gitPushLesson challenge', () => {
  const challenge = gitPushLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitPushLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by pushing', () => {
    const state = run(challenge.startingState, 'git push')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
```

- [ ] **Step 3: Register the lesson**

`src/lesson-content/worlds.ts`: add `import { gitPushLesson } from './lessons/gitPushLesson'`; world-3 lessons → `[gitRemoteLesson, gitCloneLesson, gitPushLesson]`.

`src/lesson-content/index.ts`: add `export { gitPushLesson } from './lessons/gitPushLesson'`.

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (5 new tests).

```bash
git add src/lesson-content/lessons/gitPushLesson.ts src/lesson-content/lessons/gitPushLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts
git commit -m "feat: author git push lesson"
```

---

## Task 4: git pull lesson (#24)

**Files:**
- Create: `src/lesson-content/lessons/gitPullLesson.ts`, `gitPullLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitPullLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_BASE = 'Espresso\nFilter coffee\n'
const MENU_LOCAL = 'Espresso\nFilter coffee\nOat milk available\n'
const MENU_REMOTE = 'Espresso\nFilter coffee\nFlat white\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_BASE },
}

const localCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Note oat milk',
  timestamp: 2,
  tree: { 'menu.txt': MENU_LOCAL },
}

const remoteCommit: Commit = {
  id: 'r2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 3,
  tree: { 'menu.txt': MENU_REMOTE },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: localCommit },
  branches: { main: localCommit.id },
  stagingArea: { ...localCommit.tree },
  workingDirectory: { ...localCommit.tree },
  remoteTrackingBranches: { 'origin/main': baseCommit.id },
  remotes: {
    origin: {
      commits: { c1: baseCommit, r2: remoteCommit },
      branches: { main: remoteCommit.id },
    },
  },
}

const recipesBaseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_BASE, 'recipes.txt': 'Espresso: 18g in, 36g out\n' },
}

const challengeLocalCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_REMOTE, 'recipes.txt': 'Espresso: 18g in, 36g out\n' },
}

const challengeRemoteCommit: Commit = {
  id: 'r2',
  parents: ['c1'],
  message: 'Update espresso recipe',
  timestamp: 3,
  tree: {
    'menu.txt': MENU_BASE,
    'recipes.txt': 'Espresso: 18g in, 36g out, 27s\n',
  },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: recipesBaseCommit, c2: challengeLocalCommit },
  branches: { main: challengeLocalCommit.id },
  stagingArea: { ...challengeLocalCommit.tree },
  workingDirectory: { ...challengeLocalCommit.tree },
  remoteTrackingBranches: { 'origin/main': recipesBaseCommit.id },
  remotes: {
    origin: {
      commits: { c1: recipesBaseCommit, r2: challengeRemoteCommit },
      branches: { main: challengeRemoteCommit.id },
    },
  },
}

export const gitPullLesson: ConceptLesson = {
  id: 'git-pull',
  worldId: 'world-3',
  title: 'git pull',
  commandName: 'pull',
  explainer: {
    explainerText:
      "git pull is fetch-and-merge in one command: it brings down what's new on the remote, then combines it into your branch exactly the way git merge would — fast-forward, a merge commit, or, if you and the remote both changed the same thing, a conflict you resolve the same way you would any other merge.",
    metaphorText:
      "It's checking the shared mailbox and folding whatever's new straight into your own notes — sometimes it slots right in, sometimes you have to reconcile it with what you already wrote.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        "You noted oat milk locally; head office added a flat white — both changed menu.txt since you last synced. See it coming — git status won't show it, but git pull will tell you plainly.",
      accepted: [{ type: 'pull' }],
    },
    {
      narration:
        "CONFLICT: same file, two different changes — exactly like a branch merge. Check it — git status.",
      accepted: [{ type: 'status' }],
    },
    {
      narration: "Take head office's version — git checkout --theirs menu.txt.",
      accepted: [{ type: 'checkout-side', side: 'theirs', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Mark it resolved — git add menu.txt.',
      accepted: [
        { type: 'add', filePaths: ['menu.txt'] },
        { type: 'add', filePaths: ['.'] },
      ],
    },
    {
      narration:
        'Finish the pull like any merge — git commit -m "Merge origin/main".',
      accepted: [{ type: 'commit', message: 'Merge origin/main' }],
    },
  ],
  challenge: {
    promptText:
      'Head office updated the espresso recipe while you updated the menu — different files, no conflict. Pull their change in.',
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: {
            'menu.txt': MENU_REMOTE,
            'recipes.txt': 'Espresso: 18g in, 36g out, 27s\n',
          },
        },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitPullLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitPullLesson } from './gitPullLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git pull',
  'git status',
  'git checkout --theirs menu.txt',
  'git add menu.txt',
  'git commit -m "Merge origin/main"',
]

describe('gitPullLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(gitPullLesson.walkthrough, stepIndex, parsed.command)
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('opens with a genuine conflict and ends resolved with a two-parent commit', () => {
    let state = run(gitPullLesson.walkthroughStartingState, 'git pull')
    expect(state.mergeConflict).toBeDefined()

    for (const input of canonicalWalkthroughInputs.slice(1)) {
      state = run(state, input)
    }
    expect(state.mergeConflict).toBeUndefined()
    const tip = state.commits[state.branches['main']]
    expect(tip.parents).toHaveLength(2)
    expect(tip.tree['menu.txt']).toBe('Espresso\nFilter coffee\nFlat white\n')
  })
})

describe('gitPullLesson challenge', () => {
  const challenge = gitPullLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitPullLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by a clean, conflict-free pull', () => {
    const state = run(challenge.startingState, 'git pull')
    expect(state.mergeConflict).toBeUndefined()
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
```

- [ ] **Step 3: Register the lesson**

`src/lesson-content/worlds.ts`: add `import { gitPullLesson } from './lessons/gitPullLesson'`; world-3 lessons → `[gitRemoteLesson, gitCloneLesson, gitPushLesson, gitPullLesson]`.

`src/lesson-content/index.ts`: add `export { gitPullLesson } from './lessons/gitPullLesson'`.

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (4 new tests). If the walkthrough's first `git pull` does not produce a conflict, double-check `MENU_LOCAL`/`MENU_REMOTE` both differ from `MENU_BASE` on the same file and from each other — fix the fixture, not the test.

```bash
git add src/lesson-content/lessons/gitPullLesson.ts src/lesson-content/lessons/gitPullLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts
git commit -m "feat: author git pull lesson with conflict-resolution walkthrough"
```

---

## Task 5: git fetch lesson (#25)

**Files:**
- Create: `src/lesson-content/lessons/gitFetchLesson.ts`, `gitFetchLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts`, `src/lesson-content/index.ts`, `README.md`

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitFetchLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const MENU_V3 = 'Espresso\nFilter coffee\nFlat white\nCold brew\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const remoteCommit: Commit = {
  id: 'r2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit },
  branches: { main: baseCommit.id },
  stagingArea: { ...baseCommit.tree },
  workingDirectory: { ...baseCommit.tree },
  remoteTrackingBranches: { 'origin/main': baseCommit.id },
  remotes: {
    origin: {
      commits: { c1: baseCommit, r2: remoteCommit },
      branches: { main: remoteCommit.id },
    },
  },
}

const challengeRemoteSecondCommit: Commit = {
  id: 'r2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const challengeRemoteThirdCommit: Commit = {
  id: 'r3',
  parents: ['r2'],
  message: 'Add cold brew',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V3 },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit },
  branches: { main: baseCommit.id },
  stagingArea: { ...baseCommit.tree },
  workingDirectory: { ...baseCommit.tree },
  remoteTrackingBranches: { 'origin/main': baseCommit.id },
  remotes: {
    origin: {
      commits: { c1: baseCommit, r2: challengeRemoteSecondCommit, r3: challengeRemoteThirdCommit },
      branches: { main: challengeRemoteThirdCommit.id },
    },
  },
}

export const gitFetchLesson: ConceptLesson = {
  id: 'git-fetch',
  worldId: 'world-3',
  title: 'git fetch',
  commandName: 'fetch',
  explainer: {
    explainerText:
      "git fetch downloads what's new on the remote without touching your branches or working directory at all — it only updates the remote-tracking bookmark (origin/main), a record of where origin was as of your last look. You inspect it, then decide: git merge origin/main to bring it in, or git pull, which does both steps for you.",
    metaphorText:
      "It's peeking in the mailbox without taking anything out yet: you now know what's there, but your own desk hasn't changed.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration: "Head office added something. Check it out — git fetch.",
      accepted: [{ type: 'fetch' }],
    },
    {
      narration:
        'Look at your history — git log. Still just your own save point: fetch never merges anything.',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        "Now bring it in on purpose — git merge origin/main. (git pull would have done both steps in one command.)",
      accepted: [{ type: 'merge', branchName: 'origin/main' }],
    },
  ],
  challenge: {
    promptText:
      "Head office has moved ahead by two save points. Look, but don't bring anything in yet — fetch only, and leave your branch exactly where it is.",
    startingState: challengeStartingState,
    target: {
      branches: { main: { tree: { 'menu.txt': MENU } } },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 2: Write the content-integrity tests**

Create `src/lesson-content/lessons/gitFetchLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitFetchLesson } from './gitFetchLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = ['git fetch', 'git log', 'git merge origin/main']

describe('gitFetchLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(gitFetchLesson.walkthrough, stepIndex, parsed.command)
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('leaves the local branch untouched by fetch alone', () => {
    const afterFetch = run(gitFetchLesson.walkthroughStartingState, 'git fetch')
    expect(afterFetch.branches['main']).toBe(
      gitFetchLesson.walkthroughStartingState.branches['main'],
    )
    expect(afterFetch.remoteTrackingBranches['origin/main']).toBe('r2')
  })

  it('ends with the remote work merged in after the explicit merge', () => {
    let state = gitFetchLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.branches['main']).toBe('r2')
  })
})

describe('gitFetchLesson challenge', () => {
  const challenge = gitFetchLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitFetchLesson must define a challenge')
  }

  it('is satisfied by fetch alone, since the target is the unchanged local tree', () => {
    const state = run(challenge.startingState, 'git fetch')
    expect(validateGoalState(state, challenge.target)).toBe(true)
    expect(state.remoteTrackingBranches['origin/main']).toBe('r3')
  })

  it('is no longer satisfied after merging the fetched work in', () => {
    let state = run(challenge.startingState, 'git fetch')
    state = run(state, 'git merge origin/main')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
```

- [ ] **Step 3: Register the lesson and update the README**

`src/lesson-content/worlds.ts`: add `import { gitFetchLesson } from './lessons/gitFetchLesson'`; world-3 lessons → `[gitRemoteLesson, gitCloneLesson, gitPushLesson, gitPullLesson, gitFetchLesson]`.

`src/lesson-content/index.ts`: add `export { gitFetchLesson } from './lessons/gitFetchLesson'`.

In `README.md`, this completes the MVP's ~12-command scope — replace the "Getting started" preamble sentence naming the command set (the one already touched by the git-add-lesson plan) so it reads, in full:

```
The MVP covers three worlds and ~12 core commands: `init`/`add`/`commit`/
`status`/`log`/`diff` (plus `restore --staged` for unstaging), `branch`/
`checkout`/`merge`, and `remote`/`clone`/`push`/`pull`/`fetch` — all three
worlds are now playable end to end.
```

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (5 new tests). World 3 now lists 5 lessons; no world shows "No lessons yet." any more.

```bash
git add src/lesson-content/lessons/gitFetchLesson.ts src/lesson-content/lessons/gitFetchLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts README.md
git commit -m "feat: author git fetch lesson, completing all three worlds"
```

If the `WorldListPage.test.tsx` "shows an empty state for worlds with no lessons" test still asserts a nonzero count at this point, update it to `toHaveLength(0)` and adjust its description/body accordingly — no world has an empty lesson list once this task lands.

---

## Not in scope

- Multiple remotes, force-push, upstream config, rebase-based pull.
- Engine/parser/validation/UI changes beyond what issue #20 lands.

## Verification

1. `pnpm exec vitest run` / `pnpm exec tsc -b` / `pnpm exec eslint .` — clean.
2. Full end-to-end pass (final step of the whole lesson-batch branch): every lesson in all three worlds is playable from `/` through completion, including both conflict-resolution flows (World 2 merge, World 3 pull) and the fetch-vs-merge distinction.
