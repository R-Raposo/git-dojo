# Commit Detail Popover Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Selecting a commit in an interactive commit graph opens a small card beside it with the commit's message, hash and changed files, plus collapsed details (issue #76).

**Architecture:** A pure `diffCommit` engine helper computes the file changes. `CommitGraph` only reports which commit was selected and where. A presentational `CommitDetailPopover`, built on the native Popover API, shows the card, and `InspectableCommitGraph` joins the two for the three pages that need it.

**Tech Stack:** React 19, TypeScript (strict), Vite, plain CSS with custom-property tokens, Vitest + React Testing Library, Playwright (chromium).

**Spec:** `docs/superpowers/specs/2026-08-07-commit-detail-modal-design.md`

## Global Constraints

- No new dependencies.
- No changes to `src/command-parser/`, `src/validation/`, `src/progress/`, `WhatIsGitPage`, or the existing `diff` operation.
- `CommitGraph` without `onCommitSelect`, or without `interactive`, renders exactly as before, including `role="img"`.
- Panning starts only after the pointer moves more than 4 screen pixels.
- Hashes are always shown and copied in full, never shortened.
- "Details" is collapsed every time the popover opens.
- Exact copy: "Commit message", "Commit hash", "Copy commit hash", "Copied", "Couldn't copy. Select the hash to copy it.", "Changed files", "No files changed.", "Details", "Parent commit" / "Parent commits", "Hash", "None. This is the first commit.", "Pointing here", "No branches or tags point here.", "Your current position".
- Animation: 180ms, opacity plus scale from 0.95, both ways; 1ms under `prefers-reduced-motion`.
- Colors, fonts and spacing use existing tokens from `src/index.css`.
- Never commit on `main`. Commit messages use Conventional Commits. Run `/verify` before committing code, per the user's rule (not for docs or tests).
- New code follows `.prettierrc`: no semicolons, single quotes.

## File Structure

| File | Responsibility |
| --- | --- |
| `src/git-engine/operations/diffCommit.ts` + `.test.ts` (create) | Files a commit changed relative to its first parent |
| `src/git-engine/index.ts` (modify) | Barrel export |
| `src/components/CommitGraph/CommitGraph.{tsx,css,test.tsx}` (modify) | Deferred panning; selectable nodes |
| `src/components/Modal/Modal.css` (modify) | Close button at the top right |
| `src/components/CommitDetailPopover/placePopover.ts` + `.test.ts` (create) | Pure positioning math |
| `src/components/CommitDetailPopover/CommitHash.tsx` (create) | Hash with copy button and feedback |
| `src/components/CommitDetailPopover/CommitDetailPopover.{tsx,css,test.tsx}` (create) | The card: shell and content |
| `src/test/setup.ts` (modify) | jsdom stand-ins for popover and `ResizeObserver` |
| `src/components/InspectableCommitGraph/InspectableCommitGraph.{tsx,css,test.tsx}` (create) | Joins graph and popover, owns the selection |
| `src/routes/{LessonPage,PlaygroundPage,DevCommitGraphPage}.tsx` (modify) | Use the wrapper |
| `src/routes/{PlaygroundPage,DevCommitGraphPage}.test.tsx`, `e2e/playground.spec.ts`, `e2e/lessons/git-commit.spec.ts` (modify) | Graph role is now `group` |
| `e2e/commit-details.spec.ts` (create) | Real-browser behavior |
| `CLAUDE.md` (modify) | Records the feature, drops #76 from known gaps |

---

### Task 1: `diffCommit`

**Files:**
- Create: `src/git-engine/operations/diffCommit.ts`
- Modify: `src/git-engine/index.ts`
- Test: `src/git-engine/operations/diffCommit.test.ts`

**Interfaces:**
- Produces: `diffCommit(repoState: RepoState, commitId: CommitId): CommitFileChange[]`, `CommitFileChange { path: FilePath; status: CommitFileChangeStatus }`, `CommitFileChangeStatus = 'added' | 'modified' | 'deleted'`, all from `src/git-engine`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../createEmptyRepo'
import type { Commit, FileTree, RepoState } from '../types'
import { diffCommit } from './diffCommit'

function commitOf(id: string, parents: string[], tree: FileTree): Commit {
  return { id, parents, message: id, timestamp: 1, tree }
}

function repoOf(...commits: Commit[]): RepoState {
  return {
    ...createEmptyRepo(),
    commits: Object.fromEntries(commits.map((commit) => [commit.id, commit])),
  }
}

describe('diffCommit', () => {
  it('classifies files against the parent, sorted by path, omitting unchanged ones', () => {
    const repo = repoOf(
      commitOf('c1', [], { 'b.txt': 'v1', 'c.txt': 'gone', 'same.txt': 'x' }),
      commitOf('c2', ['c1'], { 'b.txt': 'v2', 'a.txt': 'new', 'same.txt': 'x' }),
    )
    expect(diffCommit(repo, 'c2')).toEqual([
      { path: 'a.txt', status: 'added' },
      { path: 'b.txt', status: 'modified' },
      { path: 'c.txt', status: 'deleted' },
    ])
  })

  it('treats every file in a root commit as added', () => {
    const repo = repoOf(commitOf('c1', [], { 'a.txt': 'x' }))
    expect(diffCommit(repo, 'c1')).toEqual([{ path: 'a.txt', status: 'added' }])
  })

  it('distinguishes an empty file from a missing one', () => {
    const repo = repoOf(
      commitOf('c1', [], { 'emptied.txt': 'x', 'removed.txt': '' }),
      commitOf('c2', ['c1'], { 'emptied.txt': '', 'created.txt': '' }),
    )
    expect(diffCommit(repo, 'c2')).toEqual([
      { path: 'created.txt', status: 'added' },
      { path: 'emptied.txt', status: 'modified' },
      { path: 'removed.txt', status: 'deleted' },
    ])
  })

  it('compares a merge commit with its first parent only', () => {
    const repo = repoOf(
      commitOf('ours', [], { 'a.txt': 'ours' }),
      commitOf('theirs', [], { 'a.txt': 'theirs', 'b.txt': 'b' }),
      commitOf('merge', ['ours', 'theirs'], { 'a.txt': 'ours', 'b.txt': 'b' }),
    )
    expect(diffCommit(repo, 'merge')).toEqual([
      { path: 'b.txt', status: 'added' },
    ])
  })

  it('returns no changes for a commit identical to its parent', () => {
    const repo = repoOf(
      commitOf('c1', [], { 'a.txt': 'x' }),
      commitOf('c2', ['c1'], { 'a.txt': 'x' }),
    )
    expect(diffCommit(repo, 'c2')).toEqual([])
  })

  it('returns no changes for an unknown commit', () => {
    expect(diffCommit(createEmptyRepo(), 'nope')).toEqual([])
  })
})
```

- [ ] **Step 2: Run it to verify it fails**

Run: `pnpm vitest run src/git-engine/operations/diffCommit.test.ts`
Expected: FAIL, cannot resolve `./diffCommit`.

- [ ] **Step 3: Implement**

`src/git-engine/operations/diffCommit.ts`:

```ts
import type { Commit, CommitId, FilePath, FileTree, RepoState } from '../types'

export type CommitFileChangeStatus = 'added' | 'modified' | 'deleted'

export interface CommitFileChange {
  path: FilePath
  status: CommitFileChangeStatus
}

/**
 * The files a commit changed relative to its first parent, sorted by path.
 * A root commit is compared with an empty tree, so all its files are added.
 */
export function diffCommit(
  repoState: RepoState,
  commitId: CommitId,
): CommitFileChange[] {
  const commit: Commit | undefined = repoState.commits[commitId]
  if (commit === undefined) return []

  const tree = commit.tree
  const parent: Commit | undefined = repoState.commits[commit.parents[0]]
  const parentTree: FileTree = parent === undefined ? {} : parent.tree

  const paths = new Set([...Object.keys(parentTree), ...Object.keys(tree)])
  const changes: CommitFileChange[] = []
  for (const path of [...paths].sort()) {
    const before: string | undefined = parentTree[path]
    const after: string | undefined = tree[path]
    if (before === after) continue
    changes.push({
      path,
      status:
        before === undefined
          ? 'added'
          : after === undefined
            ? 'deleted'
            : 'modified',
    })
  }
  return changes
}
```

In `src/git-engine/index.ts`, after the `diff` export:

```ts
export { diffCommit } from './operations/diffCommit'
export type {
  CommitFileChange,
  CommitFileChangeStatus,
} from './operations/diffCommit'
```

- [ ] **Step 4: Run it to verify it passes**

Run: `pnpm vitest run src/git-engine/operations/diffCommit.test.ts`
Expected: 6 passed.

- [ ] **Step 5: Commit**

```bash
git add src/git-engine
git commit -m "feat: add diffCommit git-engine helper"
```

---

### Task 2: Start panning only after a real drag

Capturing the pointer on press sends the browser's `click` to the viewport rather than to the commit under the pointer, so capture has to wait until the pointer has moved.

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.tsx` (state declarations, the three pointer handlers, the viewport `<div>`)
- Test: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Produces: no API change. The `commit-graph-viewport-dragging` class now appears on the first move beyond 4px.

- [ ] **Step 1: Change the tests**

Replace the test `'toggles the dragging class between pointerdown and pointerup'` with:

```tsx
  it('starts dragging only once the pointer has moved more than 4px', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const viewport = container.querySelector('.commit-graph-viewport')!

    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 97, clientY: 98 })
    expect(viewport).not.toHaveClass('commit-graph-viewport-dragging')
    expect(readTransform(container)).toMatchObject({ tx: 0, ty: 0 })

    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 90, clientY: 100 })
    expect(viewport).toHaveClass('commit-graph-viewport-dragging')

    fireEvent.pointerUp(viewport, { pointerId: 1, clientX: 90, clientY: 100 })
    expect(viewport).not.toHaveClass('commit-graph-viewport-dragging')
  })

  it('forgets a press that leaves the viewport before dragging starts', () => {
    const { container } = render(
      <CommitGraph repoState={repoWithOneCommit()} interactive />,
    )
    const viewport = container.querySelector('.commit-graph-viewport')!

    fireEvent.pointerDown(viewport, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerLeave(viewport, { pointerId: 1 })
    fireEvent.pointerMove(viewport, { pointerId: 1, clientX: 50, clientY: 50 })

    expect(viewport).not.toHaveClass('commit-graph-viewport-dragging')
  })
```

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: both new tests FAIL, because the dragging class appears on press.

- [ ] **Step 3: Implement**

Add near the other constants:

```tsx
// How far, in screen pixels, the pointer must move before a press becomes a
// pan. Anything shorter stays an ordinary click on whatever is underneath.
const DRAG_THRESHOLD = 4
```

Replace the `dragPointerId` state and `dragOriginRef` with:

```tsx
  const [isPanning, setIsPanning] = useState(false)
  const dragOriginRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    startTx: number
    startTy: number
    panning: boolean
  } | null>(null)
```

Replace `handlePointerDown`, `handlePointerMove` and `handlePointerUp` with:

```tsx
  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest('.commit-graph-controls')) {
      return
    }
    if (event.button !== 0) {
      return
    }
    dragOriginRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startTx: view.tx,
      startTy: view.ty,
      panning: false,
    }
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current
    if (!origin || event.pointerId !== origin.pointerId) {
      return
    }
    if (!origin.panning) {
      const distance = Math.hypot(
        event.clientX - origin.startX,
        event.clientY - origin.startY,
      )
      if (distance <= DRAG_THRESHOLD) {
        return
      }
      origin.panning = true
      setIsPanning(true)
      // Capture only now, not on press: once captured, the browser sends the
      // eventual click to this viewport instead of the commit underneath.
      // That is right for a drag and wrong for a plain click.
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // jsdom doesn't implement pointer capture — harmless in tests.
      }
    }
    const ctm = svgRef.current?.getScreenCTM?.()
    const ratio = ctm ? 1 / ctm.a : 1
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
    if (event.pointerId !== dragOriginRef.current?.pointerId) return
    dragOriginRef.current = null
    setIsPanning(false)
  }

  // Before capture, a release outside the viewport is never seen here, so a
  // forgotten press would start panning on the next hover.
  function handlePointerLeave(event: ReactPointerEvent<HTMLDivElement>) {
    const origin = dragOriginRef.current
    if (origin && !origin.panning && event.pointerId === origin.pointerId) {
      dragOriginRef.current = null
    }
  }
```

On the viewport `<div>`, change the class condition to `isPanning` and add the leave handler:

```tsx
    <div
      className={
        isPanning
          ? 'commit-graph-viewport commit-graph-viewport-dragging'
          : 'commit-graph-viewport'
      }
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={handlePointerLeave}
    >
```

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm vitest run src/components/CommitGraph`
Expected: all pass, including the existing pan tests, which move well past 4px.

- [ ] **Step 5: Commit**

```bash
git add src/components/CommitGraph
git commit -m "fix: start graph panning only after the pointer moves"
```

---

### Task 3: Selectable commit nodes

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.tsx`, `src/components/CommitGraph/CommitGraph.css`
- Test: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Produces: `CommitGraph` prop `onCommitSelect?: (commitId: CommitId, anchor: { x: number; y: number }) => void`. Each node is then a button named `Show commit: <message>`, and the `<svg>` has `role="group"`.

- [ ] **Step 1: Write the failing tests**

Add `vi` to the `vitest` import, and add inside the top-level `describe`:

```tsx
  describe('commit selection', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'first', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
      },
      branches: { main: 'b' },
    })

    it('reports the clicked commit and the pointer position', () => {
      const onCommitSelect = vi.fn()
      render(
        <CommitGraph repoState={repo} interactive onCommitSelect={onCommitSelect} />,
      )

      fireEvent.click(screen.getByRole('button', { name: 'Show commit: first' }), {
        detail: 1,
        clientX: 30,
        clientY: 40,
      })

      expect(onCommitSelect).toHaveBeenCalledExactlyOnceWith('a', { x: 30, y: 40 })
    })

    it.each(['{Enter}', ' '])('selects the focused commit with "%s"', async (key) => {
      const user = userEvent.setup()
      const onCommitSelect = vi.fn()
      render(
        <CommitGraph repoState={repo} interactive onCommitSelect={onCommitSelect} />,
      )
      const node = screen.getByRole('button', { name: 'Show commit: second' })
      vi.spyOn(node.querySelector('circle')!, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(10, 20, 12, 12),
      )

      node.focus()
      await user.keyboard(key)

      expect(onCommitSelect).toHaveBeenCalledExactlyOnceWith('b', { x: 16, y: 26 })
    })

    it('exposes the graph as a group so its commit buttons are reachable', () => {
      render(<CommitGraph repoState={repo} interactive onCommitSelect={() => {}} />)
      expect(screen.getByRole('group', { name: 'Commit graph' })).toBeInTheDocument()
    })

    it.each([
      ['no callback', { interactive: true }],
      ['a non-interactive graph', { onCommitSelect: () => {} }],
    ])('stays a plain image with %s', (_label, props) => {
      render(<CommitGraph repoState={repo} {...props} />)
      expect(screen.getByRole('img', { name: 'Commit graph' })).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: /^Show commit/ }),
      ).not.toBeInTheDocument()
    })
  })
```

If jsdom does not define `DOMRect`, return
`{ left: 10, top: 20, width: 12, height: 12 } as DOMRect` instead.

- [ ] **Step 2: Run to verify they fail**

Run: `pnpm vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: the selection tests FAIL (no such button or group); the two "plain image" cases pass.

- [ ] **Step 3: Implement**

Update the imports and props:

```tsx
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'
import type { CommitId, RepoState } from '../../git-engine'
import type { GraphLabel, GraphNode } from './computeGraphLayout'

interface CommitGraphProps {
  repoState: RepoState
  interactive?: boolean
  /**
   * Makes each commit selectable by click, tap or keyboard. `anchor` is the
   * viewport point to show details beside. Needs `interactive`.
   */
  onCommitSelect?: (
    commitId: CommitId,
    anchor: { x: number; y: number },
  ) => void
}
```

(`GraphLabel` was already imported on its own line; replace that line.) Add above the component:

```tsx
function circleCenter(node: SVGGElement): { x: number; y: number } {
  const box = node.querySelector('circle')!.getBoundingClientRect()
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 }
}
```

Destructure the prop, and add this just before `const graphContent`:

```tsx
  const selectable = interactive && onCommitSelect !== undefined

  function selectionProps(node: GraphNode) {
    if (!interactive || !onCommitSelect) return {}
    return {
      className: 'commit-graph-node-button',
      role: 'button',
      tabIndex: 0,
      'aria-label': `Show commit: ${node.message}`,
      onClick: (event: ReactMouseEvent<SVGGElement>) => {
        // Assistive technology can trigger a click with no pointer position.
        const anchor =
          event.detail === 0
            ? circleCenter(event.currentTarget)
            : { x: event.clientX, y: event.clientY }
        onCommitSelect(node.commitId, anchor)
      },
      onKeyDown: (event: ReactKeyboardEvent<SVGGElement>) => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onCommitSelect(node.commitId, circleCenter(event.currentTarget))
      },
    }
  }
```

Then make three edits in the markup:

```tsx
          <g key={node.commitId} {...selectionProps(node)}>
```

```tsx
              // The HEAD pill is painted above every node, so it must not
              // swallow clicks meant for a commit underneath it.
              <g
                key={`head-${node.commitId}`}
                pointerEvents={selectable ? 'none' : undefined}
              >
```

(place that comment above the `return`), and on the `<svg>`:

```tsx
      role={selectable ? 'group' : 'img'}
```

Append to `CommitGraph.css`:

```css
.commit-graph-node-button {
  cursor: pointer;
  outline: none;
}

.commit-graph-viewport-dragging .commit-graph-node-button {
  cursor: grabbing;
}

.commit-graph-node-button .commit-graph-node-pill {
  transition: fill-opacity 0.12s ease;
}

.commit-graph-node-button:hover .commit-graph-node-pill {
  fill-opacity: 0.55;
}

.commit-graph-node-button:focus-visible .commit-graph-node-pill {
  stroke: var(--color-text-on-dark-strong);
  stroke-width: 2;
}
```

- [ ] **Step 4: Run to verify they pass**

Run: `pnpm vitest run src/components/CommitGraph`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add src/components/CommitGraph
git commit -m "feat: make commit graph nodes selectable"
```

---

### Task 4: Move the `Modal` close button to the top right

**Files:**
- Modify: `src/components/Modal/Modal.css`
- Test: `e2e/playground.spec.ts` (layout is not computed in jsdom)

**Interfaces:**
- Produces: no API or markup change. The button stays first in the DOM.

- [ ] **Step 1: Write the failing test**

Add inside the `Playground` describe block in `e2e/playground.spec.ts`:

```ts
  test('shows the file editor close button at the top right', async ({
    page,
  }) => {
    await page.goto('/playground')
    await page.getByRole('button', { name: '+ File' }).click()
    await page.getByLabel('New file name').fill('menu.txt')
    await page.getByLabel('New file name').press('Enter')
    await page.getByRole('button', { name: 'menu.txt' }).dblclick()

    const dialog = page.getByRole('dialog')
    const close = dialog.getByRole('button', { name: 'Close' })
    await expect
      .poll(async () => {
        const outer = (await dialog.boundingBox())!
        const button = (await close.boundingBox())!
        return outer.x + outer.width - (button.x + button.width)
      })
      .toBeLessThan(32)

    const title = (await dialog.getByRole('heading').boundingBox())!
    const button = (await close.boundingBox())!
    expect(button.y).toBeLessThan(title.y + title.height)
  })
```

- [ ] **Step 2: Run to verify it fails**

Run: `pnpm exec playwright test e2e/playground.spec.ts -g "top right"`
Expected: FAIL, the button sits far from the right edge.

- [ ] **Step 3: Implement**

In `Modal.css`, replace the `.modal-panel` rule and adjust the other three. Leave their remaining declarations as they are:

```css
.modal-panel {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-rows: auto minmax(0, 1fr);
  align-items: center;
  width: 100%;
  height: 100%;
  padding: var(--space-4);
  gap: var(--space-2);
}
```

- `.modal-close-button`: replace `align-self: flex-start;` with `grid-column: 2; grid-row: 1;`
- `.modal-title`: add `grid-column: 1; grid-row: 1; overflow-wrap: anywhere;`
- `.modal-body`: replace `flex: 1;` with `grid-column: 1 / -1; grid-row: 2; align-self: stretch;`

- [ ] **Step 4: Run to verify it passes**

Playwright reuses a preview server that is already running on port 4173, which would serve the old build. Stop one you started yourself first.

Run both at once; they are independent:

```bash
pnpm exec playwright test e2e/playground.spec.ts & e2e=$!
pnpm vitest run src/components/Modal src/components/FileExplorer & unit=$!
wait $e2e; e=$?; wait $unit; u=$?; echo "e2e=$e unit=$u"
```

Expected: `e2e=0 unit=0`.

- [ ] **Step 5: Commit**

```bash
git add src/components/Modal/Modal.css e2e/playground.spec.ts
git commit -m "feat: move the modal close button to the top right"
```

---

### Task 5: Popover placement

**Files:**
- Create: `src/components/CommitDetailPopover/placePopover.ts`
- Test: `src/components/CommitDetailPopover/placePopover.test.ts`

**Interfaces:**
- Produces: `Point { x: number; y: number }`, `Size { width: number; height: number }`, `Position { left: number; top: number }`, `placePopover(anchor: Point, size: Size, viewport: Size): Position`, `clampToViewport(position: Position, size: Size, viewport: Size): Position`.

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, it } from 'vitest'
import { clampToViewport, placePopover } from './placePopover'

const viewport = { width: 1000, height: 800 }
const size = { width: 300, height: 200 }

describe('placePopover', () => {
  it('prefers below and to the right of the anchor', () => {
    expect(placePopover({ x: 100, y: 100 }, size, viewport)).toEqual({
      left: 108,
      top: 108,
    })
  })

  it('flips left when the right side does not fit', () => {
    expect(placePopover({ x: 900, y: 100 }, size, viewport)).toEqual({
      left: 592,
      top: 108,
    })
  })

  it('flips above when below does not fit', () => {
    expect(placePopover({ x: 100, y: 700 }, size, viewport)).toEqual({
      left: 108,
      top: 492,
    })
  })

  it('stays inside a viewport too small for either side', () => {
    expect(
      placePopover({ x: 180, y: 300 }, { width: 344, height: 400 }, {
        width: 360,
        height: 640,
      }),
    ).toEqual({ left: 8, top: 232 })
  })
})

describe('clampToViewport', () => {
  it('keeps a position that already fits', () => {
    expect(clampToViewport({ left: 50, top: 60 }, size, viewport)).toEqual({
      left: 50,
      top: 60,
    })
  })

  it('moves only as far as needed when the content grows', () => {
    expect(
      clampToViewport({ left: 50, top: 500 }, { width: 300, height: 400 }, viewport),
    ).toEqual({ left: 50, top: 392 })
  })

  it('pins content larger than the viewport to the top-left margin', () => {
    expect(
      clampToViewport({ left: 50, top: 50 }, { width: 2000, height: 2000 }, viewport),
    ).toEqual({ left: 8, top: 8 })
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `pnpm vitest run src/components/CommitDetailPopover/placePopover.test.ts`
Expected: FAIL, cannot resolve `./placePopover`.

- [ ] **Step 3: Implement**

```ts
export interface Point {
  x: number
  y: number
}

export interface Size {
  width: number
  height: number
}

export interface Position {
  left: number
  top: number
}

/** Space between the anchor and the popover. */
const GAP = 8
/** Minimum space between the popover and the viewport's edges. */
const EDGE = 8

function clamp(start: number, length: number, available: number): number {
  return Math.max(EDGE, Math.min(start, available - EDGE - length))
}

function placeAxis(anchor: number, length: number, available: number): number {
  const after = anchor + GAP
  const before = anchor - GAP - length
  const fitsAfter = after + length <= available - EDGE
  const fitsBefore = before >= EDGE
  return clamp(
    fitsAfter || !fitsBefore ? after : before,
    length,
    available,
  )
}

/** Below and right of the anchor, flipping per axis when that doesn't fit. */
export function placePopover(
  anchor: Point,
  size: Size,
  viewport: Size,
): Position {
  return {
    left: placeAxis(anchor.x, size.width, viewport.width),
    top: placeAxis(anchor.y, size.height, viewport.height),
  }
}

/** Moves a position the minimum distance needed to stay on screen. */
export function clampToViewport(
  position: Position,
  size: Size,
  viewport: Size,
): Position {
  return {
    left: clamp(position.left, size.width, viewport.width),
    top: clamp(position.top, size.height, viewport.height),
  }
}
```

- [ ] **Step 4: Run to verify it passes**

Run: `pnpm vitest run src/components/CommitDetailPopover/placePopover.test.ts`
Expected: 7 passed.

- [ ] **Step 5: Commit**

```bash
git add src/components/CommitDetailPopover
git commit -m "feat: add popover placement helper"
```

---

### Task 6: `CommitDetailPopover`

**Files:**
- Create: `src/components/CommitDetailPopover/CommitHash.tsx`, `CommitDetailPopover.tsx`, `CommitDetailPopover.css`
- Modify: `src/test/setup.ts`
- Test: `src/components/CommitDetailPopover/CommitDetailPopover.test.tsx`

**Interfaces:**
- Consumes: `CommitFileChange` (Task 1); `placePopover`, `clampToViewport`, `Point` (Task 5); `GraphLabel` from `CommitGraph/computeGraphLayout`.
- Produces: default export `CommitDetailPopover` with props `{ isOpen: boolean; anchor: Point; onClose: () => void; commit: Commit; changes: CommitFileChange[]; parents: Commit[]; refs: GraphLabel[] }`. It expects a new `key` per opening, which resets the details and copy feedback.

- [ ] **Step 1: Add the jsdom stand-ins**

Append to `src/test/setup.ts`:

```ts
// jsdom has no Popover API. This stand-in covers opening, closing and the
// `toggle` event. It does not close on outside clicks or Escape, which the
// browser does natively: e2e/commit-details.spec.ts covers those. The inline
// `display` is for the same reason as the dialog's above.
if (!HTMLElement.prototype.togglePopover) {
  HTMLElement.prototype.togglePopover = function (
    this: HTMLElement,
    options?: boolean | TogglePopoverOptions,
  ): boolean {
    const wasOpen = this.dataset.testPopoverOpen === 'true'
    const force = typeof options === 'object' ? options.force : options
    const isOpen = force ?? !wasOpen
    this.dataset.testPopoverOpen = String(isOpen)
    this.style.display = isOpen ? '' : 'none'
    if (isOpen !== wasOpen) {
      this.dispatchEvent(
        Object.assign(new Event('toggle'), {
          oldState: wasOpen ? 'open' : 'closed',
          newState: isOpen ? 'open' : 'closed',
        }),
      )
    }
    return isOpen
  }
}

// jsdom computes no layout, so there is never a size change to report.
if (!window.ResizeObserver) {
  window.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
}
```

- [ ] **Step 2: Write the failing test**

```tsx
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Commit } from '../../git-engine'
import CommitDetailPopover from './CommitDetailPopover'

function commitOf(id: string, message: string, parents: string[] = []): Commit {
  return { id, message, parents, timestamp: 1, tree: {} }
}

const first = commitOf('hash-1', 'Open the cafe')
const second = commitOf('hash-2', 'Add specials', ['hash-1'])

function renderPopover(
  overrides: Partial<ComponentProps<typeof CommitDetailPopover>> = {},
) {
  const onClose = vi.fn()
  render(
    <CommitDetailPopover
      isOpen
      anchor={{ x: 10, y: 10 }}
      onClose={onClose}
      commit={second}
      changes={[{ path: 'specials.txt', status: 'added' }]}
      parents={[first]}
      refs={[]}
      {...overrides}
    />,
  )
  return { onClose }
}

function detailsElement(): HTMLDetailsElement {
  return screen.getByText('Details').closest('details')!
}

describe('CommitDetailPopover', () => {
  it('is a dialog named after the commit message, and takes focus', () => {
    renderPopover()
    expect(screen.getByRole('dialog', { name: 'Add specials' })).toHaveFocus()
  })

  it('is hidden when closed', () => {
    renderPopover({ isOpen: false })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('shows the labelled message, full hash and changed files', () => {
    renderPopover({
      changes: [
        { path: 'menu.txt', status: 'modified' },
        { path: 'old.txt', status: 'deleted' },
        { path: 'specials.txt', status: 'added' },
      ],
    })

    expect(screen.getByText('Commit message')).toBeVisible()
    expect(screen.getByText('Commit hash')).toBeVisible()
    expect(screen.getByText('hash-2')).toBeVisible()
    const files = screen.getByRole('list', { name: 'Changed files' })
    expect(
      within(files)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['menu.txtModified', 'old.txtDeleted', 'specials.txtAdded'])
  })

  it('says so when no files changed', () => {
    renderPopover({ changes: [] })
    expect(screen.getByText('No files changed.')).toBeInTheDocument()
  })

  it('starts with the details collapsed', () => {
    renderPopover()
    expect(detailsElement().open).toBe(false)
  })

  it('lists the parent commit and refs in the details', () => {
    renderPopover({
      refs: [
        { text: 'main', commitId: 'hash-2', kind: 'branch', lane: 0 },
        { text: 'HEAD', commitId: 'hash-2', kind: 'head', lane: 0 },
        { text: 'origin/main', commitId: 'hash-2', kind: 'remote-tracking', lane: 0 },
        { text: 'v1', commitId: 'hash-2', kind: 'tag', lane: 0 },
      ],
    })

    const details = detailsElement()
    expect(details).toHaveTextContent('Parent commit')
    expect(details).toHaveTextContent('Open the cafe')
    expect(details).toHaveTextContent('Hash hash-1')
    expect(details).toHaveTextContent('mainBranch')
    expect(details).toHaveTextContent('HEADYour current position')
    expect(details).toHaveTextContent('origin/mainRemote branch')
    expect(details).toHaveTextContent('v1Tag')
  })

  it('explains a first commit and a commit nothing points at', () => {
    renderPopover({ commit: first, parents: [], refs: [] })
    expect(detailsElement()).toHaveTextContent('None. This is the first commit.')
    expect(detailsElement()).toHaveTextContent('No branches or tags point here.')
  })

  it('says which parent a merge commit is compared with', () => {
    const side = commitOf('hash-3', 'Side work')
    renderPopover({
      commit: commitOf('hash-4', 'Merge side', ['hash-2', 'hash-3']),
      parents: [second, side],
    })
    expect(
      screen.getByText('Compared with the first parent, Add specials.'),
    ).toBeInTheDocument()
    expect(detailsElement()).toHaveTextContent('Parent commits')
    expect(detailsElement()).toHaveTextContent('Side work')
  })

  it('closes from the close button', async () => {
    const user = userEvent.setup()
    const { onClose } = renderPopover()
    await user.click(screen.getByRole('button', { name: 'Close' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('reports a close made by the browser', () => {
    const { onClose } = renderPopover()
    screen.getByRole('dialog').togglePopover(false)
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('closes when the window is resized or the page scrolls', () => {
    const { onClose } = renderPopover()
    fireEvent(window, new Event('resize'))
    fireEvent(window, new Event('scroll'))
    expect(onClose).toHaveBeenCalledTimes(2)
  })

  it('copies the full hash, then clears the confirmation', async () => {
    const user = userEvent.setup()
    renderPopover()

    await user.click(screen.getByRole('button', { name: 'Copy commit hash' }))

    expect(await navigator.clipboard.readText()).toBe('hash-2')
    expect(screen.getByRole('status')).toHaveTextContent('Copied')
    await waitFor(
      () => expect(screen.getByRole('status')).toBeEmptyDOMElement(),
      { timeout: 3000 },
    )
  })

  it('explains what to do when copying fails', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'))
    renderPopover()

    await user.click(screen.getByRole('button', { name: 'Copy commit hash' }))

    expect(await screen.findByText(/^Couldn't copy/)).toHaveTextContent(
      "Couldn't copy. Select the hash to copy it.",
    )
  })
})
```

- [ ] **Step 3: Run to verify it fails**

Run: `pnpm vitest run src/components/CommitDetailPopover`
Expected: FAIL, cannot resolve `./CommitDetailPopover`.

- [ ] **Step 4: Implement `CommitHash.tsx`**

```tsx
import { useEffect, useState } from 'react'
import type { CommitId } from '../../git-engine'

const COPIED_MS = 2000

const COPY_PATH =
  'M9 9h10a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1zM16 5V4a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1'
const CHECK_PATH = 'M5 12.5l4.5 4.5L19 7.5'

const STATUS_TEXT = {
  idle: '',
  copied: 'Copied',
  failed: "Couldn't copy. Select the hash to copy it.",
}

interface CommitHashProps {
  hash: CommitId
}

function CommitHash({ hash }: CommitHashProps) {
  const [copyState, setCopyState] = useState<keyof typeof STATUS_TEXT>('idle')

  useEffect(() => {
    if (copyState !== 'copied') return
    const timer = setTimeout(() => setCopyState('idle'), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copyState])

  async function handleCopy() {
    try {
      // `clipboard` is missing outside secure contexts; that lands in the
      // catch as well.
      await navigator.clipboard.writeText(hash)
      setCopyState('copied')
    } catch {
      setCopyState('failed')
    }
  }

  return (
    <>
      <div className="commit-detail-hash">
        <code className="commit-detail-code">{hash}</code>
        <button
          type="button"
          className="commit-detail-icon-button"
          aria-label="Copy commit hash"
          title="Copy commit hash"
          onClick={handleCopy}
        >
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              d={copyState === 'copied' ? CHECK_PATH : COPY_PATH}
            />
          </svg>
        </button>
      </div>
      <p role="status" className="commit-detail-copy-status">
        {STATUS_TEXT[copyState]}
      </p>
    </>
  )
}

export default CommitHash
```

- [ ] **Step 5: Implement `CommitDetailPopover.tsx`**

```tsx
import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import type {
  Commit,
  CommitFileChange,
  CommitFileChangeStatus,
} from '../../git-engine'
import type { GraphLabel, GraphLabelKind } from '../CommitGraph/computeGraphLayout'
import CommitHash from './CommitHash'
import { clampToViewport, placePopover } from './placePopover'
import type { Point, Position } from './placePopover'
import './CommitDetailPopover.css'

const STATUS_LABELS: Record<CommitFileChangeStatus, string> = {
  added: 'Added',
  modified: 'Modified',
  deleted: 'Deleted',
}

const REF_LABELS: Record<GraphLabelKind, string> = {
  branch: 'Branch',
  'remote-tracking': 'Remote branch',
  tag: 'Tag',
  head: 'Your current position',
}

interface CommitDetailPopoverProps {
  isOpen: boolean
  /** Viewport point to open beside. */
  anchor: Point
  onClose: () => void
  commit: Commit
  changes: CommitFileChange[]
  /** Resolved parent commits, first parent first. */
  parents: Commit[]
  refs: GraphLabel[]
}

/** Give it a new `key` per opening, so details and copy feedback start fresh. */
function CommitDetailPopover({
  isOpen,
  anchor,
  onClose,
  commit,
  changes,
  parents,
  refs,
}: CommitDetailPopoverProps) {
  const popoverRef = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const filesId = useId()

  useLayoutEffect(() => {
    const popover = popoverRef.current
    if (!popover) return
    if (!isOpen) {
      popover.togglePopover(false)
      return
    }

    // offsetWidth/offsetHeight ignore the opening scale animation.
    const size = () => ({
      width: popover.offsetWidth,
      height: popover.offsetHeight,
    })
    const viewport = () => ({
      width: document.documentElement.clientWidth,
      height: window.innerHeight,
    })
    let position: Position
    function moveTo(next: Position) {
      position = next
      popover!.style.left = `${next.left}px`
      popover!.style.top = `${next.top}px`
      popover!.style.transformOrigin = `${anchor.x - next.left}px ${anchor.y - next.top}px`
    }

    popover.togglePopover(true)
    moveTo(placePopover(anchor, size(), viewport()))
    popover.focus({ preventScroll: true })

    // Expanding the details makes the popover taller. Nudge it back on
    // screen, but never flip sides under the player's pointer.
    const observer = new ResizeObserver(() =>
      moveTo(clampToViewport(position, size(), viewport())),
    )
    observer.observe(popover)
    return () => observer.disconnect()
  }, [isOpen, anchor])

  // The browser also closes the popover itself: outside click, Escape, or
  // another popover opening.
  useEffect(() => {
    const popover = popoverRef.current
    if (!popover) return
    function handleToggle(event: Event) {
      if ((event as ToggleEvent).newState === 'closed') onClose()
    }
    popover.addEventListener('toggle', handleToggle)
    return () => popover.removeEventListener('toggle', handleToggle)
  }, [onClose])

  // The anchor stops lining up once the page moves. Element scrolling does
  // not bubble to window, so scrolling inside the popover keeps it open.
  useEffect(() => {
    if (!isOpen) return
    window.addEventListener('resize', onClose)
    window.addEventListener('scroll', onClose)
    return () => {
      window.removeEventListener('resize', onClose)
      window.removeEventListener('scroll', onClose)
    }
  }, [isOpen, onClose])

  return (
    <div
      ref={popoverRef}
      popover="auto"
      role="dialog"
      aria-labelledby={titleId}
      tabIndex={-1}
      className="commit-detail"
    >
      <div className="commit-detail-panel">
        <header className="commit-detail-header">
          <div className="commit-detail-heading">
            <p className="commit-detail-label">Commit message</p>
            <h2 id={titleId} className="commit-detail-title">
              {commit.message}
            </h2>
          </div>
          <button
            type="button"
            className="commit-detail-icon-button"
            aria-label="Close"
            title="Close"
            onClick={onClose}
          >
            <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
              <path
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                d="M6 6l12 12M18 6L6 18"
              />
            </svg>
          </button>
        </header>
        <div className="commit-detail-body">
          <section>
            <h3 className="commit-detail-label">Commit hash</h3>
            <CommitHash hash={commit.id} />
          </section>
          <section>
            <h3 id={filesId} className="commit-detail-label">
              Changed files
            </h3>
            {parents.length > 1 && (
              <p className="commit-detail-note">
                {`Compared with the first parent, ${parents[0].message}.`}
              </p>
            )}
            {changes.length === 0 ? (
              <p className="commit-detail-note">No files changed.</p>
            ) : (
              <ul aria-labelledby={filesId} className="commit-detail-list">
                {changes.map((change) => (
                  <li key={change.path} className="commit-detail-row">
                    <code className="commit-detail-code">{change.path}</code>
                    <span
                      className={`commit-detail-status commit-detail-status-${change.status}`}
                    >
                      {STATUS_LABELS[change.status]}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <details className="commit-detail-more">
            <summary className="commit-detail-more-header">Details</summary>
            <div className="commit-detail-more-body">
              <section>
                <h3 className="commit-detail-label">
                  {parents.length > 1 ? 'Parent commits' : 'Parent commit'}
                </h3>
                {parents.length === 0 ? (
                  <p className="commit-detail-note">
                    None. This is the first commit.
                  </p>
                ) : (
                  <ul className="commit-detail-list">
                    {parents.map((parent) => (
                      <li key={parent.id}>
                        <div>{parent.message}</div>
                        <div className="commit-detail-note">
                          {'Hash '}
                          <code className="commit-detail-code">{parent.id}</code>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
              <section>
                <h3 className="commit-detail-label">Pointing here</h3>
                {refs.length === 0 ? (
                  <p className="commit-detail-note">
                    No branches or tags point here.
                  </p>
                ) : (
                  <ul className="commit-detail-list">
                    {refs.map((ref) => (
                      <li
                        key={`${ref.kind}-${ref.text}`}
                        className="commit-detail-row"
                      >
                        <code className="commit-detail-code">{ref.text}</code>
                        <span className="commit-detail-status">
                          {REF_LABELS[ref.kind]}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </details>
        </div>
      </div>
    </div>
  )
}

export default CommitDetailPopover
```

- [ ] **Step 6: Implement `CommitDetailPopover.css`**

`.commit-detail` must not set `display`: that would override the browser's hiding of a closed popover. The flex layout belongs on the inner panel.

```css
.commit-detail {
  position: fixed;
  inset: auto;
  margin: 0;
  padding: 0;
  width: min(22rem, calc(100vw - 16px));
  border: 1px solid var(--color-border);
  border-radius: 0.75rem;
  color: var(--color-text);
  background: var(--color-surface);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);
  font-family: var(--font-ui);
  font-size: 0.875rem;
  overflow: hidden;

  opacity: 0;
  transform: scale(0.95);
  transition:
    opacity 180ms ease-out,
    transform 180ms ease-out,
    overlay 180ms ease-out allow-discrete,
    display 180ms ease-out allow-discrete;
}

.commit-detail:popover-open {
  opacity: 1;
  transform: scale(1);
}

@starting-style {
  .commit-detail:popover-open {
    opacity: 0;
    transform: scale(0.95);
  }
}

@media (prefers-reduced-motion: reduce) {
  .commit-detail {
    transition-duration: 1ms;
  }
}

/* Focus lands here only to move it into the card; the card itself is not a
   control, so it needs no ring. */
.commit-detail:focus {
  outline: none;
}

.commit-detail-panel {
  display: flex;
  flex-direction: column;
  max-height: 70vh;
}

.commit-detail-header {
  display: flex;
  align-items: flex-start;
  gap: var(--space-3);
  padding: var(--space-3) var(--space-4);
  border-bottom: 1px solid var(--color-border);
}

.commit-detail-heading {
  flex: 1;
  min-width: 0;
}

.commit-detail-label {
  margin: 0 0 var(--space-1);
  font-family: var(--font-ui);
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--color-text-muted);
}

.commit-detail-title {
  margin: 0;
  max-height: 6rem;
  overflow-y: auto;
  font-size: 1rem;
  overflow-wrap: anywhere;
}

.commit-detail-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
  min-height: 0;
  padding: var(--space-3) var(--space-4) var(--space-4);
  overflow-y: auto;
}

.commit-detail-icon-button {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  background: var(--color-surface);
  color: var(--color-text-muted);
  border: 1px solid var(--color-border);
  border-radius: 0.375rem;
  cursor: pointer;
  transition:
    color 0.12s ease,
    border-color 0.12s ease;
}

.commit-detail-icon-button:hover {
  color: var(--color-text);
  border-color: var(--color-accent-rail);
}

.commit-detail-hash {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.commit-detail-code {
  flex: 1;
  min-width: 0;
  font-family: var(--font-code);
  font-size: 0.8125rem;
  overflow-wrap: anywhere;
  user-select: text;
}

.commit-detail-copy-status,
.commit-detail-note {
  margin: 0;
  font-size: 0.8125rem;
  color: var(--color-text-muted);
}

.commit-detail-list {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  margin: 0;
  padding: 0;
  list-style: none;
}

.commit-detail-note + .commit-detail-list {
  margin-top: var(--space-2);
}

.commit-detail-row {
  display: flex;
  align-items: baseline;
  gap: var(--space-3);
}

.commit-detail-status {
  flex-shrink: 0;
  font-size: 0.8125rem;
  color: var(--color-text-muted);
}

.commit-detail-status-added,
.commit-detail-status-modified,
.commit-detail-status-deleted {
  padding-left: var(--space-2);
  border-left: 3px solid;
}

.commit-detail-status-added {
  border-left-color: var(--color-accent-growth);
}

.commit-detail-status-modified {
  border-left-color: var(--color-accent-dock);
}

.commit-detail-status-deleted {
  border-left-color: var(--color-accent-error);
}

/* Matches the command reference's collapsible sections. */
.commit-detail-more {
  flex-shrink: 0;
  border: 1px solid var(--color-border);
  border-left: 3px solid var(--color-border);
  border-radius: 0.375rem;
}

.commit-detail-more[open] {
  border-left-color: var(--color-accent-rail);
}

.commit-detail-more-header {
  display: flex;
  align-items: center;
  gap: var(--space-2);
  padding: var(--space-2) var(--space-3);
  border-radius: 0.25rem;
  font-weight: 600;
  cursor: pointer;
  list-style: none;
}

.commit-detail-more-header::-webkit-details-marker {
  display: none;
}

.commit-detail-more-header::before {
  content: '';
  flex-shrink: 0;
  width: 0.4rem;
  height: 0.4rem;
  border-right: 2px solid var(--color-text-muted);
  border-bottom: 2px solid var(--color-text-muted);
  transform: rotate(-45deg);
}

.commit-detail-more[open] > .commit-detail-more-header::before {
  transform: rotate(45deg);
}

.commit-detail-more-header:hover,
.commit-detail-more[open] > .commit-detail-more-header {
  background: var(--color-bg);
}

.commit-detail-more-body {
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
  padding: var(--space-3);
}
```

- [ ] **Step 7: Run to verify it passes**

Run both at once:

```bash
pnpm vitest run src/components/CommitDetailPopover src/components/Modal & unit=$!
pnpm exec tsc -b & types=$!
wait $unit; u=$?; wait $types; t=$?; echo "unit=$u types=$t"
```

Expected: `unit=0 types=0`.

- [ ] **Step 8: Commit**

```bash
git add src/components/CommitDetailPopover src/test/setup.ts
git commit -m "feat: add commit detail popover"
```

---

### Task 7: `InspectableCommitGraph` and page wiring

**Files:**
- Create: `src/components/InspectableCommitGraph/InspectableCommitGraph.tsx`, `InspectableCommitGraph.css`
- Modify: `src/routes/LessonPage.tsx`, `src/routes/PlaygroundPage.tsx`, `src/routes/DevCommitGraphPage.tsx`
- Modify: `src/routes/PlaygroundPage.test.tsx:58`, `src/routes/DevCommitGraphPage.test.tsx:31`, `e2e/playground.spec.ts:29`, `e2e/lessons/git-commit.spec.ts:8`
- Test: `src/components/InspectableCommitGraph/InspectableCommitGraph.test.tsx`

**Interfaces:**
- Consumes: `CommitGraph`'s `onCommitSelect` (Task 3), `CommitDetailPopover` (Task 6), `diffCommit` (Task 1), `Point` (Task 5).
- Produces: default export `InspectableCommitGraph` with props `{ repoState: RepoState }`.

- [ ] **Step 1: Write the failing test**

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { createEmptyRepo } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import InspectableCommitGraph from './InspectableCommitGraph'

const repo: RepoState = {
  ...createEmptyRepo(),
  commits: {
    c1: {
      id: 'c1',
      parents: [],
      message: 'Open the cafe',
      timestamp: 1,
      tree: { 'menu.txt': 'v1' },
    },
    c2: {
      id: 'c2',
      parents: ['c1'],
      message: 'Update menu',
      timestamp: 2,
      tree: { 'menu.txt': 'v2' },
    },
  },
  branches: { main: 'c2' },
}

const commitButton = (message: string) =>
  screen.getByRole('button', { name: `Show commit: ${message}` })

function detailsElement(): HTMLDetailsElement {
  return screen.getByText('Details').closest('details')!
}

describe('InspectableCommitGraph', () => {
  it('shows nothing until a commit is selected', () => {
    render(<InspectableCommitGraph repoState={repo} />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('opens the selected commit with its changes, parent and refs', async () => {
    const user = userEvent.setup()
    render(<InspectableCommitGraph repoState={repo} />)

    await user.click(commitButton('Update menu'))

    const dialog = screen.getByRole('dialog', { name: 'Update menu' })
    expect(dialog).toHaveTextContent('menu.txtModified')
    expect(dialog).toHaveTextContent('Hash c1')
    expect(dialog).toHaveTextContent('mainBranch')
  })

  it('replaces the open commit when another is selected', async () => {
    const user = userEvent.setup()
    render(<InspectableCommitGraph repoState={repo} />)

    await user.click(commitButton('Update menu'))
    await user.click(commitButton('Open the cafe'))

    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    expect(screen.getByRole('dialog', { name: 'Open the cafe' })).toBeInTheDocument()
  })

  it('closes when the open commit is clicked again, then reopens', async () => {
    const user = userEvent.setup()
    render(<InspectableCommitGraph repoState={repo} />)

    await user.click(commitButton('Update menu'))
    await user.click(commitButton('Update menu'))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(commitButton('Update menu'))
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('collapses the details again on reopening', async () => {
    const user = userEvent.setup()
    render(<InspectableCommitGraph repoState={repo} />)

    await user.click(commitButton('Update menu'))
    detailsElement().open = true
    await user.click(screen.getByRole('button', { name: 'Close' }))
    await user.click(commitButton('Update menu'))

    expect(detailsElement().open).toBe(false)
  })

  it('drops the popover when its commit no longer exists', async () => {
    const user = userEvent.setup()
    const { rerender } = render(<InspectableCommitGraph repoState={repo} />)
    await user.click(commitButton('Update menu'))

    rerender(<InspectableCommitGraph repoState={createEmptyRepo()} />)

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `pnpm vitest run src/components/InspectableCommitGraph`
Expected: FAIL, cannot resolve `./InspectableCommitGraph`.

- [ ] **Step 3: Implement the wrapper**

`InspectableCommitGraph.css`:

```css
/* Exists only to observe events; the graph keeps sizing against the page's
   own container. */
.inspectable-commit-graph {
  display: contents;
}
```

`InspectableCommitGraph.tsx`:

```tsx
import { useCallback, useRef, useState } from 'react'
import { diffCommit } from '../../git-engine'
import type { Commit, CommitId, RepoState } from '../../git-engine'
import CommitDetailPopover from '../CommitDetailPopover/CommitDetailPopover'
import type { Point } from '../CommitDetailPopover/placePopover'
import CommitGraph from '../CommitGraph/CommitGraph'
import { computeGraphLayout } from '../CommitGraph/computeGraphLayout'
import './InspectableCommitGraph.css'

interface Selection {
  commitId: CommitId
  anchor: Point
  /** Changes on every opening, so the popover's content starts fresh. */
  openCount: number
}

interface InspectableCommitGraphProps {
  repoState: RepoState
}

/** An interactive commit graph whose commits open a popover with their details. */
function InspectableCommitGraph({ repoState }: InspectableCommitGraphProps) {
  // Separate from isOpen so the content stays put while the close animates.
  const [selection, setSelection] = useState<Selection | null>(null)
  const [isOpen, setIsOpen] = useState(false)
  const openAtPressRef = useRef<CommitId | null>(null)

  const handleClose = useCallback(() => setIsOpen(false), [])

  function handleCommitSelect(commitId: CommitId, anchor: Point) {
    const openAtPress = openAtPressRef.current
    openAtPressRef.current = null
    // The browser has already closed the popover by the time a click arrives,
    // so without this, clicking the open commit would reopen it.
    if (commitId === openAtPress) {
      setIsOpen(false)
      return
    }
    setSelection((previous) => ({
      commitId,
      anchor,
      openCount: (previous?.openCount ?? 0) + 1,
    }))
    setIsOpen(true)
  }

  const commit: Commit | undefined = selection
    ? repoState.commits[selection.commitId]
    : undefined

  return (
    <div
      className="inspectable-commit-graph"
      onPointerDownCapture={() => {
        openAtPressRef.current = isOpen ? (selection?.commitId ?? null) : null
      }}
      onKeyDownCapture={() => {
        openAtPressRef.current = null
      }}
    >
      <CommitGraph
        repoState={repoState}
        interactive
        onCommitSelect={handleCommitSelect}
      />
      {selection && commit && (
        <CommitDetailPopover
          key={selection.openCount}
          isOpen={isOpen}
          anchor={selection.anchor}
          onClose={handleClose}
          commit={commit}
          changes={diffCommit(repoState, commit.id)}
          parents={commit.parents.map((id) => repoState.commits[id])}
          refs={computeGraphLayout(repoState).labels.filter(
            (label) => label.commitId === commit.id,
          )}
        />
      )}
    </div>
  )
}

export default InspectableCommitGraph
```

- [ ] **Step 4: Run to verify it passes**

Run: `pnpm vitest run src/components/InspectableCommitGraph`
Expected: 6 passed.

- [ ] **Step 5: Wire the pages**

In all three pages, replace the `CommitGraph` import with:

```tsx
import InspectableCommitGraph from '../components/InspectableCommitGraph/InspectableCommitGraph'
```

`LessonPage.tsx` and `PlaygroundPage.tsx`:

```tsx
      <InspectableCommitGraph repoState={repoState} />
```

`DevCommitGraphPage.tsx`:

```tsx
            <InspectableCommitGraph repoState={fixture.repoState} />
```

In the four test locations listed under **Files**, change the graph's role from `'img'` to `'group'`, for example:

```ts
const commitGraph = page.getByRole('group', { name: 'Commit graph' })
```

- [ ] **Step 6: Run the full unit suite, types and lint together**

```bash
pnpm test & unit=$!
pnpm exec tsc -b & types=$!
pnpm lint & lint=$!
wait $unit; u=$?; wait $types; t=$?; wait $lint; l=$?; echo "unit=$u types=$t lint=$l"
```

Expected: `unit=0 types=0 lint=0`.

- [ ] **Step 7: Commit**

```bash
git add src/components/InspectableCommitGraph src/routes e2e
git commit -m "feat: show commit details from the commit graph"
```

---

### Task 8: Real-browser coverage and docs

**Files:**
- Create: `e2e/commit-details.spec.ts`
- Modify: `CLAUDE.md`

**Interfaces:**
- Consumes: everything above, through `/playground`.

- [ ] **Step 1: Write the browser tests**

```ts
import { test, expect } from '@playwright/test'
import type { Locator, Page } from '@playwright/test'

async function run(page: Page, command: string) {
  const input = page.getByLabel('git command input')
  await input.fill(command)
  await input.press('Enter')
}

async function commitFile(page: Page, file: string, message: string) {
  await page.getByRole('button', { name: '+ File' }).click()
  await page.getByLabel('New file name').fill(file)
  await page.getByLabel('New file name').press('Enter')
  await run(page, `git add ${file}`)
  await run(page, `git commit -m "${message}"`)
}

/** A point on the commit's message, which is always over its node. */
async function pointOn(page: Page, message: string) {
  const text = page
    .getByRole('group', { name: 'Commit graph' })
    .getByText(message, { exact: true })
  const box = (await text.boundingBox())!
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

async function clickCommit(page: Page, message: string) {
  const point = await pointOn(page, message)
  await page.mouse.click(point.x, point.y)
  return point
}

/** Waits out the opening animation, which scales the measured box. */
async function settledBox(locator: Locator) {
  await expect(locator).toHaveCSS('opacity', '1')
  return (await locator.boundingBox())!
}

test.describe('Commit details', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/playground')
    await run(page, 'git init')
    await commitFile(page, 'menu.txt', 'First save')
    await commitFile(page, 'recipes.txt', 'Second save')
  })

  test('opens beside the clicked commit, inside the viewport', async ({
    page,
  }) => {
    const point = await clickCommit(page, 'Second save')
    const card = page.getByRole('dialog', { name: 'Second save' })
    await expect(card).toBeVisible()
    await expect(card).toContainText('recipes.txt')

    const box = await settledBox(card)
    const viewport = page.viewportSize()!
    expect(box.x).toBeGreaterThanOrEqual(0)
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width)
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)

    const gapX = Math.max(box.x - point.x, 0, point.x - (box.x + box.width))
    const gapY = Math.max(box.y - point.y, 0, point.y - (box.y + box.height))
    expect(gapX).toBeLessThanOrEqual(12)
    expect(gapY).toBeLessThanOrEqual(12)
  })

  test('dragging across a commit pans without opening it', async ({ page }) => {
    const transform = page.locator('.commit-graph-transform')
    const before = await transform.getAttribute('transform')
    const start = await pointOn(page, 'Second save')

    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x - 20, start.y, { steps: 5 })
    await page.mouse.up()

    await expect(transform).not.toHaveAttribute('transform', before!)
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })

  test('shows one commit at a time and closes on an outside click', async ({
    page,
  }) => {
    await clickCommit(page, 'Second save')
    const second = page.getByRole('dialog', { name: 'Second save' })
    await settledBox(second)
    await page.keyboard.press('Escape')
    await expect(second).toBeHidden()

    await clickCommit(page, 'First save')
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(page.getByRole('dialog', { name: 'First save' })).toBeVisible()

    await page.getByLabel('git command input').click()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(page.getByLabel('git command input')).toBeFocused()
  })

  test('replaces the open commit, and toggles it closed', async ({ page }) => {
    const older = await pointOn(page, 'First save')
    const newer = await pointOn(page, 'Second save')

    await page.mouse.click(newer.x, newer.y)
    const newerCard = page.getByRole('dialog', { name: 'Second save' })
    const box = await settledBox(newerCard)
    // The card opens 8px away from the click, so the clicked point is free.
    expect(newer.x < box.x || newer.y < box.y || newer.x > box.x + box.width).toBe(
      true,
    )
    await page.mouse.click(newer.x, newer.y)
    await expect(newerCard).toBeHidden()

    await page.mouse.click(older.x, older.y)
    await settledBox(page.getByRole('dialog', { name: 'First save' }))
    await page
      .getByRole('button', { name: 'Show commit: Second save' })
      .locator('circle')
      .click()
    await expect(page.getByRole('dialog')).toHaveCount(1)
    await expect(newerCard).toBeVisible()
  })

  test('opens from the keyboard and returns focus on Escape', async ({
    page,
  }) => {
    const node = page.getByRole('button', { name: 'Show commit: First save' })
    await node.focus()
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'First save' })).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(node).toBeFocused()
  })

  test('copies a hash that the terminal accepts', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await clickCommit(page, 'First save')
    await page.getByRole('button', { name: 'Copy commit hash' }).click()
    await expect(page.getByRole('status')).toHaveText('Copied')

    const input = page.getByLabel('git command input')
    await input.click()
    await input.pressSequentially('git checkout ')
    await input.press('ControlOrMeta+V')
    await input.press('Enter')

    await expect(page.locator('.terminal-history')).toContainText(
      'HEAD is now at',
    )
  })
})
```

If the card covers the other commit's circle in the replacement test, Playwright reports that the click was intercepted. In that case enlarge the viewport for that test with `test.use({ viewport: { width: 1600, height: 1000 } })`. Do not use `force: true`: it would hide a real overlap.

- [ ] **Step 2: Run them**

Run: `pnpm exec playwright test`
Expected: all pass. Playwright already runs its files and tests in parallel.

A failure here in clicking, dragging or closing is a real defect in Tasks 2, 3, 6 or 7: fix the component, not the test.

- [ ] **Step 3: Check by hand**

Use the project's `verify` skill to run the app, and check:

- light and dark themes, for both the card and the file editor's close button, at desktop and mobile widths
- the opening and closing animation, and that reduced motion removes it
- the mobile Graph tab, with touch
- expanding "Details" near the bottom of the window keeps the card on screen
- tabbing to a commit that is panned out of view does not shift the graph's layout
- `/dev/commit-graph` (dev server only): merge commits, and only one card open across graphs

- [ ] **Step 4: Update `CLAUDE.md`**

Add before the "Current known gaps" heading:

```markdown
**Issue #76 (commit details) is also closed.** Selecting a commit in an interactive graph, by click, tap or keyboard, opens a card beside it with the message, full hash (with a copy button) and the files changed relative to `parents[0]`; parents and refs sit in a "Details" section that starts collapsed. `diffCommit` (git-engine, read-only) computes the changes. `CommitGraph` only reports the selection through an optional `onCommitSelect(commitId, anchor)`, which also turns nodes into buttons and the `<svg>` from `role="img"` into `role="group"`. `src/components/InspectableCommitGraph/` joins it to `src/components/CommitDetailPopover/` and is what `LessonPage`, `PlaygroundPage` and `DevCommitGraphPage` render; `WhatIsGitPage` still uses plain `CommitGraph`. The card uses the native Popover API rather than `Modal`, so outside clicks, Escape and one-at-a-time come from the browser; jsdom has none of that, so `e2e/commit-details.spec.ts` covers it. Graph panning captures the pointer only after 4px of movement: capturing on press sends the click to the viewport instead of the commit. `Modal`'s close button also moved to the top right. Design spec: `docs/superpowers/specs/2026-08-07-commit-detail-modal-design.md`; plan: `docs/superpowers/plans/2026-12-24-commit-detail-popover.md`.
```

In "Current known gaps", delete the **#76** bullet.

- [ ] **Step 5: Run everything one last time**

The unit suite, types and lint don't depend on each other, so run them together. Run Playwright after them: it does its own build and would compete for the CPU.

```bash
pnpm test & unit=$!
pnpm exec tsc -b & types=$!
pnpm lint & lint=$!
wait $unit; u=$?; wait $types; t=$?; wait $lint; l=$?; echo "unit=$u types=$t lint=$l"
pnpm exec playwright test
```

Expected: `unit=0 types=0 lint=0`, then all browser tests pass.

- [ ] **Step 6: Commit**

```bash
git add e2e/commit-details.spec.ts
git commit -m "test: cover commit details in a real browser"
git add CLAUDE.md
git commit -m "docs: record commit details in CLAUDE.md"
```
