# Walkthrough Command Formatting Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give every walkthrough step's actionable command its own isolated, monospace `CommandLine` block, and render every other git-command mention in lesson prose as inline `` `code` `` via a new `InlineMarkup` component — a display-only change with no effect on command matching or goal-state validation.

**Architecture:** Two new leaf UI components (`InlineMarkup`, `CommandLine`) under `src/components/`, a new required `command: string` field on `WalkthroughStep` (`src/lesson-content/types.ts`), a content-only rewrite of all 15 lesson files under `src/lesson-content/lessons/` to populate that field and backtick-wrap prose command mentions, and a small `LessonPage.tsx` wiring change to use the two new components instead of raw `{field}` interpolation. A new anti-drift test helper (`assertCommandMatchesAccepted`) is added to each lesson's existing content-integrity test.

**Tech Stack:** React 19 + TypeScript (strict), Vitest + React Testing Library, existing `command-parser` (`parseCommand`) for the anti-drift check.

## Global Constraints

- No change to how commands are matched (`validateWalkthroughStep`, `advanceWalkthrough`, `ParsedCommand` equality) — display-only.
- No change to `GoalStateChallenge.target` or goal-state validation.
- `promptText` never gets an isolated command block — only inline formatting, since a challenge is intentionally open-ended.
- Content authors wrap **every** git command mention in prose with backticks, not just the one command going in the new `command` field.
- `WalkthroughStep.command` must deep-equal one entry in that step's `accepted` array — enforced per-lesson via `assertCommandMatchesAccepted`.
- Follow the existing colocated-file convention: `Component.tsx` + `Component.css` + `Component.test.tsx` in one folder (see `src/components/Modal/`).
- `pnpm test` (`vitest run`) does not type-check (esbuild transpilation only) — `tsc -b` (part of `pnpm run build`) is the only command that will catch a lesson file missing the new required field. Intermediate task commits may leave `tsc -b` red; Task 21 is the point where it must be green again.
- Design spec: `docs/superpowers/specs/2026-07-28-walkthrough-command-formatting-design.md` (issue #58) — read it for full rationale; this plan implements it exactly.

---

## Task 1: `WalkthroughStep` schema change

**Files:**
- Modify: `src/lesson-content/types.ts`

**Interfaces:**
- Produces: `WalkthroughStep.command: string` — the literal command text for a step, consumed by `CommandLine` (Task 4) and `assertCommandMatchesAccepted` (Task 2).

- [x] **Step 1: Add the `command` field to `WalkthroughStep`**

In `src/lesson-content/types.ts`, replace:

```ts
export interface WalkthroughStep {
  narration: string
  accepted: ParsedCommand[]
  /**
   * Set when this step's whole point is that the accepted command does
   * nothing (e.g. a second `git push` with nothing new to send). Without
   * this, a matching command that made no actual change to the repo is
   * treated as a mismatch rather than progress.
   */
  allowNoOp?: boolean
}
```

with:

```ts
export interface WalkthroughStep {
  narration: string
  /** The literal command text the player should type for this step, e.g. `git add .`. */
  command: string
  accepted: ParsedCommand[]
  /**
   * Set when this step's whole point is that the accepted command does
   * nothing (e.g. a second `git push` with nothing new to send). Without
   * this, a matching command that made no actual change to the repo is
   * treated as a mismatch rather than progress.
   */
  allowNoOp?: boolean
}
```

- [x] **Step 2: Commit**

```bash
git add src/lesson-content/types.ts
git commit -m "feat: add required command field to WalkthroughStep"
```

(This intentionally makes `tsc -b` fail across all 15 lesson files and `LessonPage.test.tsx`'s inline fixtures until Tasks 5–20 backfill the field. `pnpm test` still passes since Vitest doesn't type-check.)

---

## Task 2: `assertCommandMatchesAccepted` test helper

**Files:**
- Create: `src/lesson-content/testHelpers/assertCommandMatchesAccepted.ts`
- Test: `src/lesson-content/testHelpers/assertCommandMatchesAccepted.test.ts`

**Interfaces:**
- Consumes: `parseCommand` from `src/command-parser` (`parseCommand(input: string): ParseResult`, where `ParseResult = { ok: true; command: ParsedCommand } | { ok: false; error: string }`); `WalkthroughStep` from `../types`.
- Produces: `assertCommandMatchesAccepted(step: WalkthroughStep): void` — throws (via Vitest's `expect`) if `step.command` fails to parse or doesn't deep-equal any entry in `step.accepted`. Consumed by every lesson's `*.test.ts` in Tasks 6–20.

- [x] **Step 1: Write the failing test**

Create `src/lesson-content/testHelpers/assertCommandMatchesAccepted.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { assertCommandMatchesAccepted } from './assertCommandMatchesAccepted'
import type { WalkthroughStep } from '../types'

describe('assertCommandMatchesAccepted', () => {
  it('passes when command parses to the one accepted entry', () => {
    const step: WalkthroughStep = {
      narration: 'Check the status.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    }
    expect(() => assertCommandMatchesAccepted(step)).not.toThrow()
  })

  it('passes when command matches one of several accepted entries', () => {
    const step: WalkthroughStep = {
      narration: 'Stage everything.',
      command: 'git add .',
      accepted: [
        { type: 'add', filePaths: ['.'] },
        { type: 'add', filePaths: ['menu.txt'] },
      ],
    }
    expect(() => assertCommandMatchesAccepted(step)).not.toThrow()
  })

  it('fails when command parses but matches none of the accepted entries', () => {
    const step: WalkthroughStep = {
      narration: 'Check the status.',
      command: 'git log',
      accepted: [{ type: 'status' }],
    }
    expect(() => assertCommandMatchesAccepted(step)).toThrow()
  })

  it('fails when command is not valid git syntax at all', () => {
    const step: WalkthroughStep = {
      narration: 'Do something.',
      command: 'not a git command',
      accepted: [{ type: 'status' }],
    }
    expect(() => assertCommandMatchesAccepted(step)).toThrow()
  })
})
```

- [x] **Step 2: Run it to confirm it fails**

Run: `pnpm exec vitest run src/lesson-content/testHelpers/assertCommandMatchesAccepted.test.ts`
Expected: FAIL — cannot find module `./assertCommandMatchesAccepted`.

- [x] **Step 3: Implement the helper**

Create `src/lesson-content/testHelpers/assertCommandMatchesAccepted.ts`:

```ts
import { expect } from 'vitest'
import { parseCommand } from '../../command-parser'
import type { WalkthroughStep } from '../types'

export function assertCommandMatchesAccepted(step: WalkthroughStep): void {
  const result = parseCommand(step.command)
  expect(result.ok, result.ok ? undefined : result.error).toBe(true)
  if (result.ok) {
    expect(step.accepted).toContainEqual(result.command)
  }
}
```

- [x] **Step 4: Run it to confirm it passes**

Run: `pnpm exec vitest run src/lesson-content/testHelpers/assertCommandMatchesAccepted.test.ts`
Expected: PASS (4 tests)

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/testHelpers/assertCommandMatchesAccepted.ts src/lesson-content/testHelpers/assertCommandMatchesAccepted.test.ts
git commit -m "test: add assertCommandMatchesAccepted lesson content helper"
```

---

## Task 3: `InlineMarkup` component

**Files:**
- Create: `src/components/InlineMarkup/InlineMarkup.tsx`
- Create: `src/components/InlineMarkup/InlineMarkup.css`
- Test: `src/components/InlineMarkup/InlineMarkup.test.tsx`

**Interfaces:**
- Produces: `function InlineMarkup({ text }: { text: string }): JSX.Element` — consumed by `LessonPage.tsx` (Task 5).

- [x] **Step 1: Write the failing test**

Create `src/components/InlineMarkup/InlineMarkup.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import InlineMarkup from './InlineMarkup'

describe('InlineMarkup', () => {
  it('renders plain text with no backticks unchanged', () => {
    render(<InlineMarkup text="Two new files are sitting in your working directory." />)
    expect(
      screen.getByText('Two new files are sitting in your working directory.'),
    ).toBeInTheDocument()
  })

  it('renders a single backtick-delimited pair as inline code', () => {
    render(<InlineMarkup text="Use `git status` to check." />)
    const code = screen.getByText('git status')
    expect(code.tagName).toBe('CODE')
    expect(code).toHaveClass('inline-command')
  })

  it('renders multiple backtick-delimited pairs as separate code elements', () => {
    render(<InlineMarkup text="Try `git checkout -b` or `git switch -c`." />)
    expect(screen.getByText('git checkout -b').tagName).toBe('CODE')
    expect(screen.getByText('git switch -c').tagName).toBe('CODE')
  })

  it('falls back to plain text when a backtick is unpaired', () => {
    render(<InlineMarkup text="An unpaired ` backtick stays plain." />)
    expect(
      screen.getByText('An unpaired ` backtick stays plain.'),
    ).toBeInTheDocument()
  })
})
```

- [x] **Step 2: Run it to confirm it fails**

Run: `pnpm exec vitest run src/components/InlineMarkup/InlineMarkup.test.tsx`
Expected: FAIL — cannot find module `./InlineMarkup`.

- [x] **Step 3: Implement the component**

Create `src/components/InlineMarkup/InlineMarkup.tsx`:

```tsx
import type { ReactNode } from 'react'
import './InlineMarkup.css'

interface InlineMarkupProps {
  text: string
}

function InlineMarkup({ text }: InlineMarkupProps) {
  const parts: ReactNode[] = []
  let remaining = text
  let key = 0

  while (remaining.length > 0) {
    const start = remaining.indexOf('`')
    if (start === -1) {
      parts.push(remaining)
      break
    }
    const end = remaining.indexOf('`', start + 1)
    if (end === -1) {
      parts.push(remaining)
      break
    }
    if (start > 0) {
      parts.push(remaining.slice(0, start))
    }
    parts.push(
      <code key={key++} className="inline-command">
        {remaining.slice(start + 1, end)}
      </code>,
    )
    remaining = remaining.slice(end + 1)
  }

  return <>{parts}</>
}

export default InlineMarkup
```

Create `src/components/InlineMarkup/InlineMarkup.css`:

```css
.inline-command {
  font-family: var(--font-code);
  background: var(--color-bg);
  border: 1px solid var(--color-border);
  border-radius: 0.25rem;
  padding: 0 0.3em;
  font-size: 0.9em;
}
```

- [x] **Step 4: Run it to confirm it passes**

Run: `pnpm exec vitest run src/components/InlineMarkup/InlineMarkup.test.tsx`
Expected: PASS (4 tests)

- [x] **Step 5: Commit**

```bash
git add src/components/InlineMarkup
git commit -m "feat: add InlineMarkup component for inline command references"
```

---

## Task 4: `CommandLine` component

**Files:**
- Create: `src/components/CommandLine/CommandLine.tsx`
- Create: `src/components/CommandLine/CommandLine.css`
- Test: `src/components/CommandLine/CommandLine.test.tsx`

**Interfaces:**
- Produces: `function CommandLine({ command }: { command: string }): JSX.Element` — consumed by `LessonPage.tsx` (Task 5).

- [x] **Step 1: Write the failing test**

Create `src/components/CommandLine/CommandLine.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CommandLine from './CommandLine'

describe('CommandLine', () => {
  it('renders the command text inside a monospace code element', () => {
    render(<CommandLine command="git status" />)
    const code = screen.getByText('git status')
    expect(code.tagName).toBe('CODE')
  })

  it('wraps the code element in its own command-line container', () => {
    render(<CommandLine command="git add ." />)
    expect(screen.getByText('git add .').closest('.command-line')).not.toBeNull()
  })
})
```

- [x] **Step 2: Run it to confirm it fails**

Run: `pnpm exec vitest run src/components/CommandLine/CommandLine.test.tsx`
Expected: FAIL — cannot find module `./CommandLine`.

- [x] **Step 3: Implement the component**

Create `src/components/CommandLine/CommandLine.tsx`:

```tsx
import './CommandLine.css'

interface CommandLineProps {
  command: string
}

function CommandLine({ command }: CommandLineProps) {
  return (
    <div className="command-line">
      <code>{command}</code>
    </div>
  )
}

export default CommandLine
```

Create `src/components/CommandLine/CommandLine.css`:

```css
.command-line {
  font-family: var(--font-code);
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-left: 3px solid var(--color-accent-rail);
  border-radius: 0.375rem;
  padding: var(--space-2) var(--space-3);
  margin: var(--space-2) 0;
}

.command-line code {
  font-family: inherit;
}
```

- [x] **Step 4: Run it to confirm it passes**

Run: `pnpm exec vitest run src/components/CommandLine/CommandLine.test.tsx`
Expected: PASS (2 tests)

- [x] **Step 5: Commit**

```bash
git add src/components/CommandLine
git commit -m "feat: add CommandLine component for the walkthrough's next command"
```

---

## Task 5: Wire `InlineMarkup`/`CommandLine` into `LessonPage`

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Modify: `src/routes/LessonPage.test.tsx`

**Interfaces:**
- Consumes: `InlineMarkup` (Task 3), `CommandLine` (Task 4), `WalkthroughStep.command` (Task 1).

- [x] **Step 1: Update `LessonPage.tsx` imports**

In `src/routes/LessonPage.tsx`, replace:

```tsx
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import FileExplorer from '../components/FileExplorer/FileExplorer'
import ResizablePanels from '../components/ResizablePanels/ResizablePanels'
import Terminal from '../components/Terminal/Terminal'
```

with:

```tsx
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CommandLine from '../components/CommandLine/CommandLine'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import FileExplorer from '../components/FileExplorer/FileExplorer'
import InlineMarkup from '../components/InlineMarkup/InlineMarkup'
import ResizablePanels from '../components/ResizablePanels/ResizablePanels'
import Terminal from '../components/Terminal/Terminal'
```

- [x] **Step 2: Render explainer/metaphor/narration/challenge text through `InlineMarkup`, and add `CommandLine`**

Replace:

```tsx
                <div className="lesson-page-content">
                  <p>{lesson.explainer.explainerText}</p>
                  {phase === 'walkthrough' && (
                    <div>
                      <h2>Walkthrough</h2>
                      <p>
                        {lesson.walkthrough[walkthroughStepIndex].narration}
                      </p>
                      {lesson.challenge && (
                        <Link to={`/learn/${lesson.id}/challenge`}>
                          Skip to Challenge
                        </Link>
                      )}
                    </div>
                  )}
                  {phase === 'walkthroughComplete' && lesson.challenge && (
                    <div>
                      <h2>Walkthrough Complete!</h2>
                      <p>{lesson.challenge.walkthroughCompleteText}</p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleStartChallenge}
                      >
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
                  <Link to="/learn">Back to units</Link>
                </div>
```

with:

```tsx
                <div className="lesson-page-content">
                  <p>
                    <InlineMarkup text={lesson.explainer.explainerText} />
                  </p>
                  {phase === 'walkthrough' && (
                    <div>
                      <h2>Walkthrough</h2>
                      <p>
                        <InlineMarkup
                          text={lesson.walkthrough[walkthroughStepIndex].narration}
                        />
                      </p>
                      <CommandLine
                        command={lesson.walkthrough[walkthroughStepIndex].command}
                      />
                      {lesson.challenge && (
                        <Link to={`/learn/${lesson.id}/challenge`}>
                          Skip to Challenge
                        </Link>
                      )}
                    </div>
                  )}
                  {phase === 'walkthroughComplete' && lesson.challenge && (
                    <div>
                      <h2>Walkthrough Complete!</h2>
                      <p>
                        <InlineMarkup text={lesson.challenge.walkthroughCompleteText} />
                      </p>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={handleStartChallenge}
                      >
                        Start Challenge
                      </button>
                    </div>
                  )}
                  {phase === 'challenge' && lesson.challenge && (
                    <div>
                      <h2>Your Challenge</h2>
                      <p>
                        <InlineMarkup text={lesson.challenge.promptText} />
                      </p>
                    </div>
                  )}
                  {phase === 'complete' && <h2>Lesson Complete!</h2>}
                  <Link to="/learn">Back to units</Link>
                </div>
```

- [x] **Step 3: Also wrap the header's metaphor text**

Replace:

```tsx
            <header className="lesson-page-header">
              <h1>{lesson.title}</h1>
              <p className="lesson-page-goal">{lesson.explainer.metaphorText}</p>
            </header>
```

with:

```tsx
            <header className="lesson-page-header">
              <h1>{lesson.title}</h1>
              <p className="lesson-page-goal">
                <InlineMarkup text={lesson.explainer.metaphorText} />
              </p>
            </header>
```

- [x] **Step 4: Backfill `command` on `LessonPage.test.tsx`'s inline lesson fixtures**

In `src/routes/LessonPage.test.tsx`, replace:

```tsx
  walkthrough: [
    {
      narration: 'Run init to begin.',
      accepted: [{ type: 'init' }],
    },
  ],
  challenge: challengeLessonChallenge,
}
```

with:

```tsx
  walkthrough: [
    {
      narration: 'Run init to begin.',
      command: 'git init',
      accepted: [{ type: 'init' }],
    },
  ],
  challenge: challengeLessonChallenge,
}
```

Replace:

```tsx
  walkthrough: [
    {
      narration: 'Ship it with git commit -m "Save it".',
      accepted: [{ type: 'commit', message: 'Save it' }],
    },
    {
      narration: 'Ship a second save point.',
      accepted: [{ type: 'commit', message: 'Save it again' }],
    },
  ],
}
```

with:

```tsx
  walkthrough: [
    {
      narration: 'Ship it with git commit -m "Save it".',
      command: 'git commit -m "Save it"',
      accepted: [{ type: 'commit', message: 'Save it' }],
    },
    {
      narration: 'Ship a second save point.',
      command: 'git commit -m "Save it again"',
      accepted: [{ type: 'commit', message: 'Save it again' }],
    },
  ],
}
```

Replace:

```tsx
  walkthrough: [
    {
      narration: 'Stage notes.txt.',
      accepted: [{ type: 'add', filePaths: ['notes.txt'] }],
    },
  ],
}
```

with:

```tsx
  walkthrough: [
    {
      narration: 'Stage notes.txt.',
      command: 'git add notes.txt',
      accepted: [{ type: 'add', filePaths: ['notes.txt'] }],
    },
  ],
}
```

- [x] **Step 5: Run the full `LessonPage` test file**

Run: `pnpm exec vitest run src/routes/LessonPage.test.tsx`
Expected: PASS (all existing tests, unaffected by the display-only change — note `gitInitLesson` doesn't have its `command` field yet until Task 6, but this file doesn't render `gitInitLesson`'s `CommandLine` in any test-critical assertion, so it will still pass with `command` temporarily `undefined` there)

- [x] **Step 6: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.test.tsx
git commit -m "feat: render lesson prose and the next command through InlineMarkup/CommandLine"
```

---

## Task 6: `gitInitLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitInitLesson.ts`
- Modify: `src/lesson-content/lessons/gitInitLesson.test.ts`

- [x] **Step 1: Add `command` field**

In `src/lesson-content/lessons/gitInitLesson.ts`, replace:

```ts
  walkthrough: [
    {
      narration: 'Turn this folder into a Git repository.',
      accepted: [{ type: 'init' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: 'Turn this folder into a Git repository.',
      command: 'git init',
      accepted: [{ type: 'init' }],
    },
  ],
```

(No narration edit needed — this narration never named the command literally, and no other command mentions appear in the explainer/metaphor text.)

- [x] **Step 2: Add the anti-drift check to the test file**

In `src/lesson-content/lessons/gitInitLesson.test.ts`, replace:

```ts
import { describe, expect, it } from 'vitest'
import { gitInitLesson } from './gitInitLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitInitLesson } from './gitInitLesson'
```

Replace:

```ts
  it('has a walkthrough with at least one step, each with at least one accepted command', () => {
    expect(gitInitLesson.walkthrough.length).toBeGreaterThan(0)
    for (const step of gitInitLesson.walkthrough) {
      expect(step.accepted.length).toBeGreaterThan(0)
    }
  })
```

with:

```ts
  it('has a walkthrough with at least one step, each with at least one accepted command', () => {
    expect(gitInitLesson.walkthrough.length).toBeGreaterThan(0)
    for (const step of gitInitLesson.walkthrough) {
      expect(step.accepted.length).toBeGreaterThan(0)
    }
  })

  it('has a command field on every walkthrough step that matches one of its accepted commands', () => {
    for (const step of gitInitLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })
```

- [x] **Step 3: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitInitLesson.test.ts`
Expected: PASS

- [x] **Step 4: Commit**

```bash
git add src/lesson-content/lessons/gitInitLesson.ts src/lesson-content/lessons/gitInitLesson.test.ts
git commit -m "feat: add command field to git-init lesson walkthrough"
```

---

## Task 7: `gitAddLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitAddLesson.ts`
- Modify: `src/lesson-content/lessons/gitAddLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

In `src/lesson-content/lessons/gitAddLesson.ts`, replace the whole `walkthrough` array:

```ts
  walkthrough: [
    {
      narration:
        'Two new files are sitting in your working directory. See where they stand — run git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "Both are untracked: Git sees them but isn't tracking them yet. Stage the menu — run git add menu.txt.",
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Look again — run git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'menu.txt is on the dock; recipes.txt is still untracked. Stage the rest — git add . stages everything in the working directory.',
      accepted: [
        { type: 'add', filePaths: ['.'] },
        { type: 'add', filePaths: ['recipes.txt'] },
        { type: 'add', filePaths: ['menu.txt', 'recipes.txt'] },
        { type: 'add', filePaths: ['recipes.txt', 'menu.txt'] },
      ],
    },
    {
      narration:
        'Changed your mind about the recipes — take that box back off the dock with git restore --staged recipes.txt.',
      accepted: [{ type: 'restore', filePaths: ['recipes.txt'] }],
    },
    {
      narration:
        'One last look — run git status. recipes.txt is untracked again, and its contents were never touched.',
      accepted: [{ type: 'status' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: 'Two new files are sitting in your working directory. See where they stand.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration: "Both are untracked: Git sees them but isn't tracking them yet. Stage the menu.",
      command: 'git add menu.txt',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Look again.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'menu.txt is on the dock; recipes.txt is still untracked. Stage the rest — `git add .` stages everything in the working directory.',
      command: 'git add .',
      accepted: [
        { type: 'add', filePaths: ['.'] },
        { type: 'add', filePaths: ['recipes.txt'] },
        { type: 'add', filePaths: ['menu.txt', 'recipes.txt'] },
        { type: 'add', filePaths: ['recipes.txt', 'menu.txt'] },
      ],
    },
    {
      narration: 'Changed your mind about the recipes — take that box back off the dock.',
      command: 'git restore --staged recipes.txt',
      accepted: [{ type: 'restore', filePaths: ['recipes.txt'] }],
    },
    {
      narration:
        'One last look. recipes.txt is untracked again, and its contents were never touched.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions in explainer/metaphor/challenge text**

Replace:

```ts
  explainer: {
    explainerText:
      "A commit saves a snapshot of your project, but you choose what goes into it. git add copies a file's current contents into the staging area — the draft of your next save point. Files you don't add stay out of the next commit.",
    metaphorText:
      "Think of the staging area as a loading dock behind your workshop. git add carries a box onto the dock. Nothing ships until the truck leaves — that's a commit — and only what's on the dock goes with it. Put a box on by mistake? git restore --staged takes it back off, and the box itself is never damaged.",
  },
```

with:

```ts
  explainer: {
    explainerText:
      "A commit saves a snapshot of your project, but you choose what goes into it. `git add` copies a file's current contents into the staging area — the draft of your next save point. Files you don't add stay out of the next commit.",
    metaphorText:
      "Think of the staging area as a loading dock behind your workshop. `git add` carries a box onto the dock. Nothing ships until the truck leaves — that's a commit — and only what's on the dock goes with it. Put a box on by mistake? `git restore --staged` takes it back off, and the box itself is never damaged.",
  },
```

Replace:

```ts
    walkthroughCompleteText:
      "You've seen the full loop: git status to see what's out there, git add to load boxes onto the dock, and git restore --staged to take one back off without touching its contents. Now put it together yourself.",
    promptText:
      "The menu changed and today's specials are ready to publish. Stage the updated menu.txt and the new specials.txt for the next save — but leave scratch.txt out. Staged something by mistake? git restore --staged <file> takes it back off the dock.",
```

with:

```ts
    walkthroughCompleteText:
      "You've seen the full loop: `git status` to see what's out there, `git add` to load boxes onto the dock, and `git restore --staged` to take one back off without touching its contents. Now put it together yourself.",
    promptText:
      "The menu changed and today's specials are ready to publish. Stage the updated menu.txt and the new specials.txt for the next save — but leave scratch.txt out. Staged something by mistake? `git restore --staged <file>` takes it back off the dock.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

In `src/lesson-content/lessons/gitAddLesson.test.ts`, replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitAddLesson } from './gitAddLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitAddLesson } from './gitAddLesson'
```

Replace:

```ts
describe('gitAddLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
```

with:

```ts
describe('gitAddLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitAddLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitAddLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitAddLesson.ts src/lesson-content/lessons/gitAddLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-add lesson"
```

---

## Task 8: `gitCommitLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitCommitLesson.ts`
- Modify: `src/lesson-content/lessons/gitCommitLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration:
        'Two files are already sitting on the dock, staged and ready. Check with git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'Ship them — take the snapshot with git commit -m "First save". The message is how future-you finds this save point.',
      accepted: [{ type: 'commit', message: 'First save' }],
    },
    {
      narration: "It's on the record. See your save point with git log.",
      accepted: [{ type: 'log' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: 'Two files are already sitting on the dock, staged and ready.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'Ship them — take the snapshot. The message is how future-you finds this save point.',
      command: 'git commit -m "First save"',
      accepted: [{ type: 'commit', message: 'First save' }],
    },
    {
      narration: "It's on the record. See your save point.",
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      'Staging chooses what goes into the snapshot; git commit takes it. A commit is a permanent save point: the staged contents, a message describing them, and a link to the save point before it.',
```

with:

```ts
    explainerText:
      'Staging chooses what goes into the snapshot; `git commit` takes it. A commit is a permanent save point: the staged contents, a message describing them, and a link to the save point before it.',
```

Replace:

```ts
    walkthroughCompleteText:
      "You've staged and shipped a save point with git commit -m. Now do the whole loop yourself, from staging through commit.",
```

with:

```ts
    walkthroughCompleteText:
      "You've staged and shipped a save point with `git commit -m`. Now do the whole loop yourself, from staging through commit.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import type { WalkthroughStep } from '../types'
import { gitCommitLesson } from './gitCommitLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import type { WalkthroughStep } from '../types'
import { gitCommitLesson } from './gitCommitLesson'
```

Replace:

```ts
describe('gitCommitLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
```

with:

```ts
describe('gitCommitLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitCommitLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
```

Note: the locally-defined `steps: WalkthroughStep[]` fixture further down in this file (in the no-op-commit test) also needs a `command` field per step now that the interface requires one — add `command: 'git commit -m "First save"'` and `command: 'git commit -m "Second save"'` respectively:

Replace:

```ts
    const steps: WalkthroughStep[] = [
      {
        narration: 'Ship it — any message is fine.',
        accepted: [{ type: 'commit', message: 'First save' }],
      },
      {
        narration: 'Ship it again — any message is fine.',
        accepted: [{ type: 'commit', message: 'Second save' }],
      },
    ]
```

with:

```ts
    const steps: WalkthroughStep[] = [
      {
        narration: 'Ship it — any message is fine.',
        command: 'git commit -m "First save"',
        accepted: [{ type: 'commit', message: 'First save' }],
      },
      {
        narration: 'Ship it again — any message is fine.',
        command: 'git commit -m "Second save"',
        accepted: [{ type: 'commit', message: 'Second save' }],
      },
    ]
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitCommitLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitCommitLesson.ts src/lesson-content/lessons/gitCommitLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-commit lesson"
```

---

## Task 9: `gitStatusLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitStatusLesson.ts`
- Modify: `src/lesson-content/lessons/gitStatusLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration:
        'This repository is mid-workday. Run git status and read the checklist.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "Three states at once: menu.txt is modified (changed since it was staged), recipes.txt is staged (on the dock), specials.txt is untracked (new on the floor) — and prices.txt is clean, so it isn't listed at all. Put the new menu on the dock: git add menu.txt.",
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Check the list again — git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'menu.txt moved to staged. Ship everything on the dock: git commit -m "Ship the dock".',
      accepted: [{ type: 'commit', message: 'Ship the dock' }],
    },
    {
      narration:
        'One last check — git status. Only untracked specials.txt is left; everything else is saved and clean.',
      accepted: [{ type: 'status' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: 'This repository is mid-workday. Read the checklist.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "Three states at once: menu.txt is modified (changed since it was staged), recipes.txt is staged (on the dock), specials.txt is untracked (new on the floor) — and prices.txt is clean, so it isn't listed at all. Put the new menu on the dock.",
      command: 'git add menu.txt',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Check the list again.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration: 'menu.txt moved to staged. Ship everything on the dock.',
      command: 'git commit -m "Ship the dock"',
      accepted: [{ type: 'commit', message: 'Ship the dock' }],
    },
    {
      narration:
        'One last check. Only untracked specials.txt is left; everything else is saved and clean.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      'git status answers "where is everything right now?" Every file is in one of four states: untracked (Git has never been told about it), modified (changed since it was last staged), staged (on the dock, going into the next commit), or clean (identical to the last save — status stays quiet about those).',
```

with:

```ts
    explainerText:
      '`git status` answers "where is everything right now?" Every file is in one of four states: untracked (Git has never been told about it), modified (changed since it was last staged), staged (on the dock, going into the next commit), or clean (identical to the last save — status stays quiet about those).',
```

Replace:

```ts
    walkthroughCompleteText:
      "You've read the checklist through untracked, modified, staged, and clean files. Now use git status to work out what's out of sync here.",
    promptText:
      "Something's out of sync in this repository, but nobody will tell you what. Use git status to find out, then get every file saved — status should end up reporting a completely clean tree.",
```

with:

```ts
    walkthroughCompleteText:
      "You've read the checklist through untracked, modified, staged, and clean files. Now use `git status` to work out what's out of sync here.",
    promptText:
      "Something's out of sync in this repository, but nobody will tell you what. Use `git status` to find out, then get every file saved — status should end up reporting a completely clean tree.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { status } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitStatusLesson } from './gitStatusLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { status } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitStatusLesson } from './gitStatusLesson'
```

Replace:

```ts
describe('gitStatusLesson walkthrough', () => {
  it('starts with all three visible states present at once', () => {
```

with:

```ts
describe('gitStatusLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitStatusLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('starts with all three visible states present at once', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitStatusLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitStatusLesson.ts src/lesson-content/lessons/gitStatusLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-status lesson"
```

---

## Task 10: `gitignoreLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitignoreLesson.ts`
- Modify: `src/lesson-content/lessons/gitignoreLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration:
        "Two new files have shown up since yesterday's commit: specials.txt (today's specials) and shift-notes.log (whoever opened jotted a quick note). Check the checklist — git status.",
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "Both are untracked. shift-notes.log is barista scratch — there'll be a new one every shift, and none belong in a commit. Open the file explorer, create a file named .gitignore, and put *.log on its own line. Then check the checklist again — git status.",
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "shift-notes.log dropped off the list entirely. specials.txt is still untracked (rightly so), and .gitignore itself shows up too — it's a normal tracked file, never exempted from its own rules. Stage everything that's left — git add .",
      accepted: [
        { type: 'add', filePaths: ['.'] },
        { type: 'add', filePaths: ['specials.txt', '.gitignore'] },
        { type: 'add', filePaths: ['.gitignore', 'specials.txt'] },
      ],
    },
    {
      narration:
        'Ship it — git commit -m "Add specials, ignore log scratch files".',
      accepted: [
        { type: 'commit', message: 'Add specials, ignore log scratch files' },
      ],
    },
    {
      narration:
        "One more check — git status. shift-notes.log is still sitting right there in the working directory, but since it's both ignored and untracked, status stays completely quiet: a clean tree.",
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        '.gitignore is a suggestion, not a lock: naming a file exactly always overrides it. Prove it — git add shift-notes.log stages it anyway.',
      accepted: [{ type: 'add', filePaths: ['shift-notes.log'] }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration:
        "Two new files have shown up since yesterday's commit: specials.txt (today's specials) and shift-notes.log (whoever opened jotted a quick note). Check the checklist.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "Both are untracked. shift-notes.log is barista scratch — there'll be a new one every shift, and none belong in a commit. Open the file explorer, create a file named .gitignore, and put *.log on its own line. Then check the checklist again.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "shift-notes.log dropped off the list entirely. specials.txt is still untracked (rightly so), and .gitignore itself shows up too — it's a normal tracked file, never exempted from its own rules. Stage everything that's left.",
      command: 'git add .',
      accepted: [
        { type: 'add', filePaths: ['.'] },
        { type: 'add', filePaths: ['specials.txt', '.gitignore'] },
        { type: 'add', filePaths: ['.gitignore', 'specials.txt'] },
      ],
    },
    {
      narration: 'Ship it.',
      command: 'git commit -m "Add specials, ignore log scratch files"',
      accepted: [
        { type: 'commit', message: 'Add specials, ignore log scratch files' },
      ],
    },
    {
      narration:
        "One more check. shift-notes.log is still sitting right there in the working directory, but since it's both ignored and untracked, status stays completely quiet: a clean tree.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        '.gitignore is a suggestion, not a lock: naming a file exactly always overrides it. Prove it — stage it by name anyway.',
      command: 'git add shift-notes.log',
      accepted: [{ type: 'add', filePaths: ['shift-notes.log'] }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      "git status and git add . both have to decide what counts as \"new\" — but some files are never meant to be tracked at all: scratch notes, logs, anything regenerated every time. A .gitignore file is a do-not-track list: one pattern per line. A file matching a pattern stops showing up as untracked in git status, and git add . stops picking it up automatically. Naming that file exactly still works though — .gitignore only affects auto-selection, never an explicit git add <file>.",
```

with:

```ts
    explainerText:
      "`git status` and `git add .` both have to decide what counts as \"new\" — but some files are never meant to be tracked at all: scratch notes, logs, anything regenerated every time. A .gitignore file is a do-not-track list: one pattern per line. A file matching a pattern stops showing up as untracked in `git status`, and `git add .` stops picking it up automatically. Naming that file exactly still works though — .gitignore only affects auto-selection, never an explicit `git add <file>`.",
```

Replace:

```ts
    walkthroughCompleteText:
      "You wrote a .gitignore pattern to keep noisy files out of both git status and git add . automatically, committed it alongside real work, watched status stay quiet even with an ignored file still sitting in the working directory, and proved that naming a file exactly still force-adds it despite the pattern. Now set the whole thing up yourself.",
    promptText:
      "Another log file has turned up: till-report.log, and there'll be a new one every night. Create a .gitignore whose only line reads *.log — type it and press Enter so the line is properly terminated — so files like it stop cluttering git status and git add . for good, then save today's seasonal menu. Leave the till report out of the commit entirely.",
```

with:

```ts
    walkthroughCompleteText:
      "You wrote a .gitignore pattern to keep noisy files out of both `git status` and `git add .` automatically, committed it alongside real work, watched status stay quiet even with an ignored file still sitting in the working directory, and proved that naming a file exactly still force-adds it despite the pattern. Now set the whole thing up yourself.",
    promptText:
      "Another log file has turned up: till-report.log, and there'll be a new one every night. Create a .gitignore whose only line reads *.log — type it and press Enter so the line is properly terminated — so files like it stop cluttering `git status` and `git add .` for good, then save today's seasonal menu. Leave the till report out of the commit entirely.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitignoreLesson } from './gitignoreLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitignoreLesson } from './gitignoreLesson'
```

Replace:

```ts
describe('gitignoreLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order, with .gitignore creation spliced in before step 2', () => {
```

with:

```ts
describe('gitignoreLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitignoreLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order, with .gitignore creation spliced in before step 2', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitignoreLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitignoreLesson.ts src/lesson-content/lessons/gitignoreLesson.test.ts
git commit -m "feat: add command field and reformat prose for gitignore lesson"
```

---

## Task 11: `gitLogLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitLogLesson.ts`
- Modify: `src/lesson-content/lessons/gitLogLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration:
        'This repository already has some history. Open the ledger — run git log.',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        'Two save points, newest first. There\'s a staged change waiting — write a new entry with git commit -m "Add the specials".',
      accepted: [{ type: 'commit', message: 'Add the specials' }],
    },
    {
      narration:
        'Read the ledger again — git log. Three entries now, and the newest one is yours.',
      accepted: [{ type: 'log' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: 'This repository already has some history. Open the ledger.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration: "Two save points, newest first. There's a staged change waiting — write a new entry.",
      command: 'git commit -m "Add the specials"',
      accepted: [{ type: 'commit', message: 'Add the specials' }],
    },
    {
      narration: 'Read the ledger again. Three entries now, and the newest one is yours.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      'git log lists your save points, newest first. Each entry is one commit: its identifier and the message that was written when it was saved. It reads history — it never changes anything.',
```

with:

```ts
    explainerText:
      '`git log` lists your save points, newest first. Each entry is one commit: its identifier and the message that was written when it was saved. It reads history — it never changes anything.',
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { log } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough } from '../../validation'
import { gitLogLesson } from './gitLogLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { log } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitLogLesson } from './gitLogLesson'
```

Replace:

```ts
describe('gitLogLesson', () => {
  it('has no challenge — log is read-only', () => {
```

with:

```ts
describe('gitLogLesson', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitLogLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('has no challenge — log is read-only', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitLogLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitLogLesson.ts src/lesson-content/lessons/gitLogLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-log lesson"
```

---

## Task 12: `gitDiffLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitDiffLesson.ts`
- Modify: `src/lesson-content/lessons/gitDiffLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration:
        "You've edited the menu since it was last staged. See the difference — run git diff.",
      accepted: [{ type: 'diff' }],
    },
    {
      narration:
        'menu.txt differs from what is on the dock. Happy with the change? Stage it — git add menu.txt.',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration:
        'Compare again — git diff. No differences: the workshop matches the dock.',
      accepted: [{ type: 'diff' }],
    },
    {
      narration:
        "Careful, though — a clean diff doesn't mean saved. Run git status: menu.txt is staged, still waiting for a commit.",
      accepted: [{ type: 'status' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: "You've edited the menu since it was last staged. See the difference.",
      command: 'git diff',
      accepted: [{ type: 'diff' }],
    },
    {
      narration: 'menu.txt differs from what is on the dock. Happy with the change? Stage it.',
      command: 'git add menu.txt',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Compare again. No differences: the workshop matches the dock.',
      command: 'git diff',
      accepted: [{ type: 'diff' }],
    },
    {
      narration:
        "Careful, though — a clean diff doesn't mean saved. menu.txt is staged, still waiting for a commit.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      'git status tells you which files changed; git diff shows what changed inside them — the difference between your working directory and the staging area. Like status, it only reads: nothing moves.',
```

with:

```ts
    explainerText:
      '`git status` tells you which files changed; `git diff` shows what changed inside them — the difference between your working directory and the staging area. Like status, it only reads: nothing moves.',
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { diff, status } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough } from '../../validation'
import { gitDiffLesson } from './gitDiffLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import { diff, status } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitDiffLesson } from './gitDiffLesson'
```

Replace:

```ts
describe('gitDiffLesson', () => {
  it('has no challenge — diff is read-only', () => {
```

with:

```ts
describe('gitDiffLesson', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitDiffLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('has no challenge — diff is read-only', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitDiffLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitDiffLesson.ts src/lesson-content/lessons/gitDiffLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-diff lesson"
```

---

## Task 13: `gitBranchLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitBranchLesson.ts`
- Modify: `src/lesson-content/lessons/gitBranchLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration:
        'Every repository starts with one timeline. See yours — run git branch.',
      accepted: [{ type: 'branch' }],
    },
    {
      narration:
        'One branch, and the star marks where you are. Start a parallel timeline for weekend experiments — git branch weekend-menu.',
      accepted: [{ type: 'branch', branchName: 'weekend-menu' }],
    },
    {
      narration:
        'List them again — git branch. Two names now, but the star never moved: creating a branch is not the same as switching to it.',
      accepted: [{ type: 'branch' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: 'Every repository starts with one timeline. See yours.',
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
    {
      narration:
        'One branch, and the star marks where you are. Start a parallel timeline for weekend experiments.',
      command: 'git branch weekend-menu',
      accepted: [{ type: 'branch', branchName: 'weekend-menu' }],
    },
    {
      narration:
        'List them again. Two names now, but the star never moved: creating a branch is not the same as switching to it.',
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions in the challenge text**

Replace:

```ts
    walkthroughCompleteText:
      "You've seen git branch list your timelines and git branch <name> start a new one without switching to it. Try it on your own.",
```

with:

```ts
    walkthroughCompleteText:
      "You've seen `git branch` list your timelines and `git branch <name>` start a new one without switching to it. Try it on your own.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitBranchLesson } from './gitBranchLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitBranchLesson } from './gitBranchLesson'
```

Replace:

```ts
describe('gitBranchLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
```

with:

```ts
describe('gitBranchLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitBranchLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitBranchLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitBranchLesson.ts src/lesson-content/lessons/gitBranchLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-branch lesson"
```

---

## Task 14: `gitCheckoutLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitCheckoutLesson.ts`
- Modify: `src/lesson-content/lessons/gitCheckoutLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration: 'Two timelines exist here. See them — git branch.',
      accepted: [{ type: 'branch' }],
    },
    {
      narration:
        'Step into the other one — git checkout weekend-menu. Watch the HEAD label move in the graph, and menu.txt change under you.',
      accepted: [{ type: 'checkout', target: 'weekend-menu', createBranch: false }],
    },
    {
      narration:
        'This timeline has a save point main never made. See it — git log.',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        'Walk back with the modern spelling — git switch main. Same move, newer door.',
      accepted: [{ type: 'checkout', target: 'main', createBranch: false }],
    },
    {
      narration:
        'Now do both at once: create a timeline and step onto it — git checkout -b espresso-experiments (or git switch -c espresso-experiments).',
      accepted: [
        { type: 'checkout', target: 'espresso-experiments', createBranch: true },
      ],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: 'Two timelines exist here. See them.',
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
    {
      narration:
        'Step into the other one. Watch the HEAD label move in the graph, and menu.txt change under you.',
      command: 'git checkout weekend-menu',
      accepted: [{ type: 'checkout', target: 'weekend-menu', createBranch: false }],
    },
    {
      narration: 'This timeline has a save point main never made. See it.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration: 'Walk back with the modern spelling. Same move, newer door.',
      command: 'git switch main',
      accepted: [{ type: 'checkout', target: 'main', createBranch: false }],
    },
    {
      narration:
        'Now do both at once: create a timeline and step onto it (or use the newer `git switch -c` form).',
      command: 'git checkout -b espresso-experiments',
      accepted: [
        { type: 'checkout', target: 'espresso-experiments', createBranch: true },
      ],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      "git checkout moves HEAD — your \"you are here\" marker — to another branch, and your working directory reshapes itself to that timeline's contents. git switch is the modern, branches-only spelling of the same move, and checkout -b (or switch -c) creates a new branch and steps onto it in one go.",
```

with:

```ts
    explainerText:
      "`git checkout` moves HEAD — your \"you are here\" marker — to another branch, and your working directory reshapes itself to that timeline's contents. `git switch` is the modern, branches-only spelling of the same move, and `checkout -b` (or `switch -c`) creates a new branch and steps onto it in one go.",
```

Replace:

```ts
    walkthroughCompleteText:
      "You've stepped between timelines with git checkout, tried the modern git switch spelling, and created-and-switched in one move with checkout -b. Now combine what you know.",
```

with:

```ts
    walkthroughCompleteText:
      "You've stepped between timelines with `git checkout`, tried the modern `git switch` spelling, and created-and-switched in one move with `checkout -b`. Now combine what you know.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitCheckoutLesson } from './gitCheckoutLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitCheckoutLesson } from './gitCheckoutLesson'
```

Replace:

```ts
describe('gitCheckoutLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
```

with:

```ts
describe('gitCheckoutLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitCheckoutLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitCheckoutLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitCheckoutLesson.ts src/lesson-content/lessons/gitCheckoutLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-checkout lesson"
```

---

## Task 15: `gitMergeLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitMergeLesson.ts`
- Modify: `src/lesson-content/lessons/gitMergeLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration:
        'Three branches split off main while you were away. Start easy: git merge recipes-update.',
      accepted: [{ type: 'merge', branchName: 'recipes-update' }],
    },
    {
      narration:
        'Fast-forward: main was simply behind, so it caught up — no new commit. Check with git log.',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        'Now a real weave: weekend-menu changed a different file than we did. Run git merge weekend-menu.',
      accepted: [{ type: 'merge', branchName: 'weekend-menu' }],
    },
    {
      narration:
        'A merge commit with two parents appeared — git combined both changes itself. One branch left: git merge price-hike.',
      accepted: [{ type: 'merge', branchName: 'price-hike' }],
    },
    {
      narration:
        'CONFLICT: both timelines rewrote recipes.txt. Git wrote both versions into the file between <<<<<<< and >>>>>>> markers. See where things stand — git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'recipes.txt is conflicted. Keep our espresso timing — git checkout --ours recipes.txt (git checkout --theirs would take the other side instead).',
      accepted: [{ type: 'checkout-side', side: 'ours', filePaths: ['recipes.txt'] }],
    },
    {
      narration: 'Mark it resolved by staging it — git add recipes.txt.',
      accepted: [
        { type: 'add', filePaths: ['recipes.txt'] },
        { type: 'add', filePaths: ['.'] },
      ],
    },
    {
      narration:
        'Finish the weave — git commit -m "Merge price-hike". (If a merge ever goes sideways, git merge --abort rewinds to before it started.)',
      accepted: [{ type: 'commit', message: 'Merge price-hike' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: 'Three branches split off main while you were away. Start easy.',
      command: 'git merge recipes-update',
      accepted: [{ type: 'merge', branchName: 'recipes-update' }],
    },
    {
      narration: 'Fast-forward: main was simply behind, so it caught up — no new commit. Check it.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration: 'Now a real weave: weekend-menu changed a different file than we did.',
      command: 'git merge weekend-menu',
      accepted: [{ type: 'merge', branchName: 'weekend-menu' }],
    },
    {
      narration:
        'A merge commit with two parents appeared — git combined both changes itself. One branch left.',
      command: 'git merge price-hike',
      accepted: [{ type: 'merge', branchName: 'price-hike' }],
    },
    {
      narration:
        'CONFLICT: both timelines rewrote recipes.txt. Git wrote both versions into the file between <<<<<<< and >>>>>>> markers. See where things stand.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'recipes.txt is conflicted. Keep our espresso timing (`git checkout --theirs` would take the other side instead).',
      command: 'git checkout --ours recipes.txt',
      accepted: [{ type: 'checkout-side', side: 'ours', filePaths: ['recipes.txt'] }],
    },
    {
      narration: 'Mark it resolved by staging it.',
      command: 'git add recipes.txt',
      accepted: [
        { type: 'add', filePaths: ['recipes.txt'] },
        { type: 'add', filePaths: ['.'] },
      ],
    },
    {
      narration:
        'Finish the weave. (If a merge ever goes sideways, `git merge --abort` rewinds to before it started.)',
      command: 'git commit -m "Merge price-hike"',
      accepted: [{ type: 'commit', message: 'Merge price-hike' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      "git merge brings another branch's work into yours. Three things can happen: a fast-forward (your branch was simply behind, so it catches up), a merge commit (both sides changed different things — git combines them into a commit with two parents), or a conflict (both sides changed the same thing — git stops and asks you to choose).",
```

with:

```ts
    explainerText:
      "`git merge` brings another branch's work into yours. Three things can happen: a fast-forward (your branch was simply behind, so it catches up), a merge commit (both sides changed different things — git combines them into a commit with two parents), or a conflict (both sides changed the same thing — git stops and asks you to choose).",
```

Replace:

```ts
    walkthroughCompleteText:
      "You've seen all three merge outcomes: fast-forward, a clean merge commit, and a conflict resolved with git checkout --ours/--theirs, git add, then git commit. Now weave one together yourself.",
    promptText:
      'The holiday-menu branch and main have both rewritten menu.txt since they split. Merge holiday-menu into main and resolve the conflict keeping the holiday version, then finish the merge with any commit message. If it goes wrong, git merge --abort resets the attempt.',
```

with:

```ts
    walkthroughCompleteText:
      "You've seen all three merge outcomes: fast-forward, a clean merge commit, and a conflict resolved with `git checkout --ours`/`--theirs`, `git add`, then `git commit`. Now weave one together yourself.",
    promptText:
      'The holiday-menu branch and main have both rewritten menu.txt since they split. Merge holiday-menu into main and resolve the conflict keeping the holiday version, then finish the merge with any commit message. If it goes wrong, `git merge --abort` resets the attempt.',
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitMergeLesson } from './gitMergeLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitMergeLesson } from './gitMergeLesson'
```

Replace:

```ts
describe('gitMergeLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
```

with:

```ts
describe('gitMergeLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitMergeLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitMergeLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitMergeLesson.ts src/lesson-content/lessons/gitMergeLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-merge lesson"
```

---

## Task 16: `gitRemoteLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitRemoteLesson.ts`
- Modify: `src/lesson-content/lessons/gitRemoteLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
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
```

with:

```ts
  walkthrough: [
    {
      narration: 'A fresh repository knows about no remotes. Check.',
      command: 'git remote',
      accepted: [{ type: 'remote' }],
    },
    {
      narration: "Register head office's mailbox.",
      command: 'git remote add origin https://cafe.example/menu.git',
      accepted: [{ type: 'remote', addName: 'origin' }],
    },
    {
      narration: 'List again. origin is there, ready to sync with.',
      command: 'git remote',
      accepted: [{ type: 'remote' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      "A remote is just a name for another copy of the repository living somewhere else. This game simulates one called origin. git remote lists the remotes you know about; git remote add introduces a new one. Nothing is copied yet — that's a job for clone or fetch.",
```

with:

```ts
    explainerText:
      "A remote is just a name for another copy of the repository living somewhere else. This game simulates one called origin. `git remote` lists the remotes you know about; `git remote add` introduces a new one. Nothing is copied yet — that's a job for `clone` or `fetch`.",
```

Replace:

```ts
    walkthroughCompleteText:
      "You've listed remotes with git remote and registered one with git remote add. Now do the same for a real mailbox address.",
```

with:

```ts
    walkthroughCompleteText:
      "You've listed remotes with `git remote` and registered one with `git remote add`. Now do the same for a real mailbox address.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitRemoteLesson } from './gitRemoteLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitRemoteLesson } from './gitRemoteLesson'
```

Replace:

```ts
describe('gitRemoteLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
```

with:

```ts
describe('gitRemoteLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitRemoteLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitRemoteLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitRemoteLesson.ts src/lesson-content/lessons/gitRemoteLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-remote lesson"
```

---

## Task 17: `gitCloneLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitCloneLesson.ts`
- Modify: `src/lesson-content/lessons/gitCloneLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration:
        "Register head office's mailbox — git remote add origin https://cafe.example/menu.git. Clone needs somewhere to clone from.",
      accepted: [{ type: 'remote', addName: 'origin' }],
      // The simulated remote's history has to already be seeded in this
      // starting state for the next step's clone to have anything to copy,
      // so this add is mechanically a no-op here — the step exists for the
      // player to practice the command, not to actually register anything.
      allowNoOp: true,
    },
    {
      narration: 'Now copy its whole history — git clone.',
      accepted: [{ type: 'clone' }],
    },
    {
      narration:
        "Check your ledger — git log. Both of head office's save points are now yours.",
      accepted: [{ type: 'log' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: "Clone needs somewhere to clone from — register head office's mailbox first.",
      command: 'git remote add origin https://cafe.example/menu.git',
      accepted: [{ type: 'remote', addName: 'origin' }],
      // The simulated remote's history has to already be seeded in this
      // starting state for the next step's clone to have anything to copy,
      // so this add is mechanically a no-op here — the step exists for the
      // player to practice the command, not to actually register anything.
      allowNoOp: true,
    },
    {
      narration: 'Now copy its whole history.',
      command: 'git clone',
      accepted: [{ type: 'clone' }],
    },
    {
      narration: "Check your ledger. Both of head office's save points are now yours.",
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      "git clone downloads a remote's entire history into a brand-new, empty local repository in a single step: it registers the remote, copies every commit, and checks out its default branch, all at once. It only works into a repository with no commits of its own yet.",
```

with:

```ts
    explainerText:
      "`git clone` downloads a remote's entire history into a brand-new, empty local repository in a single step: it registers the remote, copies every commit, and checks out its default branch, all at once. It only works into a repository with no commits of its own yet.",
```

Replace:

```ts
    walkthroughCompleteText:
      "You've registered a remote and used git clone to copy its whole history into an empty repository in one step. Do the same thing again, unguided.",
```

with:

```ts
    walkthroughCompleteText:
      "You've registered a remote and used `git clone` to copy its whole history into an empty repository in one step. Do the same thing again, unguided.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitCloneLesson } from './gitCloneLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitCloneLesson } from './gitCloneLesson'
```

Replace:

```ts
describe('gitCloneLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
```

with:

```ts
describe('gitCloneLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitCloneLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitCloneLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitCloneLesson.ts src/lesson-content/lessons/gitCloneLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-clone lesson"
```

---

## Task 18: `gitPushLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitPushLesson.ts`
- Modify: `src/lesson-content/lessons/gitPushLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration: 'You added a flat white locally. Check the state — git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration: 'Ship it to head office — git push.',
      accepted: [{ type: 'push' }],
    },
    {
      narration: 'Push again — git push. Nothing new to send, so nothing happens.',
      accepted: [{ type: 'push' }],
      allowNoOp: true,
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: 'You added a flat white locally. Check the state.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration: 'Ship it to head office.',
      command: 'git push',
      accepted: [{ type: 'push' }],
    },
    {
      narration: 'Push again. Nothing new to send, so nothing happens.',
      command: 'git push',
      accepted: [{ type: 'push' }],
      allowNoOp: true,
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      "git push sends your local commits to the remote, moving its branch to match yours — the remote learns about work it didn't have. It only succeeds if the remote is a straight ancestor of what you're sending; if it isn't, push is rejected and you fetch or pull first.",
```

with:

```ts
    explainerText:
      "`git push` sends your local commits to the remote, moving its branch to match yours — the remote learns about work it didn't have. It only succeeds if the remote is a straight ancestor of what you're sending; if it isn't, push is rejected and you fetch or pull first.",
```

Replace:

```ts
    walkthroughCompleteText:
      "You've sent your commits to origin with git push, and seen a second push with nothing new do nothing. Now send some of your own.",
```

with:

```ts
    walkthroughCompleteText:
      "You've sent your commits to origin with `git push`, and seen a second push with nothing new do nothing. Now send some of your own.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitPushLesson } from './gitPushLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitPushLesson } from './gitPushLesson'
```

Replace:

```ts
describe('gitPushLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
```

with:

```ts
describe('gitPushLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitPushLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitPushLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitPushLesson.ts src/lesson-content/lessons/gitPushLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-push lesson"
```

---

## Task 19: `gitPullLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitPullLesson.ts`
- Modify: `src/lesson-content/lessons/gitPullLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration:
        "You noted oat milk locally; head office added a flat white — both changed menu.txt since you last synced. See it coming — git status won't show it, but git pull will tell you plainly.",
      accepted: [{ type: 'pull' }],
    },
    {
      narration: 'CONFLICT: same file, two different changes — exactly like a branch merge. Check it — git status.',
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
      narration: 'Finish the pull like any merge — git commit -m "Merge origin/main".',
      accepted: [{ type: 'commit', message: 'Merge origin/main' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration:
        "You noted oat milk locally; head office added a flat white — both changed menu.txt since you last synced. `git status` won't show it coming, but this will.",
      command: 'git pull',
      accepted: [{ type: 'pull' }],
    },
    {
      narration: 'CONFLICT: same file, two different changes — exactly like a branch merge. Check it.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration: "Take head office's version.",
      command: 'git checkout --theirs menu.txt',
      accepted: [{ type: 'checkout-side', side: 'theirs', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Mark it resolved.',
      command: 'git add menu.txt',
      accepted: [
        { type: 'add', filePaths: ['menu.txt'] },
        { type: 'add', filePaths: ['.'] },
      ],
    },
    {
      narration: 'Finish the pull like any merge.',
      command: 'git commit -m "Merge origin/main"',
      accepted: [{ type: 'commit', message: 'Merge origin/main' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      "git pull is fetch-and-merge in one command: it brings down what's new on the remote, then combines it into your branch exactly the way git merge would — fast-forward, a merge commit, or, if you and the remote both changed the same thing, a conflict you resolve the same way you would any other merge.",
```

with:

```ts
    explainerText:
      "`git pull` is fetch-and-merge in one command: it brings down what's new on the remote, then combines it into your branch exactly the way `git merge` would — fast-forward, a merge commit, or, if you and the remote both changed the same thing, a conflict you resolve the same way you would any other merge.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitPullLesson } from './gitPullLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitPullLesson } from './gitPullLesson'
```

Replace:

```ts
describe('gitPullLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
```

with:

```ts
describe('gitPullLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitPullLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitPullLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitPullLesson.ts src/lesson-content/lessons/gitPullLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-pull lesson"
```

---

## Task 20: `gitFetchLesson` content

**Files:**
- Modify: `src/lesson-content/lessons/gitFetchLesson.ts`
- Modify: `src/lesson-content/lessons/gitFetchLesson.test.ts`

- [x] **Step 1: Rewrite the walkthrough steps**

Replace:

```ts
  walkthrough: [
    {
      narration: 'Head office added something. Check it out — git fetch.',
      accepted: [{ type: 'fetch' }],
    },
    {
      narration:
        'Look at your history — git log. Still just your own save point: fetch never merges anything.',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        'Now bring it in on purpose — git merge origin/main. (git pull would have done both steps in one command.)',
      accepted: [{ type: 'merge', branchName: 'origin/main' }],
    },
  ],
```

with:

```ts
  walkthrough: [
    {
      narration: 'Head office added something. Check it out.',
      command: 'git fetch',
      accepted: [{ type: 'fetch' }],
    },
    {
      narration: 'Look at your history. Still just your own save point: fetch never merges anything.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration: 'Now bring it in on purpose. (`git pull` would have done both steps in one command.)',
      command: 'git merge origin/main',
      accepted: [{ type: 'merge', branchName: 'origin/main' }],
    },
  ],
```

- [x] **Step 2: Backtick-wrap command mentions**

Replace:

```ts
    explainerText:
      "git fetch downloads what's new on the remote without touching your branches or working directory at all — it only updates the remote-tracking bookmark (origin/main), a record of where origin was as of your last look. You inspect it, then decide: git merge origin/main to bring it in, or git pull, which does both steps for you.",
```

with:

```ts
    explainerText:
      "`git fetch` downloads what's new on the remote without touching your branches or working directory at all — it only updates the remote-tracking bookmark (origin/main), a record of where origin was as of your last look. You inspect it, then decide: `git merge origin/main` to bring it in, or `git pull`, which does both steps for you.",
```

Replace:

```ts
    walkthroughCompleteText:
      "You've seen git fetch update the remote-tracking bookmark without touching your own branch, and git merge origin/main bring it in on purpose afterward. Try the look-first half on your own.",
```

with:

```ts
    walkthroughCompleteText:
      "You've seen `git fetch` update the remote-tracking bookmark without touching your own branch, and `git merge origin/main` bring it in on purpose afterward. Try the look-first half on your own.",
```

- [x] **Step 3: Add the anti-drift check to the test file**

Replace:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitFetchLesson } from './gitFetchLesson'
```

with:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { assertCommandMatchesAccepted } from '../testHelpers/assertCommandMatchesAccepted'
import { gitFetchLesson } from './gitFetchLesson'
```

Replace:

```ts
describe('gitFetchLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
```

with:

```ts
describe('gitFetchLesson walkthrough', () => {
  it('has a command field on every step that matches one of its accepted commands', () => {
    for (const step of gitFetchLesson.walkthrough) {
      assertCommandMatchesAccepted(step)
    }
  })

  it('completes when the canonical commands are typed in order', () => {
```

- [x] **Step 4: Run the lesson's test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitFetchLesson.test.ts`
Expected: PASS

- [x] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitFetchLesson.ts src/lesson-content/lessons/gitFetchLesson.test.ts
git commit -m "feat: add command field and reformat prose for git-fetch lesson"
```

---

## Task 21: Final verification

**Files:** none (verification only)

- [x] **Step 1: Full type-check**

Run: `pnpm exec tsc -b`
Expected: exits 0 with no errors — confirms every one of the 15 lesson files, `LessonPage.tsx`/`LessonPage.test.tsx`, and the two new components satisfy the `WalkthroughStep.command: string` requirement.

If it fails, the error names the exact file/line missing the field — go back to the corresponding Task 6–20 (or Task 5 for `LessonPage.test.tsx`) and add it.

- [x] **Step 2: Full test suite**

Run: `pnpm test`
Expected: all suites pass, including every `*.test.ts` under `src/lesson-content/lessons/`, `InlineMarkup.test.tsx`, `CommandLine.test.tsx`, `assertCommandMatchesAccepted.test.ts`, and `LessonPage.test.tsx`.

- [x] **Step 3: Lint**

Run: `pnpm run lint`
Expected: no errors.

- [x] **Step 4: Manual smoke check (optional but recommended)**

Run: `pnpm run dev`, open `/learn/git-add` in a browser, and confirm:
- The walkthrough narration renders as plain prose.
- Below it, the actionable command (e.g. `git status`) renders in its own bordered, monospace `CommandLine` block.
- Any other command mentioned in the explainer/metaphor text (e.g. `git restore --staged`) renders inline in monospace, not boxed.

- [x] **Step 5: Commit (only if Step 1–3 required additional fixes beyond Tasks 1–20)**

```bash
git add -A
git commit -m "fix: resolve remaining type errors from walkthrough command formatting"
```

(Skip this commit if Tasks 1–20 already left the tree green — this step exists only to close out any stragglers found during final verification.)
