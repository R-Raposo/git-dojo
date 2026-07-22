# Visual Design System Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the app a real, cohesive light-themed visual design — token-based colors/typography/spacing, a rail/dock/growth metaphor mapping across components, a styled navbar, and a resizable three-column `LessonPage` layout — implementing GitHub issue #41.

**Architecture:** A single set of CSS custom-property tokens (added to `src/index.css`) is consumed by new/updated per-route and per-component CSS files. No existing data model, layout algorithm (`computeGraphLayout.ts`), or command-execution logic changes — this is styling plus one new small reusable layout component (`ResizablePanels`) for `LessonPage`'s resizable columns, plus minimal `className`/data-plumbing additions where a component needs to know which visual treatment to apply (e.g. which command produced a `Terminal` output line, whether a commit is a merge).

**Tech Stack:** React + TypeScript (strict), Vite, plain CSS (no CSS-in-JS/framework — matches existing `Terminal.css`/`CommitGraph.css` pattern), Vitest + React Testing Library.

## Global Constraints

- Design tokens as CSS custom properties on `:root`, theme-agnostic names (e.g. `--color-accent-rail`, not `--color-blue`) so a future theme is additive, not a rename. One light theme fully specified now.
- Sans-serif (`--font-ui`, the existing `system-ui, 'Segoe UI', Roboto, sans-serif` stack) for UI text; monospace (`--font-code`, the existing `'Cascadia Code', 'Fira Code', Consolas, monospace` stack) for all git terms — command names, branch/commit ids, file paths — wherever they appear, not just inside `Terminal`.
- `Terminal` and `CommitGraph` keep their existing dark-panel look — restyle to consume tokens, no material visual change to today's appearance.
- Metaphor mapping: rail accent (`--color-accent-rail`) for `CommitGraph` branch/merge structure; dock accent (`--color-accent-dock`) for staging/commit output (`add`/`restore`/`commit`) and World 3 remote commands (`remote`/`clone`/`fetch`/`push`/`pull`); growth accent (`--color-accent-growth`) for branch-creation/checkout-type actions (`init`/`branch`/`checkout`/`checkout-side`) and the `WorldListPage` ✓-complete marker; **no accent** for `status`/`log`/`diff` output or `merge`/`merge-abort` (unspecified in the design spec — left plain rather than inventing a mapping) or `PlaygroundPage`.
- No new illustration work, no icon literalness decisions (deferred per spec), no persistence of resizable-column sizes (session-only, resets on reload), no site-IA/navbar restructuring beyond today's routes (that's issue #43, a separate follow-up).
- CSS-only changes have no meaningful unit-test surface in this stack (JSDOM doesn't render CSS, and Playwright e2e is explicitly out of scope per issue #29) — those tasks verify via the existing test suite staying green (no regression) rather than new assertions. Tasks that add `className`/data logic (merge-node detection, command-accent categorization, `ResizablePanels` drag behavior) get real tests.
- Reference spec: `docs/superpowers/specs/2026-07-21-visual-design-system-design.md`.

---

### Task 1: Design tokens foundation

**Files:**
- Modify: `src/index.css`

**Interfaces:**
- Produces: CSS custom properties on `:root` — `--color-bg`, `--color-surface`, `--color-surface-dark`, `--color-border`, `--color-text`, `--color-text-muted`, `--color-text-on-dark`, `--color-accent-rail`, `--color-accent-dock`, `--color-accent-growth`, `--color-accent-error`, `--font-ui`, `--font-code`, `--space-1` through `--space-8` — consumed by every later task.

- [ ] **Step 1: Replace `src/index.css` with the token set + updated base styles**

```css
:root {
  color-scheme: light dark;

  /* surface */
  --color-bg: #faf8f5;
  --color-surface: #ffffff;
  --color-surface-dark: #0d1117;
  --color-border: #e2ddd4;

  /* text */
  --color-text: #1f2328;
  --color-text-muted: #6b7280;
  --color-text-on-dark: #c9d1d9;

  /* metaphor accents */
  --color-accent-rail: #3b6ea5;
  --color-accent-dock: #b8763e;
  --color-accent-growth: #4a8b5c;
  --color-accent-error: #d1453b;

  /* typography */
  --font-ui: system-ui, 'Segoe UI', Roboto, sans-serif;
  --font-code: 'Cascadia Code', 'Fira Code', Consolas, monospace;

  /* spacing scale */
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-6: 1.5rem;
  --space-8: 2rem;
}

body {
  margin: 0;
  font-family: var(--font-ui);
  background: var(--color-bg);
  color: var(--color-text);
}

code,
kbd,
samp {
  font-family: var(--font-code);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
```

- [ ] **Step 2: Run the full test suite to confirm no regression**

Run: `pnpm test`
Expected: all existing tests still PASS (this step only adds tokens and base-body styling; no component behavior changes).

- [ ] **Step 3: Commit**

```bash
git add src/index.css
git commit -m "feat: add design token system to index.css"
```

---

### Task 2: Migrate `Terminal` and `CommitGraph` to design tokens

**Files:**
- Modify: `src/components/Terminal/Terminal.css`
- Modify: `src/components/CommitGraph/CommitGraph.css`

**Interfaces:**
- Consumes: tokens from Task 1 (`--color-surface-dark`, `--color-text-on-dark`, `--font-code`, `--space-*`, `--color-accent-error`).
- Produces: no new class names — existing classes (`.terminal`, `.terminal-error`, `.commit-graph`, `.commit-graph-message`, `.commit-graph-label`, etc.) keep their names, now token-driven, for Task 3/4/6 to build on.

- [ ] **Step 1: Update `Terminal.css` to use tokens instead of hardcoded values**

```css
.terminal {
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  padding: var(--space-3);
  border-radius: 0.375rem;
  background: var(--color-surface-dark);
  color: var(--color-text-on-dark);
  font-family: var(--font-code);
  font-size: 0.875rem;
}

.terminal-line {
  white-space: pre-wrap;
  word-break: break-word;
}

.terminal-prompt {
  color: var(--color-text-on-dark);
}

.terminal-error {
  color: var(--color-accent-error);
}

.terminal-prompt-marker {
  color: var(--color-accent-rail);
  margin-right: var(--space-2);
}

.terminal-input-row {
  display: flex;
  align-items: center;
}

.terminal-input-row input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  color: inherit;
  font: inherit;
}
```

(`--color-accent-rail` replaces the old hardcoded `#58a6ff` for the prompt marker — a neutral-enough shift covered by the rail accent since it's just a UI marker color, not a metaphor-bearing element.)

- [ ] **Step 2: Update `CommitGraph.css` to use tokens instead of hardcoded values**

```css
.commit-graph {
  display: block;
  background: var(--color-surface-dark);
  border-radius: 0.375rem;
}

.commit-graph-empty {
  color: var(--color-text-muted);
  font-style: italic;
}

.commit-graph-edge {
  stroke-width: 2;
}

.commit-graph-message {
  fill: var(--color-text-on-dark);
  font-family: var(--font-code);
  font-size: 0.8rem;
}

.commit-graph-label {
  font-family: var(--font-code);
  font-size: 0.75rem;
  font-weight: 600;
}

.commit-graph-label-head {
  text-decoration: underline;
}
```

- [ ] **Step 3: Run the full test suite to confirm no regression**

Run: `pnpm test`
Expected: all existing tests still PASS.

- [ ] **Step 4: Commit**

```bash
git add src/components/Terminal/Terminal.css src/components/CommitGraph/CommitGraph.css
git commit -m "refactor: migrate Terminal and CommitGraph CSS to design tokens"
```

---

### Task 3: `CommitGraph` rail metaphor — merge-junction styling

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.tsx`
- Modify: `src/components/CommitGraph/CommitGraph.css`
- Test: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Consumes: `GraphNode.parents: CommitId[]` (already produced by `computeGraphLayout`, from `src/components/CommitGraph/computeGraphLayout.ts:8`) — a node with `parents.length > 1` is a merge commit.
- Produces: `<circle>` elements for merge-commit nodes carry an additional `commit-graph-node-merge` class, queryable by tests/CSS. No change to `computeGraphLayout`'s output shape or any other exported interface.

- [ ] **Step 1: Write the failing test**

Add to `src/components/CommitGraph/CommitGraph.test.tsx` (find the existing test file's imports/fixtures and follow its established pattern for building a `RepoState` with a merge commit — e.g. two branches merged via a two-parent commit):

```tsx
it('marks a two-parent commit node as a merge junction', () => {
  const repoState: RepoState = {
    ...createEmptyRepo(),
    commits: {
      root: { id: 'root', parents: [], message: 'root', timestamp: 0, tree: {} },
      a: { id: 'a', parents: ['root'], message: 'a', timestamp: 1, tree: {} },
      b: { id: 'b', parents: ['root'], message: 'b', timestamp: 1, tree: {} },
      merge: {
        id: 'merge',
        parents: ['a', 'b'],
        message: 'merge a into main',
        timestamp: 2,
        tree: {},
      },
    },
    branches: { main: 'merge' },
    head: { type: 'branch', branchName: 'main' },
  }

  const { container } = render(<CommitGraph repoState={repoState} />)

  const mergeCircle = container.querySelector('circle.commit-graph-node-merge')
  expect(mergeCircle).not.toBeNull()

  const regularCircles = container.querySelectorAll(
    'circle.commit-graph-node:not(.commit-graph-node-merge)',
  )
  expect(regularCircles).toHaveLength(3)
})
```

(`Commit` requires `id`/`parents`/`message`/`timestamp`/`tree` per `src/git-engine/types.ts:9-16`; `RepoState` requires `commits`/`branches`/`head`/`workingDirectory`/`stagingArea`/`remotes`/`remoteTrackingBranches` per `src/git-engine/types.ts:48-58` — the spread of `createEmptyRepo()` above supplies the working-directory/staging/remotes fields, only `commits`/`branches`/`head` are overridden.)

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: FAIL — no element matches `circle.commit-graph-node` (the class doesn't exist yet).

- [ ] **Step 3: Add the class in `CommitGraph.tsx`**

In `src/components/CommitGraph/CommitGraph.tsx`, change the node-rendering `<circle>` (currently at line 96):

```tsx
<circle
  cx={x}
  cy={y}
  r={NODE_RADIUS}
  fill={laneColor(node.lane)}
  className={
    node.parents.length > 1
      ? 'commit-graph-node commit-graph-node-merge'
      : 'commit-graph-node'
  }
/>
```

- [ ] **Step 4: Add the merge-junction visual treatment in `CommitGraph.css`**

Append to `src/components/CommitGraph/CommitGraph.css`:

```css
.commit-graph-node-merge {
  stroke: var(--color-accent-rail);
  stroke-width: 3;
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.tsx src/components/CommitGraph/CommitGraph.css src/components/CommitGraph/CommitGraph.test.tsx
git commit -m "feat: style merge commits as rail junctions in CommitGraph"
```

---

### Task 4: `Terminal` metaphor accents — dock/growth output styling

**Files:**
- Modify: `src/components/Terminal/Terminal.tsx`
- Modify: `src/components/Terminal/Terminal.css`
- Test: `src/components/Terminal/Terminal.test.tsx`

**Interfaces:**
- Consumes: `ParsedCommand['type']` (from `src/command-parser/types.ts:1-18`) — already available in `Terminal.tsx`'s `handleSubmit` via `parseResult.command.type`.
- Produces: a new exported pure function `accentClassForCommand(commandType: ParsedCommand['type']): string` in `Terminal.tsx` (not exported from any barrel — internal to this component, matching the `resolveHead`/`deriveLessons` module-private-helper convention), returning one of `'terminal-accent-dock'`, `'terminal-accent-growth'`, or `''`. `HistoryEntry` gains an `accentClass: string` field, applied as an additional class on each entry's output `<div>`s.

- [ ] **Step 1: Write the failing test**

Add to `src/components/Terminal/Terminal.test.tsx`, following the existing file's pattern for rendering `Terminal` and submitting a command via the input (check the existing tests for the exact `fireEvent`/`userEvent` pattern already used and match it):

```tsx
it('applies the dock accent class to commit output and the growth accent class to branch output', async () => {
  const repoState = initRepo(createEmptyRepo())
  const onRepoStateChange = vi.fn()
  const { container, rerender } = render(
    <Terminal repoState={repoState} onRepoStateChange={onRepoStateChange} />,
  )

  const input = screen.getByLabelText('git command input')
  await userEvent.type(input, 'git branch feature{Enter}')

  const growthLines = container.querySelectorAll('.terminal-accent-growth')
  expect(growthLines.length).toBeGreaterThan(0)

  rerender(
    <Terminal repoState={repoState} onRepoStateChange={onRepoStateChange} />,
  )
  await userEvent.type(
    screen.getByLabelText('git command input'),
    'git status{Enter}',
  )
  const plainLines = container.querySelectorAll('.terminal-line:not([class*="terminal-accent"])')
  expect(plainLines.length).toBeGreaterThan(0)
})
```

(Match this test to whatever helper Terminal.test.tsx already imports for constructing an initialized `RepoState` — e.g. an existing `initRepo`/fixture helper in that file or `src/git-engine` — rather than inventing a new one; the goal is asserting the accent class shows up on `branch` output and is absent on `status` output, adjust exact commands/assertions to whatever repo-state fixture the existing test file already sets up.)

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/Terminal/Terminal.test.tsx`
Expected: FAIL — no element has class `terminal-accent-growth`.

- [ ] **Step 3: Implement `accentClassForCommand` and wire it into history entries**

In `src/components/Terminal/Terminal.tsx`, add near the top (after imports, before `DEFAULT_SUPPORTED_COMMANDS`):

```ts
const DOCK_ACCENT_COMMANDS = new Set<ParsedCommand['type']>([
  'add',
  'restore',
  'commit',
  'remote',
  'clone',
  'fetch',
  'push',
  'pull',
])

const GROWTH_ACCENT_COMMANDS = new Set<ParsedCommand['type']>([
  'init',
  'branch',
  'checkout',
  'checkout-side',
])

function accentClassForCommand(commandType: ParsedCommand['type']): string {
  if (DOCK_ACCENT_COMMANDS.has(commandType)) return 'terminal-accent-dock'
  if (GROWTH_ACCENT_COMMANDS.has(commandType)) return 'terminal-accent-growth'
  return ''
}
```

Update `HistoryEntry`:

```ts
interface HistoryEntry {
  id: string
  input: string
  output: string[]
  isError: boolean
  accentClass: string
}
```

In `handleSubmit`, the parse-error branch's pushed entry gets `accentClass: ''`:

```ts
setHistory((previous) => [
  ...previous,
  {
    id: crypto.randomUUID(),
    input: trimmed,
    output: [parseResult.error],
    isError: true,
    accentClass: '',
  },
])
```

The success branch computes and stores the accent class:

```ts
const accentClass = accentClassForCommand(parseResult.command.type)
setHistory((previous) => [
  ...previous,
  {
    id: crypto.randomUUID(),
    input: trimmed,
    output,
    isError: false,
    accentClass,
  },
])
```

Update the render to apply it (replacing the existing output-line `className` ternary):

```tsx
{entry.output.map((line, index) => (
  <div
    key={index}
    className={[
      'terminal-line',
      entry.isError ? 'terminal-error' : entry.accentClass,
    ]
      .filter(Boolean)
      .join(' ')}
  >
    {line}
  </div>
))}
```

- [ ] **Step 4: Add the accent classes to `Terminal.css`**

Append to `src/components/Terminal/Terminal.css`:

```css
.terminal-accent-dock {
  color: var(--color-accent-dock);
}

.terminal-accent-growth {
  color: var(--color-accent-growth);
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm vitest run src/components/Terminal/Terminal.test.tsx`
Expected: PASS.

- [ ] **Step 6: Run the full test suite to confirm no regression**

Run: `pnpm test`
Expected: all tests PASS.

- [ ] **Step 7: Commit**

```bash
git add src/components/Terminal/Terminal.tsx src/components/Terminal/Terminal.css src/components/Terminal/Terminal.test.tsx
git commit -m "feat: apply dock/growth metaphor accents to Terminal output"
```

---

### Task 5: `ResizablePanels` — reusable resizable 3-column layout component

**Files:**
- Create: `src/components/ResizablePanels/ResizablePanels.tsx`
- Create: `src/components/ResizablePanels/ResizablePanels.css`
- Test: `src/components/ResizablePanels/ResizablePanels.test.tsx`

**Interfaces:**
- Produces: `function ResizablePanels({ left, middle, right }: { left: ReactNode; middle: ReactNode; right: ReactNode }): JSX.Element`, default export. Renders three columns separated by two draggable dividers (`role="separator"`, `aria-orientation="vertical"`). Column widths are in-memory percentages (`leftPercent`/`rightPercent` state, `middlePercent` derived), each clamped to a 15%–(100% − other two's minimum) range, defaulting to left 35% / middle 35% / right 30%. No persistence — a fresh mount always starts at the defaults. Consumed by `LessonPage` in Task 9.

- [ ] **Step 1: Write the failing test**

Create `src/components/ResizablePanels/ResizablePanels.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import ResizablePanels from './ResizablePanels'

function renderPanels() {
  return render(
    <ResizablePanels
      left={<div data-testid="left-content">left</div>}
      middle={<div data-testid="middle-content">middle</div>}
      right={<div data-testid="right-content">right</div>}
    />,
  )
}

describe('ResizablePanels', () => {
  it('renders all three panel contents', () => {
    renderPanels()
    expect(screen.getByTestId('left-content')).toBeInTheDocument()
    expect(screen.getByTestId('middle-content')).toBeInTheDocument()
    expect(screen.getByTestId('right-content')).toBeInTheDocument()
  })

  it('starts at the default column widths', () => {
    renderPanels()
    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ width: '35%' })
    expect(columns[1]).toHaveStyle({ width: '35%' })
    expect(columns[2]).toHaveStyle({ width: '30%' })
  })

  it('resizes the left column when the left divider is dragged', () => {
    const { container } = renderPanels()
    const containerEl = container.querySelector(
      '.resizable-panels',
    ) as HTMLDivElement
    containerEl.getBoundingClientRect = () =>
      ({ width: 1000 }) as DOMRect

    const leftDivider = screen.getByLabelText(
      'Resize lesson content and terminal columns',
    )
    fireEvent.mouseDown(leftDivider, { clientX: 350 })
    fireEvent.mouseMove(window, { clientX: 450 })
    fireEvent.mouseUp(window)

    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ width: '45%' })
  })

  it('clamps a column at the minimum width when dragged past it', () => {
    const { container } = renderPanels()
    const containerEl = container.querySelector(
      '.resizable-panels',
    ) as HTMLDivElement
    containerEl.getBoundingClientRect = () =>
      ({ width: 1000 }) as DOMRect

    const leftDivider = screen.getByLabelText(
      'Resize lesson content and terminal columns',
    )
    fireEvent.mouseDown(leftDivider, { clientX: 350 })
    fireEvent.mouseMove(window, { clientX: -2000 })
    fireEvent.mouseUp(window)

    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ width: '15%' })
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/ResizablePanels/ResizablePanels.test.tsx`
Expected: FAIL — `ResizablePanels.tsx` doesn't exist yet.

- [ ] **Step 3: Implement `ResizablePanels.tsx`**

Create `src/components/ResizablePanels/ResizablePanels.tsx`:

```tsx
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import './ResizablePanels.css'

interface ResizablePanelsProps {
  left: ReactNode
  middle: ReactNode
  right: ReactNode
}

const MIN_PERCENT = 15
const DEFAULT_LEFT_PERCENT = 35
const DEFAULT_RIGHT_PERCENT = 30

function ResizablePanels({ left, middle, right }: ResizablePanelsProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [leftPercent, setLeftPercent] = useState(DEFAULT_LEFT_PERCENT)
  const [rightPercent, setRightPercent] = useState(DEFAULT_RIGHT_PERCENT)

  function startDrag(divider: 'left' | 'right', startEvent: React.MouseEvent) {
    const containerEl = containerRef.current
    if (!containerEl) return
    const containerWidth = containerEl.getBoundingClientRect().width
    const startX = startEvent.clientX
    const startLeft = leftPercent
    const startRight = rightPercent

    function handleMove(moveEvent: MouseEvent) {
      const deltaPercent = ((moveEvent.clientX - startX) / containerWidth) * 100

      if (divider === 'left') {
        const maxLeft = 100 - startRight - MIN_PERCENT
        setLeftPercent(
          Math.min(maxLeft, Math.max(MIN_PERCENT, startLeft + deltaPercent)),
        )
      } else {
        const maxRight = 100 - startLeft - MIN_PERCENT
        setRightPercent(
          Math.min(maxRight, Math.max(MIN_PERCENT, startRight - deltaPercent)),
        )
      }
    }

    function handleUp() {
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('mouseup', handleUp)
    }

    window.addEventListener('mousemove', handleMove)
    window.addEventListener('mouseup', handleUp)
  }

  const middlePercent = 100 - leftPercent - rightPercent

  return (
    <div ref={containerRef} className="resizable-panels">
      <div
        data-testid="resizable-panels-column"
        className="resizable-panels-column"
        style={{ width: `${leftPercent}%` }}
      >
        {left}
      </div>
      <div
        className="resizable-panels-divider"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize lesson content and terminal columns"
        onMouseDown={(event) => startDrag('left', event)}
      />
      <div
        data-testid="resizable-panels-column"
        className="resizable-panels-column"
        style={{ width: `${middlePercent}%` }}
      >
        {middle}
      </div>
      <div
        className="resizable-panels-divider"
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize terminal and commit graph columns"
        onMouseDown={(event) => startDrag('right', event)}
      />
      <div
        data-testid="resizable-panels-column"
        className="resizable-panels-column"
        style={{ width: `${rightPercent}%` }}
      >
        {right}
      </div>
    </div>
  )
}

export default ResizablePanels
```

- [ ] **Step 4: Create `ResizablePanels.css`**

```css
.resizable-panels {
  display: flex;
  align-items: stretch;
  width: 100%;
}

.resizable-panels-column {
  min-width: 0;
  overflow: auto;
}

.resizable-panels-divider {
  flex: 0 0 6px;
  cursor: col-resize;
  background: var(--color-border);
}

.resizable-panels-divider:hover,
.resizable-panels-divider:active {
  background: var(--color-accent-rail);
}
```

- [ ] **Step 5: Run test to verify it passes**

Run: `pnpm vitest run src/components/ResizablePanels/ResizablePanels.test.tsx`
Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/components/ResizablePanels/
git commit -m "feat: add ResizablePanels resizable 3-column layout component"
```

---

### Task 6: `RootLayout` navbar styling

**Files:**
- Modify: `src/routes/RootLayout.tsx`
- Create: `src/routes/RootLayout.css`

**Interfaces:**
- Produces: no new exports — purely adds `className`s and an import. `RootLayout` remains the default export consumed by `src/router.tsx`.

- [ ] **Step 1: Update `RootLayout.tsx`**

```tsx
import { Link, Outlet, useLocation } from 'react-router-dom'
import './RootLayout.css'

function RootLayout() {
  const location = useLocation()

  return (
    <div className="root-layout">
      <header className="root-layout-header">
        <Link to="/" className="root-layout-title">
          Git Learning Game
        </Link>
        <nav className="root-layout-nav">
          <Link to="/">Worlds</Link>
          <Link to="/playground">Playground</Link>
        </nav>
      </header>
      <main className="root-layout-main">
        {/* Keyed by pathname so navigating between routes that render the
            same component type (e.g. LessonPage's walkthrough vs. challenge
            routes) always remounts rather than reusing state across pages. */}
        <Outlet key={location.pathname} />
      </main>
    </div>
  )
}

export default RootLayout
```

- [ ] **Step 2: Create `RootLayout.css`**

```css
.root-layout {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.root-layout-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--space-4) var(--space-6);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}

.root-layout-title {
  font-family: var(--font-ui);
  font-weight: 700;
  font-size: 1.125rem;
  color: var(--color-text);
  text-decoration: none;
}

.root-layout-nav {
  display: flex;
  gap: var(--space-4);
}

.root-layout-nav a {
  font-family: var(--font-ui);
  color: var(--color-text-muted);
  text-decoration: none;
}

.root-layout-nav a:hover {
  color: var(--color-accent-rail);
}

.root-layout-main {
  flex: 1;
  padding: var(--space-6);
}
```

- [ ] **Step 3: Run the full test suite to confirm no regression**

Run: `pnpm test`
Expected: all tests PASS (no behavioral change — `RootLayout` gains markup/classes but keeps the same links its existing tests, if any, already look for; if any existing test queries the header by its old bare structure, update the query to match the new markup rather than changing behavior).

- [ ] **Step 4: Commit**

```bash
git add src/routes/RootLayout.tsx src/routes/RootLayout.css
git commit -m "feat: style RootLayout navbar for today's routes"
```

---

### Task 7: `WorldListPage` layout

**Files:**
- Modify: `src/routes/WorldListPage.tsx`
- Create: `src/routes/WorldListPage.css`

**Interfaces:**
- Produces: no new exports — adds `className`s and an import, same component contract.

- [ ] **Step 1: Update `WorldListPage.tsx`**

```tsx
import { Link } from 'react-router-dom'
import { WORLDS } from '../lesson-content'
import { getProgress } from '../progress'
import './WorldListPage.css'

function WorldListPage() {
  const completedLessonIds = getProgress().completedLessonIds

  return (
    <section className="world-list-page">
      <h1>Worlds</h1>
      {WORLDS.map((world) => (
        <section key={world.id} className="world-card">
          <h2>{world.title}</h2>
          <p>{world.tagline}</p>
          {world.lessons.length === 0 ? (
            <p>No lessons yet.</p>
          ) : (
            <ul className="world-card-lessons">
              {world.lessons.map((lesson) => (
                <li key={lesson.id}>
                  <Link to={`/world/${world.id}/lesson/${lesson.id}`}>
                    {lesson.title}
                  </Link>
                  {completedLessonIds.includes(lesson.id) && (
                    <span className="world-lesson-complete">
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
      <p className="world-list-dev-link">
        <Link to="/playground">Playground (dev)</Link>
      </p>
      {import.meta.env.DEV && (
        <p className="world-list-dev-link">
          <Link to="/dev/commit-graph">Commit Graph Gallery (dev)</Link>
        </p>
      )}
    </section>
  )
}

export default WorldListPage
```

- [ ] **Step 2: Create `WorldListPage.css`**

```css
.world-list-page {
  max-width: 48rem;
  margin: 0 auto;
}

.world-card {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 0.5rem;
  padding: var(--space-6);
  margin-bottom: var(--space-4);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.04);
}

.world-card-lessons {
  list-style: none;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
}

.world-lesson-complete {
  color: var(--color-accent-growth);
  font-weight: 700;
}

.world-list-dev-link {
  color: var(--color-text-muted);
  font-size: 0.875rem;
}
```

- [ ] **Step 3: Run the full test suite to confirm no regression**

Run: `pnpm test`
Expected: all tests PASS.

- [ ] **Step 4: Commit**

```bash
git add src/routes/WorldListPage.tsx src/routes/WorldListPage.css
git commit -m "feat: add card layout and styling to WorldListPage"
```

---

### Task 8: `PlaygroundPage` layout

**Files:**
- Modify: `src/routes/PlaygroundPage.tsx`
- Create: `src/routes/PlaygroundPage.css`

**Interfaces:**
- Produces: no new exports — adds `className`s and an import, same component contract. No metaphor accent classes applied here (per Global Constraints).

- [ ] **Step 1: Update `PlaygroundPage.tsx`**

```tsx
import { useState } from 'react'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import Terminal from '../components/Terminal/Terminal'
import WorkingDirectoryEditor from '../components/WorkingDirectoryEditor/WorkingDirectoryEditor'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'
import './PlaygroundPage.css'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())
  const [resetCount, setResetCount] = useState(0)

  function handleReset() {
    setRepoState(createEmptyRepo())
    setResetCount((count) => count + 1)
  }

  function handleWriteFile(path: string, content: string) {
    setRepoState((previous) => ({
      ...previous,
      workingDirectory: { ...previous.workingDirectory, [path]: content },
    }))
  }

  return (
    <section className="playground-page">
      <h1>Playground</h1>
      <p>
        Sandbox: type git commands below and inspect the resulting repo
        state. Nothing here is persisted.
      </p>
      <button type="button" className="playground-reset-button" onClick={handleReset}>
        Reset
      </button>
      <div className="playground-editor">
        <WorkingDirectoryEditor
          key={`editor-${resetCount}`}
          onWriteFile={handleWriteFile}
        />
      </div>
      <div className="playground-workspace">
        <Terminal
          key={`terminal-${resetCount}`}
          repoState={repoState}
          onRepoStateChange={setRepoState}
        />
        <CommitGraph repoState={repoState} />
      </div>
      <pre className="playground-repo-state" data-testid="repo-state-panel">
        {JSON.stringify(repoState, null, 2)}
      </pre>
    </section>
  )
}

export default PlaygroundPage
```

- [ ] **Step 2: Create `PlaygroundPage.css`**

```css
.playground-page {
  max-width: 64rem;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.playground-reset-button {
  align-self: flex-start;
  font-family: var(--font-ui);
  padding: var(--space-2) var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: 0.375rem;
  background: var(--color-surface);
  cursor: pointer;
}

.playground-editor {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 0.375rem;
  padding: var(--space-4);
}

.playground-workspace {
  display: flex;
  gap: var(--space-4);
}

.playground-workspace > * {
  flex: 1;
  min-width: 0;
}

.playground-repo-state {
  background: var(--color-surface);
  border: 1px solid var(--color-border);
  border-radius: 0.375rem;
  padding: var(--space-4);
  font-family: var(--font-code);
  font-size: 0.8125rem;
  overflow-x: auto;
}
```

- [ ] **Step 3: Run the full test suite to confirm no regression**

Run: `pnpm test`
Expected: all tests PASS (the `data-testid="repo-state-panel"` query any existing test relies on is preserved).

- [ ] **Step 4: Commit**

```bash
git add src/routes/PlaygroundPage.tsx src/routes/PlaygroundPage.css
git commit -m "feat: add neutral sandbox layout and styling to PlaygroundPage"
```

---

### Task 9: `LessonPage` — header band + resizable 3-column layout

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Create: `src/routes/LessonPage.css`

**Interfaces:**
- Consumes: `ResizablePanels` from Task 5 (`src/components/ResizablePanels/ResizablePanels.tsx`, props `left`/`middle`/`right`).
- Produces: no new exports — same component contract (`LessonPageProps`, default export), restructured render only.

- [ ] **Step 1: Update `LessonPage.tsx`'s render to use the header band + `ResizablePanels`**

Replace the existing `return (...)` block (currently `src/routes/LessonPage.tsx:94-135`) with:

```tsx
  return (
    <section className="lesson-page">
      <header className="lesson-page-header">
        <h1>{lesson.title}</h1>
        <p className="lesson-page-goal">{lesson.explainer.metaphorText}</p>
      </header>
      <ResizablePanels
        left={
          <div className="lesson-page-content">
            <p>{lesson.explainer.explainerText}</p>
            {phase === 'walkthrough' && (
              <div>
                <h2>Walkthrough</h2>
                <p>{lesson.walkthrough[walkthroughStepIndex].narration}</p>
                {lesson.challenge && (
                  <Link to={`/world/${worldId}/lesson/${lesson.id}/challenge`}>
                    Skip to Challenge
                  </Link>
                )}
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
            <Link to="/">Back to worlds</Link>
          </div>
        }
        middle={
          <div className="lesson-page-terminal">
            <Terminal
              key={terminalResetKey}
              repoState={repoState}
              onRepoStateChange={setRepoState}
              onCommandExecuted={handleCommandExecuted}
            />
          </div>
        }
        right={
          <div className="lesson-page-graph">
            <CommitGraph repoState={repoState} />
          </div>
        }
      />
    </section>
  )
```

Add the import at the top of the file:

```tsx
import ResizablePanels from '../components/ResizablePanels/ResizablePanels'
import './LessonPage.css'
```

(The "lesson not found" and "no challenge for this lesson" early-return branches above the main render, at `src/routes/LessonPage.tsx:36-56`, are unchanged — they're simple fallback pages, out of scope for the 3-column layout.)

- [ ] **Step 2: Create `LessonPage.css`**

```css
.lesson-page {
  max-width: 90rem;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.lesson-page-header {
  padding-bottom: var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.lesson-page-goal {
  color: var(--color-text-muted);
  font-size: 0.9375rem;
}

.lesson-page-content {
  padding-right: var(--space-4);
}

.lesson-page-terminal,
.lesson-page-graph {
  padding: 0 var(--space-2);
}
```

- [ ] **Step 3: Run the full `LessonPage` test suite**

Run: `pnpm vitest run src/routes/LessonPage.test.tsx`
Expected: PASS. If any existing test's DOM query assumed the old flat structure (e.g. querying siblings in document order that the new wrapper `div`s change), update the query to target by role/label/text (already the RTL-idiomatic approach) rather than structural position — this task must not change `LessonPage`'s behavior, only its markup shape.

- [ ] **Step 4: Run the full test suite to confirm no regression**

Run: `pnpm test`
Expected: all tests PASS.

- [ ] **Step 5: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.css
git commit -m "feat: give LessonPage a header band and resizable 3-column layout"
```

---

## Self-Review Notes

- **Spec coverage:** tokens (Task 1), Terminal/CommitGraph token migration (Task 2), rail metaphor on CommitGraph (Task 3), dock/growth metaphor on Terminal (Task 4), resizable columns (Task 5, wired in Task 9), navbar (Task 6), WorldListPage layout (Task 7), PlaygroundPage neutral layout (Task 8), LessonPage header + 3-column layout (Task 9) — every in-scope section of `docs/superpowers/specs/2026-07-21-visual-design-system-design.md` has a task. Icon literalness, dark theme, file-system panel, persistence of column sizes, and IA restructuring are confirmed non-goals and have no task, matching the spec.
- **Type consistency:** `ResizablePanels` props (`left`/`middle`/`right`, all `ReactNode`) defined in Task 5 and consumed identically in Task 9. `accentClassForCommand` defined and used only within Task 4's `Terminal.tsx`. CSS custom property names introduced in Task 1 are referenced identically (no typos/renames) across Tasks 2–9.
- **Ordering:** Task 5 (`ResizablePanels`) is placed before Task 9 (`LessonPage`) since Task 9 consumes it; Tasks 1–2 (tokens, then token migration) precede every task that references a `--color-*`/`--font-*`/`--space-*` variable.
