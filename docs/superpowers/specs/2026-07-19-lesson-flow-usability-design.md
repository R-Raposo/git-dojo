# Lesson Flow Usability — Design Spec

**Date:** 2026-07-19
**Status:** Approved for planning
**Implements:** GitHub issue #30 ("Lesson flow usability: optional challenge, Terminal auto-focus, clearer phase transitions")

## Summary

Three related fixes to the four-beat lesson flow assembled in issue #26, all found by manually trying the shipped `git-init` lesson: (1) the goal-state challenge becomes optional on `ConceptLesson`, since a single-command lesson's challenge can be mechanically identical to its walkthrough (pure repetition, not reinforcement); (2) `Terminal`'s input auto-focuses on mount, so the player doesn't have to click into it before typing; (3) each lesson phase gets a distinct heading, so it's clear when the player has moved from one beat to the next.

## Goals

- `ConceptLesson.challenge` becomes optional; `gitInitLesson` drops its challenge entirely (walkthrough alone is the whole lesson).
- Completing a lesson with no challenge calls `markLessonComplete` immediately after the walkthrough's last step — no challenge phase, no `repoState` reset, no `Terminal` remount (there is nothing to reset to).
- `Terminal`'s input receives keyboard focus automatically on every mount (initial page load, and any future remount for lessons that do have a challenge).
- `LessonPage` renders a distinct heading per phase ("Walkthrough" / "Your Challenge" / "Lesson Complete!"), not just swapped paragraph text.
- The walkthrough→challenge transition code path (repo-state reset, `Terminal` remount) stays genuinely tested even though `gitInitLesson` no longer exercises it — via a small hand-built `ConceptLesson` fixture.

## Non-Goals (out of scope for this spec)

- A more elaborate transient transition banner/animation between phases — a persistent heading per phase is judged sufficient for now; revisit only if it proves insufficient in practice.
- Any change to `advanceWalkthrough`/`validateGoalState`/`markLessonComplete` themselves — this is purely about how `LessonPage`/`Terminal` use them.
- Authoring a challenge for any *other* future lesson, or deciding which future lessons should/shouldn't have one — that's a per-lesson content decision made when each lesson is authored (issues #11-25).

## Design

### Schema (`src/lesson-content/types.ts`)

```ts
export interface ConceptLesson {
  id: string
  worldId: string
  title: string
  commandName: SupportedCommandName
  explainer: LessonExplainer
  walkthroughStartingState: RepoState
  walkthrough: WalkthroughStep[]
  challenge?: GoalStateChallenge
}
```

Only `challenge` changes (from required to optional). `GoalStateChallenge`'s own shape is unchanged — lessons that do want a challenge still declare `promptText`/`startingState`/`target` in full.

`gitInitLesson.ts`: the `challenge` field is removed entirely. `gitInitLesson.test.ts`'s three challenge-related tests (target shape, starting-state-not-already-satisfied, non-empty prompt) are removed and replaced with one test documenting the decision: `expect(gitInitLesson.challenge).toBeUndefined()`.

### `LessonPage` (`src/routes/LessonPage.tsx`)

`handleCommandExecuted`'s walkthrough branch becomes challenge-aware:

```ts
if (advance.outcome === 'matched') {
  setWalkthroughStepIndex(advance.nextStepIndex)
  if (advance.complete) {
    if (lesson.challenge) {
      setPhase('challenge')
      setRepoState(lesson.challenge.startingState)
      setTerminalResetKey((key) => key + 1)
    } else {
      setPhase('complete')
      markLessonComplete(lesson.id)
    }
  }
}
```

The challenge-phase validation branch adds a truthiness guard on `lesson.challenge` (always true at runtime when `phase === 'challenge'`, since that phase is only ever entered when a challenge exists — the guard exists purely so TypeScript's control-flow analysis can narrow `lesson.challenge` from `GoalStateChallenge | undefined` to `GoalStateChallenge` without a non-null assertion):

```ts
} else if (phase === 'challenge' && lesson.challenge) {
  if (validateGoalState(result.repoState, lesson.challenge.target)) {
    setPhase('complete')
    markLessonComplete(lesson.id)
  }
}
```

Render, with headings replacing plain paragraphs:

```tsx
{phase === 'walkthrough' && (
  <div>
    <h2>Walkthrough</h2>
    <p>{lesson.walkthrough[walkthroughStepIndex].narration}</p>
  </div>
)}
{phase === 'challenge' && lesson.challenge && (
  <div>
    <h2>Your Challenge</h2>
    <p>{lesson.challenge.promptText}</p>
  </div>
)}
{phase === 'complete' && <h2>Lesson Complete!</h2>}
```

(The `lesson.challenge &&` guard in the render JSX serves the same TypeScript-narrowing purpose as in the handler — `phase === 'challenge'` alone doesn't prove `lesson.challenge` is defined to the compiler.)

`LESSONS` becomes a named export (`export const LESSONS: Record<string, ConceptLesson> = { 'git-init': gitInitLesson }`) alongside the existing default component export — needed as a test seam, see Testing approach below.

### `Terminal` (`src/components/Terminal/Terminal.tsx`)

```ts
import { useEffect, useId, useRef, useState } from 'react'
// ...
const inputRef = useRef<HTMLInputElement>(null)

useEffect(() => {
  inputRef.current?.focus()
}, [])
```

`ref={inputRef}` added to the existing `<input>` element. No other change to `Terminal`'s behavior — this fires once per mount (including the remount that already happens via `LessonPage`'s `terminalResetKey` for lessons that do have a challenge), which is what makes the fix "just work" for both the initial-load case and the challenge-transition case without `LessonPage` needing to signal anything explicitly.

### Testing approach

`Terminal.test.tsx`: one new test asserting the input has focus immediately after render (`expect(input).toHaveFocus()`).

`gitInitLesson.test.ts`: remove the 3 challenge-shape tests, add `expect(gitInitLesson.challenge).toBeUndefined()`.

`LessonPage.test.tsx`:
- Update the existing full-flow test: since `gitInitLesson` no longer has a challenge, completing its one walkthrough step now goes straight to "Lesson Complete!" — the test's middle section (typing into a re-queried `challengeInput`, checking `challenge.promptText`) is removed; the test now asserts completion (and `getProgress()` containing the lesson id) right after the single walkthrough command.
- **Test seam for the challenge path:** `LessonPage.tsx`'s `LESSONS` lookup map is currently module-private, and `gitInitLesson` is the only entry — with no challenge left on it, there is no way to get a lesson-with-a-challenge rendered from the test file as things stand. Fix: export `LESSONS` as a named export from `LessonPage.tsx` (alongside the existing default component export). The test then adds one hand-built `ConceptLesson` fixture (with both a `walkthrough` and a `challenge`) directly into the exported `LESSONS` object before rendering it by id — the same shared-module-state pattern already acceptable in this codebase (e.g. `src/progress`'s default singleton persists across tests in a file). No cleanup/`afterEach` needed since the fixture's id doesn't collide with any other test's lesson id in the file.
- Add a new test using that fixture to keep the walkthrough→challenge transition path covered: complete the walkthrough, assert the "Your Challenge" heading and prompt appear, assert the repo state visibly reset (e.g. via a re-queried Terminal input, matching the existing `challengeInput` re-query pattern from #26 to work correctly with the remount), complete the challenge, assert "Lesson Complete!".
- Existing mismatch-stays-put and not-found-fallback tests are unaffected structurally, though the mismatch test's narration assertion should now also check for the "Walkthrough" heading, matching the new render structure.

## Open Questions / Future Work

- Whether a more attention-grabbing transient transition indicator (beyond a persistent heading) is needed — deferred until it's tried in practice.
