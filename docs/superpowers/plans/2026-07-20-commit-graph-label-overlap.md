# Commit Graph Label Overlap Fix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix GitHub issue #35 — when 2+ branches diverge at the same commit depth, their commit-message and ref-label text overlaps into unreadable text in the `CommitGraph` SVG.

**Architecture:** `computeGraphLayout.ts` currently assigns every node a `depth` (longest path from a root) and uses `depth` directly as the vertical row, so nodes on different lanes that share a depth are drawn on the same horizontal row — with only 48px of horizontal lane spacing, their unbounded-width text runs collide. The fix (issue's "Option 1") gives every node its own vertical row: nodes still get a `depth` (kept for lane-claiming/tie-break semantics) but rows are now assigned per-node, so two nodes sharing a depth get **consecutive rows** (ordered by lane) instead of sharing one. This eliminates horizontal crowding entirely — no lane-width or text-measurement logic needed — at the cost of taller graphs when history has diverged.

**Tech Stack:** TypeScript, React, Vitest, @testing-library/react (existing stack, no new dependencies).

## Global Constraints

- Do not change `GraphNode.lane` assignment behavior or `GraphLayout.laneCount` — existing lane-assignment tests must keep passing unmodified.
- Do not change the `nodes` array's existing sort order (depth desc, then commit id) — only tests asserting `row` values are new/updated; order-dependent tests must stay green.
- `CommitGraph.tsx` and `computeGraphLayout.ts` are the only files in scope; `CommitGraph.css` needs no changes (label stacking on a shared commit already handles the "multiple labels, one node" case via per-label vertical offset — out of scope here).

---

### Task 1: Add per-node `row` to `computeGraphLayout`

**Files:**
- Modify: `src/components/CommitGraph/computeGraphLayout.ts`
- Test: `src/components/CommitGraph/computeGraphLayout.test.ts`

**Interfaces:**
- Consumes: nothing new — same `RepoState` input as today.
- Produces: `GraphNode.row: number` (unique per node, 0-indexed, 0 = topmost/newest) and `GraphLayout.rowCount: number` (total rows = `nodes.length`, since every node now owns a distinct row). `GraphNode.depth` and `GraphLayout.maxDepth` are unchanged and still present — Task 2 will stop using `maxDepth` for vertical layout but the field itself stays.

- [ ] **Step 1: Write the failing tests**

Update the existing "returns an empty layout" test to expect the new `rowCount` field, and the existing "lays out a linear history" test to expect a `row` on each node (in a single-lane linear history, `row` equals `depth`'s reverse-rank, i.e. matches the existing node order exactly: newest first is row 0):

```typescript
// in computeGraphLayout.test.ts, replace the two existing test bodies:

  it('returns an empty layout for a repo with no commits', () => {
    const layout = computeGraphLayout(repoWith({}))
    expect(layout).toEqual({
      nodes: [],
      edges: [],
      labels: [],
      laneCount: 0,
      maxDepth: 0,
      rowCount: 0,
    })
  })

  it('lays out a linear history in a single lane, newest first', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
        c: { id: 'c', parents: ['b'], message: 'third', timestamp: 3, tree: {} },
      },
      branches: { main: 'c' },
      head: { type: 'branch', branchName: 'main' },
    })

    const layout = computeGraphLayout(repo)

    expect(layout.laneCount).toBe(1)
    expect(layout.maxDepth).toBe(2)
    expect(layout.rowCount).toBe(3)
    expect(layout.nodes).toEqual([
      { commitId: 'c', message: 'third', parents: ['b'], lane: 0, depth: 2, row: 0 },
      { commitId: 'b', message: 'second', parents: ['a'], lane: 0, depth: 1, row: 1 },
      { commitId: 'a', message: 'root', parents: [], lane: 0, depth: 0, row: 2 },
    ])
    expect(layout.edges).toEqual([
      { childId: 'c', parentId: 'b' },
      { childId: 'b', parentId: 'a' },
    ])
  })
```

Add a brand-new test proving the actual bug fix — 3 branches diverging at the same depth, with realistically long commit messages and branch names, must each land on a distinct row:

```typescript
  it('gives same-depth diverging branches distinct, non-overlapping rows', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: {
          id: 'b',
          parents: ['a'],
          message: 'Update the weekend specials board copy',
          timestamp: 2,
          tree: {},
        },
        c: {
          id: 'c',
          parents: ['a'],
          message: 'Dial in the espresso timing',
          timestamp: 2,
          tree: {},
        },
        d: {
          id: 'd',
          parents: ['a'],
          message: 'Bump the price of the seasonal latte',
          timestamp: 2,
          tree: {},
        },
      },
      branches: { 'weekend-menu': 'b', 'recipes-update': 'c', 'price-hike': 'd' },
      head: { type: 'branch', branchName: 'weekend-menu' },
    })

    const layout = computeGraphLayout(repo)
    const byId = Object.fromEntries(layout.nodes.map((n) => [n.commitId, n]))

    // b, c, d all sit at the same depth (1) — each must still get its own row.
    expect(byId.b.depth).toBe(byId.c.depth)
    expect(byId.c.depth).toBe(byId.d.depth)
    const rows = [byId.b.row, byId.c.row, byId.d.row]
    expect(new Set(rows).size).toBe(3)

    // root 'a' is the oldest commit, so it must own the very last row.
    expect(byId.a.row).toBe(3)
    expect(layout.rowCount).toBe(4)
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/components/CommitGraph/computeGraphLayout.test.ts`
Expected: FAIL — `rowCount`/`row` are `undefined` (property doesn't exist yet), and the empty-layout/linear-history `toEqual` assertions fail on the extra expected fields.

- [ ] **Step 3: Implement row assignment**

In `src/components/CommitGraph/computeGraphLayout.ts`, add `row` to the `GraphNode` interface and `rowCount` to `GraphLayout`:

```typescript
export interface GraphNode {
  commitId: CommitId
  message: string
  parents: CommitId[]
  lane: number
  depth: number
  row: number
}
```

```typescript
export interface GraphLayout {
  nodes: GraphNode[]
  edges: GraphEdge[]
  labels: GraphLabel[]
  laneCount: number
  maxDepth: number
  rowCount: number
}
```

Immediately before the existing `const nodes: GraphNode[] = orderedByDepthDesc(reachable).map(...)` block, insert row assignment:

```typescript
  // Row assignment: each node's vertical position. Nodes sharing a depth
  // (e.g. branches that have diverged but not yet merged) each get their
  // own consecutive row, ordered by lane, instead of sharing a row — two
  // nodes on the same row had their unbounded-width message/label text
  // collide horizontally regardless of lane spacing (issue #35).
  const rowOrder = [...reachable].sort(
    (a, b) => depthOf(b) - depthOf(a) || lanes.get(a)! - lanes.get(b)!,
  )
  const rows = new Map<CommitId, number>()
  rowOrder.forEach((id, index) => rows.set(id, index))
```

Then update the `nodes` construction to include `row`:

```typescript
  const nodes: GraphNode[] = orderedByDepthDesc(reachable).map((id) => {
    const commit = commits[id]
    return {
      commitId: id,
      message: commit.message,
      parents: commit.parents,
      lane: lanes.get(id)!,
      depth: depthOf(id),
      row: rows.get(id)!,
    }
  })
```

And update the final return statement to include `rowCount`:

```typescript
  return {
    nodes,
    edges,
    labels,
    laneCount: nextLane,
    maxDepth: nodes.reduce((max, node) => Math.max(max, node.depth), 0),
    rowCount: nodes.length,
  }
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/components/CommitGraph/computeGraphLayout.test.ts`
Expected: PASS — all tests in the file, including the two updated ones and the new same-depth-rows test.

- [ ] **Step 5: Run the full test suite to check for unrelated regressions**

Run: `pnpm vitest run`
Expected: PASS — no other test file references `GraphNode`/`GraphLayout` shape (confirmed via grep before writing this plan), so nothing outside this file's tests should be affected.

- [ ] **Step 6: Commit**

```bash
git add src/components/CommitGraph/computeGraphLayout.ts src/components/CommitGraph/computeGraphLayout.test.ts
git commit -m "fix: give same-depth graph nodes distinct rows to prevent label overlap"
```

---

### Task 2: Use `row`/`rowCount` for vertical layout in `CommitGraph`

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.tsx`
- Test: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Consumes: `GraphNode.row` and `GraphLayout.rowCount` from Task 1.
- Produces: no new exports — `CommitGraph` remains a default-exported component with the same `CommitGraphProps` (`{ repoState: RepoState }`).

- [ ] **Step 1: Write the failing test**

Add a test asserting that nodes sharing a depth render at visually distinct `cy` (circle center y) coordinates, spaced by a full row height — this is the DOM-level proof that the overlap is gone (jsdom doesn't do real text layout/measurement, so this is the correct level to assert at, per the issue's acceptance criteria: "asserting on layout output (positions/widths), not just the SVG rendering"):

```typescript
  it('places same-depth diverging branches on visually distinct rows', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: {
          id: 'b',
          parents: ['a'],
          message: 'Update the weekend specials board copy',
          timestamp: 2,
          tree: {},
        },
        c: {
          id: 'c',
          parents: ['a'],
          message: 'Dial in the espresso timing',
          timestamp: 2,
          tree: {},
        },
        d: {
          id: 'd',
          parents: ['a'],
          message: 'Bump the price of the seasonal latte',
          timestamp: 2,
          tree: {},
        },
      },
      branches: { 'weekend-menu': 'b', 'recipes-update': 'c', 'price-hike': 'd' },
      head: { type: 'branch', branchName: 'weekend-menu' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const circles = Array.from(container.querySelectorAll('circle'))
    expect(circles).toHaveLength(4)
    const centerYs = circles.map((circle) => Number(circle.getAttribute('cy')))
    // Every node gets its own row now, so all four y-coordinates are unique.
    expect(new Set(centerYs).size).toBe(4)
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: FAIL — with the current `depth`-based `nodeY`, `b`, `c`, and `d` share the same depth and so render at the same `cy`, giving only 2 unique values instead of 4.

- [ ] **Step 3: Switch vertical layout from depth to row**

In `src/components/CommitGraph/CommitGraph.tsx`, replace the `nodeY` helper (it no longer needs `maxDepth`):

```typescript
function nodeY(row: number): number {
  return MARGIN + row * ROW_HEIGHT
}
```

Update the `height` calculation to use `rowCount` instead of `maxDepth`:

```typescript
  const height = MARGIN * 2 + layout.rowCount * ROW_HEIGHT
```

Update every `nodeY(...)` call site to pass `row` instead of `(depth, maxDepth)`:

```typescript
      {layout.edges.map((edge) => {
        const child = nodesById.get(edge.childId)!
        const parent = nodesById.get(edge.parentId)!
        return (
          <line
            key={`${edge.childId}-${edge.parentId}`}
            className="commit-graph-edge"
            x1={nodeX(child.lane)}
            y1={nodeY(child.row)}
            x2={nodeX(parent.lane)}
            y2={nodeY(parent.row)}
            stroke={laneColor(parent.lane)}
          />
        )
      })}
      {layout.nodes.map((node) => {
        const x = nodeX(node.lane)
        const y = nodeY(node.row)
```

(The rest of the per-node rendering body — circle, message `<text>`, label stacking loop — is unchanged; it already reads `x`/`y` from local variables.)

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: PASS — all tests in the file, including the new one.

- [ ] **Step 5: Run the full test suite**

Run: `pnpm vitest run`
Expected: PASS.

- [ ] **Step 6: Type-check and lint**

Run: `pnpm tsc --noEmit && pnpm lint`
Expected: no errors — confirms no leftover reference to the old two-argument `nodeY(depth, maxDepth)` signature or unused `maxDepth` import/variable.

- [ ] **Step 7: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.tsx src/components/CommitGraph/CommitGraph.test.tsx
git commit -m "fix: render commit graph rows by row index instead of shared depth"
```

---

### Task 3: Manual verification against the lessons that surfaced the bug

**Files:** none (manual browser verification only, per issue #35's acceptance criteria).

- [ ] **Step 1: Start the dev server**

Run: `pnpm dev` (background)

- [ ] **Step 2: Verify `/world/world-2/lesson/git-merge`**

Load the lesson in a browser. Confirm the walkthrough starting state (three branches — `recipes-update`, `weekend-menu`, `price-hike` — all splitting off `main`) now renders with all three commit messages and all three branch labels fully legible, each on its own row, with no overlapping text.

- [ ] **Step 3: Spot-check `/world/world-3/lesson/git-pull`**

Load the lesson and confirm the `origin/main` remote-tracking label next to `main`/`HEAD` on the same commit is still legible (this was already handled by the existing per-label vertical-offset stacking, unaffected by this change — this step is confirming no regression, not implementing a fix).

- [ ] **Step 4: Stop the dev server**

Stop the background `pnpm dev` process once verification is complete.

---

## Self-Review Notes

- **Spec coverage:** Issue #35's acceptance criteria are: (1) git-merge lesson graph fully legible — Task 3, Step 2; (2) layout tests on a 3+ same-depth-branch fixture with realistic message/label lengths, asserting positions not just rendering — Task 1 Step 1 (`computeGraphLayout.test.ts`) and Task 2 Step 1 (`CommitGraph.test.tsx`); (3) git-pull remote-tracking label spot-check — Task 3, Step 3. All covered.
- **Placeholder scan:** none found — every step has concrete code or an exact command.
- **Type consistency:** `GraphNode.row`, `GraphLayout.rowCount`, and `nodeY(row: number)` are named and typed consistently between Task 1 (producer) and Task 2 (consumer).
