# Assemble LessonPage — Design Spec

**Date:** 2026-07-18
**Status:** Approved for planning
**Implements:** GitHub issue #26 ("Assemble LessonPage: wire Terminal + commit graph + validators into the four-beat lesson UI")

## Summary

Replace the `LessonPage` placeholder with a real four-beat Concept Lesson screen (metaphor + explainer -> guided walkthrough -> open-ended goal-state challenge -> validation) that composes the `Terminal` (#4), commit graph (#5), lesson content (#6), both validators (#7/#8), and progress persistence (#9) — all of which already exist as isolated, tested pieces but have never been assembled together. This is the integration issue that makes the game playable for the first time.

## Goals

- `LessonPage` renders a real lesson end-to-end: explainer -> walkthrough (validated by `advanceWalkthrough`) -> goal-state challenge (validated by `validateGoalState`) -> completion marked via `markLessonComplete`.
- Commit graph re-renders reactively as the player types commands, in both phases.
- No command-gating anywhere — the Terminal exposes all supported commands regardless of lesson/progress state (per the revised #26 scope from 2026-07-18).
- Walkthrough and challenge are genuinely separate attempts: the walkthrough runs on its own starting state; completing it resets the repo to the challenge's own starting state rather than continuing from wherever the walkthrough left off.
- Component/integration tests exercising the full flow through real modules (no mocking `advanceWalkthrough`/`validateGoalState`/`Terminal`), not just each piece in isolation.

## Non-Goals (out of scope for this spec)

- A general lesson registry keyed by world (that's #27's concern, or a later issue if #27 needs more than this issue's minimal lookup). This issue only needs to resolve one route's `lessonId` to a `ConceptLesson`.
- Authoring additional lesson content beyond updating `gitInitLesson` for the new schema fields below — issues #10-25.
- Command-gating / lesson-locking of any kind — already explicitly ruled out in the revised issue #26 scope.
- Multi-command step equivalence, order-insensitive array matching in `validateWalkthroughStep`/`validateGoalState` — pre-existing, unrelated limitations from #7/#8, unchanged here.

## Design

### Schema extensions (`src/lesson-content/types.ts`, from issue #6)

Two additive fields, both required:

```ts
export interface ConceptLesson {
  id: string
  worldId: string
  title: string
  commandName: SupportedCommandName
  explainer: LessonExplainer
  walkthroughStartingState: RepoState   // NEW
  walkthrough: WalkthroughStep[]
  challenge: GoalStateChallenge
}

export interface GoalStateChallenge {
  promptText: string   // NEW
  startingState: RepoState
  target: TargetStateDescriptor
}
```

**`walkthroughStartingState`** is the repo state the walkthrough phase begins from — separate from `challenge.startingState`. This was a real gap: hardcoding `createEmptyRepo()` for every lesson's walkthrough would break future lessons (e.g. `checkout`) whose walkthrough needs branches or commits to already exist before the first step. Required (not optional/defaulted) so a lesson author can't accidentally omit a non-trivial starting state.

**`promptText`** is the narrative description of the challenge task, shown to the player during the challenge phase — the schema previously had no text field there at all, only the structural `startingState`/`target` data the validator consumes. Written in the same metaphor-driven tone as `explainerText`/`metaphorText`, not derived mechanically from `target`.

`gitInitLesson.ts` is updated: `walkthroughStartingState: createEmptyRepo('not-yet-initialized')` (same uninitialized-repo state already used for the challenge — appropriate here since `init` is the whole lesson) and a new `promptText` on its challenge (e.g. *"Starting fresh, turn this folder into a real Git repository on your own this time."*).

`advanceWalkthrough`'s signature (`(steps: WalkthroughStep[], currentStepIndex: number, typedCommand: ParsedCommand) => WalkthroughAdvanceResult`) is unchanged — it has no need to know about starting state, only the step array and index. No ripple into already-shipped `src/validation/` code.

### `Terminal` extension (`src/components/Terminal/Terminal.tsx`, from issue #4)

One new optional prop:

```ts
interface TerminalProps {
  repoState: RepoState
  onRepoStateChange: (next: RepoState) => void
  supportedCommands?: ReadonlySet<SupportedCommandName>
  onCommandExecuted?: (command: ParsedCommand, result: ExecuteResult) => void
}
```

Fires once per successful parse+execute (never on a parse error), **unconditionally** — including for read-only commands (`status`/`log`/`diff`) that don't change `repoState`, since a walkthrough step can accept those too. Called *after* the existing `onRepoStateChange` call, in that order: this lets a consumer's `onCommandExecuted` handler override `repoState` from within the same handler (needed for the walkthrough-to-challenge reset below) and have that override win the React batch, since both calls target the same state setter in the same synchronous tick.

`PlaygroundPage` (issue #28) is unaffected — the prop is optional and it won't pass it.

### `LessonPage` (`src/routes/LessonPage.tsx`)

```ts
type LessonPhase = 'walkthrough' | 'challenge' | 'complete'

const LESSONS: Record<string, ConceptLesson> = {
  'git-init': gitInitLesson,
}
```

A small local lookup map keyed by `ConceptLesson.id`, containing just `gitInitLesson` for now. Any `lessonId` route param not in this map renders a "lesson not found" fallback (with a link back to `/`) instead of crashing — this is the seam a later issue (#27, or a dedicated registry issue if the map outgrows a literal) extends without redesigning `LessonPage`.

State, owned by `LessonPage` via `useState`:

- `repoState: RepoState` — initialized from `lesson.walkthroughStartingState` (lazy initializer, since `lesson` may be `undefined` before the not-found check — the initializer falls back to `createEmptyRepo()` in that case, though the component renders the not-found UI before ever mounting `Terminal`/`CommitGraph` against it).
- `phase: LessonPhase` — starts `'walkthrough'`.
- `walkthroughStepIndex: number` — starts `0`, fed into `advanceWalkthrough` each call and updated from its `nextStepIndex`.
- `terminalResetKey: number` — bumped on the walkthrough-to-challenge transition, passed as `Terminal`'s React `key` to force a remount (clearing its internal command-history log), mirroring the existing pattern already used in `PlaygroundPage` for its reset button.

Core logic, the `onCommandExecuted` handler:

```ts
function handleCommandExecuted(command: ParsedCommand, result: ExecuteResult) {
  if (!lesson) return
  if (phase === 'walkthrough') {
    const advance = advanceWalkthrough(lesson.walkthrough, walkthroughStepIndex, command)
    if (advance.outcome === 'matched') {
      setWalkthroughStepIndex(advance.nextStepIndex)
      if (advance.complete) {
        setPhase('challenge')
        setRepoState(lesson.challenge.startingState)
        setTerminalResetKey((key) => key + 1)
      }
    }
    // mismatch: walkthroughStepIndex unchanged; the command still ran normally
    // via Terminal's own onRepoStateChange call — no gating.
  } else if (phase === 'challenge') {
    if (validateGoalState(result.repoState, lesson.challenge.target)) {
      setPhase('complete')
      markLessonComplete(lesson.id)
    }
  }
  // phase === 'complete': no further validation; free play, consistent with no-gating.
}
```

Render, per phase:

- **Always visible**: lesson title, `explainer.explainerText`, `explainer.metaphorText`.
- **`walkthrough`**: current step's narration (`lesson.walkthrough[walkthroughStepIndex].narration`).
- **`challenge`**: `lesson.challenge.promptText`.
- **`complete`**: a completion indicator (e.g. "Lesson complete!").
- Always: `Terminal` (with `key={terminalResetKey}`, `repoState`, `onRepoStateChange={setRepoState}`, `onCommandExecuted={handleCommandExecuted}`) and `CommitGraph` (`repoState={repoState}`), both reflecting the same `repoState`.

### Testing approach

`LessonPage.test.tsx` (replacing the current placeholder test), React Testing Library against real modules — no mocking `advanceWalkthrough`/`validateGoalState`/`Terminal`:

- **Full happy-path flow**: render at `/world/world-1/lesson/git-init`, type `init` into the Terminal input, assert the walkthrough narration is gone and `challenge.promptText` now shows, assert the rendered state reflects the reset `challenge.startingState` (not whatever `init` produced against `walkthroughStartingState`), type the command that satisfies `gitInitLesson`'s target, assert a completion indicator renders.
- **Walkthrough mismatch stays put**: type a non-matching command first — assert the same walkthrough narration is still shown (step index unchanged) and that the command's real output still appears in the Terminal's history (proving no-gating: the engine still ran it).
- **Progress persistence integration**: after completion, assert `getProgress().completedLessonIds` (imported directly from the real `src/progress` singleton, no mocking) contains `gitInitLesson.id`. No dependency injection needed: `LessonPage` calls the real default singleton, and per issue #9's design, that singleton's sticky in-memory fallback means the assertion holds regardless of whether `window.localStorage` itself works in the test environment (already known to be unreliable there — see issue #9's implementation notes). Assert with `.toContain(...)`, not strict array equality, since the singleton's state is process-lifetime and other tests in the same file could in principle have already touched it.
- **Lesson-not-found fallback**: render at a route with an unrecognized `lessonId`, assert the fallback UI renders instead of crashing.

## Open Questions / Future Work

- A real lesson registry grouped by world (needed once more than one lesson exists) — #27 or a follow-up issue.
- Whether `walkthroughStartingState`/`challenge.startingState` should ever differ from each other for lessons where "practice" and "test" are meant to feel continuous — no current lesson needs this; the `git-init` lesson uses the same uninitialized-repo shape for both, just as two separate values.
