# CommitGraph zoom, pan, and reset controls — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add optional zoom/pan/reset viewer controls to `CommitGraph`, gated behind a new `interactive` prop, so large repo graphs stay navigable on `LessonPage`, `PlaygroundPage`, and `DevCommitGraphPage`.

**Architecture:** `CommitGraph` keeps its existing SVG markup entirely unchanged for non-interactive callers (the strict no-op case). When `interactive`, it wraps that same markup in a `<g transform="translate(tx,ty) scale(s)">`, adds a `commit-graph-viewport` wrapper div (Pointer Events for drag-to-pan) and a floating `commit-graph-controls` overlay (`+`/`-`/Reset buttons). Zoom-step and pan-clamp math live in a new pure, dependency-free module (`zoomPan.ts`) so they're unit-testable without simulating real pointer events. Zoom/pan state is local `useState`, never touches `RepoState`, never persisted.

**Tech Stack:** React 18 + TypeScript (strict), Vitest + React Testing Library, existing `.btn`/`.btn-secondary` shared button styles, CSS custom properties (`--space-*`) from `src/index.css`.

## Global Constraints

- `interactive` defaults to `false`; omitting it must render byte-for-byte the same markup as today (bare `<svg>`, no wrapper div, no controls) — this is a strict regression guard for `WhatIsGitPage`, which gets no code change at all.
- Zoom range is `[1, 3]`, stepped by `0.25` per button click (`1` = today's default view). `-` disables at `scale === 1`; `+` disables at `scale === 3`.
- Reset is always enabled and sets `{ scale: 1, tx: 0, ty: 0 }`.
- Drag-to-pan works at every zoom level via Pointer Events (`pointerdown`/`pointermove`/`pointerup`), not mouse-only events.
- Pan is clamped so the content bounding box can never be dragged fully out of the viewport (no blank canvas reachable except via Reset).
- No scroll-wheel/trackpad zoom. No changes to `computeGraphLayout.ts`. No persistence of zoom/pan state across mounts.
- Controls are real `<button>` elements with descriptive `aria-label`s, styled with the shared `.btn`/`.btn-secondary` classes per the app's visual design system.
- `WhatIsGitPage`'s auto-playing demo stays non-interactive (default `interactive={false}`) — do not touch `src/routes/WhatIsGitPage.tsx`.

---

## File Structure

- **Create** `src/components/CommitGraph/zoomPan.ts` — pure zoom-step (`zoomIn`/`zoomOut`) and pan-clamp (`clampPan`) math, plus the `MIN_SCALE`/`MAX_SCALE` constants the component needs for button `disabled` checks.
- **Create** `src/components/CommitGraph/zoomPan.test.ts` — unit tests for the above, no DOM involved.
- **Modify** `src/components/CommitGraph/CommitGraph.tsx` — add the `interactive` prop, local view state, the `<g>` transform wrapper, the viewport div with pointer handlers, and the controls overlay.
- **Modify** `src/components/CommitGraph/CommitGraph.css` — add `.commit-graph-viewport`, `.commit-graph-viewport-dragging`, `.commit-graph-controls`, `.commit-graph-control-button` rules.
- **Modify** `src/components/CommitGraph/CommitGraph.test.tsx` — add coverage for the non-interactive no-op guarantee, controls rendering, zoom bounds, reset, and drag-to-pan.
- **Modify** `src/routes/LessonPage.tsx` — pass `interactive` to its `<CommitGraph>` call site.
- **Modify** `src/routes/PlaygroundPage.tsx` — same.
- **Modify** `src/routes/DevCommitGraphPage.tsx` — same.
- No change to `src/routes/WhatIsGitPage.tsx` (explicitly out of scope, see Global Constraints).

---

### Task 1: Pure zoom-step and pan-clamp math

**Files:**
- Create: `src/components/CommitGraph/zoomPan.ts`
- Test: `src/components/CommitGraph/zoomPan.test.ts`

**Interfaces:**
- Produces: `MIN_SCALE: number` (`1`), `MAX_SCALE: number` (`3`), `zoomIn(scale: number): number`, `zoomOut(scale: number): number`, `clampPan(tx: number, ty: number, scale: number, width: number, height: number): { tx: number; ty: number }` — all consumed by `CommitGraph.tsx` in Task 2/3.

- [ ] **Step 1: Write the failing tests**

Create `src/components/CommitGraph/zoomPan.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { MAX_SCALE, MIN_SCALE, clampPan, zoomIn, zoomOut } from './zoomPan'

describe('zoomIn', () => {
  it('steps scale up by 0.25', () => {
    expect(zoomIn(1)).toBe(1.25)
  })

  it('clamps at MAX_SCALE', () => {
    expect(zoomIn(3)).toBe(3)
    expect(zoomIn(2.9)).toBe(3)
  })
})

describe('zoomOut', () => {
  it('steps scale down by 0.25', () => {
    expect(zoomOut(1.5)).toBe(1.25)
  })

  it('clamps at MIN_SCALE', () => {
    expect(zoomOut(1)).toBe(1)
    expect(zoomOut(1.1)).toBe(1)
  })
})

describe('clampPan', () => {
  it('forces tx/ty to 0 at MIN_SCALE, regardless of input', () => {
    expect(clampPan(50, -50, MIN_SCALE, 400, 300)).toEqual({ tx: 0, ty: 0 })
  })

  it('passes through in-bounds values unchanged', () => {
    // scale=2 on a 400x300 viewBox: content is 800x600,
    // so tx must be in [-400, 0] and ty in [-300, 0].
    expect(clampPan(-100, -50, 2, 400, 300)).toEqual({ tx: -100, ty: -50 })
  })

  it('clamps tx/ty so content can never be dragged fully out of view', () => {
    expect(clampPan(-1000, -1000, 2, 400, 300)).toEqual({ tx: -400, ty: -300 })
    expect(clampPan(1000, 1000, 2, 400, 300)).toEqual({ tx: 0, ty: 0 })
  })

  it('clamps at MAX_SCALE using the same bounds formula', () => {
    // scale=3 on 400x300: content is 1200x900, bounds are [-800,0] / [-600,0]
    expect(clampPan(-5000, -5000, MAX_SCALE, 400, 300)).toEqual({
      tx: -800,
      ty: -600,
    })
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- zoomPan`
Expected: FAIL — `Cannot find module './zoomPan'` (file doesn't exist yet).

- [ ] **Step 3: Write the implementation**

Create `src/components/CommitGraph/zoomPan.ts`:

```ts
export const MIN_SCALE = 1
export const MAX_SCALE = 3
const SCALE_STEP = 0.25

export function zoomIn(scale: number): number {
  return Math.min(MAX_SCALE, scale + SCALE_STEP)
}

export function zoomOut(scale: number): number {
  return Math.max(MIN_SCALE, scale - SCALE_STEP)
}

// Clamps a translate so the content bounding box (width*scale x
// height*scale) can never be dragged fully out of the width x height
// viewport — at rest (scale === MIN_SCALE) this always forces tx/ty to 0.
export function clampPan(
  tx: number,
  ty: number,
  scale: number,
  width: number,
  height: number,
): { tx: number; ty: number } {
  const minTx = Math.min(0, width - width * scale)
  const minTy = Math.min(0, height - height * scale)
  return {
    tx: Math.min(0, Math.max(minTx, tx)),
    ty: Math.min(0, Math.max(minTy, ty)),
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- zoomPan`
Expected: PASS (8 tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/CommitGraph/zoomPan.ts src/components/CommitGraph/zoomPan.test.ts
git commit -m "feat: add pure zoom-step and pan-clamp math for CommitGraph"
```

---

### Task 2: `interactive` prop, view state, and zoom/reset controls

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.tsx`
- Modify: `src/components/CommitGraph/CommitGraph.css`
- Test: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Consumes: `MIN_SCALE`, `MAX_SCALE`, `zoomIn`, `zoomOut`, `clampPan` from `./zoomPan` (Task 1).
- Produces: `CommitGraphProps.interactive?: boolean` (default `false`), consumed by `LessonPage.tsx`/`PlaygroundPage.tsx`/`DevCommitGraphPage.tsx` in Task 4. Also produces the `.commit-graph-viewport` / `.commit-graph-controls` / `.commit-graph-transform` DOM structure that Task 3's drag handlers attach to.

- [ ] **Step 1: Write the failing tests**

Add to `src/components/CommitGraph/CommitGraph.test.tsx` (append inside the existing `describe('CommitGraph', ...)` block, after the last `it(...)`):

```ts
  function repoWithOneCommit(): RepoState {
    return repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
    })
  }

  it('renders no viewport wrapper or controls when interactive is omitted', () => {
    const { container } = render(<CommitGraph repoState={repoWithOneCommit()} />)
    expect(container.querySelector('.commit-graph-viewport')).toBeNull()
    expect(container.querySelector('.commit-graph-controls')).toBeNull()
  })

  it('renders no viewport wrapper or controls when interactive is explicitly false', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive={false} />,
    )
    expect(container.querySelector('.commit-graph-viewport')).toBeNull()
    expect(container.querySelector('.commit-graph-controls')).toBeNull()
  })

  it('renders viewport and zoom/reset controls when interactive', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    expect(container.querySelector('.commit-graph-viewport')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reset view' })).toBeInTheDocument()
  })

  it('zoom out is disabled and zoom in is enabled at the default scale', () => {
    render(<CommitGraph repoState={repoWithOneCommit()} interactive />)
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeEnabled()
  })

  it('clicking zoom in updates the transform scale and enables zoom out', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    const g = container.querySelector('.commit-graph-transform')
    expect(g?.getAttribute('transform')).toBe('translate(0,0) scale(1.25)')
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeEnabled()
  })

  it('zoom in disables once scale reaches the maximum', async () => {
    const user = userEvent.setup()
    render(<CommitGraph repoState={repoWithOneCommit()} interactive />)
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    for (let i = 0; i < 8; i++) {
      await user.click(zoomIn)
    }
    expect(zoomIn).toBeDisabled()
  })

  it('reset restores the default scale after zooming', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    await user.click(screen.getByRole('button', { name: 'Reset view' }))
    const g = container.querySelector('.commit-graph-transform')
    expect(g?.getAttribute('transform')).toBe('translate(0,0) scale(1)')
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
  })
```

Add the missing import at the top of the file (alongside the existing `render, screen` import):

```ts
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- CommitGraph.test`
Expected: FAIL — `interactive` prop doesn't exist yet / no `.commit-graph-viewport`/`.commit-graph-controls`/`.commit-graph-transform` elements found.

- [ ] **Step 3: Implement the interactive prop, view state, and controls**

Replace the full contents of `src/components/CommitGraph/CommitGraph.tsx` with:

```tsx
import { useState } from 'react'
import { computeGraphLayout } from './computeGraphLayout'
import type { GraphLabel } from './computeGraphLayout'
import type { RepoState } from '../../git-engine'
import { MAX_SCALE, MIN_SCALE, clampPan, zoomIn, zoomOut } from './zoomPan'
import './CommitGraph.css'

interface CommitGraphProps {
  repoState: RepoState
  interactive?: boolean
}

const LANE_COLORS = [
  '#58a6ff',
  '#3fb950',
  '#d29922',
  '#f778ba',
  '#a371f7',
  '#79c0ff',
]

function laneColor(lane: number): string {
  return LANE_COLORS[lane % LANE_COLORS.length]
}

const NODE_RADIUS = 6
const LANE_WIDTH = 24
const ROW_HEIGHT = 44
const MARGIN = 28
const LABEL_GAP = 12
const LABEL_WIDTH_BUDGET = 180
const LABEL_LINE_HEIGHT = 12
// Ref labels (branch/HEAD/remote-tracking names) render to the LEFT of each
// node, right-aligned via textAnchor="end". Lane 0 sits at x = LABEL_MARGIN,
// so labels need their own reserved margin on the left — reusing the plain
// node MARGIN would clip labels off the left edge of the viewBox (x < 0).
const LABEL_MARGIN = 100

function nodeX(lane: number): number {
  return LABEL_MARGIN + lane * LANE_WIDTH
}

function nodeY(row: number, topOffset: number): number {
  return topOffset + row * ROW_HEIGHT
}

interface ViewState {
  scale: number
  tx: number
  ty: number
}

const DEFAULT_VIEW: ViewState = { scale: MIN_SCALE, tx: 0, ty: 0 }

function CommitGraph({ repoState, interactive = false }: CommitGraphProps) {
  const layout = computeGraphLayout(repoState)
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW)

  if (layout.nodes.length === 0) {
    return <p className="commit-graph-empty">No commits yet.</p>
  }

  const width =
    LABEL_MARGIN + layout.laneCount * LANE_WIDTH + LABEL_WIDTH_BUDGET + MARGIN

  const labelsByCommit = new Map<string, GraphLabel[]>()
  for (const label of layout.labels) {
    const existing = labelsByCommit.get(label.commitId)
    if (existing) {
      existing.push(label)
    } else {
      labelsByCommit.set(label.commitId, [label])
    }
  }

  // The topmost commit's stacked ref labels (HEAD/branch/remote-tracking, one
  // above the last) climb above its node — pad the top enough that the
  // highest stacked label doesn't touch the viewBox edge.
  const topNode = layout.nodes.find((node) => node.row === 0)
  const topLabelCount = topNode
    ? (labelsByCommit.get(topNode.commitId)?.length ?? 0)
    : 0
  const topOffset =
    MARGIN + Math.max(0, topLabelCount - 1) * LABEL_LINE_HEIGHT

  const height = topOffset + MARGIN + (layout.rowCount - 1) * ROW_HEIGHT

  const nodesById = new Map(layout.nodes.map((node) => [node.commitId, node]))

  function handleZoomIn() {
    setView((prev) => {
      const scale = zoomIn(prev.scale)
      const { tx, ty } = clampPan(prev.tx, prev.ty, scale, width, height)
      return { scale, tx, ty }
    })
  }

  function handleZoomOut() {
    setView((prev) => {
      const scale = zoomOut(prev.scale)
      const { tx, ty } = clampPan(prev.tx, prev.ty, scale, width, height)
      return { scale, tx, ty }
    })
  }

  function handleReset() {
    setView(DEFAULT_VIEW)
  }

  const graphContent = (
    <>
      {layout.edges.map((edge) => {
        const child = nodesById.get(edge.childId)!
        const parent = nodesById.get(edge.parentId)!
        return (
          <line
            key={`${edge.childId}-${edge.parentId}`}
            className="commit-graph-edge"
            x1={nodeX(child.lane)}
            y1={nodeY(child.row, topOffset)}
            x2={nodeX(parent.lane)}
            y2={nodeY(parent.row, topOffset)}
            stroke={laneColor(parent.lane)}
          />
        )
      })}
      {layout.nodes.map((node) => {
        const x = nodeX(node.lane)
        const y = nodeY(node.row, topOffset)
        const labels = labelsByCommit.get(node.commitId) ?? []
        return (
          <g key={node.commitId}>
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
            <text
              x={x + NODE_RADIUS + LABEL_GAP}
              y={y + 4}
              className="commit-graph-message"
            >
              {node.message}
            </text>
            {labels.map((label, index) => (
              <text
                key={`${label.kind}-${label.text}`}
                x={x - NODE_RADIUS - LABEL_GAP}
                y={y + 4 - index * LABEL_LINE_HEIGHT}
                textAnchor="end"
                className={`commit-graph-label commit-graph-label-${label.kind}`}
                fill={laneColor(label.lane)}
              >
                {label.text}
              </text>
            ))}
          </g>
        )
      })}
    </>
  )

  const svg = (
    <svg
      className="commit-graph"
      role="img"
      aria-label="Commit graph"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMinYMax meet"
      style={{ aspectRatio: `${width} / ${height}` }}
    >
      {interactive ? (
        <g
          className="commit-graph-transform"
          transform={`translate(${view.tx},${view.ty}) scale(${view.scale})`}
        >
          {graphContent}
        </g>
      ) : (
        graphContent
      )}
    </svg>
  )

  if (!interactive) {
    return svg
  }

  return (
    <div className="commit-graph-viewport">
      {svg}
      <div className="commit-graph-controls">
        <button
          type="button"
          className="btn btn-secondary commit-graph-control-button"
          aria-label="Zoom in"
          onClick={handleZoomIn}
          disabled={view.scale >= MAX_SCALE}
        >
          +
        </button>
        <button
          type="button"
          className="btn btn-secondary commit-graph-control-button"
          aria-label="Zoom out"
          onClick={handleZoomOut}
          disabled={view.scale <= MIN_SCALE}
        >
          −
        </button>
        <button
          type="button"
          className="btn btn-secondary commit-graph-control-button"
          aria-label="Reset view"
          onClick={handleReset}
        >
          Reset
        </button>
      </div>
    </div>
  )
}

export default CommitGraph
```

- [ ] **Step 4: Add viewport/controls CSS**

Append to `src/components/CommitGraph/CommitGraph.css`:

```css
.commit-graph-viewport {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  cursor: grab;
  touch-action: none;
}

.commit-graph-viewport-dragging {
  cursor: grabbing;
}

.commit-graph-controls {
  position: absolute;
  top: var(--space-2);
  right: var(--space-2);
  display: flex;
  gap: var(--space-2);
}

.commit-graph-control-button {
  padding: var(--space-1) var(--space-3);
  font-size: 0.8125rem;
  min-width: 2.25rem;
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm test -- CommitGraph.test`
Expected: PASS (all existing tests plus the new ones from Step 1).

- [ ] **Step 6: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.tsx src/components/CommitGraph/CommitGraph.css src/components/CommitGraph/CommitGraph.test.tsx
git commit -m "feat: add interactive zoom and reset controls to CommitGraph"
```

---

### Task 3: Drag-to-pan via Pointer Events

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.tsx`
- Test: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Consumes: `clampPan` from `./zoomPan` (already imported in Task 2), the `view`/`setView` state and `width`/`height` locals already in the component from Task 2.
- Produces: the `commit-graph-viewport-dragging` CSS class toggled on the wrapper div while a drag is in progress (class rule already added in Task 2, Step 4).

- [ ] **Step 1: Write the failing tests**

Append to the same `describe('CommitGraph', ...)` block in `src/components/CommitGraph/CommitGraph.test.tsx`:

```ts
  it('drags the transform via pointer events once zoomed in, clamped to bounds', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    // 4 clicks: 1 -> 1.25 -> 1.5 -> 1.75 -> 2
    for (let i = 0; i < 4; i++) {
      await user.click(zoomIn)
    }

    const viewport = container.querySelector('.commit-graph-viewport')!
    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 200, clientY: 200 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 150, clientY: 220 })

    const g = container.querySelector('.commit-graph-transform')!
    // jsdom reports clientWidth 0, so the component's px->viewBox-unit
    // ratio falls back to 1:1 — dx=-50 applies, but dy=20 is a downward
    // drag with nothing to reveal (clampPan always forces ty <= 0 at
    // tx=ty=0 rest), so only the leftward component survives clamping.
    expect(g.getAttribute('transform')).toBe('translate(-50,0) scale(2)')
  })

  it('clamps a drag so content cannot be pulled fully out of view', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    for (let i = 0; i < 4; i++) {
      await user.click(zoomIn)
    }

    const viewport = container.querySelector('.commit-graph-viewport')!
    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 5000, clientY: 5000 })

    const g = container.querySelector('.commit-graph-transform')!
    expect(g.getAttribute('transform')).toBe('translate(0,0) scale(2)')
  })

  it('toggles the dragging class between pointerdown and pointerup', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const zoomIn = screen.getByRole('button', { name: 'Zoom in' })
    await user.click(zoomIn)

    const viewport = container.querySelector('.commit-graph-viewport')!
    expect(viewport.className).not.toContain('commit-graph-viewport-dragging')

    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 0, clientY: 0 })
    expect(viewport.className).toContain('commit-graph-viewport-dragging')

    fireEvent.pointerUp(viewport, { pointerId: 1, clientX: 0, clientY: 0 })
    expect(viewport.className).not.toContain('commit-graph-viewport-dragging')
  })
```

Add `fireEvent` to the existing RTL import:

```ts
import { fireEvent, render, screen } from '@testing-library/react'
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm test -- CommitGraph.test`
Expected: FAIL — dragging doesn't change the transform yet, no dragging class exists.

- [ ] **Step 3: Implement drag-to-pan**

In `src/components/CommitGraph/CommitGraph.tsx`:

Change the import line to pull in `useRef` alongside `useState`, and the `PointerEvent` type:

```tsx
import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
```

Add drag state and handlers. Place the three new hooks (`dragPointerId`,
`dragOriginRef`, `viewportRef`) up next to the existing `view` `useState` —
**before** the component's early-return for an empty repo
(`if (layout.nodes.length === 0) return <p>...</p>`), not after
`handleReset`, since hooks can never be declared conditionally/after an
early return (Rules of Hooks). The handler functions themselves
(`handlePointerDown`/`Move`/`Up`) can stay below the early return, next to
`handleReset`, since they're plain functions, not hooks:

```tsx
  const [dragPointerId, setDragPointerId] = useState<number | null>(null)
  const dragOriginRef = useRef<{
    startX: number
    startY: number
    startTx: number
    startTy: number
  } | null>(null)
  const viewportRef = useRef<HTMLDivElement>(null)

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    dragOriginRef.current = {
      startX: event.clientX,
      startY: event.clientY,
      startTx: view.tx,
      startTy: view.ty,
    }
    setDragPointerId(event.pointerId)
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // jsdom doesn't implement pointer capture — harmless in tests.
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current
    if (dragPointerId === null || event.pointerId !== dragPointerId || !origin) {
      return
    }
    const viewportWidth = viewportRef.current?.clientWidth || width
    const ratio = width / viewportWidth
    const dx = (event.clientX - origin.startX) * ratio
    const dy = (event.clientY - origin.startY) * ratio
    setView((prev) => {
      const { tx, ty } = clampPan(
        origin.startTx + dx,
        origin.startTy + dy,
        prev.scale,
        width,
        height,
      )
      return { ...prev, tx, ty }
    })
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerId !== dragPointerId) return
    setDragPointerId(null)
    dragOriginRef.current = null
  }
```

(`view`, `width`, and `height` are already in scope from Task 2's implementation — this is placed after them, before the `graphContent`/`svg` JSX.)

Replace the viewport `<div>` returned at the end of the component with:

```tsx
  return (
    <div
      ref={viewportRef}
      className={
        dragPointerId !== null
          ? 'commit-graph-viewport commit-graph-viewport-dragging'
          : 'commit-graph-viewport'
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
    >
      {svg}
      <div className="commit-graph-controls">
```

(the rest of the controls div and closing tags are unchanged from Task 2).

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm test -- CommitGraph.test`
Expected: PASS (all tests, including the three new drag tests).

- [ ] **Step 5: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.tsx src/components/CommitGraph/CommitGraph.test.tsx
git commit -m "feat: add drag-to-pan to interactive CommitGraph"
```

---

### Task 4: Wire `interactive` into LessonPage, PlaygroundPage, DevCommitGraphPage

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Modify: `src/routes/PlaygroundPage.tsx`
- Modify: `src/routes/DevCommitGraphPage.tsx`

**Interfaces:**
- Consumes: `CommitGraphProps.interactive` from Task 2.

- [ ] **Step 1: Enable interactive mode on LessonPage's graph**

In `src/routes/LessonPage.tsx`, change:

```tsx
            <CommitGraph repoState={repoState} />
```

to:

```tsx
            <CommitGraph repoState={repoState} interactive />
```

- [ ] **Step 2: Enable interactive mode on PlaygroundPage's graph**

In `src/routes/PlaygroundPage.tsx`, change:

```tsx
            <CommitGraph repoState={repoState} />
```

to:

```tsx
            <CommitGraph repoState={repoState} interactive />
```

- [ ] **Step 3: Enable interactive mode on DevCommitGraphPage's gallery**

In `src/routes/DevCommitGraphPage.tsx`, change:

```tsx
            <CommitGraph repoState={fixture.repoState} />
```

to:

```tsx
            <CommitGraph repoState={fixture.repoState} interactive />
```

- [ ] **Step 4: Run the full test suite**

Run: `pnpm test`
Expected: PASS — no regressions in `LessonPage.test.tsx`, `PlaygroundPage.test.tsx`, or any other suite (none of them assert on `CommitGraph`'s internal markup, only on `repoState`-driven content like commit messages/branch labels, which are unaffected).

- [ ] **Step 5: Run the linter and typecheck**

Run: `pnpm run lint`
Expected: PASS, no new warnings/errors.

Run: `pnpm run build`
Expected: PASS (`tsc -b && vite build` succeeds, confirming no type errors from the new `interactive` prop or `ReactPointerEvent` typing).

- [ ] **Step 6: Manually verify in the browser**

Run: `pnpm run dev`, then open `/learn/git-init` (or any lesson) and `/playground`. Confirm:
- The `+`/`-`/Reset buttons appear over the commit graph.
- Clicking `+` zooms in, `-` disables at scale 1, `+` disables at scale 3.
- Dragging the graph pans it once zoomed in, and cannot be dragged into blank space.
- Reset returns to the default view.
- `/what-is-git`'s auto-playing demo graph is unchanged (no controls, no drag).

- [ ] **Step 7: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/PlaygroundPage.tsx src/routes/DevCommitGraphPage.tsx
git commit -m "feat: enable interactive CommitGraph zoom/pan on lesson, playground, and dev gallery routes"
```

---

## Self-Review

**Spec coverage:**
- `interactive` prop, default `false`, strict no-op ✅ (Task 2, tested in Task 2 Step 1).
- Call-site table (`LessonPage`/`PlaygroundPage`/`DevCommitGraphPage` → `true`; `WhatIsGitPage` → untouched) ✅ (Task 4).
- `<div class="commit-graph-viewport">` / `<g transform>` / `<div class="commit-graph-controls">` architecture ✅ (Task 2).
- Zoom/pan state as local `useState`, not lifted, not persisted ✅ (Task 2 — `ViewState` lives only in `CommitGraph`).
- `+`/`-` step by 25%, clamped `[1,3]`, disable at bounds ✅ (Task 1 math, Task 2 wiring/tests).
- Reset always enabled, restores `{1,0,0}` ✅ (Task 2).
- Drag-to-pan at all zoom levels via Pointer Events, clamped, cursor grab/grabbing ✅ (Task 3).
- Accessible `<button>`s with `aria-label`s, shared `.btn`/`.btn-secondary` style ✅ (Task 2).
- Pure helpers for zoom-step/pan-clamp math, unit-tested without pointer simulation ✅ (Task 1).
- RTL coverage: non-interactive no-op, button transform updates, disabled bounds, reset ✅ (Task 2); drag/clamp/cursor-class coverage ✅ (Task 3).
- No `computeGraphLayout.ts` changes ✅ (never touched by any task).
- No scroll-wheel zoom, no persistence ✅ (never implemented).

**Placeholder scan:** No TBD/TODO markers; every step has complete, runnable code.

**Type consistency:** `CommitGraphProps.interactive?: boolean` (Task 2) is the only new public surface, consumed identically (bare `interactive` shorthand for `true`) in all three Task 4 call sites. `clampPan`'s signature (`tx, ty, scale, width, height`) is used identically in `handleZoomIn`/`handleZoomOut` (Task 2) and `handlePointerMove` (Task 3). `MIN_SCALE`/`MAX_SCALE` from `zoomPan.ts` (Task 1) are the same constants used for both the `DEFAULT_VIEW` scale and the button `disabled` checks (Task 2) — no duplicated magic numbers.
