# Playground Sandbox Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a dev-facing `/playground` route where a developer can type real git commands into the live `Terminal` component and see the resulting `RepoState`, without any lesson/validation/persistence machinery.

**Architecture:** One new route component (`PlaygroundPage`) owns in-memory `RepoState` via `useState`, renders the existing `Terminal` component (unrestricted `supportedCommands`) plus a `<pre>` JSON state-inspector and a Reset button. Wired into `src/router.tsx` as a sibling route, linked from `WorldListPage`. No new engine/parser logic — this is pure UI wiring.

**Tech Stack:** React + TypeScript (strict), react-router-dom, Vitest + React Testing Library + `@testing-library/user-event`.

## Global Constraints

- Single-file route component, following existing convention (`WorldListPage.tsx`, `LessonPage.tsx`).
- No `supportedCommands` override on `Terminal` — all six World-1 commands available.
- No persistence — plain `useState`, resets to `createEmptyRepo()` on reload.
- Component tests only (RTL), colocated as `PlaygroundPage.test.tsx`, matching `WorldListPage.test.tsx`'s pattern.
- Reference spec: `docs/superpowers/specs/2026-07-13-playground-sandbox-design.md`. Tracking issue: [#28](https://github.com/R-Raposo/git-game/issues/28).

---

### Task 1: `PlaygroundPage` component, route, and navigation link

**Files:**
- Create: `src/routes/PlaygroundPage.tsx`
- Create: `src/routes/PlaygroundPage.test.tsx`
- Modify: `src/router.tsx`
- Modify: `src/routes/WorldListPage.tsx`
- Modify: `src/routes/WorldListPage.test.tsx`

**Interfaces:**
- Consumes: `Terminal` from `../components/Terminal/Terminal` — props `{ repoState: RepoState; onRepoStateChange: (next: RepoState) => void }` (no `supportedCommands` passed). `createEmptyRepo`, `RepoState` from `../git-engine`.
- Produces: `PlaygroundPage` default export (no props), mounted at route path `playground`. `WorldListPage` gains a link to `/playground`.

- [ ] **Step 1: Write the failing test for `PlaygroundPage`**

Create `src/routes/PlaygroundPage.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import PlaygroundPage from './PlaygroundPage'

describe('PlaygroundPage', () => {
  it('renders the Terminal input and a state-inspector panel showing the empty repo', () => {
    render(<PlaygroundPage />)

    expect(screen.getByLabelText(/git command input/i)).toBeInTheDocument()
    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.head).toEqual({ type: 'branch', branchName: 'main' })
    expect(parsed.commits).toEqual({})
  })

  it('updates the state-inspector panel when a command changes the repo state', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    // -b picks a non-default branch name so the resulting head is
    // observably different from the initial empty-repo state.
    await user.type(input, 'git init -b trunk{Enter}')

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })

  it('resets the state-inspector panel to the empty repo when Reset is clicked', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init -b trunk{Enter}')

    const panelBeforeReset = screen.getByTestId('repo-state-panel')
    expect(JSON.parse(panelBeforeReset.textContent ?? '').head).toEqual({
      type: 'branch',
      branchName: 'trunk',
    })

    await user.click(screen.getByRole('button', { name: /reset/i }))

    const panelAfterReset = screen.getByTestId('repo-state-panel')
    expect(JSON.parse(panelAfterReset.textContent ?? '').head).toEqual({
      type: 'branch',
      branchName: 'main',
    })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: FAIL — `Failed to resolve import "./PlaygroundPage"` (module doesn't exist yet).

- [ ] **Step 3: Implement `PlaygroundPage`**

Create `src/routes/PlaygroundPage.tsx`:

```tsx
import { useState } from 'react'
import Terminal from '../components/Terminal/Terminal'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())

  return (
    <section>
      <h1>Playground</h1>
      <p>
        Dev sandbox: type git commands below and inspect the resulting repo
        state. Nothing here is persisted.
      </p>
      <button type="button" onClick={() => setRepoState(createEmptyRepo())}>
        Reset
      </button>
      <Terminal repoState={repoState} onRepoStateChange={setRepoState} />
      <pre data-testid="repo-state-panel">
        {JSON.stringify(repoState, null, 2)}
      </pre>
    </section>
  )
}

export default PlaygroundPage
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: PASS (all 3 tests)

- [ ] **Step 5: Wire the route into `src/router.tsx`**

Modify `src/router.tsx`:

```tsx
import { createBrowserRouter } from 'react-router-dom'
import RootLayout from './routes/RootLayout'
import WorldListPage from './routes/WorldListPage'
import LessonPage from './routes/LessonPage'
import PlaygroundPage from './routes/PlaygroundPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      { index: true, element: <WorldListPage /> },
      { path: 'world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      { path: 'playground', element: <PlaygroundPage /> },
    ],
  },
])
```

- [ ] **Step 6: Add a plain-text dev link from `WorldListPage`**

Modify `src/routes/WorldListPage.tsx`:

```tsx
import { Link } from 'react-router-dom'

function WorldListPage() {
  return (
    <section>
      <h1>Worlds</h1>
      <p>World content is not implemented yet.</p>
      <Link to="/world/1/lesson/1">Open a placeholder lesson</Link>
      <p>
        <Link to="/playground">Playground (dev)</Link>
      </p>
    </section>
  )
}

export default WorldListPage
```

- [ ] **Step 7: Update `WorldListPage.test.tsx` to cover the new link**

Modify `src/routes/WorldListPage.test.tsx` — add `PlaygroundPage` to the test router and assert the new link exists:

```tsx
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import WorldListPage from './WorldListPage'
import LessonPage from './LessonPage'
import PlaygroundPage from './PlaygroundPage'

describe('WorldListPage', () => {
  it('renders a worlds heading and a link into a lesson', () => {
    const router = createMemoryRouter(
      [
        { path: '/', element: <WorldListPage /> },
        { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
        { path: '/playground', element: <PlaygroundPage /> },
      ],
      { initialEntries: ['/'] },
    )
    render(<RouterProvider router={router} />)

    expect(screen.getByRole('heading', { name: /worlds/i })).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /open a placeholder lesson/i }),
    ).toBeInTheDocument()
  })

  it('renders a dev-labeled link to the playground', () => {
    const router = createMemoryRouter(
      [
        { path: '/', element: <WorldListPage /> },
        { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
        { path: '/playground', element: <PlaygroundPage /> },
      ],
      { initialEntries: ['/'] },
    )
    render(<RouterProvider router={router} />)

    expect(
      screen.getByRole('link', { name: /playground \(dev\)/i }),
    ).toBeInTheDocument()
  })
})
```

- [ ] **Step 8: Run the full test suite**

Run: `pnpm vitest run`
Expected: PASS — all existing tests plus the new `PlaygroundPage` and `WorldListPage` tests pass.

- [ ] **Step 9: Run lint and typecheck**

Run: `pnpm lint && pnpm build`
Expected: both succeed with no errors (`build` runs `tsc -b` first, which catches type errors).

- [ ] **Step 10: Commit**

```bash
git add src/routes/PlaygroundPage.tsx src/routes/PlaygroundPage.test.tsx src/router.tsx src/routes/WorldListPage.tsx src/routes/WorldListPage.test.tsx
git commit -m "feat: add playground sandbox route for exercising the Terminal"
```

---

## Self-Review Notes

- **Spec coverage:** Route & navigation (Step 5-6), `PlaygroundPage` behavior — state ownership, unrestricted Terminal, JSON inspector panel, Reset button, no persistence (Step 3) — and testing (Step 1) are all covered by Task 1. No separate task needed; this is a single small, cohesive deliverable per the spec's own framing ("one file... one issue").
- **Placeholder scan:** No TBD/TODO; all code blocks are complete and verified against actual source (`src/git-engine/types.ts`, `createEmptyRepo.ts`, `init.ts`, `command-parser/parseCommand.ts`) rather than guessed.
- **Type consistency:** `PlaygroundPage` uses `RepoState` and `createEmptyRepo` exactly as imported/typed in `Terminal.test.tsx` and `git-engine/index.ts`. `Terminal` props match its existing interface (`repoState`, `onRepoStateChange`), no `supportedCommands` passed, matching the spec's "no override" requirement. The `git init -b trunk` test command matches the real `-b`/`--initial-branch` flag parsed by `parseInit` in `src/command-parser/parseCommand.ts:15-16`.
