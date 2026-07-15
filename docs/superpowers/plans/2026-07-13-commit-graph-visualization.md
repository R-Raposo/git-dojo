# Commit Graph Visualization Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the single, reusable commit-graph visualization component (issue #5) that renders `RepoState` as an SVG graph — nodes for commits, edges for parent links, and colored labels for branches/HEAD/remote-tracking refs — so it can later be dropped into any lesson/challenge screen.

**Architecture:** Split into a pure layout module and a thin rendering component, mirroring how `git-engine`'s operations stay pure/UI-agnostic while `Terminal` is the only React-facing piece in the command-input layer:
- `src/components/CommitGraph/layout.ts` — a pure function `computeGraphLayout(repoState: RepoState): GraphLayout` that turns commits/branches/HEAD/remote-tracking refs into plain-data node/edge/label positions. No React, no SVG — independently unit-testable, and reusable later if the rendering technology ever changes.
- `src/components/CommitGraph/CommitGraph.tsx` — a controlled, props-in component (`{ repoState: RepoState }`, no local state) that calls `computeGraphLayout` and renders the result as SVG elements with `data-testid` hooks for component tests, following the colocated-test convention already used by `src/components/Terminal/Terminal.tsx`.

**Design decisions (issue #5 leaves these open — decided here):**

1. **SVG, not Canvas.** SVG elements are real DOM nodes, so React Testing Library can query them with `getByTestId`/`getByRole`/`getByText` exactly like any other markup — required by the acceptance criterion "component tests using fixed engine-state fixtures." Canvas would need pixel-diffing or an imperative draw-call spy, neither of which fits this codebase's existing RTL-based test style (see `Terminal.test.tsx`). SVG also composes with CSS for the colored branch/HEAD/remote labels the spec calls for, with no extra dependency (`package.json` has no canvas/graphics library, and none is being added).

2. **Layout algorithm — two independent passes over the commit DAG, no external graph library:**
   - **Generation (x-axis column, going top-to-bottom as `y`):** `generation(c) = 0` for a root commit (no parents); otherwise `1 + max(generation(p) for p in c.parents)`. Using `max` over *all* parents (not just the first) guarantees a merge commit is always drawn strictly below every commit it merges in, which is what "handles branching/merging shapes (multiple parents)" requires. Missing/dangling parent ids (defensive — shouldn't happen from engine-produced state, but this is a pure rendering function fed arbitrary `RepoState`) are filtered out rather than throwing, consistent with the rest of the codebase treating invalid input as inert rather than exceptional.
   - **Lane (y-axis column, going left-to-right as `x`):** walk the first-parent chain from every branch tip (local branches, sorted alphabetically for determinism, then the detached-HEAD commit if HEAD is detached), assigning each tip processed a fresh lane number and claiming every not-yet-claimed commit on its first-parent chain into that lane. This is the same idea `git log --graph` uses: shared history before a fork stays in one lane, and a branch gets its own lane starting at the commit where it first diverges. Any commit left unclaimed after all tips are processed (e.g. the non-first parent of a merge whose own branch ref no longer exists) is assigned a lane in a defensive fallback pass, ordered by generation, so no commit is ever silently dropped from the graph.
   - Pixel coordinates are then a direct scale of `(lane, generation)`: `x = MARGIN + lane * LANE_WIDTH`, `y = MARGIN + generation * ROW_HEIGHT`. Root commits render at the top; history grows downward.

3. **Label attachment:** every local branch (`repoState.branches`), HEAD (resolved to a commit — either the commit its branch points at, or `head.commitId` directly when detached), and every remote-tracking ref (`repoState.remoteTrackingBranches`) becomes its own `LabelLayout` entry carrying `{ kind: 'branch' | 'head' | 'remote-tracking', text, commitId, x, y }` at that commit's node position. Multiple labels landing on the same commit (e.g. `HEAD` and `main` both pointing at the tip) are stacked vertically at render time rather than merged into one string, so each label stays independently queryable in tests and independently styleable by `kind` (branch/HEAD/remote-tracking get distinct CSS colors, satisfying "colored labels").

**Tech Stack:** React 19 + TypeScript (strict), Vitest + React Testing Library. No new dependencies.

## Global Constraints

- Pure, controlled component: `CommitGraph` takes `repoState: RepoState` as its only prop and owns no state of itself (matches `Terminal`'s controlled-component convention referenced in the issue).
- No git-engine changes, no lesson/challenge wiring, no interactivity (click/hover/pan/zoom) — out of scope per the issue.
- Colocated tests: `layout.test.ts` next to `layout.ts`, `CommitGraph.test.tsx` next to `CommitGraph.tsx`, matching `Terminal.tsx`/`Terminal.test.tsx`.
- All fixtures are hand-built or composed from existing `git-engine` operations (`createEmptyRepo`, `add`, `commit`) — no new test-only engine helpers.
- `pnpm lint` and `pnpm build` (which runs `tsc -b`) must pass with zero errors at the end of the plan.

---

### Task 1: Pure layout algorithm (`layout.ts`)

**Files:**
- Create: `src/components/CommitGraph/layout.ts`
- Create: `src/components/CommitGraph/layout.test.ts`

**Interfaces:**
- Consumes: `RepoState`, `CommitId` from `../../git-engine` (the barrel at `src/git-engine/index.ts`).
- Produces (all exported from `layout.ts`, consumed by Task 2):
  - `type LabelKind = 'branch' | 'head' | 'remote-tracking'`
  - `interface CommitNodeLayout { id: CommitId; x: number; y: number }`
  - `interface CommitEdgeLayout { id: string; parentId: CommitId; childId: CommitId; x1: number; y1: number; x2: number; y2: number }`
  - `interface LabelLayout { id: string; text: string; kind: LabelKind; commitId: CommitId; x: number; y: number }`
  - `interface GraphLayout { nodes: CommitNodeLayout[]; edges: CommitEdgeLayout[]; labels: LabelLayout[]; width: number; height: number }`
  - `function computeGraphLayout(repoState: RepoState): GraphLayout`

- [ ] **Step 1: Write the failing tests**

Create `src/components/CommitGraph/layout.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { computeGraphLayout } from './layout'
import { add, commit, createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'

describe('computeGraphLayout', () => {
  it('returns an empty layout for a repo with no commits', () => {
    const layout = computeGraphLayout(createEmptyRepo())

    expect(layout.nodes).toEqual([])
    expect(layout.edges).toEqual([])
    expect(layout.labels).toEqual([])
    expect(layout.width).toBe(100)
    expect(layout.height).toBe(100)
  })

  it('places a single commit at generation 0, lane 0, with branch and HEAD labels', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    const commitId = repo.branches['main']

    const layout = computeGraphLayout(repo)

    expect(layout.nodes).toEqual([{ id: commitId, x: 50, y: 50 }])
    expect(layout.edges).toEqual([])
    expect(layout.labels).toContainEqual({
      id: 'branch-main',
      text: 'main',
      kind: 'branch',
      commitId,
      x: 50,
      y: 50,
    })
    expect(layout.labels).toContainEqual({
      id: 'head',
      text: 'HEAD',
      kind: 'head',
      commitId,
      x: 50,
      y: 50,
    })
  })

  it('places a linear chain of commits at increasing generations with an edge between them', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    const firstId = repo.branches['main']
    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'second')
    const secondId = repo.branches['main']

    const layout = computeGraphLayout(repo)

    expect(layout.nodes).toContainEqual({ id: firstId, x: 50, y: 50 })
    expect(layout.nodes).toContainEqual({ id: secondId, x: 50, y: 120 })
    expect(layout.edges).toEqual([
      {
        id: `${firstId}->${secondId}`,
        parentId: firstId,
        childId: secondId,
        x1: 50,
        y1: 50,
        x2: 50,
        y2: 120,
      },
    ])
  })

  it('gives a forked branch its own lane starting at the point of divergence', () => {
    const c1: Commit = {
      id: 'c1',
      parents: [],
      message: 'root',
      timestamp: 0,
      tree: {},
    }
    const c2: Commit = {
      id: 'c2',
      parents: ['c1'],
      message: 'main work',
      timestamp: 1,
      tree: {},
    }
    const c3: Commit = {
      id: 'c3',
      parents: ['c1'],
      message: 'feature work',
      timestamp: 1,
      tree: {},
    }
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: { c1, c2, c3 },
      branches: { main: 'c2', feature: 'c3' },
    }

    const layout = computeGraphLayout(repo)

    // 'feature' sorts before 'main', so it inherits the root's lane (0)
    // and 'main' gets a new lane (1) at the point it diverges.
    expect(layout.nodes).toContainEqual({ id: 'c1', x: 50, y: 50 })
    expect(layout.nodes).toContainEqual({ id: 'c3', x: 50, y: 120 })
    expect(layout.nodes).toContainEqual({ id: 'c2', x: 130, y: 120 })
  })

  it('draws two incoming edges for a merge commit and places it below both parents', () => {
    const c1: Commit = {
      id: 'c1',
      parents: [],
      message: 'root',
      timestamp: 0,
      tree: {},
    }
    const c2: Commit = {
      id: 'c2',
      parents: ['c1'],
      message: 'main work',
      timestamp: 1,
      tree: {},
    }
    const c3: Commit = {
      id: 'c3',
      parents: ['c1'],
      message: 'feature work',
      timestamp: 1,
      tree: {},
    }
    const c4: Commit = {
      id: 'c4',
      parents: ['c2', 'c3'],
      message: 'merge feature into main',
      timestamp: 2,
      tree: {},
    }
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: { c1, c2, c3, c4 },
      branches: { main: 'c4' },
    }

    const layout = computeGraphLayout(repo)

    expect(layout.nodes).toContainEqual({ id: 'c4', x: 50, y: 190 })
    expect(layout.edges).toContainEqual({
      id: 'c2->c4',
      parentId: 'c2',
      childId: 'c4',
      x1: 50,
      y1: 120,
      x2: 50,
      y2: 190,
    })
    expect(layout.edges).toContainEqual({
      id: 'c3->c4',
      parentId: 'c3',
      childId: 'c4',
      x1: 130,
      y1: 120,
      x2: 50,
      y2: 190,
    })
  })

  it('places the HEAD label at the detached commit, separate from the branch label', () => {
    const c1: Commit = {
      id: 'c1',
      parents: [],
      message: 'root',
      timestamp: 0,
      tree: {},
    }
    const c2: Commit = {
      id: 'c2',
      parents: ['c1'],
      message: 'second',
      timestamp: 1,
      tree: {},
    }
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: { c1, c2 },
      branches: { main: 'c2' },
      head: { type: 'detached', commitId: 'c1' },
    }

    const layout = computeGraphLayout(repo)

    expect(layout.labels).toContainEqual({
      id: 'head',
      text: 'HEAD',
      kind: 'head',
      commitId: 'c1',
      x: 50,
      y: 50,
    })
    expect(layout.labels).toContainEqual({
      id: 'branch-main',
      text: 'main',
      kind: 'branch',
      commitId: 'c2',
      x: 50,
      y: 120,
    })
  })

  it('places a remote-tracking label at its own commit, distinct in kind from local branches', () => {
    const c1: Commit = {
      id: 'c1',
      parents: [],
      message: 'root',
      timestamp: 0,
      tree: {},
    }
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: { c1 },
      branches: { main: 'c1' },
      remoteTrackingBranches: { 'origin/main': 'c1' },
    }

    const layout = computeGraphLayout(repo)

    expect(layout.labels).toContainEqual({
      id: 'remote-origin/main',
      text: 'origin/main',
      kind: 'remote-tracking',
      commitId: 'c1',
      x: 50,
      y: 50,
    })
  })

  it('never crashes on a commit whose parent id is not in the commit map', () => {
    const orphan: Commit = {
      id: 'c2',
      parents: ['missing'],
      message: 'orphan',
      timestamp: 0,
      tree: {},
    }
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: { c2: orphan },
      branches: { main: 'c2' },
    }

    const layout = computeGraphLayout(repo)

    expect(layout.nodes).toEqual([{ id: 'c2', x: 50, y: 50 }])
    expect(layout.edges).toEqual([])
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/components/CommitGraph/layout.test.ts`
Expected: FAIL — `Failed to resolve import "./layout"` (module doesn't exist yet).

- [ ] **Step 3: Implement `layout.ts`**

Create `src/components/CommitGraph/layout.ts`:

```ts
import type { CommitId, RepoState } from '../../git-engine'

const LANE_WIDTH = 80
const ROW_HEIGHT = 70
const MARGIN = 50

export type LabelKind = 'branch' | 'head' | 'remote-tracking'

export interface CommitNodeLayout {
  id: CommitId
  x: number
  y: number
}

export interface CommitEdgeLayout {
  id: string
  parentId: CommitId
  childId: CommitId
  x1: number
  y1: number
  x2: number
  y2: number
}

export interface LabelLayout {
  id: string
  text: string
  kind: LabelKind
  commitId: CommitId
  x: number
  y: number
}

export interface GraphLayout {
  nodes: CommitNodeLayout[]
  edges: CommitEdgeLayout[]
  labels: LabelLayout[]
  width: number
  height: number
}

function computeGenerations(repoState: RepoState): Map<CommitId, number> {
  const generations = new Map<CommitId, number>()

  function generationOf(commitId: CommitId): number {
    const cached = generations.get(commitId)
    if (cached !== undefined) return cached

    const commitObj = repoState.commits[commitId]
    if (commitObj === undefined) return 0

    const parentGenerations = commitObj.parents
      .filter((parentId) => repoState.commits[parentId] !== undefined)
      .map((parentId) => generationOf(parentId))
    const generation =
      parentGenerations.length === 0 ? 0 : Math.max(...parentGenerations) + 1

    generations.set(commitId, generation)
    return generation
  }

  for (const commitId of Object.keys(repoState.commits)) {
    generationOf(commitId)
  }

  return generations
}

function computeLanes(
  repoState: RepoState,
  generations: Map<CommitId, number>,
): Map<CommitId, number> {
  const lanes = new Map<CommitId, number>()
  let nextLane = 0

  const tips: CommitId[] = Object.keys(repoState.branches)
    .sort()
    .map((name) => repoState.branches[name])
  if (repoState.head.type === 'detached') {
    tips.push(repoState.head.commitId)
  }

  function walkFirstParentChain(tip: CommitId, lane: number) {
    let currentId: CommitId | undefined = tip
    while (currentId !== undefined) {
      if (lanes.has(currentId)) return
      if (repoState.commits[currentId] === undefined) return
      lanes.set(currentId, lane)
      currentId = repoState.commits[currentId].parents[0]
    }
  }

  for (const tip of tips) {
    if (lanes.has(tip)) continue
    walkFirstParentChain(tip, nextLane)
    nextLane += 1
  }

  // Defensive fallback: any commit not reachable from a branch tip or a
  // detached HEAD (e.g. the non-first parent of a merge whose branch was
  // since deleted) still gets a lane, in generation order, so it's never
  // silently dropped from the graph.
  const remaining = Object.keys(repoState.commits)
    .filter((commitId) => !lanes.has(commitId))
    .sort((a, b) => (generations.get(a) ?? 0) - (generations.get(b) ?? 0))
  for (const commitId of remaining) {
    lanes.set(commitId, nextLane)
    nextLane += 1
  }

  return lanes
}

export function computeGraphLayout(repoState: RepoState): GraphLayout {
  const generations = computeGenerations(repoState)
  const lanes = computeLanes(repoState, generations)

  function positionOf(commitId: CommitId): { x: number; y: number } {
    const lane = lanes.get(commitId) ?? 0
    const generation = generations.get(commitId) ?? 0
    return {
      x: MARGIN + lane * LANE_WIDTH,
      y: MARGIN + generation * ROW_HEIGHT,
    }
  }

  const commitIds = Object.keys(repoState.commits)

  const nodes: CommitNodeLayout[] = commitIds.map((id) => ({
    id,
    ...positionOf(id),
  }))

  const edges: CommitEdgeLayout[] = commitIds.flatMap((childId) => {
    const childCommit = repoState.commits[childId]
    const childPos = positionOf(childId)
    return childCommit.parents
      .filter((parentId) => repoState.commits[parentId] !== undefined)
      .map((parentId) => {
        const parentPos = positionOf(parentId)
        return {
          id: `${parentId}->${childId}`,
          parentId,
          childId,
          x1: parentPos.x,
          y1: parentPos.y,
          x2: childPos.x,
          y2: childPos.y,
        }
      })
  })

  const labels: LabelLayout[] = []

  for (const branchName of Object.keys(repoState.branches).sort()) {
    const commitId = repoState.branches[branchName]
    if (repoState.commits[commitId] === undefined) continue
    labels.push({
      id: `branch-${branchName}`,
      text: branchName,
      kind: 'branch',
      commitId,
      ...positionOf(commitId),
    })
  }

  if (repoState.head.type === 'branch') {
    const commitId = repoState.branches[repoState.head.branchName]
    if (commitId !== undefined && repoState.commits[commitId] !== undefined) {
      labels.push({
        id: 'head',
        text: 'HEAD',
        kind: 'head',
        commitId,
        ...positionOf(commitId),
      })
    }
  } else if (repoState.commits[repoState.head.commitId] !== undefined) {
    const commitId = repoState.head.commitId
    labels.push({
      id: 'head',
      text: 'HEAD',
      kind: 'head',
      commitId,
      ...positionOf(commitId),
    })
  }

  for (const refName of Object.keys(repoState.remoteTrackingBranches).sort()) {
    const commitId = repoState.remoteTrackingBranches[refName]
    if (repoState.commits[commitId] === undefined) continue
    labels.push({
      id: `remote-${refName}`,
      text: refName,
      kind: 'remote-tracking',
      commitId,
      ...positionOf(commitId),
    })
  }

  const maxLane = Math.max(0, ...lanes.values())
  const maxGeneration = Math.max(0, ...generations.values())
  const width =
    commitIds.length === 0 ? MARGIN * 2 : MARGIN * 2 + maxLane * LANE_WIDTH
  const height =
    commitIds.length === 0
      ? MARGIN * 2
      : MARGIN * 2 + maxGeneration * ROW_HEIGHT

  return { nodes, edges, labels, width, height }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/components/CommitGraph/layout.test.ts`
Expected: PASS (all 8 tests)

- [ ] **Step 5: Commit**

```bash
git add src/components/CommitGraph/layout.ts src/components/CommitGraph/layout.test.ts
git commit -m "feat: add pure commit-graph layout algorithm"
```

---

### Task 2: SVG rendering component (`CommitGraph.tsx`)

**Files:**
- Create: `src/components/CommitGraph/CommitGraph.tsx`
- Create: `src/components/CommitGraph/CommitGraph.css`
- Create: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Consumes: `computeGraphLayout`, `GraphLayout`, `LabelLayout` from `./layout` (Task 1); `RepoState`, `add`, `commit`, `createEmptyRepo` from `../../git-engine`.
- Produces: `CommitGraph` default export, props `{ repoState: RepoState }`. Renders an `<svg role="img" aria-label="Commit graph">` containing, per commit: a `<g data-testid="commit-node-{commitId}">` (circle + short-id text); per edge: a `<line data-testid="commit-edge-{parentId}-{childId}">`; per label: a `<g data-testid="commit-label-{label.id}" class="commit-graph-label commit-graph-label-{kind}">` with the label text.

- [ ] **Step 1: Write the failing tests**

Create `src/components/CommitGraph/CommitGraph.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CommitGraph from './CommitGraph'
import { add, commit, createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'

describe('CommitGraph', () => {
  it('renders an empty svg for a repo with no commits', () => {
    render(<CommitGraph repoState={createEmptyRepo()} />)

    const svg = screen.getByRole('img', { name: /commit graph/i })
    expect(svg.querySelectorAll('circle')).toHaveLength(0)
  })

  it('renders a node with branch and HEAD labels for a single commit', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    const commitId = repo.branches['main']

    render(<CommitGraph repoState={repo} />)

    expect(screen.getByTestId(`commit-node-${commitId}`)).toBeInTheDocument()
    expect(screen.getByTestId('commit-label-branch-main')).toHaveTextContent(
      'main',
    )
    expect(screen.getByTestId('commit-label-head')).toHaveTextContent('HEAD')
  })

  it('renders an edge between two linear commits', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'v1' },
    }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'first')
    const firstId = repo.branches['main']
    repo = { ...repo, workingDirectory: { 'a.txt': 'v2' } }
    repo = add(repo, ['a.txt'])
    repo = commit(repo, 'second')
    const secondId = repo.branches['main']

    render(<CommitGraph repoState={repo} />)

    expect(
      screen.getByTestId(`commit-edge-${firstId}-${secondId}`),
    ).toBeInTheDocument()
  })

  it('renders two incoming edges for a merge commit', () => {
    const c1: Commit = {
      id: 'c1',
      parents: [],
      message: 'root',
      timestamp: 0,
      tree: {},
    }
    const c2: Commit = {
      id: 'c2',
      parents: ['c1'],
      message: 'main work',
      timestamp: 1,
      tree: {},
    }
    const c3: Commit = {
      id: 'c3',
      parents: ['c1'],
      message: 'feature work',
      timestamp: 1,
      tree: {},
    }
    const c4: Commit = {
      id: 'c4',
      parents: ['c2', 'c3'],
      message: 'merge',
      timestamp: 2,
      tree: {},
    }
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: { c1, c2, c3, c4 },
      branches: { main: 'c4' },
    }

    render(<CommitGraph repoState={repo} />)

    expect(screen.getByTestId('commit-edge-c2-c4')).toBeInTheDocument()
    expect(screen.getByTestId('commit-edge-c3-c4')).toBeInTheDocument()
    expect(screen.getByTestId('commit-node-c4')).toBeInTheDocument()
  })

  it('renders a HEAD label at the detached commit, separate from the branch label', () => {
    const c1: Commit = {
      id: 'c1',
      parents: [],
      message: 'root',
      timestamp: 0,
      tree: {},
    }
    const c2: Commit = {
      id: 'c2',
      parents: ['c1'],
      message: 'second',
      timestamp: 1,
      tree: {},
    }
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: { c1, c2 },
      branches: { main: 'c2' },
      head: { type: 'detached', commitId: 'c1' },
    }

    render(<CommitGraph repoState={repo} />)

    expect(screen.getByTestId('commit-label-head')).toBeInTheDocument()
    expect(screen.getByTestId('commit-label-branch-main')).toBeInTheDocument()
  })

  it('renders a remote-tracking label distinctly from local branch labels', () => {
    const c1: Commit = {
      id: 'c1',
      parents: [],
      message: 'root',
      timestamp: 0,
      tree: {},
    }
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: { c1 },
      branches: { main: 'c1' },
      remoteTrackingBranches: { 'origin/main': 'c1' },
    }

    render(<CommitGraph repoState={repo} />)

    const remoteLabel = screen.getByTestId('commit-label-remote-origin/main')
    expect(remoteLabel).toHaveTextContent('origin/main')
    expect(remoteLabel.getAttribute('class')).toContain(
      'commit-graph-label-remote-tracking',
    )
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: FAIL — `Failed to resolve import "./CommitGraph"` (module doesn't exist yet).

- [ ] **Step 3: Implement `CommitGraph.css`**

Create `src/components/CommitGraph/CommitGraph.css`:

```css
.commit-graph {
  background: #0d1117;
  border-radius: 0.375rem;
}

.commit-graph-edge {
  stroke: #30363d;
  stroke-width: 2;
}

.commit-graph-node circle {
  fill: #161b22;
  stroke: #58a6ff;
  stroke-width: 2;
}

.commit-graph-node text {
  fill: #c9d1d9;
  font-family: 'Cascadia Code', 'Fira Code', Consolas, monospace;
  font-size: 0.6rem;
  text-anchor: middle;
  dominant-baseline: middle;
}

.commit-graph-label text {
  font-family: 'Cascadia Code', 'Fira Code', Consolas, monospace;
  font-size: 0.7rem;
}

.commit-graph-label-branch text {
  fill: #3fb950;
}

.commit-graph-label-head text {
  fill: #f0883e;
}

.commit-graph-label-remote-tracking text {
  fill: #a371f7;
}
```

- [ ] **Step 4: Implement `CommitGraph.tsx`**

Create `src/components/CommitGraph/CommitGraph.tsx`:

```tsx
import { computeGraphLayout } from './layout'
import type { CommitId, RepoState } from '../../git-engine'
import type { LabelLayout } from './layout'
import './CommitGraph.css'

interface CommitGraphProps {
  repoState: RepoState
}

const NODE_RADIUS = 18
const LABEL_LINE_HEIGHT = 14

function shortId(commitId: CommitId): string {
  return commitId.slice(0, 7)
}

/** Labels sharing a commit stack vertically above the node so each stays
 * independently visible instead of overlapping. */
function computeLabelStackOffsets(labels: LabelLayout[]): Map<string, number> {
  const countByCommit = new Map<CommitId, number>()
  const offsetByLabelId = new Map<string, number>()
  for (const label of labels) {
    const stackIndex = countByCommit.get(label.commitId) ?? 0
    offsetByLabelId.set(label.id, stackIndex)
    countByCommit.set(label.commitId, stackIndex + 1)
  }
  return offsetByLabelId
}

function CommitGraph({ repoState }: CommitGraphProps) {
  const layout = computeGraphLayout(repoState)
  const labelStackOffsets = computeLabelStackOffsets(layout.labels)

  return (
    <svg
      className="commit-graph"
      role="img"
      aria-label="Commit graph"
      width={layout.width}
      height={layout.height}
      viewBox={`0 0 ${layout.width} ${layout.height}`}
    >
      {layout.edges.map((edge) => (
        <line
          key={edge.id}
          data-testid={`commit-edge-${edge.parentId}-${edge.childId}`}
          className="commit-graph-edge"
          x1={edge.x1}
          y1={edge.y1}
          x2={edge.x2}
          y2={edge.y2}
        />
      ))}
      {layout.nodes.map((node) => (
        <g
          key={node.id}
          data-testid={`commit-node-${node.id}`}
          className="commit-graph-node"
        >
          <circle cx={node.x} cy={node.y} r={NODE_RADIUS} />
          <text x={node.x} y={node.y}>
            {shortId(node.id)}
          </text>
        </g>
      ))}
      {layout.labels.map((label) => {
        const stackIndex = labelStackOffsets.get(label.id) ?? 0
        return (
          <g
            key={label.id}
            data-testid={`commit-label-${label.id}`}
            className={`commit-graph-label commit-graph-label-${label.kind}`}
          >
            <text
              x={label.x + NODE_RADIUS + 6}
              y={label.y - NODE_RADIUS - stackIndex * LABEL_LINE_HEIGHT}
            >
              {label.text}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

export default CommitGraph
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: PASS (all 6 tests)

- [ ] **Step 6: Run the full test suite**

Run: `pnpm vitest run`
Expected: PASS — all existing tests plus the new `layout.test.ts` and `CommitGraph.test.tsx` suites pass.

- [ ] **Step 7: Run lint and typecheck**

Run: `pnpm lint && pnpm build`
Expected: both succeed with no errors.

- [ ] **Step 8: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.tsx src/components/CommitGraph/CommitGraph.css src/components/CommitGraph/CommitGraph.test.tsx
git commit -m "feat: add commit graph SVG rendering component"
```

---

## Self-Review Notes

- **Spec coverage:** "Given a known repo state, renders correct nodes/edges/labels" — Task 1 Steps 1-4 and Task 2 Steps 1-5 cover simple linear/single-commit fixtures. "Handles branching/merging shapes (multiple parents) and detached HEAD" — the fork test and merge-commit test in both `layout.test.ts` and `CommitGraph.test.tsx` cover multi-parent shapes; the detached-HEAD tests in both files cover HEAD pointing at a non-tip commit. "Component tests using fixed engine-state fixtures" — every `CommitGraph.test.tsx` case uses a hand-built or engine-composed `RepoState` fixture, no mocking of `computeGraphLayout`. Colored labels for branches/HEAD/remote-tracking refs are covered by the `commit-graph-label-{branch,head,remote-tracking}` CSS classes and the dedicated remote-tracking test.
- **Placeholder scan:** No TBD/TODO; every code block is complete, and every fixture and assertion (including exact pixel coordinates) was hand-computed against the actual `layout.ts` algorithm rather than guessed, so the numbers in the tests are load-bearing and correct given `MARGIN = 50`, `LANE_WIDTH = 80`, `ROW_HEIGHT = 70`.
- **Type consistency:** `GraphLayout`/`CommitNodeLayout`/`CommitEdgeLayout`/`LabelLayout`/`LabelKind` are defined once in `layout.ts` (Task 1) and imported unchanged into `CommitGraph.tsx` (Task 2) — no renamed fields between tasks. `CommitGraph`'s only prop, `repoState: RepoState`, matches the `RepoState` type from the `git-engine` barrel used throughout the rest of the codebase (`Terminal`, `PlaygroundPage`). Verified `Commit`, `CommitId`, `add`, `commit`, `createEmptyRepo`, `RepoState` are all real exports of `src/git-engine/index.ts` and that `commit.ts` only ever produces single-parent commits (confirming the merge fixtures in both test files must be hand-built rather than produced via the `commit()` operation, since merge support doesn't land until World 2).
