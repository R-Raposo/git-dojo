# Commit Graph Node Pill Background Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give each commit node in `CommitGraph` a rounded-capsule ("pill") background behind its circle + commit message, tinted with the color of the lane (branch) it's on.

**Architecture:** Purely a rendering change inside `src/components/CommitGraph/CommitGraph.tsx` and `CommitGraph.css`. One new `<rect>` per commit node, sized via a character-count width estimate (no DOM text measurement — `computeGraphLayout.ts` stays a pure function with no pixel/font knowledge, unchanged by this work), painted behind the existing circle + message text. One CSS/token change so the message text reads clearly against the tinted fill.

**Tech Stack:** React + TypeScript, inline SVG, Vitest + React Testing Library.

## Global Constraints

- Pill color is `laneColor(node.lane)` — the same function/value already used for the node's circle fill and its incoming edge's stroke. No new color concept.
- Pill fill opacity is `0.35` (design doc's chosen "bold fill" option).
- Pill shape is a true capsule: `rx` = half the pill's height, not an arbitrary rounded-rect radius.
- Pill wraps the node circle + commit message text ONLY. Ref labels (branch/HEAD/tag, rendered to the node's left) stay outside the pill, unstyled.
- Applies unconditionally everywhere `CommitGraph` renders a node — no new prop, no opt-out.
- `computeGraphLayout.ts` is not modified by this plan.
- Design doc: `docs/superpowers/specs/2026-08-06-commit-graph-node-pill-design.md`.

---

### Task 1: Add the node pill background

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.tsx`
- Modify: `src/components/CommitGraph/CommitGraph.css`
- Modify: `src/index.css`
- Test: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Consumes: `laneColor(lane: number): string` (existing, `CommitGraph.tsx`), `NODE_RADIUS`/`LABEL_GAP` (existing constants, `CommitGraph.tsx`), `nodeX(lane: number): number` / `nodeY(row: number, topOffset: number): number` (existing, `CommitGraph.tsx`), `GraphNode.lane: number` / `GraphNode.message: string` (existing, `computeGraphLayout.ts`).
- Produces: `pillX(x: number): number`, `pillY(y: number): number`, `pillWidth(message: string): number`, `pillHeight(): number` — new functions in `CommitGraph.tsx`, not exported (module-private, same convention as the existing `nodeX`/`nodeY`).

- [ ] **Step 1: Write the failing tests**

Add these `it` blocks inside the existing `describe('CommitGraph', ...)` in `src/components/CommitGraph/CommitGraph.test.tsx`, right after the `'marks a two-parent commit node as a merge junction'` test (around line 177, before the `repoWithOneCommit` helper):

```tsx
  it('renders a pill background behind each node, tinted with its lane color', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const pill = container.querySelector('.commit-graph-node-pill')
    const circle = container.querySelector('circle.commit-graph-node')
    expect(pill).not.toBeNull()
    expect(pill!.getAttribute('fill')).toBe(circle!.getAttribute('fill'))
    expect(pill!.getAttribute('fill-opacity')).toBe('0.35')
  })

  it('renders the pill as a true capsule (rx = half its height)', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const pill = container.querySelector('.commit-graph-node-pill')!
    const height = Number(pill.getAttribute('height'))
    const rx = Number(pill.getAttribute('rx'))
    expect(rx).toBeCloseTo(height / 2)
  })

  it('sizes the pill wider for a longer commit message', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'short', timestamp: 1, tree: {} },
        b: {
          id: 'b',
          parents: ['a'],
          message: 'a much, much longer commit message than the other one',
          timestamp: 2,
          tree: {},
        },
      },
      branches: { main: 'b' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const pills = Array.from(container.querySelectorAll('.commit-graph-node-pill'))
    expect(pills).toHaveLength(2)
    const widths = pills.map((pill) => Number(pill.getAttribute('width')))
    expect(Math.max(...widths)).toBeGreaterThan(Math.min(...widths))
  })

  it('renders the pill before the node circle in DOM order, so it paints behind it', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const group = container.querySelector('g')!
    const children = Array.from(group.children)
    const pillIndex = children.findIndex((el) =>
      el.classList.contains('commit-graph-node-pill'),
    )
    const circleIndex = children.findIndex((el) => el.tagName === 'circle')
    expect(pillIndex).toBeGreaterThanOrEqual(0)
    expect(pillIndex).toBeLessThan(circleIndex)
  })

  it('does not change merge-commit node styling', () => {
    const repo = repoWith({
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
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(container.querySelector('circle.commit-graph-node-merge')).not.toBeNull()
    expect(container.querySelectorAll('.commit-graph-node-pill')).toHaveLength(4)
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: FAIL — the 5 new tests fail because `.commit-graph-node-pill` doesn't exist yet (the other, pre-existing tests in the file still pass).

- [ ] **Step 3: Add the pill sizing constants and helper functions**

In `src/components/CommitGraph/CommitGraph.tsx`, immediately after the existing constants block (after the `LABEL_MARGIN` constant, i.e. right before the `function nodeX(lane: number): number {` declaration), add:

```ts
const PILL_PAD_X = 8
const PILL_PAD_Y = 4
// Rendered text width can't be measured here (computeGraphLayout is a pure
// function with no DOM access, and CommitGraph doesn't measure rendered
// text elsewhere either) — .commit-graph-message is monospace, so estimate
// width from character count. This slightly over/under-estimates real
// glyph width depending on the browser's font metrics, but always errs
// toward fully covering the text rather than clipping it.
const CHAR_WIDTH_ESTIMATE = 6.5

function pillX(x: number): number {
  return x - NODE_RADIUS - PILL_PAD_X
}

function pillY(y: number): number {
  return y - NODE_RADIUS - PILL_PAD_Y
}

function pillWidth(message: string): number {
  return NODE_RADIUS * 2 + PILL_PAD_X * 2 + LABEL_GAP + message.length * CHAR_WIDTH_ESTIMATE
}

function pillHeight(): number {
  return NODE_RADIUS * 2 + PILL_PAD_Y * 2
}
```

- [ ] **Step 4: Render the pill rect as the first child of each node's `<g>`**

In `src/components/CommitGraph/CommitGraph.tsx`, find the per-node rendering block (inside `layout.nodes.map(...)`, currently starting with `<g key={node.commitId}>` immediately followed by `<circle`). Add the new `<rect>` as the very first child, before the existing `<circle>`:

```tsx
          <g key={node.commitId}>
            <rect
              className="commit-graph-node-pill"
              x={pillX(x)}
              y={pillY(y)}
              width={pillWidth(node.message)}
              height={pillHeight()}
              rx={pillHeight() / 2}
              fill={laneColor(node.lane)}
              fillOpacity={0.35}
            />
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

(Everything after the `<circle>` — the message `<text>` and the labels `.map(...)` — stays exactly as it already is; only the new `<rect>` is inserted above the `<circle>`.)

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm exec vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: PASS — all tests in the file, including the 5 new ones.

- [ ] **Step 6: Bump the message text color for contrast against the tinted pill**

In `src/index.css`, find the `:root` block's existing `--color-text-on-dark: #c9d1d9;` line (near the top, alongside `--color-surface-dark`) and add a new token directly after it:

```css
  --color-text-on-dark: #c9d1d9;
  --color-text-on-dark-strong: #f0f6fc;
```

In `src/components/CommitGraph/CommitGraph.css`, change the `.commit-graph-message` rule's `fill`:

```css
.commit-graph-message {
  fill: var(--color-text-on-dark-strong);
  font-family: var(--font-code);
  font-size: 0.7rem;
}
```

- [ ] **Step 7: Run the full test suite and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS — all test files, including `CommitGraph.test.tsx`.

Run: `pnpm exec tsc -b`
Expected: no output (clean).

- [ ] **Step 8: Manual visual check**

Run: `pnpm dev`, open the printed local URL, navigate to `/playground` (or any lesson under `/learn`), and run a couple of `git commit`/`git branch`/`git checkout` commands in the Terminal to produce a small multi-branch graph. Confirm: each node has a visible tinted capsule behind its circle + message, colored to match that lane; ref labels (branch/HEAD names) to the left of nodes are NOT wrapped by any pill; message text is readable against the tint; a merge commit (if you create one) still shows its extra stroke ring unaffected. Stop the dev server (Ctrl+C) when done.

- [ ] **Step 9: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.tsx src/components/CommitGraph/CommitGraph.css src/components/CommitGraph/CommitGraph.test.tsx src/index.css
git commit -m "feat: add a lane-colored pill background behind commit graph nodes"
```
