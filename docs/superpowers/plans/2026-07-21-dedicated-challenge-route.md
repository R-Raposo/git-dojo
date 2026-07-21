# Dedicated Challenge Route Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a route, `world/:worldId/lesson/:lessonId/challenge`, that mounts `LessonPage` directly into the `'challenge'` phase (skipping the walkthrough), per GitHub issue #34.

**Architecture:** `LessonPage` gains an optional `startInChallenge` boolean prop. When true, its `repoState`/`phase` state initializers seed straight from `lesson.challenge.startingState`/`'challenge'` instead of `walkthroughStartingState`/`'walkthrough'`. A lesson with no `challenge` renders a dedicated "no challenge for this lesson" fallback instead of crashing. `router.tsx` adds a second route pointing at `<LessonPage startInChallenge />`. No new files, no schema changes — this is a router + component change confined to `src/routes/LessonPage.tsx` and `src/router.tsx`.

**Tech Stack:** React + TypeScript (strict), react-router-dom, Vitest + React Testing Library, `@testing-library/user-event`.

## Global Constraints

- Existing route `world/:worldId/lesson/:lessonId` and its walkthrough-first behavior must be unchanged.
- No UI link to the new route is in scope (direct URL entry only, per the issue).
- Whether/how progress is affected by skipping the walkthrough is out of scope — `markLessonComplete` is called exactly as it already is, only on reaching `'complete'`.
- Follow existing test patterns in `src/routes/LessonPage.test.tsx` (fixture lessons injected into `LESSONS`, `createMemoryRouter` + `RouterProvider`, `userEvent`).
- Run `pnpm test` (or the project's configured Vitest invocation) after each test-affecting step; don't move on with a red suite.

---

### Task 1: `LessonPage` accepts `startInChallenge` and renders the challenge phase directly

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Test: `src/routes/LessonPage.test.tsx`

**Interfaces:**
- Consumes: existing `ConceptLesson`, `GoalStateChallenge` types from `../lesson-content` (unchanged); existing `LESSONS` registry test-seam (fixtures inserted/removed the same way the file already does it).
- Produces: `LessonPage` now accepts `{ startInChallenge?: boolean }` (default `false`). `src/router.tsx` (Task 2) renders `<LessonPage startInChallenge />` on the new route.

- [ ] **Step 1: Write the failing tests**

Add to `src/routes/LessonPage.test.tsx`. First, generalize the render helper to support an optional trailing path segment and route element props, and add a second helper for the challenge route:

```tsx
function renderLessonPage(lessonId: string) {
  const router = createMemoryRouter(
    [
      { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      {
        path: '/world/:worldId/lesson/:lessonId/challenge',
        element: <LessonPage startInChallenge />,
      },
    ],
    { initialEntries: [`/world/world-1/lesson/${lessonId}`] },
  )
  render(<RouterProvider router={router} />)
}

function renderLessonChallengePage(lessonId: string) {
  const router = createMemoryRouter(
    [
      { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      {
        path: '/world/:worldId/lesson/:lessonId/challenge',
        element: <LessonPage startInChallenge />,
      },
    ],
    { initialEntries: [`/world/world-1/lesson/${lessonId}/challenge`] },
  )
  render(<RouterProvider router={router} />)
}
```

(This replaces the existing single-route `renderLessonPage` definition — keep it working for all current tests, which only ever use the non-challenge path.)

Then add a new `describe` block at the end of the file, before the final closing of the outer `describe('LessonPage', ...)`:

```tsx
  describe('direct challenge route (startInChallenge)', () => {
    it('renders straight into the challenge phase, seeded from challenge.startingState, with no walkthrough UI', () => {
      renderLessonChallengePage(challengeLesson.id)

      expect(
        screen.getByRole('heading', { name: /your challenge/i }),
      ).toBeInTheDocument()
      expect(
        screen.getByText(challengeLessonChallenge.promptText),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('heading', { name: /^walkthrough$/i }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByRole('heading', { name: /walkthrough complete/i }),
      ).not.toBeInTheDocument()
      expect(
        screen.queryByText(challengeLesson.walkthrough[0].narration),
      ).not.toBeInTheDocument()
    })

    it('completes the lesson via the direct challenge route the same way as the normal flow', async () => {
      const user = userEvent.setup()
      renderLessonChallengePage(challengeLesson.id)

      const input = screen.getByLabelText(/git command input/i)
      await user.type(input, 'git init{Enter}')

      expect(
        screen.getByRole('heading', { name: /lesson complete/i }),
      ).toBeInTheDocument()
      expect(getProgress().completedLessonIds).toContain(challengeLesson.id)
    })

    it('renders a "no challenge for this lesson" fallback for a lesson with no challenge, instead of crashing', () => {
      renderLessonChallengePage(gitInitLesson.id)

      expect(
        screen.getByText(/no challenge for this lesson/i),
      ).toBeInTheDocument()
      expect(
        screen.getByRole('link', { name: /back to worlds/i }),
      ).toBeInTheDocument()
      expect(
        screen.queryByRole('heading', { name: /your challenge/i }),
      ).not.toBeInTheDocument()
    })
  })
```

- [ ] **Step 2: Run the tests to verify the new ones fail**

Run: `pnpm test -- LessonPage`
Expected: the three new tests FAIL (no `startInChallenge` prop exists yet, so all three render the normal walkthrough-first flow instead), all pre-existing tests in the file still PASS.

- [ ] **Step 3: Implement `startInChallenge` in `LessonPage`**

Replace the full contents of `src/routes/LessonPage.tsx` with:

```tsx
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import Terminal from '../components/Terminal/Terminal'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'
import { LESSONS } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'
import { markLessonComplete } from '../progress'
import { advanceWalkthrough, validateGoalState } from '../validation'
import type { ExecuteResult, ParsedCommand } from '../command-parser'

type LessonPhase = 'walkthrough' | 'walkthroughComplete' | 'challenge' | 'complete'

interface LessonPageProps {
  startInChallenge?: boolean
}

function LessonPage({ startInChallenge = false }: LessonPageProps) {
  const { lessonId } = useParams<{ worldId: string; lessonId: string }>()
  const maybeLesson = lessonId ? LESSONS[lessonId] : undefined
  const startInChallengeReady = startInChallenge && maybeLesson?.challenge !== undefined

  const [repoState, setRepoState] = useState<RepoState>(() => {
    if (startInChallengeReady) {
      return maybeLesson!.challenge!.startingState
    }
    return maybeLesson?.walkthroughStartingState ?? createEmptyRepo()
  })
  const [phase, setPhase] = useState<LessonPhase>(
    startInChallengeReady ? 'challenge' : 'walkthrough',
  )
  const [walkthroughStepIndex, setWalkthroughStepIndex] = useState(0)
  const [terminalResetKey, setTerminalResetKey] = useState(0)

  if (!maybeLesson) {
    return (
      <section>
        <h1>Lesson not found</h1>
        <p>There is no lesson with id "{lessonId}".</p>
        <Link to="/">Back to worlds</Link>
      </section>
    )
  }

  const lesson: ConceptLesson = maybeLesson

  if (startInChallenge && !lesson.challenge) {
    return (
      <section>
        <h1>{lesson.title}</h1>
        <p>No challenge for this lesson.</p>
        <Link to="/">Back to worlds</Link>
      </section>
    )
  }

  function handleCommandExecuted(command: ParsedCommand, result: ExecuteResult) {
    if (phase === 'walkthrough') {
      const advance = advanceWalkthrough(
        lesson.walkthrough,
        walkthroughStepIndex,
        command,
        result.repoState !== repoState,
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

  return (
    <section>
      <h1>{lesson.title}</h1>
      <p>{lesson.explainer.explainerText}</p>
      <p>{lesson.explainer.metaphorText}</p>
      {phase === 'walkthrough' && (
        <div>
          <h2>Walkthrough</h2>
          <p>{lesson.walkthrough[walkthroughStepIndex].narration}</p>
        </div>
      )}
      {phase === 'walkthroughComplete' && lesson.challenge && (
        <div>
          <h2>Walkthrough Complete!</h2>
          <p>{lesson.challenge.walkthroughCompleteText}</p>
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
      <Terminal
        key={terminalResetKey}
        repoState={repoState}
        onRepoStateChange={setRepoState}
        onCommandExecuted={handleCommandExecuted}
      />
      <CommitGraph repoState={repoState} />
      <Link to="/">Back to worlds</Link>
    </section>
  )
}

export default LessonPage
```

Notes on this diff versus the original:
- `startInChallengeReady` short-circuits to the normal walkthrough-first init when `startInChallenge` is true but the lesson has no `challenge` — this keeps the two `useState` initializers simple and avoids initializing `repoState`/`phase` from a `challenge` that doesn't exist. The non-null assertions (`maybeLesson!.challenge!`) are safe because `startInChallengeReady` already checked both.
- The new no-challenge fallback `if (startInChallenge && !lesson.challenge)` sits after the existing "lesson not found" check (so hook order is unaffected — no hooks after this point) and before `handleCommandExecuted`/`handleStartChallenge` are defined, since neither is reachable in this branch.
- Everything else (JSX, handlers) is untouched.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test -- LessonPage`
Expected: all tests in `src/routes/LessonPage.test.tsx` PASS, including the three new ones.

- [ ] **Step 5: Run the full test suite**

Run: `pnpm test`
Expected: PASS, no regressions elsewhere (nothing else imports `LessonPage` with positional props that this change would break, since the new prop is optional).

- [ ] **Step 6: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.test.tsx
git commit -m "feat: let LessonPage start directly in the challenge phase"
```

---

### Task 2: Wire the new route into `router.tsx`

**Files:**
- Modify: `src/router.tsx`

**Interfaces:**
- Consumes: `LessonPage` with `startInChallenge` prop from Task 1.
- Produces: the route `world/:worldId/lesson/:lessonId/challenge`, live for manual verification and for any future issue that wants to link to it (explicitly out of scope here per the issue).

- [ ] **Step 1: Add the route**

In `src/router.tsx`, change:

```tsx
      { path: 'world/:worldId/lesson/:lessonId', element: <LessonPage /> },
```

to:

```tsx
      { path: 'world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      {
        path: 'world/:worldId/lesson/:lessonId/challenge',
        element: <LessonPage startInChallenge />,
      },
```

- [ ] **Step 2: Manually verify in the dev server**

Run: `pnpm dev`

Navigate to `http://localhost:5173/world/world-1/lesson/git-init/challenge` (a lesson with no challenge, per CLAUDE.md's note that `git-init` dropped its challenge in issue #30) and confirm the "No challenge for this lesson." fallback renders instead of a crash.

Navigate to `http://localhost:5173/world/world-2/lesson/git-branch/challenge` (a lesson known to have a challenge) and confirm it renders "Your Challenge" directly, with a `CommitGraph`/`Terminal` seeded from the challenge's starting state, and no walkthrough heading anywhere on the page.

Stop the dev server afterward (Ctrl+C) — this is a manual smoke check, not a step that leaves a process running.

- [ ] **Step 3: Run the full test suite once more**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/router.tsx
git commit -m "feat: add a route to jump directly into a lesson's challenge phase"
```

---

## Post-plan: close out the issue

Once both tasks are merged, comment on and close GitHub issue #34 referencing the commits, per repo convention (see closed issues #35/#32 in CLAUDE.md for the pattern of noting closure directly in CLAUDE.md's "Project status" section on the next status update — not required as part of this plan, just noting where that housekeeping normally happens).
