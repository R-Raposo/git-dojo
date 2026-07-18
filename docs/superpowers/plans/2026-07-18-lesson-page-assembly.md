# Assemble LessonPage Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement GitHub issue #26 — replace the `LessonPage` placeholder with a real four-beat Concept Lesson screen (explainer -> guided walkthrough -> goal-state challenge -> completion) that composes `Terminal`, `CommitGraph`, lesson content, both validators, and progress persistence.

**Architecture:** Three tasks. Task 1 extends the lesson-content schema (two new required fields) and updates `gitInitLesson` to use them — independent of everything else. Task 2 adds one new optional prop to `Terminal` so a consumer can observe each successfully-typed command — independent of Task 1. Task 3 is the actual `LessonPage` rewrite, depending on both.

**Tech Stack:** TypeScript (strict), React, React Router, Vitest + React Testing Library + `@testing-library/user-event` — no new dependencies.

## Global Constraints

- No new npm dependencies.
- No command-gating anywhere. `Terminal` in `LessonPage` is never given a restricted `supportedCommands` — all supported commands are always available, regardless of lesson/progress state.
- `walkthroughStartingState` (on `ConceptLesson`) and `promptText` (on `GoalStateChallenge`) are both required fields, not optional — every lesson must declare them explicitly.
- The walkthrough and challenge phases use **different** repo states: the walkthrough runs on `lesson.walkthroughStartingState`; completing the last walkthrough step resets `repoState` to `lesson.challenge.startingState`, discarding whatever the walkthrough produced.
- `Terminal`'s new `onCommandExecuted` callback fires once per successful parse+execute — never on a parse error — **unconditionally**, including for commands that don't change `repoState` (e.g. `status`/`log`/`diff`). It is called *after* the existing `onRepoStateChange` call, in that order.
- `LessonPage`'s lesson lookup is a small local `Record<string, ConceptLesson>` keyed by `ConceptLesson.id`, containing only `gitInitLesson`. An unrecognized `lessonId` route param renders a "lesson not found" fallback, not a crash.
- Import `RepoState`/`createEmptyRepo` from `../git-engine`, `ParsedCommand`/`ExecuteResult` from `../command-parser` (or `../../command-parser` inside `components/Terminal/`), `ConceptLesson`/`gitInitLesson` from `../lesson-content`, `advanceWalkthrough`/`validateGoalState` from `../validation`, `getProgress`/`markLessonComplete` from `../progress` — always via each module's barrel `index.ts`, never internal files.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: Lesson-content schema extension + `gitInitLesson` update

**Files:**
- Modify: `src/lesson-content/types.ts`
- Modify: `src/lesson-content/lessons/gitInitLesson.ts`
- Modify: `src/lesson-content/lessons/gitInitLesson.test.ts`

**Interfaces:**
- Consumes: `RepoState`, `createEmptyRepo` (`../../git-engine` barrel, already imported in `gitInitLesson.ts`).
- Produces (consumed by Task 3): `ConceptLesson.walkthroughStartingState: RepoState` and `GoalStateChallenge.promptText: string`, both required fields on the existing exported types; `gitInitLesson` populated with both.

- [ ] **Step 1: Add the two fields to the schema types**

In `src/lesson-content/types.ts`, modify `ConceptLesson` and `GoalStateChallenge` to:

```ts
export interface ConceptLesson {
  id: string
  worldId: string
  title: string
  commandName: SupportedCommandName
  explainer: LessonExplainer
  walkthroughStartingState: RepoState
  walkthrough: WalkthroughStep[]
  challenge: GoalStateChallenge
}
```

```ts
export interface GoalStateChallenge {
  promptText: string
  startingState: RepoState
  target: TargetStateDescriptor
}
```

(Only these two interfaces change; `LessonExplainer`, `WalkthroughStep`, `TargetStateDescriptor`, `TargetBranchDescriptor`, `TargetHeadDescriptor` are unchanged.)

- [ ] **Step 2: Update `gitInitLesson` to satisfy the new required fields**

Modify `src/lesson-content/lessons/gitInitLesson.ts` to:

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
  challenge: {
    promptText:
      "Starting fresh, turn this folder into a real Git repository on your own this time.",
    startingState: createEmptyRepo('not-yet-initialized'),
    target: {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
```

- [ ] **Step 3: Add tests for the two new fields**

In `src/lesson-content/lessons/gitInitLesson.test.ts`, add two new `it` blocks inside the existing `describe('gitInitLesson', ...)` (do not remove the 4 existing tests):

```ts
  it('has a non-empty challenge prompt', () => {
    expect(gitInitLesson.challenge.promptText.length).toBeGreaterThan(0)
  })

  it('has a walkthrough starting state that is not already initialized', () => {
    const { walkthroughStartingState } = gitInitLesson
    expect(walkthroughStartingState.head.type).toBe('branch')
    expect(walkthroughStartingState.branches).toEqual({})
  })
```

- [ ] **Step 4: Run tests, typecheck**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitInitLesson.test.ts`
Expected: PASS (6 tests — the 4 existing plus the 2 new ones).

Run: `pnpm exec tsc -b`
Expected: no type errors. (This also confirms no other file references `ConceptLesson`/`GoalStateChallenge` in a way that's now missing the two new required fields — `gitInitLesson` is currently the only `ConceptLesson` literal in the codebase.)

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/types.ts src/lesson-content/lessons/gitInitLesson.ts src/lesson-content/lessons/gitInitLesson.test.ts
git commit -m "feat: add walkthroughStartingState and challenge promptText to lesson schema"
```

---

## Task 2: `Terminal` — add `onCommandExecuted` callback

**Files:**
- Modify: `src/components/Terminal/Terminal.tsx`
- Modify: `src/components/Terminal/Terminal.test.tsx`

**Interfaces:**
- Consumes: `ParsedCommand`, `ExecuteResult` (`../../command-parser` barrel).
- Produces (consumed by Task 3): `TerminalProps.onCommandExecuted?: (command: ParsedCommand, result: ExecuteResult) => void`.

- [ ] **Step 1: Write the failing tests**

In `src/components/Terminal/Terminal.test.tsx`, add these three `it` blocks inside the existing `describe('Terminal', ...)` (do not remove or modify the 7 existing tests):

```ts
  it('calls onCommandExecuted with the parsed command and result after a successful command', async () => {
    const user = userEvent.setup()
    const handleCommandExecuted = vi.fn()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        onCommandExecuted={handleCommandExecuted}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    expect(handleCommandExecuted).toHaveBeenCalledTimes(1)
    expect(handleCommandExecuted.mock.calls[0][0]).toEqual({ type: 'init' })
    expect(handleCommandExecuted.mock.calls[0][1].repoState.head).toEqual({
      type: 'branch',
      branchName: 'main',
    })
  })

  it('calls onCommandExecuted even for a read-only command that does not change repoState', async () => {
    const user = userEvent.setup()
    const handleCommandExecuted = vi.fn()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        onCommandExecuted={handleCommandExecuted}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(handleCommandExecuted).toHaveBeenCalledTimes(1)
    expect(handleCommandExecuted.mock.calls[0][0]).toEqual({ type: 'status' })
  })

  it('does not call onCommandExecuted for invalid input', async () => {
    const user = userEvent.setup()
    const handleCommandExecuted = vi.fn()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        onCommandExecuted={handleCommandExecuted}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git rebase{Enter}')

    expect(handleCommandExecuted).not.toHaveBeenCalled()
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/components/Terminal/Terminal.test.tsx`
Expected: FAIL — the 3 new tests fail (`onCommandExecuted` is not a recognized prop / `handleCommandExecuted` is never called), the 7 existing tests still pass.

- [ ] **Step 3: Add the prop and call it**

Modify `src/components/Terminal/Terminal.tsx`:

Change the imports at the top to also bring in `ParsedCommand`/`ExecuteResult`:

```ts
import type { ExecuteResult, ParsedCommand, SupportedCommandName } from '../../command-parser'
```

(This replaces the existing `import type { SupportedCommandName } from '../../command-parser'` line — consolidate into one type-only import.)

Change `TerminalProps` to:

```ts
interface TerminalProps {
  repoState: RepoState
  onRepoStateChange: (next: RepoState) => void
  supportedCommands?: ReadonlySet<SupportedCommandName>
  onCommandExecuted?: (command: ParsedCommand, result: ExecuteResult) => void
}
```

Change the function signature to destructure the new prop:

```ts
function Terminal({
  repoState,
  onRepoStateChange,
  supportedCommands = DEFAULT_SUPPORTED_COMMANDS,
  onCommandExecuted,
}: TerminalProps) {
```

Inside `handleSubmit`, change:

```ts
    const { repoState: nextRepoState, output } = executeCommand(
      repoState,
      parseResult.command,
    )
    if (nextRepoState !== repoState) {
      onRepoStateChange(nextRepoState)
    }
    setHistory((previous) => [
```

to:

```ts
    const { repoState: nextRepoState, output } = executeCommand(
      repoState,
      parseResult.command,
    )
    if (nextRepoState !== repoState) {
      onRepoStateChange(nextRepoState)
    }
    onCommandExecuted?.(parseResult.command, { repoState: nextRepoState, output })
    setHistory((previous) => [
```

(Everything else in the file — the parse-error branch, the render — is unchanged.)

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run src/components/Terminal/Terminal.test.tsx`
Expected: PASS (10 tests — the 7 existing plus the 3 new ones).

- [ ] **Step 5: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites green (`PlaygroundPage` doesn't pass `onCommandExecuted` — confirm its existing tests still pass unaffected).

Run: `pnpm exec eslint src/components/Terminal`
Expected: no errors.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/Terminal/Terminal.tsx src/components/Terminal/Terminal.test.tsx
git commit -m "feat: add onCommandExecuted callback to Terminal"
```

---

## Task 3: `LessonPage` assembly

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Modify: `src/routes/LessonPage.test.tsx`

**Interfaces:**
- Consumes: `ConceptLesson`, `gitInitLesson` (`../lesson-content` barrel, Task 1's new fields); `Terminal` with `onCommandExecuted` (`../components/Terminal/Terminal`, Task 2); `CommitGraph` (`../components/CommitGraph/CommitGraph`, unchanged); `advanceWalkthrough`, `validateGoalState` (`../validation` barrel, unchanged); `getProgress`, `markLessonComplete` (`../progress` barrel, unchanged); `createEmptyRepo`, `RepoState` (`../git-engine` barrel); `ParsedCommand`, `ExecuteResult` (`../command-parser` barrel).
- Produces: nothing consumed by a later task — this is the final task in the plan.

- [ ] **Step 1: Write the failing tests**

Replace the entire contents of `src/routes/LessonPage.test.tsx` with:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import LessonPage from './LessonPage'
import { gitInitLesson } from '../lesson-content'
import { getProgress } from '../progress'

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

  it('walks through the full lesson flow: walkthrough -> challenge -> complete', async () => {
    const user = userEvent.setup()
    renderLessonPage(gitInitLesson.id)

    expect(
      screen.getByText(gitInitLesson.walkthrough[0].narration),
    ).toBeInTheDocument()

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    expect(
      screen.queryByText(gitInitLesson.walkthrough[0].narration),
    ).not.toBeInTheDocument()
    expect(
      screen.getByText(gitInitLesson.challenge.promptText),
    ).toBeInTheDocument()

    await user.type(input, 'git init{Enter}')

    expect(screen.getByText(/lesson complete/i)).toBeInTheDocument()
    expect(getProgress().completedLessonIds).toContain(gitInitLesson.id)
  })

  it('stays on the same walkthrough step after a non-matching command, but still runs it against the engine', async () => {
    const user = userEvent.setup()
    renderLessonPage(gitInitLesson.id)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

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
Expected: FAIL — the placeholder `LessonPage` doesn't render any of the expected text/behavior.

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

const LESSONS: Record<string, ConceptLesson> = {
  'git-init': gitInitLesson,
}

function LessonPage() {
  const { lessonId } = useParams<{ worldId: string; lessonId: string }>()
  const lesson = lessonId ? LESSONS[lessonId] : undefined

  const [repoState, setRepoState] = useState<RepoState>(
    () => lesson?.walkthroughStartingState ?? createEmptyRepo(),
  )
  const [phase, setPhase] = useState<LessonPhase>('walkthrough')
  const [walkthroughStepIndex, setWalkthroughStepIndex] = useState(0)
  const [terminalResetKey, setTerminalResetKey] = useState(0)

  if (!lesson) {
    return (
      <section>
        <h1>Lesson not found</h1>
        <p>There is no lesson with id "{lessonId}".</p>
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
      )
      if (advance.outcome === 'matched') {
        setWalkthroughStepIndex(advance.nextStepIndex)
        if (advance.complete) {
          setPhase('challenge')
          setRepoState(lesson.challenge.startingState)
          setTerminalResetKey((key) => key + 1)
        }
      }
    } else if (phase === 'challenge') {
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
        <p>{lesson.walkthrough[walkthroughStepIndex].narration}</p>
      )}
      {phase === 'challenge' && <p>{lesson.challenge.promptText}</p>}
      {phase === 'complete' && <p>Lesson complete!</p>}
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
Expected: PASS (3 tests).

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
git commit -m "feat: assemble LessonPage from Terminal, commit graph, lesson content, and validators"
```

---

## Not in scope for this plan

- A real lesson registry grouped by world, beyond the single-entry `LESSONS` map — #27 or a follow-up issue.
- Authoring additional lesson content beyond `gitInitLesson`'s two new fields — issues #10-25.
- Any styling/CSS for `LessonPage` beyond plain semantic HTML (matches the current unstyled state of `WorldListPage`/`PlaygroundPage`).

## Verification

1. `pnpm exec vitest run` — all tests pass, including the 2 new `gitInitLesson` tests, 3 new `Terminal` tests, and 3 new `LessonPage` tests.
2. `pnpm exec tsc -b` — no type errors (strict mode).
3. `pnpm exec eslint .` — no lint errors.
