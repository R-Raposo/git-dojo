# Site IA Restructure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rename the "world" content concept to "unit" everywhere, flatten lesson routing to `/learn/:lessonId`, add a new home page and a "What is git?" page with animated illustrations, wire up a top nav across all four routes, and delete the dead `currentWorldId` progress field.

**Architecture:** No new subsystems — this is a rename + two new presentational route components, following the existing route/component/CSS-token conventions already established by `WorldListPage`/`LessonPage`/`RootLayout`. The content-layer rename (`World` → `Unit`) is mechanical (one field per lesson file, one id per unit). The two new pages (`HomePage`, `WhatIsGitPage`) are self-contained, consuming only the existing `CommitGraph` component and CSS token system — no new content schema, no new engine code.

**Tech Stack:** React 18 + TypeScript (strict), react-router-dom, Vitest + React Testing Library, existing CSS custom-property token system (`src/index.css`).

## Global Constraints

- Spec: `docs/superpowers/specs/2026-07-22-site-ia-restructure-design.md` — this plan implements it in full.
- The `World`/`Unit` rename does **not** touch GitHub milestone names ("World 1: Saving Your Work", etc.) — those are a project-management concern, out of scope (spec §1 note).
- No new CSS design tokens are introduced; all new UI consumes `src/index.css`'s existing `--color-*`/`--font-*`/`--space-*` custom properties.
- `HomePage`'s decorative background must respect `prefers-reduced-motion: reduce` (freeze to a static frame, don't remove the graphic).
- Run `pnpm test` (Vitest) after every task; run `pnpm lint` and `pnpm build` (`tsc -b && vite build`) before the final commit of the plan.

---

### Task 1: Rename content layer — `World` → `Unit`

**Files:**
- Create: `src/lesson-content/units.ts` (replaces `worlds.ts`)
- Delete: `src/lesson-content/worlds.ts`
- Create: `src/lesson-content/units.test.ts` (replaces `worlds.test.ts`)
- Delete: `src/lesson-content/worlds.test.ts`
- Modify: `src/lesson-content/types.ts` (`worldId` → `unitId`)
- Modify: `src/lesson-content/index.ts` (barrel re-exports)
- Modify all 14 lesson files under `src/lesson-content/lessons/`: `gitInitLesson.ts`, `gitAddLesson.ts`, `gitCommitLesson.ts`, `gitStatusLesson.ts`, `gitLogLesson.ts`, `gitDiffLesson.ts`, `gitBranchLesson.ts`, `gitCheckoutLesson.ts`, `gitMergeLesson.ts`, `gitRemoteLesson.ts`, `gitCloneLesson.ts`, `gitPushLesson.ts`, `gitPullLesson.ts`, `gitFetchLesson.ts` (each has exactly one `worldId: 'world-N'` line)
- Modify: `src/validation/validateWalkthroughStep.test.ts` (cosmetic describe-block label only)

**Interfaces:**
- Produces: `Unit` interface (`id`/`title`/`tagline`/`lessons`, same shape as old `World`), `UNITS: Unit[]`, `LESSONS: Record<string, ConceptLesson>` (unchanged name/shape), `deriveLessons(units: Unit[]): Record<string, ConceptLesson>` (same behavior, validates against `unitId`). `ConceptLesson.unitId: string` (was `worldId`).
- Consumed by: Task 2 (`UnitListPage`), Task 3 (`LessonPage`/router).

- [ ] **Step 1: Update the type — `worldId` → `unitId`**

In `src/lesson-content/types.ts`, change:
```ts
export interface ConceptLesson {
  id: string
  worldId: string
  title: string
```
to:
```ts
export interface ConceptLesson {
  id: string
  unitId: string
  title: string
```

- [ ] **Step 2: Rename `worldId: 'world-N'` to `unitId: 'unit-N'` in every lesson file**

For each of these 14 files, change the single `worldId: 'world-N',` line to `unitId: 'unit-N',` (same N):

| File | Old line | New line |
|---|---|---|
| `gitInitLesson.ts` | `worldId: 'world-1',` | `unitId: 'unit-1',` |
| `gitAddLesson.ts` | `worldId: 'world-1',` | `unitId: 'unit-1',` |
| `gitCommitLesson.ts` | `worldId: 'world-1',` | `unitId: 'unit-1',` |
| `gitStatusLesson.ts` | `worldId: 'world-1',` | `unitId: 'unit-1',` |
| `gitLogLesson.ts` | `worldId: 'world-1',` | `unitId: 'unit-1',` |
| `gitDiffLesson.ts` | `worldId: 'world-1',` | `unitId: 'unit-1',` |
| `gitBranchLesson.ts` | `worldId: 'world-2',` | `unitId: 'unit-2',` |
| `gitCheckoutLesson.ts` | `worldId: 'world-2',` | `unitId: 'unit-2',` |
| `gitMergeLesson.ts` | `worldId: 'world-2',` | `unitId: 'unit-2',` |
| `gitRemoteLesson.ts` | `worldId: 'world-3',` | `unitId: 'unit-3',` |
| `gitCloneLesson.ts` | `worldId: 'world-3',` | `unitId: 'unit-3',` |
| `gitPushLesson.ts` | `worldId: 'world-3',` | `unitId: 'unit-3',` |
| `gitPullLesson.ts` | `worldId: 'world-3',` | `unitId: 'unit-3',` |
| `gitFetchLesson.ts` | `worldId: 'world-3',` | `unitId: 'unit-3',` |

- [ ] **Step 3: Create `units.ts` (replacing `worlds.ts`)**

Create `src/lesson-content/units.ts` with this content (identical structure to the old `worlds.ts`, renamed):

```ts
import { gitInitLesson } from './lessons/gitInitLesson'
import { gitAddLesson } from './lessons/gitAddLesson'
import { gitCommitLesson } from './lessons/gitCommitLesson'
import { gitStatusLesson } from './lessons/gitStatusLesson'
import { gitLogLesson } from './lessons/gitLogLesson'
import { gitDiffLesson } from './lessons/gitDiffLesson'
import { gitBranchLesson } from './lessons/gitBranchLesson'
import { gitCheckoutLesson } from './lessons/gitCheckoutLesson'
import { gitMergeLesson } from './lessons/gitMergeLesson'
import { gitRemoteLesson } from './lessons/gitRemoteLesson'
import { gitCloneLesson } from './lessons/gitCloneLesson'
import { gitPushLesson } from './lessons/gitPushLesson'
import { gitPullLesson } from './lessons/gitPullLesson'
import { gitFetchLesson } from './lessons/gitFetchLesson'
import type { ConceptLesson } from './types'

export interface Unit {
  id: string
  title: string
  tagline: string
  lessons: ConceptLesson[]
}

export const UNITS: Unit[] = [
  {
    id: 'unit-1',
    title: 'Saving Your Work',
    tagline:
      'Turn a folder into a repository and record your first save points.',
    lessons: [
      gitInitLesson,
      gitAddLesson,
      gitCommitLesson,
      gitStatusLesson,
      gitLogLesson,
      gitDiffLesson,
    ],
  },
  {
    id: 'unit-2',
    title: 'Branching Out',
    tagline:
      'Work on parallel lines of history and weave them back together.',
    lessons: [gitBranchLesson, gitCheckoutLesson, gitMergeLesson],
  },
  {
    id: 'unit-3',
    title: 'Working With Others',
    tagline: 'Share history through remotes: clone, push, pull, and fetch.',
    lessons: [
      gitRemoteLesson,
      gitCloneLesson,
      gitPushLesson,
      gitPullLesson,
      gitFetchLesson,
    ],
  },
]

export function deriveLessons(
  units: Unit[],
): Record<string, ConceptLesson> {
  const lessons: Record<string, ConceptLesson> = {}
  for (const unit of units) {
    for (const lesson of unit.lessons) {
      if (lesson.unitId !== unit.id) {
        throw new Error(
          `Lesson "${lesson.id}" declares unitId "${lesson.unitId}" but is listed under unit "${unit.id}"`,
        )
      }
      if (lesson.id in lessons) {
        throw new Error(`Duplicate lesson id "${lesson.id}"`)
      }
      lessons[lesson.id] = lesson
    }
  }
  return lessons
}

export const LESSONS: Record<string, ConceptLesson> = deriveLessons(UNITS)
```

Delete `src/lesson-content/worlds.ts`.

- [ ] **Step 4: Update the barrel (`src/lesson-content/index.ts`)**

Change:
```ts
export type { World } from './worlds'
export { WORLDS, LESSONS } from './worlds'
```
to:
```ts
export type { Unit } from './units'
export { UNITS, LESSONS } from './units'
```

- [ ] **Step 5: Create `units.test.ts` (replacing `worlds.test.ts`)**

Create `src/lesson-content/units.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../git-engine'
import type { ConceptLesson } from './types'
import { deriveLessons, LESSONS, UNITS } from './units'

function makeLesson(id: string, unitId: string): ConceptLesson {
  return {
    id,
    unitId,
    title: id,
    commandName: 'init',
    explainer: { explainerText: 'Explainer.', metaphorText: 'Metaphor.' },
    walkthroughStartingState: createEmptyRepo(),
    walkthrough: [{ narration: 'Run init.', accepted: [{ type: 'init' }] }],
  }
}

describe('UNITS', () => {
  it('lists the three MVP units in design-spec order', () => {
    expect(UNITS.map((unit) => unit.id)).toEqual([
      'unit-1',
      'unit-2',
      'unit-3',
    ])
    expect(UNITS.map((unit) => unit.title)).toEqual([
      'Saving Your Work',
      'Branching Out',
      'Working With Others',
    ])
  })

  it('has a non-empty tagline for every unit', () => {
    for (const unit of UNITS) {
      expect(unit.tagline.length).toBeGreaterThan(0)
    }
  })

  it("lists gitInitLesson as unit-1's first lesson", () => {
    expect(UNITS[0].lessons[0]?.id).toBe('git-init')
  })
})

describe('LESSONS', () => {
  it('contains every lesson listed in UNITS, keyed by lesson id', () => {
    for (const unit of UNITS) {
      for (const lesson of unit.lessons) {
        expect(LESSONS[lesson.id]).toBe(lesson)
      }
    }
  })
})

describe('deriveLessons', () => {
  it("throws when a lesson is listed under a unit that doesn't match its unitId", () => {
    const units = [
      {
        id: 'unit-2',
        title: 'Wrong Unit',
        tagline: 'tagline',
        lessons: [makeLesson('misfiled-lesson', 'unit-1')],
      },
    ]
    expect(() => deriveLessons(units)).toThrow(/misfiled-lesson/)
  })

  it('throws when two lessons share an id', () => {
    const units = [
      {
        id: 'unit-1',
        title: 'Unit One',
        tagline: 'tagline',
        lessons: [makeLesson('dup', 'unit-1'), makeLesson('dup', 'unit-1')],
      },
    ]
    expect(() => deriveLessons(units)).toThrow(/dup/)
  })
})
```

Delete `src/lesson-content/worlds.test.ts`.

- [ ] **Step 6: Rename the cosmetic describe-block label in `validateWalkthroughStep.test.ts`**

In `src/validation/validateWalkthroughStep.test.ts`, change:
```ts
describe('validateWalkthroughStep: world-2 commands', () => {
```
to:
```ts
describe('validateWalkthroughStep: unit-2 commands', () => {
```

- [ ] **Step 7: Run the full test suite and confirm it passes**

Run: `pnpm test`
Expected: all suites pass, including `src/lesson-content/units.test.ts` and every lesson content-integrity test (`gitInitLesson.test.ts`, etc. — these don't assert on `worldId`/`unitId` directly per the existing pattern, so they should pass unchanged once the field compiles).

- [ ] **Step 8: Commit**

```bash
git add src/lesson-content src/validation/validateWalkthroughStep.test.ts
git commit -m "refactor: rename lesson-content world concept to unit"
```

---

### Task 2: Delete the dead `currentWorldId` progress field (resolves #39)

**Files:**
- Modify: `src/progress/types.ts`
- Modify: `src/progress/createProgressStore.ts`
- Modify: `src/progress/index.ts`
- Modify: `src/progress/createProgressStore.test.ts`

**Interfaces:**
- Produces: `Progress { completedLessonIds: string[] }` (no `currentWorldId`). `ProgressStore { getProgress(): Progress; markLessonComplete(lessonId: string): void }` (no `setCurrentWorld`).
- Consumed by: Task 3 (`UnitListPage` already only reads `completedLessonIds` — no change needed there beyond what Task 3 does for its own rename).

- [ ] **Step 1: Update the failing test first — remove `currentWorldId`/`setCurrentWorld` assertions**

In `src/progress/createProgressStore.test.ts`, delete this test entirely:
```ts
  it('sets and overwrites currentWorldId without affecting completedLessonIds', () => {
    const store = createProgressStore(createMemoryStorage())
    store.markLessonComplete('git-init')
    store.setCurrentWorld('world-1')
    store.setCurrentWorld('world-2')
    expect(store.getProgress()).toEqual({
      completedLessonIds: ['git-init'],
      currentWorldId: 'world-2',
    })
  })
```

And update the remaining two `toEqual` assertions that include `currentWorldId: null` to drop that field:
```ts
    expect(store.getProgress()).toEqual({ completedLessonIds: [], currentWorldId: null })
```
→ (both occurrences)
```ts
    expect(store.getProgress()).toEqual({ completedLessonIds: [] })
```

- [ ] **Step 2: Run tests to verify the updated assertions fail against current code**

Run: `pnpm test src/progress`
Expected: FAIL — `getProgress()` still returns `currentWorldId: null`, so the updated `toEqual({ completedLessonIds: [] })` assertions don't match; `store.setCurrentWorld` reference in the deleted test is gone so no compile error there.

- [ ] **Step 3: Update `types.ts`**

```ts
export interface Progress {
  completedLessonIds: string[]
}

export interface ProgressStore {
  getProgress(): Progress
  markLessonComplete(lessonId: string): void
}
```

- [ ] **Step 4: Update `createProgressStore.ts`**

```ts
import type { Progress, ProgressStore } from './types'

const STORAGE_KEY = 'git-game:progress'

function createEmptyProgress(): Progress {
  return { completedLessonIds: [] }
}

function isValidProgress(value: unknown): value is Progress {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    Array.isArray(candidate.completedLessonIds) &&
    candidate.completedLessonIds.every((id) => typeof id === 'string')
  )
}

export function createProgressStore(storage: Storage): ProgressStore {
  let usingFallback = false
  let fallbackProgress: Progress = createEmptyProgress()

  function loadProgress(): Progress {
    if (usingFallback) return fallbackProgress
    try {
      const raw = storage.getItem(STORAGE_KEY)
      if (raw === null) return createEmptyProgress()
      const parsed: unknown = JSON.parse(raw)
      if (!isValidProgress(parsed)) {
        usingFallback = true
        return fallbackProgress
      }
      return parsed
    } catch {
      usingFallback = true
      return fallbackProgress
    }
  }

  function saveProgress(progress: Progress): void {
    if (usingFallback) {
      fallbackProgress = progress
      return
    }
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(progress))
    } catch {
      usingFallback = true
      fallbackProgress = progress
    }
  }

  return {
    getProgress: () => loadProgress(),
    markLessonComplete: (lessonId) => {
      const progress = loadProgress()
      if (progress.completedLessonIds.includes(lessonId)) return
      saveProgress({
        ...progress,
        completedLessonIds: [...progress.completedLessonIds, lessonId],
      })
    },
  }
}
```

- [ ] **Step 5: Update `index.ts`**

```ts
import { createProgressStore } from './createProgressStore'

export type { Progress, ProgressStore } from './types'
export { createProgressStore }

const defaultStore = createProgressStore(window.localStorage)
export const getProgress = defaultStore.getProgress
export const markLessonComplete = defaultStore.markLessonComplete
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `pnpm test src/progress`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/progress
git commit -m "refactor: delete dead currentWorldId progress field (#39)"
```

---

### Task 3: Rename `WorldListPage` → `UnitListPage`

**Files:**
- Create: `src/routes/UnitListPage.tsx` (replaces `WorldListPage.tsx`)
- Create: `src/routes/UnitListPage.css` (replaces `WorldListPage.css`)
- Create: `src/routes/UnitListPage.test.tsx` (replaces `WorldListPage.test.tsx`)
- Delete: `src/routes/WorldListPage.tsx`, `src/routes/WorldListPage.css`, `src/routes/WorldListPage.test.tsx`

**Interfaces:**
- Consumes: `UNITS`, `LESSONS` from `../lesson-content` (Task 1); `getProgress` from `../progress` (Task 2).
- Produces: default-exported `UnitListPage` component. Route path (`/` vs `/learn`) and lesson link format (`/world/:id/lesson/:id` vs `/learn/:id`) are **not** changed in this task — that's Task 4. This task only renames the component/file/CSS-class/`unitId` references; it keeps generating links in today's `/world/${unit.id}/lesson/${lesson.id}` shape so the app stays in a working, fully-tested state after this task alone.

- [ ] **Step 1: Create `UnitListPage.test.tsx` (adapted from `WorldListPage.test.tsx`)**

Create `src/routes/UnitListPage.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import UnitListPage from './UnitListPage'
import LessonPage from './LessonPage'
import PlaygroundPage from './PlaygroundPage'
import { createEmptyRepo } from '../git-engine'
import { gitInitLesson, LESSONS, UNITS } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'

const unit2Lesson: ConceptLesson = {
  id: 'test-branch-lesson',
  unitId: 'unit-2',
  title: 'Test Branch Lesson',
  commandName: 'init',
  explainer: { explainerText: 'Explainer.', metaphorText: 'Metaphor.' },
  walkthroughStartingState: createEmptyRepo('fixture-start'),
  walkthrough: [{ narration: 'Run init.', accepted: [{ type: 'init' }] }],
}

function injectUnit2Lesson() {
  UNITS[1].lessons.push(unit2Lesson)
  LESSONS[unit2Lesson.id] = unit2Lesson
}

function renderUnitList() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <UnitListPage /> },
      { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      { path: '/playground', element: <PlaygroundPage /> },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  const index = UNITS[1].lessons.indexOf(unit2Lesson)
  if (index !== -1) {
    UNITS[1].lessons.splice(index, 1)
  }
  delete LESSONS[unit2Lesson.id]
})

describe('UnitListPage', () => {
  it('renders all three units from content data, in order, with their taglines', () => {
    renderUnitList()

    const unitHeadings = screen.getAllByRole('heading', { level: 2 })
    expect(unitHeadings.map((heading) => heading.textContent)).toEqual([
      'Saving Your Work',
      'Branching Out',
      'Working With Others',
    ])
    for (const unit of UNITS) {
      expect(screen.getByText(unit.tagline)).toBeInTheDocument()
    }
    expect(
      screen.getByRole('link', { name: /git init/i }),
    ).toBeInTheDocument()
  })

  it('shows an empty state for units with no lessons', () => {
    renderUnitList()

    expect(screen.queryAllByText('No lessons yet.')).toHaveLength(0)
  })

  it('marks a completed lesson with a checkmark and leaves others unmarked', () => {
    window.localStorage.setItem(
      'git-game:progress',
      JSON.stringify({
        completedLessonIds: [gitInitLesson.id],
      }),
    )
    injectUnit2Lesson()
    renderUnitList()

    const completedItem = screen.getByRole('link', {
      name: /git init/i,
    }).parentElement
    expect(completedItem).toHaveTextContent('✓')
    expect(completedItem).toHaveTextContent('completed')

    const uncompletedItem = screen.getByRole('link', {
      name: /test branch lesson/i,
    }).parentElement
    expect(uncompletedItem).not.toHaveTextContent('✓')
  })

  it('navigates into a unit-2 lesson with unit 1 untouched', async () => {
    const user = userEvent.setup()
    injectUnit2Lesson()
    renderUnitList()

    await user.click(
      screen.getByRole('link', { name: /test branch lesson/i }),
    )

    expect(
      screen.getByRole('heading', { name: /test branch lesson/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /walkthrough/i }),
    ).toBeInTheDocument()
  })

  it('renders a newly added lesson with a link to its route — content only, no page change', () => {
    injectUnit2Lesson()
    renderUnitList()

    expect(
      screen.getByRole('link', { name: /test branch lesson/i }),
    ).toHaveAttribute('href', '/world/unit-2/lesson/test-branch-lesson')
  })

  it('renders a dev-labeled link to the playground', () => {
    renderUnitList()

    expect(
      screen.getByRole('link', { name: /playground \(dev\)/i }),
    ).toBeInTheDocument()
  })

  it('renders a dev-labeled link to the commit-graph gallery', () => {
    renderUnitList()

    expect(
      screen.getByRole('link', { name: /commit graph gallery \(dev\)/i }),
    ).toBeInTheDocument()
  })
})
```

Delete `src/routes/WorldListPage.test.tsx`.

- [ ] **Step 2: Run the new test file to verify it fails**

Run: `pnpm test src/routes/UnitListPage.test.tsx`
Expected: FAIL — `./UnitListPage` doesn't exist yet.

- [ ] **Step 3: Create `UnitListPage.tsx` (adapted from `WorldListPage.tsx`)**

Create `src/routes/UnitListPage.tsx`:

```tsx
import { Link } from 'react-router-dom'
import { UNITS } from '../lesson-content'
import { getProgress } from '../progress'
import './UnitListPage.css'

function UnitListPage() {
  const completedLessonIds = getProgress().completedLessonIds

  return (
    <section className="unit-list-page">
      <h1>Units</h1>
      {UNITS.map((unit) => (
        <section key={unit.id} className="unit-card">
          <h2>{unit.title}</h2>
          <p>{unit.tagline}</p>
          {unit.lessons.length === 0 ? (
            <p>No lessons yet.</p>
          ) : (
            <ul className="unit-card-lessons">
              {unit.lessons.map((lesson, index) => {
                const completed = completedLessonIds.includes(lesson.id)
                return (
                  <li
                    key={lesson.id}
                    className={
                      completed
                        ? 'unit-lesson unit-lesson-completed'
                        : 'unit-lesson'
                    }
                  >
                    <Link
                      to={`/world/${unit.id}/lesson/${lesson.id}`}
                      className="unit-lesson-link"
                    >
                      <span className="unit-lesson-badge" aria-hidden="true">
                        {completed ? '✓' : index + 1}
                      </span>
                      <span className="unit-lesson-title">
                        {lesson.title}
                      </span>
                    </Link>
                    {completed && (
                      <span className="sr-only">completed</span>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      ))}
      <p className="unit-list-dev-link">
        <Link to="/playground">Playground (dev)</Link>
      </p>
      {import.meta.env.DEV && (
        <p className="unit-list-dev-link">
          <Link to="/dev/commit-graph">Commit Graph Gallery (dev)</Link>
        </p>
      )}
    </section>
  )
}

export default UnitListPage
```

Delete `src/routes/WorldListPage.tsx`.

- [ ] **Step 4: Create `UnitListPage.css` (renamed classes, same rules as `WorldListPage.css`)**

Create `src/routes/UnitListPage.css`:

```css
.unit-list-page {
  max-width: 48rem;
  margin: 0 auto;
}

.unit-card {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 0.5rem;
  padding: var(--space-6);
  margin-bottom: var(--space-4);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}

.unit-card-lessons {
  list-style: none;
  padding: 0;
  margin: var(--space-4) 0 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
  gap: var(--space-3);
}

.unit-lesson {
  border: 1px solid var(--color-border);
  border-radius: 0.5rem;
  transition:
    transform 0.12s ease,
    box-shadow 0.12s ease,
    border-color 0.12s ease;
}

.unit-lesson:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 10px rgba(0, 0, 0, 0.06);
  border-color: var(--color-accent-rail);
}

.unit-lesson-link {
  display: flex;
  align-items: center;
  gap: var(--space-3);
  padding: var(--space-3);
  color: var(--color-text);
  text-decoration: none;
}

.unit-lesson-badge {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 50%;
  border: 1px solid var(--color-accent-rail);
  color: var(--color-accent-rail);
  font-family: var(--font-code);
  font-size: 0.8125rem;
  font-weight: 700;
}

.unit-lesson-title {
  font-family: var(--font-ui);
  font-weight: 600;
}

.unit-lesson-completed {
  border-color: var(--color-accent-growth);
  background: color-mix(in srgb, var(--color-accent-growth) 8%, var(--color-surface));
}

.unit-lesson-completed .unit-lesson-badge {
  border-color: var(--color-accent-growth);
  color: var(--color-accent-growth);
}

.unit-list-dev-link {
  color: var(--color-text-muted);
  font-size: 0.875rem;
}
```

Delete `src/routes/WorldListPage.css`.

- [ ] **Step 5: Update `router.tsx` to reference `UnitListPage` (keeping the same `/` route for now)**

In `src/router.tsx`, change:
```tsx
import WorldListPage from './routes/WorldListPage'
```
to:
```tsx
import UnitListPage from './routes/UnitListPage'
```
and change:
```tsx
      { index: true, element: <WorldListPage /> },
```
to:
```tsx
      { index: true, element: <UnitListPage /> },
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `pnpm test`
Expected: PASS. (Other suites like `LessonPage.test.tsx` still reference the old `/world/:worldId/lesson/:lessonId` route pattern and `Back to worlds` text — untouched by this task, still passing, since `LessonPage.tsx` itself isn't changed yet.)

- [ ] **Step 7: Commit**

```bash
git add src/routes/UnitListPage.tsx src/routes/UnitListPage.css src/routes/UnitListPage.test.tsx src/router.tsx
git rm src/routes/WorldListPage.tsx src/routes/WorldListPage.css src/routes/WorldListPage.test.tsx
git commit -m "refactor: rename WorldListPage to UnitListPage"
```

---

### Task 4: Flatten lesson routing to `/learn/:lessonId`, move the unit list to `/learn`

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Modify: `src/routes/LessonPage.test.tsx`
- Modify: `src/routes/UnitListPage.tsx` (link href only)
- Modify: `src/routes/UnitListPage.test.tsx` (href assertions)
- Modify: `src/router.tsx`

**Interfaces:**
- Consumes: `lesson.unitId` (Task 1) in place of a route param.
- Produces: routes `/learn` (unit list), `/learn/:lessonId`, `/learn/:lessonId/challenge`. `LessonPage`'s props (`startInChallenge?: boolean`) are unchanged.

- [ ] **Step 1: Update `LessonPage.test.tsx`'s router paths and assertions to the new scheme**

In `src/routes/LessonPage.test.tsx`, change the two `renderLessonPage`/`renderLessonChallengePage` helper router configs from:
```tsx
          { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
          {
            path: '/world/:worldId/lesson/:lessonId/challenge',
            element: <LessonPage startInChallenge />,
          },
```
to:
```tsx
          { path: '/learn/:lessonId', element: <LessonPage /> },
          {
            path: '/learn/:lessonId/challenge',
            element: <LessonPage startInChallenge />,
          },
```
(both occurrences — one in `renderLessonPage`, one in `renderLessonChallengePage`), and change the two `initialEntries` lines:
```tsx
    { initialEntries: [`/world/world-1/lesson/${lessonId}`] },
```
to:
```tsx
    { initialEntries: [`/learn/${lessonId}`] },
```
and:
```tsx
    { initialEntries: [`/world/world-1/lesson/${lessonId}/challenge`] },
```
to:
```tsx
    { initialEntries: [`/learn/${lessonId}/challenge`] },
```

Also update the two lesson fixtures' `worldId: 'world-1'` fields to `unitId: 'unit-1'` (Task 1 renamed the field; these test-local fixtures need the same update):
```tsx
const challengeLesson: ConceptLesson = {
  id: 'test-lesson-with-challenge',
  unitId: 'unit-1',
```
and
```tsx
const commitStepLesson: ConceptLesson = {
  id: 'test-lesson-commit-step',
  unitId: 'unit-1',
```

Update the "Back to worlds" link-name assertions to "Back to units" (two occurrences, in the "lesson not found" test and the "no challenge for this lesson" test):
```tsx
      screen.getByRole('link', { name: /back to worlds/i }),
```
→
```tsx
      screen.getByRole('link', { name: /back to units/i }),
```

Update the "Skip to Challenge" href assertion:
```tsx
      expect(skipLink).toHaveAttribute(
        'href',
        `/world/${challengeLesson.worldId}/lesson/${challengeLesson.id}/challenge`,
      )
```
to:
```tsx
      expect(skipLink).toHaveAttribute(
        'href',
        `/learn/${challengeLesson.id}/challenge`,
      )
```

- [ ] **Step 2: Run `LessonPage.test.tsx` to verify it fails**

Run: `pnpm test src/routes/LessonPage.test.tsx`
Expected: FAIL — `LessonPage.tsx` still reads `worldId` from `useParams` and builds the old href/text.

- [ ] **Step 3: Update `LessonPage.tsx`**

Change the params line:
```tsx
  const { worldId, lessonId } = useParams<{ worldId: string; lessonId: string }>()
```
to:
```tsx
  const { lessonId } = useParams<{ lessonId: string }>()
```

Change both "Back to worlds" links:
```tsx
        <Link to="/">Back to worlds</Link>
```
(there are two occurrences — one in the "lesson not found" fallback, one in the "no challenge for this lesson" fallback) to:
```tsx
        <Link to="/learn">Back to units</Link>
```

Change the third "Back to worlds" link (in the main content column):
```tsx
                  <Link to="/">Back to worlds</Link>
```
to:
```tsx
                  <Link to="/learn">Back to units</Link>
```

Change the "Skip to Challenge" link's `to`:
```tsx
                        <Link
                          to={`/world/${worldId}/lesson/${lesson.id}/challenge`}
                        >
```
to:
```tsx
                        <Link to={`/learn/${lesson.id}/challenge`}>
```

- [ ] **Step 4: Run `LessonPage.test.tsx` to verify it passes**

Run: `pnpm test src/routes/LessonPage.test.tsx`
Expected: PASS

- [ ] **Step 5: Update `UnitListPage.tsx`'s lesson link to the flattened path**

Change:
```tsx
                    <Link
                      to={`/world/${unit.id}/lesson/${lesson.id}`}
                      className="unit-lesson-link"
                    >
```
to:
```tsx
                    <Link
                      to={`/learn/${lesson.id}`}
                      className="unit-lesson-link"
                    >
```

- [ ] **Step 6: Update `UnitListPage.test.tsx`'s route config and href assertion**

Change the memory-router config in `renderUnitList`:
```tsx
      { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
```
to:
```tsx
      { path: '/learn/:lessonId', element: <LessonPage /> },
```
and the href assertion:
```tsx
      ).toHaveAttribute('href', '/world/unit-2/lesson/test-branch-lesson')
```
to:
```tsx
      ).toHaveAttribute('href', '/learn/test-branch-lesson')
```

- [ ] **Step 7: Update `router.tsx` — flatten the lesson routes, move the unit list to `/learn`**

Replace the two lesson route entries and the `UnitListPage` entry:
```tsx
      { index: true, element: <UnitListPage /> },
      { path: 'world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      {
        path: 'world/:worldId/lesson/:lessonId/challenge',
        element: <LessonPage startInChallenge />,
      },
```
with:
```tsx
      { path: 'learn', element: <UnitListPage /> },
      { path: 'learn/:lessonId', element: <LessonPage /> },
      {
        path: 'learn/:lessonId/challenge',
        element: <LessonPage startInChallenge />,
      },
```
(The `index: true` route at `/` is removed here — Task 5 assigns `/` to the new `HomePage`. Do not leave `/` unrouted between this task and Task 5 in a single commit sequence: complete Steps 1-9 of this task, then proceed directly to Task 5 before considering the app in a demoable state. If executing tasks with review checkpoints between them, note this to the reviewer.)

- [ ] **Step 8: Run the full test suite**

Run: `pnpm test`
Expected: PASS. Manually confirm no other file still references the `/world/:worldId/lesson/:lessonId` pattern:

Run: `grep -rn "world/:worldId\|worldId" src/`
Expected: no output (other than `git-workflow`/unrelated matches, if any — there should be none left in `src/`).

- [ ] **Step 9: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.test.tsx src/routes/UnitListPage.tsx src/routes/UnitListPage.test.tsx src/router.tsx
git commit -m "refactor: flatten lesson routing to /learn/:lessonId"
```

---

### Task 5: New home page (`/`) with decorative animated graph background

**Files:**
- Create: `src/routes/HomePage.tsx`
- Create: `src/routes/HomePage.css`
- Create: `src/routes/HomePage.test.tsx`
- Modify: `src/router.tsx` (add `HomePage` at `/`)
- Modify: `src/routes/RootLayout.tsx` (nav: "Worlds" → "Learning" pointing at `/learn`, add site-name link confirmation)

**Interfaces:**
- Produces: default-exported `HomePage` component, self-contained (no props, no external state reads).
- Consumes: nothing beyond `react-router-dom`'s `Link`.

- [ ] **Step 1: Write the failing test**

Create `src/routes/HomePage.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import HomePage from './HomePage'

function renderHomePage() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <HomePage /> },
      { path: '/learn', element: <div>Learn page</div> },
      { path: '/what-is-git', element: <div>What is git page</div> },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
}

describe('HomePage', () => {
  it('renders a heading and links into /learn and /what-is-git', () => {
    renderHomePage()

    expect(
      screen.getByRole('heading', { name: /git learning game/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /start learning/i }),
    ).toHaveAttribute('href', '/learn')
    expect(
      screen.getByRole('link', { name: /what is git\?/i }),
    ).toHaveAttribute('href', '/what-is-git')
  })

  it('renders the decorative background graph as a presentational, non-focusable element', () => {
    renderHomePage()

    const decoration = screen.getByTestId('home-bg-graph')
    expect(decoration).toHaveAttribute('aria-hidden', 'true')
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test src/routes/HomePage.test.tsx`
Expected: FAIL — `./HomePage` doesn't exist yet.

- [ ] **Step 3: Write `HomePage.tsx`**

Create `src/routes/HomePage.tsx`:

```tsx
import { Link } from 'react-router-dom'
import './HomePage.css'

interface GraphNode {
  x: number
  y: number
}

// Hand-authored positions (percent of the container box) for a decorative,
// non-semantic node/edge network — deliberately not a CommitGraph render;
// see docs/superpowers/specs/2026-07-22-site-ia-restructure-design.md §4.
const BG_NODES: GraphNode[] = [
  { x: 8, y: 15 },
  { x: 22, y: 40 },
  { x: 14, y: 68 },
  { x: 35, y: 20 },
  { x: 40, y: 55 },
  { x: 55, y: 12 },
  { x: 60, y: 45 },
  { x: 50, y: 78 },
  { x: 75, y: 30 },
  { x: 82, y: 60 },
  { x: 70, y: 85 },
  { x: 92, y: 18 },
]

const BG_EDGES: [number, number][] = [
  [0, 1],
  [1, 2],
  [1, 3],
  [3, 4],
  [3, 5],
  [4, 6],
  [4, 7],
  [5, 6],
  [6, 8],
  [7, 10],
  [8, 9],
  [9, 10],
  [8, 11],
]

function HomePage() {
  return (
    <section className="home-page">
      <svg
        className="home-bg-graph"
        data-testid="home-bg-graph"
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="xMidYMid slice"
      >
        {BG_EDGES.map(([fromIndex, toIndex], index) => {
          const from = BG_NODES[fromIndex]
          const to = BG_NODES[toIndex]
          return (
            <line
              key={index}
              className="home-bg-graph-edge"
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              style={{ animationDelay: `${index * 0.4}s` }}
            />
          )
        })}
        {BG_NODES.map((node, index) => (
          <circle
            key={index}
            className="home-bg-graph-node"
            cx={node.x}
            cy={node.y}
            r={1.4}
            style={{ animationDelay: `${index * 0.3}s` }}
          />
        ))}
      </svg>
      <div className="home-hero">
        <h1>Git Learning Game</h1>
        <p className="home-tagline">Learn git by actually using it.</p>
        <div className="home-cta-group">
          <Link to="/learn" className="home-cta-primary">
            Start Learning
          </Link>
          <Link to="/what-is-git" className="home-cta-secondary">
            What is git?
          </Link>
        </div>
      </div>
    </section>
  )
}

export default HomePage
```

- [ ] **Step 4: Write `HomePage.css`, respecting `prefers-reduced-motion`**

Create `src/routes/HomePage.css`:

```css
.home-page {
  position: relative;
  min-height: calc(100vh - var(--layout-header-height) - var(--space-6) * 2);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
}

.home-bg-graph {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  opacity: 0.18;
  pointer-events: none;
}

.home-bg-graph-node {
  fill: var(--color-accent-rail);
  animation: home-bg-pulse 4s ease-in-out infinite;
}

.home-bg-graph-edge {
  stroke: var(--color-accent-rail);
  stroke-width: 0.2;
  animation: home-bg-drift 6s ease-in-out infinite;
}

@keyframes home-bg-pulse {
  0%,
  100% {
    opacity: 0.5;
  }
  50% {
    opacity: 1;
  }
}

@keyframes home-bg-drift {
  0%,
  100% {
    opacity: 0.3;
  }
  50% {
    opacity: 0.7;
  }
}

@media (prefers-reduced-motion: reduce) {
  .home-bg-graph-node,
  .home-bg-graph-edge {
    animation: none;
    opacity: 0.6;
  }
}

.home-hero {
  position: relative;
  text-align: center;
  max-width: 32rem;
  padding: var(--space-8);
}

.home-hero h1 {
  font-family: var(--font-ui);
  font-size: 2rem;
  margin-bottom: var(--space-3);
}

.home-tagline {
  color: var(--color-text-muted);
  font-size: 1.125rem;
  margin-bottom: var(--space-6);
}

.home-cta-group {
  display: flex;
  gap: var(--space-4);
  justify-content: center;
}

.home-cta-primary,
.home-cta-secondary {
  font-family: var(--font-ui);
  font-weight: 600;
  text-decoration: none;
  padding: var(--space-3) var(--space-6);
  border-radius: 0.5rem;
}

.home-cta-primary {
  background: var(--color-accent-growth);
  color: var(--color-surface);
}

.home-cta-secondary {
  color: var(--color-text);
  border: 1px solid var(--color-border);
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test src/routes/HomePage.test.tsx`
Expected: PASS

- [ ] **Step 6: Wire `HomePage` into the router at `/`**

In `src/router.tsx`, add the import:
```tsx
import HomePage from './routes/HomePage'
```
and add the index route back (now pointing at `HomePage` instead of the unit list):
```tsx
      { index: true, element: <HomePage /> },
      { path: 'learn', element: <UnitListPage /> },
      { path: 'learn/:lessonId', element: <LessonPage /> },
      {
        path: 'learn/:lessonId/challenge',
        element: <LessonPage startInChallenge />,
      },
```

- [ ] **Step 7: Update `RootLayout.tsx`'s nav — "Worlds" becomes "Learning" pointing at `/learn`**

In `src/routes/RootLayout.tsx`, change:
```tsx
        <nav className="root-layout-nav">
          <Link to="/">Worlds</Link>
          <Link to="/playground">Playground</Link>
        </nav>
```
to:
```tsx
        <nav className="root-layout-nav">
          <Link to="/learn">Learning</Link>
          <Link to="/playground">Playground</Link>
        </nav>
```

(The "What is git?" nav link is added in Task 6, once `WhatIsGitPage` exists — adding a nav link to a route that doesn't exist yet would break `RootLayout`'s own render in isolation for no reason.)

- [ ] **Step 8: Run the full test suite**

Run: `pnpm test`
Expected: PASS.

- [ ] **Step 9: Commit**

```bash
git add src/routes/HomePage.tsx src/routes/HomePage.css src/routes/HomePage.test.tsx src/router.tsx src/routes/RootLayout.tsx
git commit -m "feat: add home page with decorative animated graph background"
```

---

### Task 6: New "What is git?" page (`/what-is-git`) with animated `CommitGraph` demo

**Files:**
- Create: `src/routes/whatIsGitDemoFixtures.ts`
- Create: `src/routes/whatIsGitDemoFixtures.test.ts`
- Create: `src/routes/WhatIsGitPage.tsx`
- Create: `src/routes/WhatIsGitPage.css`
- Create: `src/routes/WhatIsGitPage.test.tsx`
- Modify: `src/router.tsx` (add `WhatIsGitPage` at `/what-is-git`)
- Modify: `src/routes/RootLayout.tsx` (add "What is git?" nav link)

**Interfaces:**
- Consumes: `CommitGraph` (`repoState: RepoState` prop) from `../components/CommitGraph/CommitGraph`; `createEmptyRepo` from `../git-engine`.
- Produces: `WHAT_IS_GIT_DEMO_FRAMES: RepoState[]` (exported from `whatIsGitDemoFixtures.ts` for the test), default-exported `WhatIsGitPage` component.

- [ ] **Step 1: Write the demo fixture sequence**

Create `src/routes/whatIsGitDemoFixtures.ts`:

```ts
import { createEmptyRepo } from '../git-engine'
import type { Commit, RepoState } from '../git-engine'

const MENU_V1 = 'Espresso\n'
const MENU_V2 = 'Espresso\nCold brew\n'
const SPECIALS_V1 = 'Pumpkin spice latte\n'

const openCafe: Commit = {
  id: 'wig-1',
  parents: [],
  message: 'Open the café',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const addColdBrew: Commit = {
  id: 'wig-2',
  parents: [openCafe.id],
  message: 'Add cold brew',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const addSeasonalLatte: Commit = {
  id: 'wig-3',
  parents: [openCafe.id],
  message: 'Add seasonal latte',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'specials.txt': SPECIALS_V1 },
}

const mergeSeasonalMenu: Commit = {
  id: 'wig-4',
  parents: [addColdBrew.id, addSeasonalLatte.id],
  message: 'Merge seasonal-menu',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V2, 'specials.txt': SPECIALS_V1 },
}

/**
 * A looping 5-frame sequence illustrating init -> commit -> branch/diverge ->
 * merge, driving an auto-playing CommitGraph demo on WhatIsGitPage.
 */
export const WHAT_IS_GIT_DEMO_FRAMES: RepoState[] = [
  {
    ...createEmptyRepo(),
  },
  {
    ...createEmptyRepo(),
    commits: { [openCafe.id]: openCafe },
    branches: { main: openCafe.id },
    workingDirectory: { ...openCafe.tree },
    stagingArea: { ...openCafe.tree },
  },
  {
    ...createEmptyRepo(),
    commits: { [openCafe.id]: openCafe, [addColdBrew.id]: addColdBrew },
    branches: { main: addColdBrew.id },
    workingDirectory: { ...addColdBrew.tree },
    stagingArea: { ...addColdBrew.tree },
  },
  {
    ...createEmptyRepo(),
    commits: {
      [openCafe.id]: openCafe,
      [addColdBrew.id]: addColdBrew,
      [addSeasonalLatte.id]: addSeasonalLatte,
    },
    branches: { main: addColdBrew.id, 'seasonal-menu': addSeasonalLatte.id },
    workingDirectory: { ...addColdBrew.tree },
    stagingArea: { ...addColdBrew.tree },
  },
  {
    ...createEmptyRepo(),
    commits: {
      [openCafe.id]: openCafe,
      [addColdBrew.id]: addColdBrew,
      [addSeasonalLatte.id]: addSeasonalLatte,
      [mergeSeasonalMenu.id]: mergeSeasonalMenu,
    },
    branches: {
      main: mergeSeasonalMenu.id,
      'seasonal-menu': addSeasonalLatte.id,
    },
    workingDirectory: { ...mergeSeasonalMenu.tree },
    stagingArea: { ...mergeSeasonalMenu.tree },
  },
]
```

- [ ] **Step 2: Write a content-integrity test for the fixture sequence**

Create `src/routes/whatIsGitDemoFixtures.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { WHAT_IS_GIT_DEMO_FRAMES } from './whatIsGitDemoFixtures'

describe('WHAT_IS_GIT_DEMO_FRAMES', () => {
  it('starts empty and ends on a two-parent merge commit', () => {
    expect(WHAT_IS_GIT_DEMO_FRAMES[0].branches).toEqual({})
    const lastFrame = WHAT_IS_GIT_DEMO_FRAMES[WHAT_IS_GIT_DEMO_FRAMES.length - 1]
    const mainTip = lastFrame.commits[lastFrame.branches.main]
    expect(mainTip.parents).toHaveLength(2)
  })

  it('has 5 frames with strictly non-decreasing commit counts', () => {
    expect(WHAT_IS_GIT_DEMO_FRAMES).toHaveLength(5)
    const counts = WHAT_IS_GIT_DEMO_FRAMES.map(
      (frame) => Object.keys(frame.commits).length,
    )
    for (let i = 1; i < counts.length; i++) {
      expect(counts[i]).toBeGreaterThanOrEqual(counts[i - 1])
    }
  })
})
```

- [ ] **Step 3: Run the fixture test to verify it passes (fixtures have no dependency on the not-yet-written page)**

Run: `pnpm test src/routes/whatIsGitDemoFixtures.test.ts`
Expected: PASS

- [ ] **Step 4: Write the failing test for `WhatIsGitPage`**

Create `src/routes/WhatIsGitPage.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import WhatIsGitPage from './WhatIsGitPage'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('WhatIsGitPage', () => {
  it('renders explanatory copy and starts the demo on the empty-repo frame', () => {
    render(<WhatIsGitPage />)

    expect(
      screen.getByRole('heading', { name: /what is git\?/i }),
    ).toBeInTheDocument()
    expect(screen.getByText(/No commits yet\./i)).toBeInTheDocument()
  })

  it('advances to a later frame after the interval elapses', () => {
    render(<WhatIsGitPage />)

    vi.advanceTimersByTime(2500)

    expect(screen.getByText(/Open the café/i)).toBeInTheDocument()
  })

  it('loops back to the empty frame after cycling through all frames', () => {
    render(<WhatIsGitPage />)

    // 5 frames total; advancing 5 full intervals returns to frame 0.
    vi.advanceTimersByTime(2500 * 5)

    expect(screen.getByText(/No commits yet\./i)).toBeInTheDocument()
  })
})
```

- [ ] **Step 5: Run the test to verify it fails**

Run: `pnpm test src/routes/WhatIsGitPage.test.tsx`
Expected: FAIL — `./WhatIsGitPage` doesn't exist yet.

- [ ] **Step 6: Write `WhatIsGitPage.tsx`**

Create `src/routes/WhatIsGitPage.tsx`:

```tsx
import { useEffect, useState } from 'react'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import { WHAT_IS_GIT_DEMO_FRAMES } from './whatIsGitDemoFixtures'
import './WhatIsGitPage.css'

const FRAME_INTERVAL_MS = 2500

function WhatIsGitPage() {
  const [frameIndex, setFrameIndex] = useState(0)

  useEffect(() => {
    const id = setInterval(() => {
      setFrameIndex((current) => (current + 1) % WHAT_IS_GIT_DEMO_FRAMES.length)
    }, FRAME_INTERVAL_MS)
    return () => clearInterval(id)
  }, [])

  return (
    <section className="what-is-git-page">
      <h1>What is git?</h1>
      <div className="what-is-git-columns">
        <div className="what-is-git-copy">
          <section>
            <h2>Version control, in one sentence</h2>
            <p>
              Git records snapshots of your project over time, called
              commits, so you can always go back, compare, or branch off from
              any of them.
            </p>
          </section>
          <section>
            <h2>Why it matters</h2>
            <p>
              Working alone or with a team, git lets you experiment on a
              separate line of history — a branch — without risking the
              version everyone else relies on, then weave your changes back
              in when they're ready.
            </p>
          </section>
          <section>
            <h2>What this game teaches</h2>
            <p>
              Every lesson pairs a real git command with a hands-on
              challenge, building up from saving your first commit to
              collaborating over a shared remote.
            </p>
          </section>
        </div>
        <div className="what-is-git-demo">
          <CommitGraph repoState={WHAT_IS_GIT_DEMO_FRAMES[frameIndex]} />
        </div>
      </div>
    </section>
  )
}

export default WhatIsGitPage
```

- [ ] **Step 7: Write `WhatIsGitPage.css`**

Create `src/routes/WhatIsGitPage.css`:

```css
.what-is-git-page {
  max-width: 60rem;
  margin: 0 auto;
}

.what-is-git-columns {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--space-8);
  margin-top: var(--space-6);
}

.what-is-git-copy section {
  margin-bottom: var(--space-6);
}

.what-is-git-copy h2 {
  font-family: var(--font-ui);
  font-size: 1.125rem;
  margin-bottom: var(--space-2);
}

.what-is-git-demo {
  background: var(--color-surface-dark);
  border-radius: 0.5rem;
  padding: var(--space-4);
}

@media (max-width: 48rem) {
  .what-is-git-columns {
    grid-template-columns: 1fr;
  }
}
```

- [ ] **Step 8: Run the test to verify it passes**

Run: `pnpm test src/routes/WhatIsGitPage.test.tsx`
Expected: PASS

- [ ] **Step 9: Wire `WhatIsGitPage` into the router and nav**

In `src/router.tsx`, add the import:
```tsx
import WhatIsGitPage from './routes/WhatIsGitPage'
```
and add the route (order doesn't matter; place it after the `learn` routes):
```tsx
      { path: 'what-is-git', element: <WhatIsGitPage /> },
```

In `src/routes/RootLayout.tsx`, add the nav link between the site title and "Learning":
```tsx
        <nav className="root-layout-nav">
          <Link to="/what-is-git">What is git?</Link>
          <Link to="/learn">Learning</Link>
          <Link to="/playground">Playground</Link>
        </nav>
```

- [ ] **Step 10: Run the full test suite**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 11: Run lint and the production build**

Run: `pnpm lint`
Expected: no errors.

Run: `pnpm build`
Expected: builds successfully (`tsc -b && vite build`).

- [ ] **Step 12: Commit**

```bash
git add src/routes/whatIsGitDemoFixtures.ts src/routes/whatIsGitDemoFixtures.test.ts src/routes/WhatIsGitPage.tsx src/routes/WhatIsGitPage.css src/routes/WhatIsGitPage.test.tsx src/router.tsx src/routes/RootLayout.tsx
git commit -m "feat: add What is git? page with animated CommitGraph demo"
```

---

### Task 7: Manual verification pass in a real browser

**Files:** none (verification only, per this project's UI-change convention — animated/presentational work isn't fully covered by Vitest/RTL assertions).

- [ ] **Step 1: Start the dev server**

Run: `pnpm dev`

- [ ] **Step 2: Visit `/` and confirm**
  - The hero renders with "Start Learning" and "What is git?" CTAs.
  - The decorative background graph is visible and animating (pulsing/drifting), behind the hero text, not blocking clicks.
  - With OS-level "reduce motion" enabled (or via browser devtools' `prefers-reduced-motion` emulation), the graph is static but still visible.

- [ ] **Step 3: Visit `/what-is-git` and confirm**
  - The three copy sections render.
  - The `CommitGraph` demo auto-plays through its 5 frames on a loop (init -> commit -> commit -> branch diverges -> merge).

- [ ] **Step 4: Visit `/learn`, click into a lesson, confirm**
  - URL is `/learn/<lesson-id>` (no `world`/`unit` segment).
  - "Skip to Challenge" (where present) navigates to `/learn/<lesson-id>/challenge`.
  - "Back to units" link returns to `/learn`.

- [ ] **Step 5: Confirm the nav bar** shows "What is git?", "Learning", "Playground" and each links correctly from every route.

- [ ] **Step 6: No commit for this task** (verification only).

---

### Task 8: Document the landed work in `CLAUDE.md`

**Files:**
- Modify: `CLAUDE.md`

**Interfaces:** none (documentation only).

- [ ] **Step 1: Add a new paragraph documenting issue #43's landing**

In `CLAUDE.md`, immediately after the existing paragraph ending "...now matches a starting state where it isn't already registered." (the Issue #36 paragraph) and before the line `See \`README.md\` for setup and the full command list.`, insert:

```markdown

Issue #43 (site IA restructure) is also closed, along with issue #39 (`currentWorldId`'s fate): the "world" content concept is renamed to "unit" throughout the codebase (`src/lesson-content/units.ts`, `Unit` type, `UNITS`/`LESSONS` registry, `ConceptLesson.unitId`, `unit-1`/`unit-2`/`unit-3` ids) — note this is a code/content rename only, not a rename of the GitHub milestones ("World 1: Saving Your Work", etc.), which keep their existing names. Lesson routing is flattened to `/learn/:lessonId` (+ `/learn/:lessonId/challenge`), resolved purely by lesson id with no unit segment in the URL; `WorldListPage` is renamed `UnitListPage` and moved from `/` to `/learn`. `/` is now a real home page (`HomePage`, a static hero with a decorative animated background graph, `prefers-reduced-motion`-aware) and a new `/what-is-git` page (`WhatIsGitPage`) pairs static explainer copy with an auto-playing `CommitGraph` demo driven by a small hand-authored fixture sequence local to the page. `RootLayout`'s nav now covers all four top-level routes. `ProgressState.currentWorldId`/`setCurrentWorld` are deleted (not renamed) from `src/progress/`, since no consumer for "current unit" tracking exists in this design — resolving #39 by deletion.
```

- [ ] **Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: record site IA restructure (issues #43, #39) in CLAUDE.md"
```

---

## Self-Review Notes

- **Spec coverage:** §1 (rename) → Task 1; §2 (routing) → Tasks 3-4; §3 (nav) → Tasks 5-6 (incremental, since a nav link can't point at a route that doesn't exist yet); §4 (home page) → Task 5; §5 (what-is-git page) → Task 6; §6 (`currentWorldId` deletion) → Task 2. All six design sections have a task.
- **Type consistency:** `ConceptLesson.unitId` (Task 1) is used consistently by `UnitListPage` (Task 3), `LessonPage` (Task 4), and all test fixtures across tasks — checked no lingering `worldId` references remain via the `grep` step in Task 4.
- **Ordering:** Tasks 1-2 (content/progress rename) are independent and can run in any order relative to each other, but both must precede Task 3. Task 4 depends on Task 3. Task 5 depends on Task 4 (needs `/learn` to exist before repointing `/` away from the unit list). Task 6 depends on Task 5 (adds the second nav link once Task 5's first nav link change is in). Task 7 (manual verification) and Task 8 (docs) run last.
