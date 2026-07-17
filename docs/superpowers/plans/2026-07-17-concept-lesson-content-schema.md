# Concept Lesson Content Schema Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement GitHub issue #6 — a TypeScript schema for the "Concept Lesson" content unit (explainer/metaphor, guided walkthrough, goal-state challenge), one real example lesson authored against it, and the (unimplemented) validator function-signature contracts that issues #7/#8 will build to.

**Architecture:** Two new pure, UI-agnostic modules — `src/lesson-content/` (schema types + one example lesson) and `src/validation/` (validator type signatures only) — following the existing `git-engine`/`command-parser` convention of types-at-top-level with a barrel `index.ts`. No runtime logic beyond the one example lesson's data literal; the schema itself is enforced by TypeScript strict mode, not runtime validation.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies.

## Global Constraints

- No new npm dependencies.
- New files live in `src/lesson-content/` and `src/validation/`.
- Import `ParsedCommand`/`SupportedCommandName` from the `../command-parser` barrel, `RepoState`/`createEmptyRepo` from the `../git-engine` barrel — never from their internal `types.ts` files directly.
- `src/validation/types.ts` contains type declarations only (`ValidateWalkthroughStep`, `ValidateGoalState`) — no implementing functions. Issues #7/#8 implement against these signatures later.
- `WalkthroughStep.accepted` models single-command alternatives only (`ParsedCommand[]`) — multi-command equivalence (e.g. `checkout -b` standing in for `branch` + `checkout`) is out of scope; `branch`/`checkout` don't exist in `command-parser` yet.
- `TargetStateDescriptor` covers only tip file contents per branch and HEAD position (`branches: Record<string, { tree: Record<string, string> }>`, `head: { type: 'branch'; branchName: string } | { type: 'detached' }`) — no parent-chain shape, commit count, or commit messages.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: Lesson schema types

**Files:**
- Create: `src/lesson-content/types.ts`
- Create: `src/lesson-content/index.ts` (barrel — types only for now; Task 2 adds the example lesson to it)

**Interfaces:**
- Produces (consumed by Task 2 and Task 3):
  ```ts
  export interface ConceptLesson {
    id: string
    worldId: string
    title: string
    commandName: SupportedCommandName
    explainer: LessonExplainer
    walkthrough: WalkthroughStep[]
    challenge: GoalStateChallenge
  }

  export interface LessonExplainer {
    explainerText: string
    metaphorText: string
    illustrationKey?: string
  }

  export interface WalkthroughStep {
    narration: string
    accepted: ParsedCommand[]
  }

  export interface GoalStateChallenge {
    startingState: RepoState
    target: TargetStateDescriptor
  }

  export interface TargetStateDescriptor {
    branches: Record<string, TargetBranchDescriptor>
    head: TargetHeadDescriptor
  }

  export interface TargetBranchDescriptor {
    tree: Record<string, string>
  }

  export type TargetHeadDescriptor =
    | { type: 'branch'; branchName: string }
    | { type: 'detached' }
  ```

This is a type-only module — there is no runtime behavior to unit test (TypeScript strict mode is the enforcement mechanism), so this task is verified via `tsc -b`, not a Vitest test file.

- [ ] **Step 1: Write the types**

Create `src/lesson-content/types.ts`:

```ts
import type { ParsedCommand, SupportedCommandName } from '../command-parser'
import type { RepoState } from '../git-engine'

export interface ConceptLesson {
  id: string
  worldId: string
  title: string
  commandName: SupportedCommandName
  explainer: LessonExplainer
  walkthrough: WalkthroughStep[]
  challenge: GoalStateChallenge
}

export interface LessonExplainer {
  explainerText: string
  metaphorText: string
  illustrationKey?: string
}

export interface WalkthroughStep {
  narration: string
  accepted: ParsedCommand[]
}

export interface GoalStateChallenge {
  startingState: RepoState
  target: TargetStateDescriptor
}

export interface TargetStateDescriptor {
  branches: Record<string, TargetBranchDescriptor>
  head: TargetHeadDescriptor
}

export interface TargetBranchDescriptor {
  tree: Record<string, string>
}

export type TargetHeadDescriptor =
  | { type: 'branch'; branchName: string }
  | { type: 'detached' }
```

- [ ] **Step 2: Write the barrel**

Create `src/lesson-content/index.ts`:

```ts
export type {
  ConceptLesson,
  LessonExplainer,
  WalkthroughStep,
  GoalStateChallenge,
  TargetStateDescriptor,
  TargetBranchDescriptor,
  TargetHeadDescriptor,
} from './types'
```

- [ ] **Step 3: Verify with the type checker**

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 4: Commit**

```bash
git add src/lesson-content/types.ts src/lesson-content/index.ts
git commit -m "feat: add Concept Lesson content schema types"
```

---

## Task 2: Example lesson — `git init`

**Files:**
- Create: `src/lesson-content/lessons/gitInitLesson.ts`
- Test: `src/lesson-content/lessons/gitInitLesson.test.ts`
- Modify: `src/lesson-content/index.ts` (add `gitInitLesson` export)

**Interfaces:**
- Consumes: `ConceptLesson`, `TargetStateDescriptor` (Task 1); `createEmptyRepo` (`../../git-engine` barrel); `ParsedCommand` (`../../command-parser` barrel).
- Produces (consumed by Task 3 only as a usage reference, not an import): `gitInitLesson: ConceptLesson`, re-exported from `src/lesson-content/index.ts`.

- [ ] **Step 1: Write the failing test**

Create `src/lesson-content/lessons/gitInitLesson.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { gitInitLesson } from './gitInitLesson'

describe('gitInitLesson', () => {
  it('has non-empty explainer and metaphor text', () => {
    expect(gitInitLesson.explainer.explainerText.length).toBeGreaterThan(0)
    expect(gitInitLesson.explainer.metaphorText.length).toBeGreaterThan(0)
  })

  it('has a walkthrough with at least one step, each with at least one accepted command', () => {
    expect(gitInitLesson.walkthrough.length).toBeGreaterThan(0)
    for (const step of gitInitLesson.walkthrough) {
      expect(step.accepted.length).toBeGreaterThan(0)
    }
  })

  it("targets an initialized repo with HEAD on 'main' and no branches", () => {
    expect(gitInitLesson.challenge.target).toEqual({
      branches: {},
      head: { type: 'branch', branchName: 'main' },
    })
  })

  it('starts from a state that does not already satisfy the target', () => {
    const { startingState } = gitInitLesson.challenge
    const alreadySatisfied =
      Object.keys(startingState.branches).length === 0 &&
      startingState.head.type === 'branch' &&
      startingState.head.branchName === 'main'
    expect(alreadySatisfied).toBe(false)
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitInitLesson.test.ts`
Expected: FAIL — `gitInitLesson.ts` doesn't exist yet (module not found).

- [ ] **Step 3: Write the implementation**

Create `src/lesson-content/lessons/gitInitLesson.ts`:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { ConceptLesson } from '../types'

export const gitInitLesson: ConceptLesson = {
  id: 'git-init',
  worldId: 'world-1',
  title: 'git init',
  commandName: 'init',
  explainer: {
    explainerText:
      "Before Git can track anything, a folder has to become a repository. git init creates the hidden bookkeeping Git uses to record every future save point.",
    metaphorText:
      "Think of it like adding a save slot to a game that didn't have one before: nothing you've built gets erased, but now there's a place to actually save your progress.",
  },
  walkthrough: [
    {
      narration: 'Turn this folder into a Git repository.',
      accepted: [{ type: 'init' }],
    },
  ],
  challenge: {
    startingState: createEmptyRepo('not-yet-initialized'),
    target: {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 4: Add the lesson to the barrel**

Modify `src/lesson-content/index.ts` — add this line after the existing `export type { ... } from './types'` block:

```ts
export { gitInitLesson } from './lessons/gitInitLesson'
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitInitLesson.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 6: Commit**

```bash
git add src/lesson-content/lessons/gitInitLesson.ts src/lesson-content/lessons/gitInitLesson.test.ts src/lesson-content/index.ts
git commit -m "feat: add git init example lesson"
```

---

## Task 3: Validator function-signature stubs

**Files:**
- Create: `src/validation/types.ts`
- Create: `src/validation/index.ts` (barrel)

**Interfaces:**
- Consumes: `TargetStateDescriptor`, `WalkthroughStep` (Task 1, via `../lesson-content` barrel); `ParsedCommand` (`../command-parser` barrel); `RepoState` (`../git-engine` barrel).
- Produces: `ValidateWalkthroughStep`, `ValidateGoalState` function-type aliases — the contract issues #7 and #8 implement against. No implementing function exists in this task.

This is a type-only module — no runtime code, so no test file. Verified via `tsc -b`.

- [ ] **Step 1: Write the validator type signatures**

Create `src/validation/types.ts`:

```ts
import type { ParsedCommand } from '../command-parser'
import type { RepoState } from '../git-engine'
import type { TargetStateDescriptor, WalkthroughStep } from '../lesson-content'

export type ValidateWalkthroughStep = (
  step: WalkthroughStep,
  typedCommand: ParsedCommand,
) => boolean

export type ValidateGoalState = (
  repoState: RepoState,
  target: TargetStateDescriptor,
) => boolean
```

- [ ] **Step 2: Write the barrel**

Create `src/validation/index.ts`:

```ts
export type { ValidateWalkthroughStep, ValidateGoalState } from './types'
```

- [ ] **Step 3: Verify with the type checker**

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 4: Run the full test suite, and lint**

Run: `pnpm exec vitest run`
Expected: PASS, all suites green (includes the 4 new `gitInitLesson` tests from Task 2).

Run: `pnpm exec eslint src/lesson-content src/validation`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/validation/types.ts src/validation/index.ts
git commit -m "feat: add validator function-signature contracts for issues #7/#8"
```

---

## Not in scope for this plan

- Implementing `ValidateWalkthroughStep` or `ValidateGoalState` — issues #7 and #8.
- Authoring the remaining 11 MVP lessons — issues #10-15 (World 1), plus World 2/3 lesson issues once their engine operations land.
- A lesson/world registry for `WorldListPage` routing — issue #27.
- Wiring any of this into `LessonPage` — issue #26, which depends on this issue plus #7/#8/#9.

## Verification

1. `pnpm exec vitest run` — all tests pass, including the 4 new `gitInitLesson` tests.
2. `pnpm exec tsc -b` — no type errors (strict mode), across all three new/modified modules.
3. `pnpm exec eslint .` — no lint errors.
