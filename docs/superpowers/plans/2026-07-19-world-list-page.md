# World List Page Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement GitHub issue #27 — `WorldListPage` renders the real world/lesson list from lesson-content data, marks completed lessons from localStorage progress, and never gates navigation.

**Architecture:** Three tasks. Task 1 adds the content-owned registry (`World` type, `WORLDS`, derived `LESSONS`) to `src/lesson-content/`. Task 2 repoints `LessonPage` at that registry and deletes `src/routes/lessons.ts`. Task 3 rewrites `WorldListPage` against the registry + progress. Tasks are sequential: 2 depends on 1, 3 depends on 1 and 2.

**Tech Stack:** TypeScript (strict), React, React Router, Vitest + React Testing Library + `@testing-library/user-event` — no new dependencies.

## Global Constraints

- No new npm dependencies.
- No lesson/world locking anywhere: progress only decorates, every lesson link always renders and navigates.
- `currentWorldId` stays unwritten and unread.
- All three MVP worlds render, including lesson-less Worlds 2/3 ("No lessons yet.").
- `WORLDS` and `LESSONS` are deliberately mutable module state — the test seam. A test injecting a fixture lesson must insert it into both the world's `lessons` array and `LESSONS`, and remove it in `afterEach`.
- The internal `deriveLessons` helper is exported from `worlds.ts` for tests but NOT from the lesson-content barrel (same convention as git-engine's `resolveHead`).
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: Content-owned world/lesson registry

**Files:**
- Create: `src/lesson-content/worlds.ts`
- Create: `src/lesson-content/worlds.test.ts`
- Modify: `src/lesson-content/index.ts`

**Interfaces:**
- Consumes: `ConceptLesson` from `src/lesson-content/types.ts`, `gitInitLesson` from `src/lesson-content/lessons/gitInitLesson.ts`, `createEmptyRepo` from `src/git-engine`.
- Produces (consumed by Tasks 2 and 3): `interface World { id: string; title: string; tagline: string; lessons: ConceptLesson[] }`; `WORLDS: World[]` (ordered: world-1 "Saving Your Work", world-2 "Branching Out", world-3 "Working With Others"); `LESSONS: Record<string, ConceptLesson>`; all three re-exported from the `src/lesson-content` barrel. `deriveLessons(worlds: World[]): Record<string, ConceptLesson>` exported from `worlds.ts` only.

- [ ] **Step 1: Write the failing tests**

Create `src/lesson-content/worlds.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../git-engine'
import type { ConceptLesson } from './types'
import { deriveLessons, LESSONS, WORLDS } from './worlds'

function makeLesson(id: string, worldId: string): ConceptLesson {
  return {
    id,
    worldId,
    title: id,
    commandName: 'init',
    explainer: { explainerText: 'Explainer.', metaphorText: 'Metaphor.' },
    walkthroughStartingState: createEmptyRepo(),
    walkthrough: [{ narration: 'Run init.', accepted: [{ type: 'init' }] }],
  }
}

describe('WORLDS', () => {
  it('lists the three MVP worlds in design-spec order', () => {
    expect(WORLDS.map((world) => world.id)).toEqual([
      'world-1',
      'world-2',
      'world-3',
    ])
    expect(WORLDS.map((world) => world.title)).toEqual([
      'Saving Your Work',
      'Branching Out',
      'Working With Others',
    ])
  })

  it('has a non-empty tagline for every world', () => {
    for (const world of WORLDS) {
      expect(world.tagline.length).toBeGreaterThan(0)
    }
  })

  it("lists gitInitLesson as world-1's first lesson", () => {
    expect(WORLDS[0].lessons[0]?.id).toBe('git-init')
  })
})

describe('LESSONS', () => {
  it('contains every lesson listed in WORLDS, keyed by lesson id', () => {
    for (const world of WORLDS) {
      for (const lesson of world.lessons) {
        expect(LESSONS[lesson.id]).toBe(lesson)
      }
    }
  })
})

describe('deriveLessons', () => {
  it("throws when a lesson is listed under a world that doesn't match its worldId", () => {
    const worlds = [
      {
        id: 'world-2',
        title: 'Wrong World',
        tagline: 'tagline',
        lessons: [makeLesson('misfiled-lesson', 'world-1')],
      },
    ]
    expect(() => deriveLessons(worlds)).toThrow(/misfiled-lesson/)
  })

  it('throws when two lessons share an id', () => {
    const worlds = [
      {
        id: 'world-1',
        title: 'World One',
        tagline: 'tagline',
        lessons: [makeLesson('dup', 'world-1'), makeLesson('dup', 'world-1')],
      },
    ]
    expect(() => deriveLessons(worlds)).toThrow(/dup/)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run src/lesson-content/worlds.test.ts`
Expected: FAIL — `./worlds` module does not exist.

- [ ] **Step 3: Write the implementation**

Create `src/lesson-content/worlds.ts` with exactly:

```ts
import { gitInitLesson } from './lessons/gitInitLesson'
import type { ConceptLesson } from './types'

export interface World {
  id: string
  title: string
  tagline: string
  lessons: ConceptLesson[]
}

export const WORLDS: World[] = [
  {
    id: 'world-1',
    title: 'Saving Your Work',
    tagline:
      'Turn a folder into a repository and record your first save points.',
    lessons: [gitInitLesson],
  },
  {
    id: 'world-2',
    title: 'Branching Out',
    tagline:
      'Work on parallel lines of history and weave them back together.',
    lessons: [],
  },
  {
    id: 'world-3',
    title: 'Working With Others',
    tagline: 'Share history through remotes: clone, push, pull, and fetch.',
    lessons: [],
  },
]

export function deriveLessons(
  worlds: World[],
): Record<string, ConceptLesson> {
  const lessons: Record<string, ConceptLesson> = {}
  for (const world of worlds) {
    for (const lesson of world.lessons) {
      if (lesson.worldId !== world.id) {
        throw new Error(
          `Lesson "${lesson.id}" declares worldId "${lesson.worldId}" but is listed under world "${world.id}"`,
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

export const LESSONS: Record<string, ConceptLesson> = deriveLessons(WORLDS)
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm exec vitest run src/lesson-content/worlds.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Re-export from the barrel**

In `src/lesson-content/index.ts`, replace the entire contents with:

```ts
export type {
  ConceptLesson,
  LessonExplainer,
  WalkthroughStep,
  GoalStateChallenge,
  TargetStateDescriptor,
  TargetBranchDescriptor,
  TargetHeadDescriptor,
} from './types'

export { gitInitLesson } from './lessons/gitInitLesson'
export type { World } from './worlds'
export { WORLDS, LESSONS } from './worlds'
```

(`deriveLessons` deliberately not re-exported.)

- [ ] **Step 6: Run the full test suite and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites (nothing consumes the new exports yet).

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 7: Commit**

```bash
git add src/lesson-content/worlds.ts src/lesson-content/worlds.test.ts src/lesson-content/index.ts
git commit -m "feat: add content-owned WORLDS/LESSONS registry to lesson-content"
```

---

## Task 2: Repoint LessonPage at the registry, delete routes/lessons.ts

**Files:**
- Modify: `src/routes/LessonPage.tsx` (import lines only)
- Modify: `src/routes/LessonPage.test.tsx` (import lines only)
- Delete: `src/routes/lessons.ts`

**Interfaces:**
- Consumes: `LESSONS` from the lesson-content barrel (Task 1).
- Produces: nothing new — `LessonPage` behavior is unchanged; `src/routes/lessons.ts` no longer exists for anything to import.

- [ ] **Step 1: Update the test's import**

In `src/routes/LessonPage.test.tsx`, replace:

```tsx
import LessonPage from './LessonPage'
import { LESSONS } from './lessons'
```

with:

```tsx
import LessonPage from './LessonPage'
import { LESSONS } from '../lesson-content'
```

(No other change — the fixture-injection seam works identically against the registry's `LESSONS`.)

- [ ] **Step 2: Update the component's import**

In `src/routes/LessonPage.tsx`, replace:

```tsx
import type { ConceptLesson } from '../lesson-content'
```

with:

```tsx
import { LESSONS } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'
```

and delete the line:

```tsx
import { LESSONS } from './lessons'
```

- [ ] **Step 3: Delete the routes-local registry**

```bash
git rm src/routes/lessons.ts
```

- [ ] **Step 4: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites — `LessonPage` tests pass unchanged apart from the import.

Run: `pnpm exec eslint src/routes`
Expected: no errors.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 5: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.test.tsx
git commit -m "refactor: resolve lessons from lesson-content registry, drop routes-local map"
```

(`git rm` already staged the deletion.)

---

## Task 3: WorldListPage against registry + progress

**Files:**
- Modify: `src/routes/WorldListPage.tsx` (full rewrite)
- Modify: `src/routes/WorldListPage.test.tsx` (full rewrite)

**Interfaces:**
- Consumes: `WORLDS`, `LESSONS`, `ConceptLesson`, `gitInitLesson` from the lesson-content barrel (Task 1); `getProgress` from `src/progress`; `createEmptyRepo` from `src/git-engine`. Progress localStorage key is `git-game:progress`, shape `{ completedLessonIds: string[], currentWorldId: string | null }`.
- Produces: the final `WorldListPage` — no downstream consumers in this plan.

- [ ] **Step 1: Write the failing tests**

Replace the entire contents of `src/routes/WorldListPage.test.tsx` with:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import WorldListPage from './WorldListPage'
import LessonPage from './LessonPage'
import PlaygroundPage from './PlaygroundPage'
import { createEmptyRepo } from '../git-engine'
import { gitInitLesson, LESSONS, WORLDS } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'

const world2Lesson: ConceptLesson = {
  id: 'test-branch-lesson',
  worldId: 'world-2',
  title: 'Test Branch Lesson',
  commandName: 'init',
  explainer: { explainerText: 'Explainer.', metaphorText: 'Metaphor.' },
  walkthroughStartingState: createEmptyRepo('fixture-start'),
  walkthrough: [{ narration: 'Run init.', accepted: [{ type: 'init' }] }],
}

function injectWorld2Lesson() {
  WORLDS[1].lessons.push(world2Lesson)
  LESSONS[world2Lesson.id] = world2Lesson
}

function renderWorldList() {
  const router = createMemoryRouter(
    [
      { path: '/', element: <WorldListPage /> },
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
  const index = WORLDS[1].lessons.indexOf(world2Lesson)
  if (index !== -1) {
    WORLDS[1].lessons.splice(index, 1)
  }
  delete LESSONS[world2Lesson.id]
})

describe('WorldListPage', () => {
  it('renders all three worlds from content data, in order, with their taglines', () => {
    renderWorldList()

    const worldHeadings = screen.getAllByRole('heading', { level: 2 })
    expect(worldHeadings.map((heading) => heading.textContent)).toEqual([
      'Saving Your Work',
      'Branching Out',
      'Working With Others',
    ])
    for (const world of WORLDS) {
      expect(screen.getByText(world.tagline)).toBeInTheDocument()
    }
    expect(
      screen.getByRole('link', { name: /git init/i }),
    ).toBeInTheDocument()
  })

  it('shows an empty state for worlds with no lessons', () => {
    renderWorldList()

    expect(screen.getAllByText('No lessons yet.')).toHaveLength(2)
  })

  it('marks a completed lesson with a checkmark and leaves others unmarked', () => {
    window.localStorage.setItem(
      'git-game:progress',
      JSON.stringify({
        completedLessonIds: [gitInitLesson.id],
        currentWorldId: null,
      }),
    )
    injectWorld2Lesson()
    renderWorldList()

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

  it('navigates into a world-2 lesson with world 1 untouched', async () => {
    const user = userEvent.setup()
    injectWorld2Lesson()
    renderWorldList()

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
    injectWorld2Lesson()
    renderWorldList()

    expect(
      screen.getByRole('link', { name: /test branch lesson/i }),
    ).toHaveAttribute('href', '/world/world-2/lesson/test-branch-lesson')
  })

  it('renders a dev-labeled link to the playground', () => {
    renderWorldList()

    expect(
      screen.getByRole('link', { name: /playground \(dev\)/i }),
    ).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run src/routes/WorldListPage.test.tsx`
Expected: FAIL — the placeholder page has no world headings, no lesson links, no empty states. The playground-link test still passes.

- [ ] **Step 3: Write the implementation**

Replace the entire contents of `src/routes/WorldListPage.tsx` with:

```tsx
import { Link } from 'react-router-dom'
import { WORLDS } from '../lesson-content'
import { getProgress } from '../progress'

function WorldListPage() {
  const completedLessonIds = getProgress().completedLessonIds

  return (
    <section>
      <h1>Worlds</h1>
      {WORLDS.map((world) => (
        <section key={world.id}>
          <h2>{world.title}</h2>
          <p>{world.tagline}</p>
          {world.lessons.length === 0 ? (
            <p>No lessons yet.</p>
          ) : (
            <ul>
              {world.lessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link to={`/world/${world.id}/lesson/${lesson.id}`}>
                    {lesson.title}
                  </Link>
                  {completedLessonIds.includes(lesson.id) && (
                    <span>
                      {' ✓'}
                      <span className="sr-only">completed</span>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      ))}
      <p>
        <Link to="/playground">Playground (dev)</Link>
      </p>
    </section>
  )
}

export default WorldListPage
```

(`.sr-only` already exists globally in `src/index.css`.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm exec vitest run src/routes/WorldListPage.test.tsx`
Expected: PASS (6 tests).

- [ ] **Step 5: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites green.

Run: `pnpm exec eslint .`
Expected: no errors.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/routes/WorldListPage.tsx src/routes/WorldListPage.test.tsx
git commit -m "feat: render real world/lesson list with completion marks on WorldListPage"
```

---

## Not in scope for this plan

- Setting or reading `currentWorldId` — deferred until a feature consumes it.
- Lesson/world locking of any kind (explicit non-goal of issue #27).
- Styling/visual polish beyond existing app baseline.
- Authoring World 2/3 lesson content (issues #16-#25).

## Verification

1. `pnpm exec vitest run` — all tests pass, including the new `worlds.test.ts` (6 tests) and rewritten `WorldListPage.test.tsx` (6 tests).
2. `pnpm exec tsc -b` — no type errors (strict mode).
3. `pnpm exec eslint .` — no lint errors.
4. End-to-end: run the project verify skill (`.claude/skills/verify/SKILL.md`) — from `/`, all three worlds visible, "git init" link navigates to the lesson, completing it and returning to `/` shows the ✓.
