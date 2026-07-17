# Guided-Walkthrough Step Validator — Design Spec

**Date:** 2026-07-17
**Status:** Approved for planning
**Implements:** GitHub issue #7 ("Implement guided-walkthrough step validator")

## Summary

Validation logic that compares a player's typed command against a lesson's guided-walkthrough steps, accepting a whitelisted set of equivalent commands per step, and advances a step-by-step position through the walkthrough as the player types matching commands. Two layers: a single-step matcher fulfilling the `ValidateWalkthroughStep` contract issue #6 already defined, and an incremental driver on top of it that a future Terminal-integrated UI (issue #26) can call once per typed command.

## Goals

- Implement `validateWalkthroughStep`, a concrete function conforming to `ValidateWalkthroughStep` (`src/validation/types.ts`, defined in issue #6): given one `WalkthroughStep` and one typed `ParsedCommand`, return whether the command satisfies that step (exact match or a whitelisted equivalent).
- Implement `advanceWalkthrough`, an incremental driver that steps a `currentStepIndex` through a lesson's `WalkthroughStep[]` as typed commands come in one at a time — matching the design spec's "step by step" narration model, where the game reacts to each command as it's typed rather than replaying a whole batch.
- Cover exact match, whitelisted-equivalent match, and mismatch cases with unit tests, per #7's acceptance criteria, including exercising a genuine sequence of typed commands (not just single-command calls in isolation).

## Non-Goals (out of scope for this spec)

- The goal-state challenge validator (`ValidateGoalState`) — issue #8, separate concern.
- Any UI wiring (Terminal integration, narration display, retry UX) — issue #26.
- Multi-command step equivalence (e.g. `checkout -b X` standing in for `branch X` + `checkout X`) — `branch`/`checkout` don't exist in `command-parser` yet; `WalkthroughStep.accepted` is single-command per issue #6's schema, unchanged here.
- Authoring additional lessons with multi-step walkthroughs for testing purposes beyond what this issue needs — a small hand-built fixture (not a full lesson) covers the multi-step mismatch/equivalent cases; `gitInitLesson`'s existing one-step walkthrough covers the "real lesson" case.

## Design

### File structure

```
src/validation/
  types.ts                        — (existing, from #6) ValidateWalkthroughStep, ValidateGoalState
  validateWalkthroughStep.ts      — implements ValidateWalkthroughStep
  validateWalkthroughStep.test.ts
  advanceWalkthrough.ts           — the incremental driver, built on validateWalkthroughStep
  advanceWalkthrough.test.ts
  index.ts                        — barrel, adds the two new exports
```

### `validateWalkthroughStep`

```ts
import type { ParsedCommand } from '../command-parser'
import type { WalkthroughStep } from '../lesson-content'
import type { ValidateWalkthroughStep } from './types'

export const validateWalkthroughStep: ValidateWalkthroughStep = (step, typedCommand) => {
  return step.accepted.some((accepted) => parsedCommandsEqual(accepted, typedCommand))
}
```

`parsedCommandsEqual` is a small structural-equality helper (not exported) — `ParsedCommand` is a plain discriminated union of primitives and string arrays (no functions, dates, or other reference types), so a straightforward recursive/`JSON.stringify`-based comparison is correct and sufficient. Array-valued fields (e.g. `add`'s `filePaths`) are compared order-sensitively — `git add a.txt b.txt` and `git add b.txt a.txt` are treated as different commands. This is a deliberate MVP simplification: lesson authors list the exact accepted forms, and reordering file arguments isn't a case any World 1 lesson needs to accept yet. Noted as a known limitation, not fixed here.

### `advanceWalkthrough`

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

**Design notes:**
- `steps[currentStepIndex] === undefined` covers both an out-of-range index from caller error and the "walkthrough already complete, another command was typed" case — both return `{ outcome: 'mismatch' }` rather than throwing, consistent with the git-engine convention that invalid input is a no-op rather than an exception (see `CLAUDE.md`'s description of `init`/`add`/`commit`).
- The result is a discriminated union rather than a single object with optional fields, so consumers get exhaustiveness checking (`outcome === 'matched'` narrows to `nextStepIndex`/`complete`; `'mismatch'` narrows to nothing else) and can't accidentally read `nextStepIndex` on a mismatch.
- `advanceWalkthrough` is a pure function of its three arguments — it does not own or mutate any state itself. A future caller (issue #26) holds `currentStepIndex` in its own state (e.g. React `useState`) and feeds back the returned `nextStepIndex` on the next call. This mirrors how `Terminal.tsx` already holds `repoState` and feeds engine output back in, rather than the engine owning state itself.

### Testing approach

- `validateWalkthroughStep.test.ts`: exact match (typed command identical to the sole accepted alternative), whitelisted-equivalent match (a step with two accepted alternatives, typed command matches the second one), and mismatch (typed command matches neither).
- `advanceWalkthrough.test.ts`:
  - Feeds `gitInitLesson.walkthrough` (the real, already-authored one-step lesson from #6) a single matching typed command and asserts `{ outcome: 'matched', nextStepIndex: 1, complete: true }`.
  - A small hand-built multi-step fixture (2-3 steps, not a full `ConceptLesson` — just a `WalkthroughStep[]` literal) exercises a genuine sequence: correct command advances to step 1, a mismatched command at step 1 stays at step 1, then the correct step-1 command (or one of its whitelisted equivalents) advances to step 2 and completes. This is what satisfies #7's "sequence of typed commands" acceptance criterion — sequential calls to `advanceWalkthrough`, feeding each result's `nextStepIndex` into the next call, exactly as a future live UI would.
  - Calling `advanceWalkthrough` with an already-complete index (`currentStepIndex === steps.length`) returns `{ outcome: 'mismatch' }`.

## Open Questions / Future Work

- Order-insensitive matching for array-valued `ParsedCommand` fields (e.g. `add`'s `filePaths`) — deferred, see `validateWalkthroughStep` design notes.
- Multi-command step equivalence — deferred to World 2, per issue #6's existing non-goal.
