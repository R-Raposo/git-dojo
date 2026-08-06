# Commit Graph Auto-Fit Zoom Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make `CommitGraph`'s default zoom scale with how much content the graph actually has — a 1-3 commit graph zooms in to fill its panel, a large graph renders near its current natural (1x) size — for every `interactive={true}` call site, without touching the non-interactive `WhatIsGitPage` demo.

**Architecture:** A new pure `fitScale(contentWidth, contentHeight, width, height)` helper lives in `src/components/CommitGraph/zoomPan.ts` next to the existing `zoomIn`/`zoomOut`/`clampPan`. `CommitGraph.tsx` computes a cheap `graphShapeKey` string signature (node/lane/row counts) from the layout on every render, and a `useEffect` keyed on that string (not on `repoState`) calls `fitScale` and resets `{ tx: 0, ty: 0 }` — so the view re-fits exactly when the rendered graph's shape changes, and never on unrelated `repoState` edits (file edits, staging). `handleReset` calls the same `fitScale` computation instead of a hardcoded `DEFAULT_VIEW`, so "Reset" and "shape changed" always converge on the same result.

**Tech Stack:** React 18 (hooks), TypeScript strict mode, Vitest + React Testing Library, existing `src/components/CommitGraph/` module.

## Global Constraints

- Design spec: `docs/superpowers/specs/2026-08-06-commit-graph-auto-fit-zoom-design.md` — read it if anything below is ambiguous.
- `MIN_SCALE`/`MAX_SCALE` (1/3, `src/components/CommitGraph/zoomPan.ts`) are unchanged — fit scale is clamped to this existing range, no new bounds.
- No `ResizeObserver` or DOM measurement — the SVG's `aspectRatio` styling already guarantees the padded viewBox always fills its container at the same ratio, so fit scale is a pure ratio of numbers `CommitGraph` already computes.
- Only the `interactive` code path is touched. `WhatIsGitPage`'s non-interactive call site never constructs `view` state and must not change behavior or output.
- Feature applies automatically to all `interactive={true}` call sites (`LessonPage`, `PlaygroundPage`, `DevCommitGraphPage`) — no new prop.
- Every existing passing test must still pass after this plan (rewritten where its assumptions about a fixed default scale no longer hold — see Task 3), and `pnpm run lint` / `pnpm exec tsc -b --noEmit` must be clean at the end (there is no dedicated `typecheck` script — `tsc -b` is what `pnpm run build` already runs; `--noEmit` just skips writing output for a standalone check).

---

### Task 1: `fitScale` helper in `zoomPan.ts`

**Files:**
- Modify: `src/components/CommitGraph/zoomPan.ts`
- Test: `src/components/CommitGraph/zoomPan.test.ts`

**Interfaces:**
- Produces: `fitScale(contentWidth: number, contentHeight: number, width: number, height: number): number` — exported alongside `MIN_SCALE`/`MAX_SCALE`/`zoomIn`/`zoomOut`/`clampPan`. Later tasks import this into `CommitGraph.tsx`.

- [ ] **Step 1: Write the failing tests**

Append to `src/components/CommitGraph/zoomPan.test.ts` (add `fitScale` to the existing import on line 2):

```ts
import { MAX_SCALE, MIN_SCALE, clampPan, fitScale, zoomIn, zoomOut } from './zoomPan'
```

Add a new `describe` block at the end of the file:

```ts
describe('fitScale', () => {
  it('returns the smaller of the two axis ratios when within the manual zoom range', () => {
    // width ratio: 300/200 = 1.5, height ratio: 140/100 = 1.4 — height is tighter.
    expect(fitScale(200, 100, 300, 140)).toBeCloseTo(1.4)
  })

  it('clamps to MAX_SCALE for content much smaller than the viewport', () => {
    expect(fitScale(10, 10, 300, 300)).toBe(MAX_SCALE)
  })

  it('clamps to MIN_SCALE for content larger than the viewport', () => {
    expect(fitScale(1000, 1000, 300, 300)).toBe(MIN_SCALE)
  })

  it('uses the smaller of the two axis ratios so neither axis overflows', () => {
    // width ratio is generous (3x) but height ratio is exactly 1x — the
    // tighter axis must win so content fits on both axes.
    expect(fitScale(100, 300, 300, 300)).toBe(1)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/components/CommitGraph/zoomPan.test.ts`
Expected: FAIL — `fitScale` is not exported from `./zoomPan`.

- [ ] **Step 3: Implement `fitScale`**

In `src/components/CommitGraph/zoomPan.ts`, add after `clampPan`:

```ts
// Scale that fits `contentWidth`x`contentHeight` inside `width`x`height`
// without overflowing either axis, clamped to the same manual-zoom range
// as zoomIn/zoomOut. `width`/`height` are expected to already include
// CommitGraph's fixed padding, so this ratio is always >= 1 for realistic
// inputs — the MIN_SCALE floor exists for callers that pass in a viewport
// smaller than the content (not exercised by CommitGraph's own geometry
// today, but a real, testable guarantee of this function's contract).
export function fitScale(
  contentWidth: number,
  contentHeight: number,
  width: number,
  height: number,
): number {
  const raw = Math.min(width / contentWidth, height / contentHeight)
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, raw))
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/components/CommitGraph/zoomPan.test.ts`
Expected: PASS (8 tests: 4 existing `describe` blocks + the new `fitScale` block).

- [ ] **Step 5: Commit**

```bash
git add src/components/CommitGraph/zoomPan.ts src/components/CommitGraph/zoomPan.test.ts
git commit -m "feat: add fitScale helper for commit graph auto-fit zoom"
```

---

### Task 2: Wire auto-fit into `CommitGraph.tsx`

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.tsx`

**Interfaces:**
- Consumes: `fitScale` from `./zoomPan` (Task 1).
- Produces: no new exports — internal behavior change only. Later tasks (test rewrites) rely on: the rendered `.commit-graph-transform` element's initial `transform` scale being `fitScale(...)` (not a fixed `MIN_SCALE`), and on that scale changing (with `tx`/`ty` reset to `0`) exactly when `layout.nodes.length`, `layout.laneCount`, or `layout.rowCount` change between renders.

- [ ] **Step 1: Move the geometry block above the hooks, and compute `graphShapeKey`**

The existing function body currently computes `layout`, then two `useState`s and two `useRef`s, then has an early return for an empty graph, and only *after* that early return computes `contentMinX`/`contentWidth`/`labelsByCommit`/`topOffset`/`contentHeight`/`minX`/`width`/`minY`/`height`. The new `useEffect` (next step) needs those values but must itself be declared before the early return (hooks can't be called conditionally). So move that whole geometry block up, ahead of the hooks, since none of it depends on anything the hooks currently produce — it only depends on `layout`.

In `src/components/CommitGraph/CommitGraph.tsx`, replace:

```tsx
function CommitGraph({ repoState, interactive = false }: CommitGraphProps) {
  const layout = computeGraphLayout(repoState)
  const [view, setView] = useState<ViewState>(DEFAULT_VIEW)
  const [dragPointerId, setDragPointerId] = useState<number | null>(null)
  const dragOriginRef = useRef<{
    startX: number
    startY: number
    startTx: number
    startTy: number
  } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  if (layout.nodes.length === 0) {
    return <p className="commit-graph-empty">No commits yet.</p>
  }

  // Widens the viewBox leftward (via a negative min-x) instead of clipping
  // a long branch/HEAD name's label — see leftOverflow's comment.
  const contentMinX = -leftOverflow(layout.labels)
  const contentWidth =
    LABEL_MARGIN + layout.laneCount * LANE_WIDTH + LABEL_WIDTH_BUDGET + MARGIN - contentMinX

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

  const contentHeight = topOffset + MARGIN + (layout.rowCount - 1) * ROW_HEIGHT

  // Extra breathing room on every side, beyond what's strictly needed to
  // avoid clipping at rest — without this, zooming in on content sitting
  // right at the content bounds (e.g. a long branch name near the left
  // edge) leaves no room to pan further in that direction, permanently
  // cutting part of it off however far you zoom or pan.
  const minX = contentMinX - PAN_MARGIN
  const width = contentWidth + PAN_MARGIN * 2
  const minY = -PAN_MARGIN
  const height = contentHeight + PAN_MARGIN * 2

  const clampedView = {
```

with:

```tsx
function CommitGraph({ repoState, interactive = false }: CommitGraphProps) {
  const layout = computeGraphLayout(repoState)

  // Widens the viewBox leftward (via a negative min-x) instead of clipping
  // a long branch/HEAD name's label — see leftOverflow's comment.
  const contentMinX = -leftOverflow(layout.labels)
  const contentWidth =
    LABEL_MARGIN + layout.laneCount * LANE_WIDTH + LABEL_WIDTH_BUDGET + MARGIN - contentMinX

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

  const contentHeight = topOffset + MARGIN + (layout.rowCount - 1) * ROW_HEIGHT

  // Extra breathing room on every side, beyond what's strictly needed to
  // avoid clipping at rest — without this, zooming in on content sitting
  // right at the content bounds (e.g. a long branch name near the left
  // edge) leaves no room to pan further in that direction, permanently
  // cutting part of it off however far you zoom or pan.
  const minX = contentMinX - PAN_MARGIN
  const width = contentWidth + PAN_MARGIN * 2
  const minY = -PAN_MARGIN
  const height = contentHeight + PAN_MARGIN * 2

  // Changes exactly when the rendered graph's node count, lane count, or
  // row count changes (new commit, new branch/lane, a merge changing row
  // layout) — and stays stable across unrelated repoState mutations
  // (editing a working-directory file, staging changes) that don't touch
  // computeGraphLayout's output shape. See the auto-fit-zoom design doc.
  const graphShapeKey = `${layout.nodes.length}-${layout.laneCount}-${layout.rowCount}`

  const [view, setView] = useState<ViewState>(DEFAULT_VIEW)
  const [dragPointerId, setDragPointerId] = useState<number | null>(null)
  const dragOriginRef = useRef<{
    startX: number
    startY: number
    startTx: number
    startTy: number
  } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (layout.nodes.length === 0) {
      return
    }
    setView({ scale: fitScale(contentWidth, contentHeight, width, height), tx: 0, ty: 0 })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberately
    // scoped to graph shape, not every repoState/geometry field — see
    // docs/superpowers/specs/2026-08-06-commit-graph-auto-fit-zoom-design.md
  }, [graphShapeKey])

  if (layout.nodes.length === 0) {
    return <p className="commit-graph-empty">No commits yet.</p>
  }

  const clampedView = {
```

- [ ] **Step 2: Import `useEffect` and `fitScale`**

Replace the top of the file:

```tsx
import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { computeGraphLayout } from './computeGraphLayout'
import type { GraphLabel } from './computeGraphLayout'
import type { RepoState } from '../../git-engine'
import { MAX_SCALE, MIN_SCALE, clampPan, zoomIn, zoomOut } from './zoomPan'
import './CommitGraph.css'
```

with:

```tsx
import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { computeGraphLayout } from './computeGraphLayout'
import type { GraphLabel } from './computeGraphLayout'
import type { RepoState } from '../../git-engine'
import { MAX_SCALE, MIN_SCALE, clampPan, fitScale, zoomIn, zoomOut } from './zoomPan'
import './CommitGraph.css'
```

- [ ] **Step 3: Make `handleReset` converge on the same fit scale**

Replace:

```tsx
  function handleReset() {
    setView(DEFAULT_VIEW)
  }
```

with:

```tsx
  function handleReset() {
    setView({ scale: fitScale(contentWidth, contentHeight, width, height), tx: 0, ty: 0 })
  }
```

- [ ] **Step 4: Add a comment noting `DEFAULT_VIEW`'s new, narrower role**

Replace:

```tsx
const DEFAULT_VIEW: ViewState = { scale: MIN_SCALE, tx: 0, ty: 0 }
```

with:

```tsx
// Only used for the very first paint, before the auto-fit useEffect below
// runs and replaces it with the real fitScale(...) result — see the
// auto-fit-zoom design doc.
const DEFAULT_VIEW: ViewState = { scale: MIN_SCALE, tx: 0, ty: 0 }
```

- [ ] **Step 5: Run the full CommitGraph test suite to check for breakage**

Run: `pnpm vitest run src/components/CommitGraph/`
Expected: `zoomPan.test.ts` passes. `CommitGraph.test.tsx` has failures in the zoom/pan tests that assumed a fixed default scale of 1 — that's expected here, fixed in Task 3. `computeGraphLayout.test.ts` and the non-zoom `CommitGraph.test.tsx` tests (rendering, labels, pills, empty state) must still pass; if any of those fail, stop and investigate before continuing — that would mean the geometry-block move broke something it shouldn't have.

- [ ] **Step 6: Typecheck**

Run: `pnpm exec tsc -b --noEmit`
Expected: no new errors.

- [ ] **Step 7: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.tsx
git commit -m "feat: auto-fit commit graph zoom to content on every shape change"
```

---

### Task 3: Rewrite existing zoom/pan tests that assumed a fixed default scale

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Consumes: `MAX_SCALE`, `MIN_SCALE`, `clampPan`, `zoomIn` from `./zoomPan` (newly imported into the test file); the rendered `.commit-graph-transform` element's `transform` attribute (`translate(tx,ty) scale(scale)`) and the rendered `<svg>`'s `viewBox` attribute (`minX minY width height`).

Six of the eight zoom/pan tests below `repoWithOneCommit()` (currently lines ~501-627) hardcoded a starting scale of `1` (`MIN_SCALE`), because `DEFAULT_VIEW` used to be static. After Task 2, a 1-commit graph's initial scale is whatever `fitScale(...)` computes for that tiny content against the padded viewport — reliably *above* `MIN_SCALE` (a small graph zooms in), but not a value worth hardcoding by hand (it depends on `CommitGraph`'s internal padding constants). Instead of hardcoding a new magic number, these tests now read the actual rendered scale/viewBox off the DOM and compute expectations from it using the same exported `zoomIn`/`clampPan` functions the component itself uses — so they stay correct even if the padding constants are retuned later, while still pinning real behavior (e.g. "zooming in adds exactly one `zoomIn` step to whatever the fit scale is").

- [ ] **Step 1: Add the zoomPan import and two small DOM-reading helpers**

Replace the top of `src/components/CommitGraph/CommitGraph.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import CommitGraph from './CommitGraph'
import type { RepoState } from '../../git-engine'
```

with:

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import CommitGraph from './CommitGraph'
import type { RepoState } from '../../git-engine'
import { MAX_SCALE, MIN_SCALE, clampPan, zoomIn } from './zoomPan'

function readTransform(container: HTMLElement): { scale: number; tx: number; ty: number } {
  const g = container.querySelector('.commit-graph-transform')!
  const match = g
    .getAttribute('transform')!
    .match(/translate\(([-\d.]+),([-\d.]+)\) scale\(([-\d.]+)\)/)!
  return { tx: Number(match[1]), ty: Number(match[2]), scale: Number(match[3]) }
}

function readViewBoxSize(container: HTMLElement): { width: number; height: number } {
  const svg = container.querySelector('svg')!
  const [, , width, height] = svg.getAttribute('viewBox')!.split(' ').map(Number)
  return { width, height }
}
```

- [ ] **Step 2: Replace the "disabled at default scale" test**

Replace:

```tsx
  it('zoom out is disabled and zoom in is enabled at the default scale', () => {
    render(<CommitGraph repoState={repoWithOneCommit()} interactive />)
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeEnabled()
  })
```

with:

```tsx
  it('auto-fits a tiny graph above MIN_SCALE, enabling zoom out at the default scale', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const { scale } = readTransform(container)
    // A 1-commit graph's content is far smaller than the padded viewport,
    // so it auto-fits to something above the 1x floor.
    expect(scale).toBeGreaterThan(MIN_SCALE)
    expect(scale).toBeLessThanOrEqual(MAX_SCALE)
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeEnabled()
    if (scale < MAX_SCALE) {
      expect(screen.getByRole('button', { name: 'Zoom in' })).toBeEnabled()
    } else {
      expect(screen.getByRole('button', { name: 'Zoom in' })).toBeDisabled()
    }
  })
```

- [ ] **Step 3: Fix the "clicking zoom in" test's expected transform**

Replace:

```tsx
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
```

with:

```tsx
  it('clicking zoom in updates the transform scale and enables zoom out', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const { scale: baseScale } = readTransform(container)
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    const g = container.querySelector('.commit-graph-transform')
    expect(g?.getAttribute('transform')).toBe(`translate(0,0) scale(${zoomIn(baseScale)})`)
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeEnabled()
  })
```

(Leave `'zoom in disables once scale reaches the maximum'`, the next test, unchanged — it only asserts the disabled state after 8 clicks from whatever the starting scale is, which holds regardless of what that starting scale is.)

- [ ] **Step 4: Fix the "reset" test**

Replace:

```tsx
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

with:

```tsx
  it('reset restores the fit scale after zooming, not a fixed 1x', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const { scale: fitted } = readTransform(container)
    // Pin the "not a fixed 1x" claim from the design doc concretely: a
    // 1-commit graph's fit scale is not the old hardcoded default.
    expect(fitted).not.toBe(MIN_SCALE)

    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    await user.click(screen.getByRole('button', { name: 'Zoom in' }))
    await user.click(screen.getByRole('button', { name: 'Reset view' }))
    const g = container.querySelector('.commit-graph-transform')
    expect(g?.getAttribute('transform')).toBe(`translate(0,0) scale(${fitted})`)
  })
```

- [ ] **Step 5: Fix the two drag tests**

Replace:

```tsx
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
    // jsdom doesn't implement getScreenCTM (returns null), so the
    // component's px->viewBox-unit ratio falls back to 1:1 — dx=-50,
    // dy=+20 map straight onto tx/ty before clamping. clampPan forces
    // both tx and ty <= 0 (content's top-left is already flush with the
    // viewport at rest), so the downward (+20) component of the drag is
    // clamped back to 0 while the leftward (-50) component is within
    // bounds and applies as-is.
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
```

with:

```tsx
  it('drags the transform via pointer events once zoomed in, clamped to bounds', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const zoomInButton = screen.getByRole('button', { name: 'Zoom in' })
    for (let i = 0; i < 4; i++) {
      await user.click(zoomInButton)
    }
    const { scale } = readTransform(container)
    const { width, height } = readViewBoxSize(container)

    const viewport = container.querySelector('.commit-graph-viewport')!
    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 200, clientY: 200 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 150, clientY: 220 })

    // jsdom doesn't implement getScreenCTM (returns null), so the
    // component's px->viewBox-unit ratio falls back to 1:1 — dx=-50,
    // dy=+20 map straight onto tx/ty before clamping.
    const expected = clampPan(-50, 20, scale, width, height)
    const g = container.querySelector('.commit-graph-transform')!
    expect(g.getAttribute('transform')).toBe(
      `translate(${expected.tx},${expected.ty}) scale(${scale})`,
    )
  })

  it('clamps a drag so content cannot be pulled fully out of view', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const zoomInButton = screen.getByRole('button', { name: 'Zoom in' })
    for (let i = 0; i < 4; i++) {
      await user.click(zoomInButton)
    }
    const { scale } = readTransform(container)
    const { width, height } = readViewBoxSize(container)

    const viewport = container.querySelector('.commit-graph-viewport')!
    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 0, clientY: 0 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 5000, clientY: 5000 })

    const expected = clampPan(5000, 5000, scale, width, height)
    const g = container.querySelector('.commit-graph-transform')!
    expect(g.getAttribute('transform')).toBe(
      `translate(${expected.tx},${expected.ty}) scale(${scale})`,
    )
  })
```

(`'toggles the dragging class between pointerdown and pointerup'`, the last test in the file, asserts only CSS class membership, not transform values — leave it unchanged.)

- [ ] **Step 6: Run the tests**

Run: `pnpm vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: PASS, all tests green.

- [ ] **Step 7: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.test.tsx
git commit -m "test: rewrite commit graph zoom/pan tests for auto-fit default scale"
```

---

### Task 4: New tests for auto-fit-specific behavior

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Consumes: `readTransform`, `readViewBoxSize`, `repoWith`, `repoWithOneCommit` (all already in the file after Task 3); `MIN_SCALE` from `./zoomPan`.

Covers the remaining scenarios from the design doc's Testing section not already pinned by Task 3: a large graph fitting near `MIN_SCALE`, a graph-shape change re-fitting and resetting pan, and a non-shape `repoState` change leaving a manual pan/zoom untouched.

- [ ] **Step 1: Add a many-commits fixture helper**

Add next to `repoWithOneCommit` in `src/components/CommitGraph/CommitGraph.test.tsx`:

```tsx
function repoWithManyCommits(count: number): RepoState {
  const commits: RepoState['commits'] = {}
  let parents: string[] = []
  for (let i = 0; i < count; i++) {
    const id = `c${i}`
    commits[id] = { id, parents, message: `commit ${i}`, timestamp: i, tree: {} }
    parents = [id]
  }
  return repoWith({ commits, branches: { main: `c${count - 1}` } })
}
```

- [ ] **Step 2: Write the failing tests**

Add a new `describe` block at the end of `src/components/CommitGraph/CommitGraph.test.tsx`, before the file's closing `})`:

```tsx
  describe('auto-fit zoom', () => {
    it('fits a large graph close to MIN_SCALE, same as a static graph today', () => {
      const { container } = render(
        <CommitGraph repoState={repoWithManyCommits(60)} interactive />,
      )
      const { scale } = readTransform(container)
      expect(scale).toBeGreaterThanOrEqual(MIN_SCALE)
      // "Close to" rather than exact — the fit ratio approaches but never
      // reaches MIN_SCALE for finite content, since the padded viewport is
      // always somewhat larger than the content it wraps. 60 commits in a
      // single lane is comfortably past the point where that gap rounds
      // down to well under half a zoom step (0.25).
      expect(scale).toBeLessThan(1.1)
    })

    it('re-fits and resets pan when the graph shape changes', async () => {
      const user = userEvent.setup()
      const { container, rerender } = render(
        <CommitGraph repoState={repoWithOneCommit()} interactive />,
      )
      const zoomInButton = screen.getByRole('button', { name: 'Zoom in' })
      await user.click(zoomInButton)
      const viewport = container.querySelector('.commit-graph-viewport')!
      fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 100, clientY: 100 })
      fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 50, clientY: 50 })
      const beforeReshape = readTransform(container)
      expect(beforeReshape.tx !== 0 || beforeReshape.ty !== 0).toBe(true)

      const twoCommitRepo = repoWith({
        commits: {
          a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
          b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
        },
        branches: { main: 'b' },
      })
      rerender(<CommitGraph repoState={twoCommitRepo} interactive />)

      const afterReshape = readTransform(container)
      expect(afterReshape.tx).toBe(0)
      expect(afterReshape.ty).toBe(0)

      const { container: freshContainer } = render(
        <CommitGraph repoState={twoCommitRepo} interactive />,
      )
      const freshFit = readTransform(freshContainer)
      expect(afterReshape.scale).toBe(freshFit.scale)
    })

    it('does not reset pan/zoom for a repoState change that does not affect graph shape', async () => {
      const user = userEvent.setup()
      const repo = repoWithOneCommit()
      const { container, rerender } = render(<CommitGraph repoState={repo} interactive />)
      const zoomInButton = screen.getByRole('button', { name: 'Zoom in' })
      await user.click(zoomInButton)
      const viewport = container.querySelector('.commit-graph-viewport')!
      fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 100, clientY: 100 })
      fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 50, clientY: 50 })
      const beforeEdit = readTransform(container)
      expect(beforeEdit.tx !== 0 || beforeEdit.ty !== 0).toBe(true)

      const editedRepo: RepoState = {
        ...repo,
        workingDirectory: { ...repo.workingDirectory, 'notes.txt': 'edited' },
      }
      rerender(<CommitGraph repoState={editedRepo} interactive />)

      const afterEdit = readTransform(container)
      expect(afterEdit).toEqual(beforeEdit)
    })
  })
```

- [ ] **Step 3: Run tests to verify they pass**

Run: `pnpm vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: PASS. If `'fits a large graph close to MIN_SCALE...'` fails because `scale` isn't under `1.1`, increase the `repoWithManyCommits(60)` count (e.g. to `120`) and re-run — the exact commit count isn't load-bearing, only that it's large enough for the fit ratio to be close to `MIN_SCALE`.

- [ ] **Step 4: Run the full test suite**

Run: `pnpm vitest run`
Expected: PASS, no regressions outside `src/components/CommitGraph/`.

- [ ] **Step 5: Lint and typecheck**

Run: `pnpm run lint` and `pnpm exec tsc -b --noEmit`
Expected: clean.

- [ ] **Step 6: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.test.tsx
git commit -m "test: cover commit graph auto-fit zoom shape-change and pan-preservation behavior"
```

---

## Post-plan note

This plan does not update `CLAUDE.md`. Once implemented and verified, add a short paragraph to `CLAUDE.md`'s running project-status narrative (matching its existing style — see the paragraph on issue #59) noting that the auto-fit zoom design is now implemented, referencing this plan and the design doc, per this repo's established documentation convention.
