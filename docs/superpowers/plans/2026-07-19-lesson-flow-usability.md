# Lesson Flow Usability Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement GitHub issue #30 — make `ConceptLesson.challenge` optional (and drop `gitInitLesson`'s), auto-focus the `Terminal` input on mount, and give each lesson phase a distinct heading.

**Architecture:** Three tasks. Task 1 (schema + `gitInitLesson`) and Task 2 (`Terminal` auto-focus) are independent of each other. Task 3 (`LessonPage`) depends on both.

**Tech Stack:** TypeScript (strict), React, React Router, Vitest + React Testing Library + `@testing-library/user-event` — no new dependencies.

## Global Constraints

- No new npm dependencies.
- `ConceptLesson.challenge` is optional (`challenge?: GoalStateChallenge`); `GoalStateChallenge`'s own shape is unchanged.
- A lesson with no `challenge` goes straight from `'walkthrough'` to `'complete'` on its last walkthrough step matching — no `'challenge'` phase is ever entered, no `repoState` reset, no `Terminal` remount.
- `Terminal`'s input focuses automatically on every mount (`useEffect` with an empty dependency array), covering both initial page load and any future remount.
- Each `LessonPage` phase renders a distinct `<h2>` heading: "Walkthrough" / "Your Challenge" / "Lesson Complete!".
- `LessonPage.tsx`'s `LESSONS` lookup map becomes a named export (in addition to the existing default component export) — this is the test seam Task 3 needs to render a lesson-with-a-challenge fixture that isn't `gitInitLesson`.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: Optional `challenge` + `gitInitLesson` update

**Files:**
- Modify: `src/lesson-content/types.ts`
- Modify: `src/lesson-content/lessons/gitInitLesson.ts`
- Modify: `src/lesson-content/lessons/gitInitLesson.test.ts`

**Interfaces:**
- Produces (consumed by Task 3): `ConceptLesson.challenge?: GoalStateChallenge` (was required).

- [ ] **Step 1: Write the failing/changed tests**

Replace the entire contents of `src/lesson-content/lessons/gitInitLesson.test.ts` with:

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

  it('has a walkthrough starting state that is not already initialized', () => {
    const { walkthroughStartingState } = gitInitLesson
    expect(walkthroughStartingState.head.type).toBe('branch')
    expect(walkthroughStartingState.branches).toEqual({})
  })

  it('has no challenge — the walkthrough is the whole lesson', () => {
    expect(gitInitLesson.challenge).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitInitLesson.test.ts`
Expected: FAIL — `gitInitLesson.challenge` is still defined (the removal in Step 4 hasn't happened yet), so the "has no challenge" test fails; the schema still requires `challenge`, so nothing else compiles differently yet at this point (proceed to Step 3 regardless).

- [ ] **Step 3: Make `challenge` optional in the schema**

In `src/lesson-content/types.ts`, change the `ConceptLesson` interface's `challenge` field from:

```ts
  challenge: GoalStateChallenge
```

to:

```ts
  challenge?: GoalStateChallenge
```

(No other change to this file — `GoalStateChallenge`'s own fields are unchanged.)

- [ ] **Step 4: Remove `gitInitLesson`'s challenge**

In `src/lesson-content/lessons/gitInitLesson.ts`, remove the entire `challenge: { ... }` field (and its trailing comma adjustment) so the object literal ends after `walkthrough`:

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
  walkthroughStartingState: createEmptyRepo('not-yet-initialized'),
  walkthrough: [
    {
      narration: 'Turn this folder into a Git repository.',
      accepted: [{ type: 'init' }],
    },
  ],
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitInitLesson.test.ts`
Expected: PASS (4 tests).

- [ ] **Step 6: Run the full test suite and typecheck**

Run: `pnpm exec vitest run`
Expected: at this point, `src/routes/LessonPage.tsx`/`LessonPage.test.tsx` and `src/lesson-content/lessons/gitInitLesson.test.ts` are the only files referencing `gitInitLesson.challenge`; `gitInitLesson.test.ts` now passes (Step 5). `LessonPage.tsx`/`LessonPage.test.tsx` will fail to compile/pass until Task 3 — that's expected at this point in the plan; do not attempt to fix `LessonPage` in this task.

Run: `pnpm exec tsc -b`
Expected: FAILS at this point, specifically inside `src/routes/LessonPage.tsx` (`lesson.challenge.target`/`.startingState`/`.promptText` are now `GoalStateChallenge | undefined`, not `GoalStateChallenge`) — this is expected and will be fixed by Task 3. Do not attempt to fix `LessonPage.tsx` in this task; just confirm the *only* `tsc -b` errors are inside `src/routes/LessonPage.tsx` (no errors in `src/lesson-content/`).

- [ ] **Step 7: Commit**

```bash
git add src/lesson-content/types.ts src/lesson-content/lessons/gitInitLesson.ts src/lesson-content/lessons/gitInitLesson.test.ts
git commit -m "feat: make ConceptLesson.challenge optional, drop gitInitLesson's challenge"
```

---

## Task 2: `Terminal` auto-focus

**Files:**
- Modify: `src/components/Terminal/Terminal.tsx`
- Modify: `src/components/Terminal/Terminal.test.tsx`

**Interfaces:** none — purely internal to `Terminal`, no prop/type changes.

- [ ] **Step 1: Write the failing test**

In `src/components/Terminal/Terminal.test.tsx`, add this `it` block inside the existing `describe('Terminal', ...)` (do not remove or modify the 10 existing tests):

```ts
  it('focuses the command input automatically on mount', () => {
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )
    expect(screen.getByLabelText(/git command input/i)).toHaveFocus()
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm exec vitest run src/components/Terminal/Terminal.test.tsx`
Expected: FAIL — the new test fails (input is not focused), the 10 existing tests still pass.

- [ ] **Step 3: Add the auto-focus effect**

Modify `src/components/Terminal/Terminal.tsx`:

Change the React import line from:

```ts
import { useId, useState } from 'react'
```

to:

```ts
import { useEffect, useId, useRef, useState } from 'react'
```

Inside the `Terminal` function body, after the existing `const inputId = useId()` line, add:

```ts
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])
```

Add `ref={inputRef}` to the existing `<input>` element (alongside its existing `id`, `value`, `onChange`, etc. props — order doesn't matter).

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm exec vitest run src/components/Terminal/Terminal.test.tsx`
Expected: PASS (11 tests — the 10 existing plus the 1 new one).

- [ ] **Step 5: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS for every suite except `src/routes/LessonPage.test.tsx` (still broken from Task 1, fixed in Task 3 — this is expected at this point in the plan).

Run: `pnpm exec eslint src/components/Terminal`
Expected: no errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/Terminal/Terminal.tsx src/components/Terminal/Terminal.test.tsx
git commit -m "feat: auto-focus Terminal input on mount"
```

---

## Task 3: `LessonPage` — optional-challenge handling + phase headings

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Modify: `src/routes/LessonPage.test.tsx`

**Interfaces:**
- Consumes: `ConceptLesson.challenge?` (Task 1); `Terminal`'s auto-focus behavior (Task 2, exercised transitively — no new prop).
- Produces: `LESSONS` becomes a named export from `src/routes/LessonPage.tsx` (in addition to the existing default export), consumed only by this task's own test file.

- [ ] **Step 1: Write the failing tests**

Replace the entire contents of `src/routes/LessonPage.test.tsx` with:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import LessonPage, { LESSONS } from './LessonPage'
import { gitInitLesson } from '../lesson-content'
import type { ConceptLesson, GoalStateChallenge } from '../lesson-content'
import { getProgress } from '../progress'
import { createEmptyRepo } from '../git-engine'

const challengeLessonChallenge: GoalStateChallenge = {
  promptText: 'Now initialize it again, on your own.',
  startingState: createEmptyRepo('challenge-start'),
  target: {
    branches: {},
    head: { type: 'branch', branchName: 'main' },
  },
}

const challengeLesson: ConceptLesson = {
  id: 'test-lesson-with-challenge',
  worldId: 'world-1',
  title: 'Test Lesson With Challenge',
  commandName: 'init',
  explainer: {
    explainerText: 'Explainer text.',
    metaphorText: 'Metaphor text.',
  },
  walkthroughStartingState: createEmptyRepo('walkthrough-start'),
  walkthrough: [
    {
      narration: 'Run init to begin.',
      accepted: [{ type: 'init' }],
    },
  ],
  challenge: challengeLessonChallenge,
}

LESSONS[challengeLesson.id] = challengeLesson

function renderLessonPage(lessonId: string) {
  const router = createMemoryRouter(
    [{ path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> }],
    { initialEntries: [`/world/world-1/lesson/${lessonId}`] },
  )
  render(<RouterProvider router={router} />)
}

describe('LessonPage', () => {
  it('renders a "lesson not found" fallback for an unrecognized lesson id', () => {
    renderLessonPage('not-a-real-lesson')

    expect(screen.getByText(/lesson not found/i)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /back to worlds/i }),
    ).toBeInTheDocument()
  })

  it('completes a lesson with no challenge right after its walkthrough', async () => {
    const user = userEvent.setup()
    renderLessonPage(gitInitLesson.id)

    expect(
      screen.getByRole('heading', { name: /walkthrough/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(gitInitLesson.walkthrough[0].narration),
    ).toBeInTheDocument()

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    expect(
      screen.getByRole('heading', { name: /lesson complete/i }),
    ).toBeInTheDocument()
    expect(getProgress().completedLessonIds).toContain(gitInitLesson.id)
  })

  it('walks through a lesson that has a challenge: walkthrough -> challenge -> complete, resetting the Terminal on the transition', async () => {
    const user = userEvent.setup()
    renderLessonPage(challengeLesson.id)

    expect(
      screen.getByText(challengeLesson.walkthrough[0].narration),
    ).toBeInTheDocument()

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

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

  it('stays on the same walkthrough step after a non-matching command, but still runs it against the engine', async () => {
    const user = userEvent.setup()
    renderLessonPage(gitInitLesson.id)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(
      screen.getByRole('heading', { name: /walkthrough/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByText(gitInitLesson.walkthrough[0].narration),
    ).toBeInTheDocument()
    expect(
      screen.getByText('nothing to commit, working tree clean'),
    ).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/routes/LessonPage.test.tsx`
Expected: FAIL — `LessonPage.tsx` doesn't export `LESSONS` yet, and its current implementation doesn't render phase headings or handle an optional `challenge`.

- [ ] **Step 3: Write the implementation**

Replace the entire contents of `src/routes/LessonPage.tsx` with:

```tsx
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import Terminal from '../components/Terminal/Terminal'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'
import { gitInitLesson } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'
import { markLessonComplete } from '../progress'
import { advanceWalkthrough, validateGoalState } from '../validation'
import type { ExecuteResult, ParsedCommand } from '../command-parser'

type LessonPhase = 'walkthrough' | 'challenge' | 'complete'

export const LESSONS: Record<string, ConceptLesson> = {
  'git-init': gitInitLesson,
}

function LessonPage() {
  const { lessonId } = useParams<{ worldId: string; lessonId: string }>()
  const maybeLesson = lessonId ? LESSONS[lessonId] : undefined

  const [repoState, setRepoState] = useState<RepoState>(
    () => maybeLesson?.walkthroughStartingState ?? createEmptyRepo(),
  )
  const [phase, setPhase] = useState<LessonPhase>('walkthrough')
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
            setPhase('challenge')
            setRepoState(lesson.challenge.startingState)
            setTerminalResetKey((key) => key + 1)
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

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run src/routes/LessonPage.test.tsx`
Expected: PASS (4 tests).

- [ ] **Step 5: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites green.

Run: `pnpm exec eslint src/routes`
Expected: no errors.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.test.tsx
git commit -m "feat: optional challenge phase and clearer phase headings in LessonPage"
```

---

## Not in scope for this plan

- A more elaborate transient transition banner/animation between phases — deferred per the design spec's Non-Goals.
- Authoring a challenge for any future lesson — a per-lesson content decision (issues #11-25).

## Verification

1. `pnpm exec vitest run` — all tests pass, including the 1 changed `gitInitLesson` test file (now 4 tests), 1 new `Terminal` test (now 11 tests), and the 4 `LessonPage` tests.
2. `pnpm exec tsc -b` — no type errors (strict mode).
3. `pnpm exec eslint .` — no lint errors.
