# Guided-Walkthrough Step Validator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement GitHub issue #7 — validation logic that compares a player's typed command against a lesson's guided-walkthrough steps (accepting whitelisted equivalents), plus an incremental driver that steps a position through a whole walkthrough as commands are typed one at a time.

**Architecture:** Two pure functions in `src/validation/`, building on the `ValidateWalkthroughStep` contract and `WalkthroughStep`/`ConceptLesson` types issue #6 already landed. `validateWalkthroughStep` is the single-step/single-command matcher; `advanceWalkthrough` is a stateless incremental driver built on top of it that a future Terminal-integrated UI (issue #26) calls once per typed command, holding `currentStepIndex` in its own state.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies.

## Global Constraints

- No new npm dependencies.
- New files live in `src/validation/`.
- Import `ParsedCommand` from the `../command-parser` barrel, `WalkthroughStep`/`gitInitLesson` from the `../lesson-content` barrel — never from their internal `types.ts`/`lessons/` files directly.
- `ParsedCommand` array-valued fields (e.g. `add`'s `filePaths`) are compared order-sensitively — `git add a.txt b.txt` and `git add b.txt a.txt` are treated as different commands. This is a deliberate MVP simplification, not a bug to fix here.
- `advanceWalkthrough` never throws — an out-of-range `currentStepIndex` (including "walkthrough already complete") returns `{ outcome: 'mismatch' }`, consistent with the git-engine convention that invalid input is a no-op rather than an exception.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: `validateWalkthroughStep`

**Files:**
- Create: `src/validation/validateWalkthroughStep.ts`
- Test: `src/validation/validateWalkthroughStep.test.ts`
- Modify: `src/validation/index.ts` (add export)

**Interfaces:**
- Consumes: `ValidateWalkthroughStep`, `WalkthroughStep` (`src/validation/types.ts`, already exists); `ParsedCommand` (`../command-parser` barrel).
- Produces (consumed by Task 2): `validateWalkthroughStep: ValidateWalkthroughStep`, exported from `src/validation/validateWalkthroughStep.ts` and re-exported from `src/validation/index.ts`.

- [ ] **Step 1: Write the failing tests**

Create `src/validation/validateWalkthroughStep.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { validateWalkthroughStep } from './validateWalkthroughStep'
import type { WalkthroughStep } from '../lesson-content'

describe('validateWalkthroughStep', () => {
  it('matches when the typed command is the sole accepted command', () => {
    const step: WalkthroughStep = {
      narration: 'Turn this folder into a Git repository.',
      accepted: [{ type: 'init' }],
    }
    expect(validateWalkthroughStep(step, { type: 'init' })).toBe(true)
  })

  it('matches a whitelisted equivalent command', () => {
    const step: WalkthroughStep = {
      narration: 'Initialize the repository, optionally naming the default branch.',
      accepted: [{ type: 'init' }, { type: 'init', initialBranchName: 'main' }],
    }
    expect(
      validateWalkthroughStep(step, { type: 'init', initialBranchName: 'main' }),
    ).toBe(true)
  })

  it('does not match a command of a different type', () => {
    const step: WalkthroughStep = {
      narration: 'Stage the readme file.',
      accepted: [{ type: 'add', filePaths: ['readme.md'] }],
    }
    expect(validateWalkthroughStep(step, { type: 'status' })).toBe(false)
  })

  it('does not match when array-valued fields differ in order', () => {
    const step: WalkthroughStep = {
      narration: 'Stage the readme and notes files.',
      accepted: [{ type: 'add', filePaths: ['readme.md', 'notes.md'] }],
    }
    expect(
      validateWalkthroughStep(step, {
        type: 'add',
        filePaths: ['notes.md', 'readme.md'],
      }),
    ).toBe(false)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/validation/validateWalkthroughStep.test.ts`
Expected: FAIL — `validateWalkthroughStep.ts` doesn't exist yet (module not found).

- [ ] **Step 3: Write the implementation**

Create `src/validation/validateWalkthroughStep.ts`:

```ts
import type { ParsedCommand } from '../command-parser'
import type { ValidateWalkthroughStep } from './types'

function arraysEqual(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index])
}

function parsedCommandsEqual(a: ParsedCommand, b: ParsedCommand): boolean {
  if (a.type !== b.type) return false
  switch (a.type) {
    case 'init':
      return a.initialBranchName === (b as typeof a).initialBranchName
    case 'add':
      return arraysEqual(a.filePaths, (b as typeof a).filePaths)
    case 'commit':
      return a.message === (b as typeof a).message
    case 'status':
    case 'log':
    case 'diff':
      return true
  }
}

export const validateWalkthroughStep: ValidateWalkthroughStep = (step, typedCommand) => {
  return step.accepted.some((accepted) => parsedCommandsEqual(accepted, typedCommand))
}
```

- [ ] **Step 4: Add the export to the barrel**

Modify `src/validation/index.ts` to:

```ts
export type { ValidateWalkthroughStep, ValidateGoalState } from './types'
export { validateWalkthroughStep } from './validateWalkthroughStep'
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm exec vitest run src/validation/validateWalkthroughStep.test.ts`
Expected: PASS (4 tests)

- [ ] **Step 6: Commit**

```bash
git add src/validation/validateWalkthroughStep.ts src/validation/validateWalkthroughStep.test.ts src/validation/index.ts
git commit -m "feat: implement guided-walkthrough single-step validator"
```

---

## Task 2: `advanceWalkthrough`

**Files:**
- Create: `src/validation/advanceWalkthrough.ts`
- Test: `src/validation/advanceWalkthrough.test.ts`
- Modify: `src/validation/index.ts` (add export)

**Interfaces:**
- Consumes: `validateWalkthroughStep` (Task 1); `WalkthroughStep`, `gitInitLesson` (`../lesson-content` barrel); `ParsedCommand` (`../command-parser` barrel).
- Produces: `WalkthroughAdvanceResult` type and `advanceWalkthrough` function, both exported from `src/validation/advanceWalkthrough.ts` and re-exported from `src/validation/index.ts`.
  ```ts
  export type WalkthroughAdvanceResult =
    | { outcome: 'matched'; nextStepIndex: number; complete: boolean }
    | { outcome: 'mismatch' }

  export function advanceWalkthrough(
    steps: WalkthroughStep[],
    currentStepIndex: number,
    typedCommand: ParsedCommand,
  ): WalkthroughAdvanceResult
  ```

- [ ] **Step 1: Write the failing tests**

Create `src/validation/advanceWalkthrough.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { advanceWalkthrough } from './advanceWalkthrough'
import { gitInitLesson } from '../lesson-content'
import type { WalkthroughStep } from '../lesson-content'

describe('advanceWalkthrough', () => {
  it('completes a real one-step lesson walkthrough on a matching command', () => {
    const result = advanceWalkthrough(gitInitLesson.walkthrough, 0, { type: 'init' })
    expect(result).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: true })
  })

  it('walks a multi-step sequence: match, mismatch (stays put), then equivalent match to complete', () => {
    const steps: WalkthroughStep[] = [
      { narration: 'Initialize the repo.', accepted: [{ type: 'init' }] },
      {
        narration: 'Check what changed.',
        accepted: [{ type: 'status' }, { type: 'log' }],
      },
    ]

    const first = advanceWalkthrough(steps, 0, { type: 'init' })
    expect(first).toEqual({ outcome: 'matched', nextStepIndex: 1, complete: false })

    const mismatch = advanceWalkthrough(steps, 1, { type: 'diff' })
    expect(mismatch).toEqual({ outcome: 'mismatch' })

    const second = advanceWalkthrough(steps, 1, { type: 'log' })
    expect(second).toEqual({ outcome: 'matched', nextStepIndex: 2, complete: true })
  })

  it('returns a mismatch when called past the end of an already-complete walkthrough', () => {
    const steps: WalkthroughStep[] = [
      { narration: 'Initialize the repo.', accepted: [{ type: 'init' }] },
    ]
    expect(advanceWalkthrough(steps, 1, { type: 'status' })).toEqual({
      outcome: 'mismatch',
    })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/validation/advanceWalkthrough.test.ts`
Expected: FAIL — `advanceWalkthrough.ts` doesn't exist yet (module not found).

- [ ] **Step 3: Write the implementation**

Create `src/validation/advanceWalkthrough.ts`:

```ts
import type { ParsedCommand } from '../command-parser'
import type { WalkthroughStep } from '../lesson-content'
import { validateWalkthroughStep } from './validateWalkthroughStep'

export type WalkthroughAdvanceResult =
  | { outcome: 'matched'; nextStepIndex: number; complete: boolean }
  | { outcome: 'mismatch' }

export function advanceWalkthrough(
  steps: WalkthroughStep[],
  currentStepIndex: number,
  typedCommand: ParsedCommand,
): WalkthroughAdvanceResult {
  const step = steps[currentStepIndex]
  if (step === undefined || !validateWalkthroughStep(step, typedCommand)) {
    return { outcome: 'mismatch' }
  }
  const nextStepIndex = currentStepIndex + 1
  return { outcome: 'matched', nextStepIndex, complete: nextStepIndex === steps.length }
}
```

- [ ] **Step 4: Add the export to the barrel**

Modify `src/validation/index.ts` to:

```ts
export type { ValidateWalkthroughStep, ValidateGoalState } from './types'
export { validateWalkthroughStep } from './validateWalkthroughStep'
export { advanceWalkthrough } from './advanceWalkthrough'
export type { WalkthroughAdvanceResult } from './advanceWalkthrough'
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm exec vitest run src/validation/advanceWalkthrough.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 6: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites green (includes the 4 `validateWalkthroughStep` tests from Task 1).

Run: `pnpm exec eslint src/validation`
Expected: no errors.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 7: Commit**

```bash
git add src/validation/advanceWalkthrough.ts src/validation/advanceWalkthrough.test.ts src/validation/index.ts
git commit -m "feat: implement incremental guided-walkthrough driver"
```

---

## Not in scope for this plan

- `ValidateGoalState` implementation — issue #8.
- Any Terminal/LessonPage UI wiring that calls `advanceWalkthrough` — issue #26.
- Order-insensitive array matching, multi-command step equivalence — deferred per the design spec's Open Questions.

## Verification

1. `pnpm exec vitest run` — all tests pass, including the 4 new `validateWalkthroughStep` tests and 3 new `advanceWalkthrough` tests.
2. `pnpm exec tsc -b` — no type errors (strict mode).
3. `pnpm exec eslint .` — no lint errors.
