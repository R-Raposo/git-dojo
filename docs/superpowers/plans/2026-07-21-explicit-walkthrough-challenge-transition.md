# Explicit Walkthrough-to-Challenge Transition Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix issue #32 — completing the last walkthrough step of a lesson with a challenge must no longer auto-remount `Terminal`/reset `repoState` in the same tick. The player must see the final walkthrough command's output, then click an explicit "Start Challenge" button to move into the challenge phase.

**Architecture:** Add a new `LessonPhase` value, `'walkthroughComplete'`, between `'walkthrough'` and `'challenge'` in `src/routes/LessonPage.tsx`. `handleCommandExecuted` sets this new phase (without touching `repoState`/`terminalResetKey`) when the walkthrough's last step matches and the lesson has a challenge. A new `handleStartChallenge` handler, wired to a button rendered only in the `'walkthroughComplete'` phase, performs the actual `repoState`/`terminalResetKey` reset and moves to `'challenge'`.

**Tech Stack:** React + TypeScript (strict), Vitest + React Testing Library, `@testing-library/user-event`.

## Global Constraints

- Lessons with no `challenge` are unaffected — they must still go straight from `'walkthrough'` to `'complete'` on the last matching step, per #30 (no `'walkthroughComplete'` phase for them).
- Do not touch `Terminal`, `advanceWalkthrough`, `validateGoalState`, or any other module — this is a `LessonPage`-local fix.
- Follow the existing code style in `src/routes/LessonPage.tsx` (plain function component, no extra abstraction layers).

---

### Task 1: Add the `walkthroughComplete` phase and explicit "Start Challenge" transition

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Test: `src/routes/LessonPage.test.tsx`

**Interfaces:**
- Consumes: existing `LessonPhase` type, `handleCommandExecuted(command: ParsedCommand, result: ExecuteResult)`, `lesson.challenge: GoalStateChallenge | undefined` (from `src/lesson-content`), `setPhase`, `setRepoState`, `setTerminalResetKey` (existing `useState` setters in `LessonPage`).
- Produces: new `LessonPhase` union member `'walkthroughComplete'`; new local function `handleStartChallenge(): void` inside `LessonPage`, wired to a `<button>` rendered when `phase === 'walkthroughComplete'`.

- [ ] **Step 1: Update the existing challenge-transition test to assert the new intermediate state**

Replace the test `'walks through a lesson that has a challenge: walkthrough -> challenge -> complete, resetting the Terminal on the transition'` in `src/routes/LessonPage.test.tsx` (lines 80-106) with:

```tsx
  it('walks through a lesson that has a challenge: walkthrough -> walkthroughComplete -> challenge -> complete, only resetting the Terminal when the player starts the challenge', async () => {
    const user = userEvent.setup()
    renderLessonPage(challengeLesson.id)

    expect(
      screen.getByText(challengeLesson.walkthrough[0].narration),
    ).toBeInTheDocument()

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    // Walkthrough is complete, but the transition to the challenge has not
    // happened yet: the player must still see the last command's output.
    expect(
      screen.getByRole('heading', { name: /walkthrough complete/i }),
    ).toBeInTheDocument()
    expect(screen.getByText('git init')).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: /your challenge/i }),
    ).not.toBeInTheDocument()

    const startChallengeButton = screen.getByRole('button', {
      name: /start challenge/i,
    })
    await user.click(startChallengeButton)

    expect(
      screen.getByRole('heading', { name: /your challenge/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(challengeLessonChallenge.promptText),
    ).toBeInTheDocument()
    expect(screen.queryByText('git init')).not.toBeInTheDocument()

    const challengeInput = screen.getByLabelText(/git command input/i)
    await user.type(challengeInput, 'git init{Enter}')

    expect(
      screen.getByRole('heading', { name: /lesson complete/i }),
    ).toBeInTheDocument()
    expect(getProgress().completedLessonIds).toContain(challengeLesson.id)
  })
```

**Note:** `screen.getByText('git init')` relies on `Terminal` echoing the submitted command text into its transcript — this already happens today (it's what the *old* test asserted was gone after the auto-remount, via `queryByText('git init')`).

- [ ] **Step 2: Run the test suite to confirm the new assertions fail against current behavior**

Run: `pnpm test -- LessonPage`
Expected: FAIL — the `'walkthrough complete'` heading and `'start challenge'` button don't exist yet, and the current code jumps straight to `'your challenge'`.

- [ ] **Step 3: Add the `walkthroughComplete` phase and defer the reset**

In `src/routes/LessonPage.tsx`, change the `LessonPhase` type (line 13):

```ts
type LessonPhase = 'walkthrough' | 'walkthroughComplete' | 'challenge' | 'complete'
```

Change `handleCommandExecuted` (lines 38-64) so the walkthrough-complete branch sets the new intermediate phase instead of immediately resetting state:

```ts
  function handleCommandExecuted(command: ParsedCommand, result: ExecuteResult) {
    if (phase === 'walkthrough') {
      const advance = advanceWalkthrough(
        lesson.walkthrough,
        walkthroughStepIndex,
        command,
      )
      if (advance.outcome === 'matched') {
        setWalkthroughStepIndex(advance.nextStepIndex)
        if (advance.complete) {
          if (lesson.challenge) {
            setPhase('walkthroughComplete')
          } else {
            setPhase('complete')
            markLessonComplete(lesson.id)
          }
        }
      }
    } else if (phase === 'challenge' && lesson.challenge) {
      if (validateGoalState(result.repoState, lesson.challenge.target)) {
        setPhase('complete')
        markLessonComplete(lesson.id)
      }
    }
  }

  function handleStartChallenge() {
    if (!lesson.challenge) {
      return
    }
    setPhase('challenge')
    setRepoState(lesson.challenge.startingState)
    setTerminalResetKey((key) => key + 1)
  }
```

Update the render section (lines 71-83) to add a `'walkthroughComplete'` block with the "Start Challenge" button, right after the existing `'walkthrough'` block:

```tsx
      {phase === 'walkthrough' && (
        <div>
          <h2>Walkthrough</h2>
          <p>{lesson.walkthrough[walkthroughStepIndex].narration}</p>
        </div>
      )}
      {phase === 'walkthroughComplete' && (
        <div>
          <h2>Walkthrough Complete!</h2>
          <p>Ready to try it yourself?</p>
          <button type="button" onClick={handleStartChallenge}>
            Start Challenge
          </button>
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

Leave the rest of the component (the `Terminal`/`CommitGraph`/back-link JSX at the bottom) unchanged — `Terminal` keeps rendering with the same `repoState`/`terminalResetKey` while `phase === 'walkthroughComplete'`, which is exactly what preserves the final command's output on screen.

- [ ] **Step 4: Run the test suite to confirm it passes**

Run: `pnpm test -- LessonPage`
Expected: PASS — all `LessonPage` tests green, including the updated challenge-transition test.

- [ ] **Step 5: Run the full test suite to check for regressions**

Run: `pnpm test`
Expected: PASS — no other suite references `LessonPage`'s old phase values or the auto-transition behavior.

- [ ] **Step 6: Run the linter and type checker**

Run: `pnpm lint && pnpm exec tsc --noEmit`
Expected: no errors.

- [ ] **Step 7: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.test.tsx
git commit -m "fix: require explicit action to enter a lesson's challenge phase

The walkthrough -> challenge transition previously fired synchronously
the instant the last walkthrough step matched, remounting Terminal and
wiping that final command's output before the player ever saw it.
Adds a 'walkthroughComplete' phase with a Start Challenge button so
the reset only happens once the player explicitly asks for it.

Fixes #32"
```

---

## Self-Review Notes

- **Spec coverage:** issue #32's four acceptance criteria are all covered by Task 1 — (1) no immediate reset on last-step match (Step 3, `handleCommandExecuted`), (2) last command's output stays visible (asserted via `screen.getByText('git init')` in Step 1's test, while still in `'walkthroughComplete'`), (3) explicit button performs the existing reset (`handleStartChallenge`), (4) no-challenge lessons unaffected (unchanged `else` branch, and the existing `'completes a lesson with no challenge...'ready` test in `LessonPage.test.tsx` is untouched by this plan and continues to cover it).
- **Placeholder scan:** none found — all steps contain literal code/diffs.
- **Type consistency:** `LessonPhase`, `handleStartChallenge`, `lesson.challenge` all match the existing types/names already used elsewhere in the file; no new cross-task interfaces since this is a single-task plan.
