# Commit Graph Visualization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the commit-graph visualization component (GitHub issue #5) — an SVG component that renders a `RepoState`'s commits, parent-link edges, and branch/HEAD/remote-tracking labels, reused across all future lessons.

**Architecture:** Split into a pure layout function (`computeGraphLayout`) that turns a `RepoState` into positioned nodes/edges/labels, and a thin React component (`CommitGraph`) that renders that layout as SVG. This mirrors the repo's existing split between pure `git-engine`/`command-parser` logic and dumb React components (e.g. `Terminal` + `parseCommand`/`executeCommand`), and keeps the hardest part (lane assignment for branches/merges) independently unit-testable without any DOM.

**Tech Stack:** React 19 + TypeScript (strict), hand-rolled SVG (no charting/graph library — none exists in `package.json` and none is needed for this scope), Vitest + React Testing Library.

## Global Constraints

- No new npm dependencies — plain SVG elements, styled with a plain `.css` file imported directly (matches `Terminal.css` / `Terminal.tsx` convention, not CSS modules).
- New files live in `src/components/CommitGraph/`, matching the existing `src/components/Terminal/` and `src/components/WorkingDirectoryEditor/` layout (component + `.css` + colocated `.test.tsx`).
- Import `RepoState` and related types from the `../../git-engine` barrel (`src/git-engine/index.ts`), not from `types.ts` directly.
- This component is presentation-only: it takes a `RepoState` and renders it. No callbacks, no internal repo mutation — it does not talk to `command-parser` or own any state.
- Fixtures for tests are hand-written `RepoState` object literals (per issue #5's acceptance criteria: "fixed engine-state fixtures"), not produced by running commands — `branch`/`checkout`/`merge` engine operations (issue #16) don't exist yet, so multi-branch/merge states can only be constructed as literals right now.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Every command below must be prefixed:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`
- Follow existing repo conventions: named function components (`function CommitGraph(...)`) with a `export default` at the bottom, matching `Terminal.tsx`/`WorkingDirectoryEditor.tsx`.

---

## Task 1: `computeGraphLayout` — linear history (depth, single lane, branch/HEAD labels)

**Files:**
- Create: `src/components/CommitGraph/computeGraphLayout.ts`
- Test: `src/components/CommitGraph/computeGraphLayout.test.ts`

**Interfaces:**
- Produces (consumed by Task 2, 3, 4):
  ```ts
  export type GraphLabelKind = 'branch' | 'head' | 'remote-tracking'

  export interface GraphNode {
    commitId: CommitId
    message: string
    parents: CommitId[]
    lane: number
    depth: number
  }

  export interface GraphEdge {
    childId: CommitId
    parentId: CommitId
  }

  export interface GraphLabel {
    text: string
    commitId: CommitId
    kind: GraphLabelKind
    lane: number
  }

  export interface GraphLayout {
    nodes: GraphNode[]
    edges: GraphEdge[]
    labels: GraphLabel[]
    laneCount: number
    maxDepth: number
  }

  export function computeGraphLayout(repoState: RepoState): GraphLayout
  ```
- `depth` is the longest path from a root commit (root = 0). `nodes` are sorted newest-first (depth descending, commit id ascending as a deterministic tie-breaker). `edges` are child → parent pairs, one per parent (so a merge commit produces two edges). `lane` is an integer column index (color/positioning is entirely the rendering component's job — this function only assigns integers).

- [ ] **Step 1: Write the failing tests**

Create `src/components/CommitGraph/computeGraphLayout.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { computeGraphLayout } from './computeGraphLayout'
import type { RepoState } from '../../git-engine'

function repoWith(overrides: Partial<RepoState>): RepoState {
  return {
    commits: {},
    branches: {},
    head: { type: 'branch', branchName: 'main' },
    workingDirectory: {},
    stagingArea: {},
    remotes: {},
    remoteTrackingBranches: {},
    ...overrides,
  }
}

describe('computeGraphLayout', () => {
  it('returns an empty layout for a repo with no commits', () => {
    const layout = computeGraphLayout(repoWith({}))
    expect(layout).toEqual({
      nodes: [],
      edges: [],
      labels: [],
      laneCount: 0,
      maxDepth: 0,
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
    expect(layout.nodes).toEqual([
      { commitId: 'c', message: 'third', parents: ['b'], lane: 0, depth: 2 },
      { commitId: 'b', message: 'second', parents: ['a'], lane: 0, depth: 1 },
      { commitId: 'a', message: 'root', parents: [], lane: 0, depth: 0 },
    ])
    expect(layout.edges).toEqual([
      { childId: 'c', parentId: 'b' },
      { childId: 'b', parentId: 'a' },
    ])
  })

  it('labels the branch tip and HEAD when HEAD points at that branch', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
    })

    const layout = computeGraphLayout(repo)

    expect(layout.labels).toEqual([
      { text: 'main', commitId: 'a', kind: 'branch', lane: 0 },
      { text: 'HEAD', commitId: 'a', kind: 'head', lane: 0 },
    ])
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/components/CommitGraph/computeGraphLayout.test.ts`
Expected: FAIL — `computeGraphLayout.ts` doesn't exist yet (module not found).

- [ ] **Step 3: Write the implementation**

Create `src/components/CommitGraph/computeGraphLayout.ts`:

```ts
import type { CommitId, RepoState } from '../../git-engine'

export type GraphLabelKind = 'branch' | 'head' | 'remote-tracking'

export interface GraphNode {
  commitId: CommitId
  message: string
  parents: CommitId[]
  lane: number
  depth: number
}

export interface GraphEdge {
  childId: CommitId
  parentId: CommitId
}

export interface GraphLabel {
  text: string
  commitId: CommitId
  kind: GraphLabelKind
  lane: number
}

export interface GraphLayout {
  nodes: GraphNode[]
  edges: GraphEdge[]
  labels: GraphLabel[]
  laneCount: number
  maxDepth: number
}

export function computeGraphLayout(repoState: RepoState): GraphLayout {
  const { commits, branches, head, remoteTrackingBranches } = repoState

  // Ref tips in deterministic, priority order: local branches (alphabetical),
  // then a detached HEAD, then remote-tracking branches (alphabetical).
  const tips: CommitId[] = []
  for (const name of Object.keys(branches).sort()) {
    tips.push(branches[name])
  }
  if (head.type === 'detached') {
    tips.push(head.commitId)
  }
  for (const name of Object.keys(remoteTrackingBranches).sort()) {
    tips.push(remoteTrackingBranches[name])
  }

  // Reachability: every ancestor of every tip.
  const reachable = new Set<CommitId>()
  const stack = [...tips]
  while (stack.length > 0) {
    const id = stack.pop()!
    if (reachable.has(id)) continue
    reachable.add(id)
    for (const parentId of commits[id].parents) {
      stack.push(parentId)
    }
  }

  // Depth = longest path from a root commit (root = 0).
  const depths = new Map<CommitId, number>()
  function depthOf(id: CommitId): number {
    const cached = depths.get(id)
    if (cached !== undefined) return cached
    const commit = commits[id]
    const depth =
      commit.parents.length === 0
        ? 0
        : 1 + Math.max(...commit.parents.map((parentId) => depthOf(parentId)))
    depths.set(id, depth)
    return depth
  }
  for (const id of reachable) depthOf(id)

  // Lane assignment: walk each tip's first-parent chain, claiming lanes as we
  // go and stopping as soon as we hit an already-claimed (shared) ancestor.
  const lanes = new Map<CommitId, number>()
  let nextLane = 0
  function claimLane(startId: CommitId) {
    if (lanes.has(startId)) return
    const lane = nextLane++
    let currentId: CommitId | undefined = startId
    while (currentId !== undefined && !lanes.has(currentId)) {
      lanes.set(currentId, lane)
      currentId = commits[currentId].parents[0]
    }
  }
  for (const tipId of tips) claimLane(tipId)

  const orderedByDepthDesc = (ids: Iterable<CommitId>) =>
    [...ids].sort((a, b) => depthOf(b) - depthOf(a) || a.localeCompare(b))

  // Sweep: commits reachable only via a merge commit's non-first parent (e.g.
  // a feature branch that was merged and then deleted) still need a lane.
  for (const id of orderedByDepthDesc(reachable).filter((id) => !lanes.has(id))) {
    claimLane(id)
  }

  const nodes: GraphNode[] = orderedByDepthDesc(reachable).map((id) => {
    const commit = commits[id]
    return {
      commitId: id,
      message: commit.message,
      parents: commit.parents,
      lane: lanes.get(id)!,
      depth: depthOf(id),
    }
  })

  const edges: GraphEdge[] = nodes.flatMap((node) =>
    node.parents.map((parentId) => ({ childId: node.commitId, parentId })),
  )

  const labels: GraphLabel[] = []
  for (const name of Object.keys(branches).sort()) {
    const commitId = branches[name]
    labels.push({ text: name, commitId, kind: 'branch', lane: lanes.get(commitId)! })
  }
  if (head.type === 'branch') {
    const commitId = branches[head.branchName]
    if (commitId !== undefined) {
      labels.push({ text: 'HEAD', commitId, kind: 'head', lane: lanes.get(commitId)! })
    }
  } else {
    labels.push({
      text: 'HEAD',
      commitId: head.commitId,
      kind: 'head',
      lane: lanes.get(head.commitId)!,
    })
  }
  for (const name of Object.keys(remoteTrackingBranches).sort()) {
    const commitId = remoteTrackingBranches[name]
    labels.push({
      text: name,
      commitId,
      kind: 'remote-tracking',
      lane: lanes.get(commitId)!,
    })
  }

  return {
    nodes,
    edges,
    labels,
    laneCount: nextLane,
    maxDepth: nodes.reduce((max, node) => Math.max(max, node.depth), 0),
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run src/components/CommitGraph/computeGraphLayout.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/CommitGraph/computeGraphLayout.ts src/components/CommitGraph/computeGraphLayout.test.ts
git commit -m "feat: add linear commit graph layout computation"
```

---

## Task 2: `computeGraphLayout` — branches, merges, detached HEAD, remote-tracking

**Files:**
- Modify: `src/components/CommitGraph/computeGraphLayout.test.ts` (add cases below; implementation from Task 1 already handles all of them — this task is verification, not new logic)

**Interfaces:** none new — reuses everything from Task 1.

- [ ] **Step 1: Write the failing tests**

Append to `src/components/CommitGraph/computeGraphLayout.test.ts` (inside the existing `describe('computeGraphLayout', ...)` block):

```ts
  it('assigns separate lanes to diverging branches and reunites at the shared ancestor', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'main work', timestamp: 2, tree: {} },
        c: { id: 'c', parents: ['a'], message: 'feature work', timestamp: 2, tree: {} },
      },
      branches: { main: 'b', feature: 'c' },
      head: { type: 'branch', branchName: 'main' },
    })

    const layout = computeGraphLayout(repo)
    const byId = Object.fromEntries(layout.nodes.map((n) => [n.commitId, n]))

    expect(layout.laneCount).toBe(2)
    expect(byId.c.lane).toBe(0) // 'feature' sorts before 'main', processed first
    expect(byId.a.lane).toBe(0) // claimed by 'feature''s walk before 'main' reaches it
    expect(byId.b.lane).toBe(1)
  })

  it('gives a merge commit one edge per parent', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'main work', timestamp: 2, tree: {} },
        c: { id: 'c', parents: ['a'], message: 'feature work', timestamp: 2, tree: {} },
        m: {
          id: 'm',
          parents: ['b', 'c'],
          message: 'merge feature',
          timestamp: 3,
          tree: {},
        },
      },
      branches: { main: 'm' },
      head: { type: 'branch', branchName: 'main' },
    })

    const layout = computeGraphLayout(repo)

    expect(layout.edges).toHaveLength(4)
    expect(layout.edges).toEqual(
      expect.arrayContaining([
        { childId: 'm', parentId: 'b' },
        { childId: 'm', parentId: 'c' },
      ]),
    )
    expect(layout.laneCount).toBe(2)
  })

  it('gives the second parent of a merge its own lane when its branch has been deleted', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'main work', timestamp: 2, tree: {} },
        d: { id: 'd', parents: ['a'], message: 'feature work 1', timestamp: 2, tree: {} },
        e: { id: 'e', parents: ['d'], message: 'feature work 2', timestamp: 3, tree: {} },
        m: {
          id: 'm',
          parents: ['b', 'e'],
          message: 'merge feature',
          timestamp: 4,
          tree: {},
        },
      },
      // 'feature' branch has already been deleted after merging.
      branches: { main: 'm' },
      head: { type: 'branch', branchName: 'main' },
    })

    const layout = computeGraphLayout(repo)
    const byId = Object.fromEntries(layout.nodes.map((n) => [n.commitId, n]))

    expect(byId.m.lane).toBe(byId.b.lane)
    expect(byId.e.lane).not.toBe(byId.m.lane)
    expect(byId.e.lane).toBe(byId.d.lane)
    expect(layout.laneCount).toBe(2)
  })

  it('labels a detached HEAD on its own commit, separate from any branch label', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
      },
      branches: { main: 'b' },
      head: { type: 'detached', commitId: 'a' },
    })

    const layout = computeGraphLayout(repo)

    expect(layout.labels).toEqual(
      expect.arrayContaining([
        { text: 'main', commitId: 'b', kind: 'branch', lane: 0 },
        { text: 'HEAD', commitId: 'a', kind: 'head', lane: 0 },
      ]),
    )
    expect(layout.laneCount).toBe(1)
  })

  it('labels remote-tracking branches distinctly from local branches', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
      remoteTrackingBranches: { 'origin/main': 'b' },
    })

    const layout = computeGraphLayout(repo)

    expect(layout.labels).toEqual(
      expect.arrayContaining([
        { text: 'origin/main', commitId: 'b', kind: 'remote-tracking', lane: 1 },
      ]),
    )
    expect(layout.nodes).toHaveLength(2)
  })
```

- [ ] **Step 2: Run tests to verify they pass**

Run: `pnpm exec vitest run src/components/CommitGraph/computeGraphLayout.test.ts`
Expected: PASS (8 tests total). The Task 1 implementation already satisfies these — if any fails, the bug is in the lane-assignment or label logic from Task 1, not new code to write here.

- [ ] **Step 3: Commit**

```bash
git add src/components/CommitGraph/computeGraphLayout.test.ts
git commit -m "test: cover branching, merge, detached HEAD, and remote-tracking layout"
```

---

## Task 3: `CommitGraph` component — nodes, edges, empty state

**Files:**
- Create: `src/components/CommitGraph/CommitGraph.tsx`
- Create: `src/components/CommitGraph/CommitGraph.css`
- Test: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Consumes: `computeGraphLayout(repoState: RepoState): GraphLayout` (Task 1), and `GraphLabel` type (Task 1).
- Produces: `CommitGraph` React component, default export, props `{ repoState: RepoState }`.

- [ ] **Step 1: Write the failing tests**

Create `src/components/CommitGraph/CommitGraph.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CommitGraph from './CommitGraph'
import type { RepoState } from '../../git-engine'

function repoWith(overrides: Partial<RepoState>): RepoState {
  return {
    commits: {},
    branches: {},
    head: { type: 'branch', branchName: 'main' },
    workingDirectory: {},
    stagingArea: {},
    remotes: {},
    remoteTrackingBranches: {},
    ...overrides,
  }
}

describe('CommitGraph', () => {
  it('shows an empty-state message for a repo with no commits', () => {
    render(<CommitGraph repoState={repoWith({})} />)
    expect(screen.getByText('No commits yet.')).toBeInTheDocument()
  })

  it('renders one node per commit, with its message', () => {
    const repo = repoWith({
      commits: {
        a: {
          id: 'a',
          parents: [],
          message: 'initial commit',
          timestamp: 1,
          tree: {},
        },
      },
      branches: { main: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(container.querySelectorAll('circle')).toHaveLength(1)
    expect(screen.getByText('initial commit')).toBeInTheDocument()
  })

  it('renders one line per parent link', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'second', timestamp: 2, tree: {} },
      },
      branches: { main: 'b' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(container.querySelectorAll('circle')).toHaveLength(2)
    expect(container.querySelectorAll('line')).toHaveLength(1)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: FAIL — `CommitGraph.tsx` doesn't exist yet.

- [ ] **Step 3: Write the implementation**

Create `src/components/CommitGraph/CommitGraph.css`:

```css
.commit-graph {
  display: block;
  background: #0d1117;
  border-radius: 0.375rem;
}

.commit-graph-empty {
  color: #8b949e;
  font-style: italic;
}

.commit-graph-edge {
  stroke-width: 2;
}

.commit-graph-message {
  fill: #c9d1d9;
  font-family: 'Cascadia Code', 'Fira Code', Consolas, monospace;
  font-size: 0.8rem;
}

.commit-graph-label {
  font-family: 'Cascadia Code', 'Fira Code', Consolas, monospace;
  font-size: 0.75rem;
  font-weight: 600;
}

.commit-graph-label-head {
  text-decoration: underline;
}
```

Create `src/components/CommitGraph/CommitGraph.tsx`:

```tsx
import { computeGraphLayout } from './computeGraphLayout'
import type { GraphLabel } from './computeGraphLayout'
import type { RepoState } from '../../git-engine'
import './CommitGraph.css'

interface CommitGraphProps {
  repoState: RepoState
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

const NODE_RADIUS = 8
const LANE_WIDTH = 48
const ROW_HEIGHT = 56
const MARGIN = 32
const LABEL_GAP = 16
const LABEL_WIDTH_BUDGET = 220

function nodeX(lane: number): number {
  return MARGIN + lane * LANE_WIDTH
}

function nodeY(depth: number, maxDepth: number): number {
  return MARGIN + (maxDepth - depth) * ROW_HEIGHT
}

function CommitGraph({ repoState }: CommitGraphProps) {
  const layout = computeGraphLayout(repoState)

  if (layout.nodes.length === 0) {
    return <p className="commit-graph-empty">No commits yet.</p>
  }

  const width = MARGIN * 2 + layout.laneCount * LANE_WIDTH + LABEL_WIDTH_BUDGET
  const height = MARGIN * 2 + (layout.maxDepth + 1) * ROW_HEIGHT

  const labelsByCommit = new Map<string, GraphLabel[]>()
  for (const label of layout.labels) {
    const existing = labelsByCommit.get(label.commitId)
    if (existing) {
      existing.push(label)
    } else {
      labelsByCommit.set(label.commitId, [label])
    }
  }

  const nodesById = new Map(layout.nodes.map((node) => [node.commitId, node]))

  return (
    <svg
      className="commit-graph"
      role="img"
      aria-label="Commit graph"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
    >
      {layout.edges.map((edge) => {
        const child = nodesById.get(edge.childId)!
        const parent = nodesById.get(edge.parentId)!
        return (
          <line
            key={`${edge.childId}-${edge.parentId}`}
            className="commit-graph-edge"
            x1={nodeX(child.lane)}
            y1={nodeY(child.depth, layout.maxDepth)}
            x2={nodeX(parent.lane)}
            y2={nodeY(parent.depth, layout.maxDepth)}
            stroke={laneColor(parent.lane)}
          />
        )
      })}
      {layout.nodes.map((node) => {
        const x = nodeX(node.lane)
        const y = nodeY(node.depth, layout.maxDepth)
        const labels = labelsByCommit.get(node.commitId) ?? []
        return (
          <g key={node.commitId}>
            <circle cx={x} cy={y} r={NODE_RADIUS} fill={laneColor(node.lane)} />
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
                y={y + 4 - index * 14}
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
    </svg>
  )
}

export default CommitGraph
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.tsx src/components/CommitGraph/CommitGraph.css src/components/CommitGraph/CommitGraph.test.tsx
git commit -m "feat: render commit graph nodes and edges"
```

---

## Task 4: `CommitGraph` component — branch/HEAD/remote-tracking labels and lane colors

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.test.tsx` (add cases below; implementation from Task 3 already renders labels — this task verifies label text and lane-color distinctness)

**Interfaces:** none new — reuses everything from Task 3.

- [ ] **Step 1: Write the failing tests**

Append to `src/components/CommitGraph/CommitGraph.test.tsx` (inside the existing `describe('CommitGraph', ...)` block):

```tsx
  it('shows the branch name and HEAD next to the branch tip', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
    })

    render(<CommitGraph repoState={repo} />)

    expect(screen.getByText('main')).toBeInTheDocument()
    expect(screen.getByText('HEAD')).toBeInTheDocument()
  })

  it('gives diverging branches distinct lane colors', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
        b: { id: 'b', parents: ['a'], message: 'main work', timestamp: 2, tree: {} },
        c: { id: 'c', parents: ['a'], message: 'feature work', timestamp: 2, tree: {} },
      },
      branches: { main: 'b', feature: 'c' },
      head: { type: 'branch', branchName: 'main' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const circles = Array.from(container.querySelectorAll('circle'))
    const fills = new Set(circles.map((circle) => circle.getAttribute('fill')))
    expect(fills.size).toBeGreaterThan(1)
  })

  it('marks a remote-tracking label distinctly from a local branch label', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      remoteTrackingBranches: { 'origin/main': 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(
      container.querySelector('.commit-graph-label-remote-tracking'),
    ).not.toBeNull()
    expect(container.querySelector('.commit-graph-label-branch')).not.toBeNull()
  })
```

- [ ] **Step 2: Run tests to verify they pass**

Run: `pnpm exec vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: PASS (6 tests total). The Task 3 implementation already satisfies these.

- [ ] **Step 3: Run the full test suite and lint**

Run: `pnpm exec vitest run`
Expected: PASS, all suites green.

Run: `pnpm exec eslint src/components/CommitGraph`
Expected: no errors.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 4: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.test.tsx
git commit -m "test: cover commit graph branch, HEAD, and remote-tracking labels"
```

---

## Not in scope for this plan

- Wiring `CommitGraph` into `PlaygroundPage` (replacing its `<pre>` JSON panel) — explicitly deferred by the Playground design doc (`docs/superpowers/specs/2026-07-13-playground-sandbox-design.md`) to a follow-up once this component exists, not part of issue #5.
- Wiring `CommitGraph` into `LessonPage` — that's issue #26, which depends on this issue plus #6/#7/#8/#9.
- Per-concept metaphor illustrations — explicitly a separate, smaller UI element per the design spec, not part of the single reusable graph component.

## Verification

1. `pnpm exec vitest run` — all tests pass, including the 8 new `computeGraphLayout` cases and 6 new `CommitGraph` cases.
2. `pnpm exec tsc -b` — no type errors (strict mode).
3. `pnpm exec eslint .` — no lint errors.
4. Manual sanity check: temporarily render `<CommitGraph repoState={...} />` with a hand-built branching+merge `RepoState` in `PlaygroundPage.tsx` (don't commit this), run `pnpm dev`, and visually confirm nodes/edges/labels look sane before reverting the temporary change.
