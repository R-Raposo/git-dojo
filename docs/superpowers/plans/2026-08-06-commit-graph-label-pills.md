# Commit Graph Branch/HEAD Label Pills Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Revision note:** this plan's steps below describe the branch pill as
> touching the node pill edge-to-edge with zero overlap. That was wrong —
> see the revised design doc
> (`docs/superpowers/specs/2026-08-06-commit-graph-label-pills-design.md`)
> for what actually shipped: the branch pill overlaps the node pill by
> `BRANCH_PILL_OVERLAP = 24`px, painted *before* the node pill so the node
> pill's translucent fill blends over it; the HEAD pill's `x`/`y` (and its
> text's `x`/`y`, which must be derived from the pill's own geometry, not
> the generic label-stack formula) were also fixed after two rounds of
> real alignment bugs found via browser inspection. The code is correct;
> this plan's step-by-step listing below is left as historical record of
> the first (incorrect) pass rather than rewritten blow-by-blow.

**Goal:** Give the branch-name label at each commit a pill background that visually touches the commit's existing node pill (darker solid fill, no border), and give the `HEAD` label its own floating outline-only gold pill — independent of branch/lane color.

**Architecture:** Extends the already-shipped node-pill rendering in `CommitGraph.tsx`/`.css` with per-label-kind rendering logic. No `computeGraphLayout.ts` changes — `GraphLabel` already carries `kind`/`lane`/`text`/`commitId`.

**Tech Stack:** React + TypeScript, inline SVG, Vitest + React Testing Library.

## Global Constraints

- Branch pill: applies only to the label at stack index 0 when its `kind` is `'branch'`. Solid fill, no stroke, `DARK_LANE_COLORS[lane]`. Right edge exactly equals the node pill's left edge (`pillX(x)`) — no gap, no overlap. Same height/vertical position as the node pill.
- HEAD pill: applies to any label with `kind === 'head'`, regardless of stack position. `fill="none"`, `stroke="#e3b341"`, text color also `#e3b341`. Floats at its existing position — does not touch anything.
- Tag and remote-tracking labels, and any branch label NOT at index 0, keep rendering exactly as before this plan — plain `<text>`, no pill.
- `.commit-graph-label-head`'s CSS `text-decoration: underline` is removed (redundant once the outline pill is the distinguishing treatment).
- Design doc: `docs/superpowers/specs/2026-08-06-commit-graph-label-pills-design.md`.

---

### Task 1: Add branch and HEAD label pills

**Files:**
- Modify: `src/components/CommitGraph/CommitGraph.tsx`
- Modify: `src/components/CommitGraph/CommitGraph.css`
- Test: `src/components/CommitGraph/CommitGraph.test.tsx`

**Interfaces:**
- Consumes: `pillX(x: number): number`, `pillY(y: number): number`, `pillHeight(): number` (existing, from the node-pill work), `NODE_RADIUS`/`LABEL_GAP`/`LABEL_LINE_HEIGHT` (existing constants), `GraphLabel.kind: GraphLabelKind` / `.lane: number` / `.text: string` (existing, `computeGraphLayout.ts`).
- Produces: `darkLaneColor(lane: number): string`, `labelPillWidth(text: string): number`, `branchPillX(x: number, text: string): number`, `headPillX(x: number, text: string): number`, `headPillY(labelBaselineY: number): number` — new module-private functions in `CommitGraph.tsx`.

- [ ] **Step 1: Write the failing tests**

Add these `it` blocks inside the existing `describe('CommitGraph', ...)` in `src/components/CommitGraph/CommitGraph.test.tsx`, right after the `'does not change merge-commit node styling'` test (which was added by the node-pill plan) and before the `repoWithOneCommit` helper:

```tsx
  it('renders a branch pill touching the node pill, with a darker solid fill', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'detached', commitId: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const branchPill = container.querySelector('.commit-graph-branch-pill')
    const nodePill = container.querySelector('.commit-graph-node-pill')
    expect(branchPill).not.toBeNull()
    const branchRight =
      Number(branchPill!.getAttribute('x')) + Number(branchPill!.getAttribute('width'))
    expect(branchRight).toBeCloseTo(Number(nodePill!.getAttribute('x')))
    expect(branchPill!.getAttribute('fill')).toBe('#123a63')
    expect(branchPill!.getAttribute('fill')).not.toBe(nodePill!.getAttribute('fill'))
    expect(branchPill!.hasAttribute('stroke')).toBe(false)
  })

  it('renders an outline-only gold HEAD pill', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const headPill = container.querySelector('.commit-graph-head-pill')
    expect(headPill).not.toBeNull()
    expect(headPill!.getAttribute('fill')).toBe('none')
    expect(headPill!.getAttribute('stroke')).toBe('#e3b341')
  })

  it('renders both a branch pill and a HEAD pill for the same commit, at different rows', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a' },
      head: { type: 'branch', branchName: 'main' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    const branchPill = container.querySelector('.commit-graph-branch-pill')!
    const headPill = container.querySelector('.commit-graph-head-pill')!
    expect(branchPill.getAttribute('y')).not.toBe(headPill.getAttribute('y'))
  })

  it('does not add a pill for a tag or remote-tracking label', () => {
    // No branches at all, so `.commit-graph-branch-pill` can only be
    // present if this rendering path incorrectly pills a tag/remote-tracking
    // label. HEAD is included (at the same commit) to confirm it still gets
    // its own pill independent of the other two label kinds staying plain.
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: {},
      head: { type: 'detached', commitId: 'a' },
      tags: { 'v1.0': 'a' },
      remoteTrackingBranches: { 'origin/main': 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(container.querySelector('.commit-graph-branch-pill')).toBeNull()
    expect(container.querySelector('.commit-graph-head-pill')).not.toBeNull()
    expect(container.querySelector('.commit-graph-label-tag')).not.toBeNull()
    expect(container.querySelector('.commit-graph-label-remote-tracking')).not.toBeNull()
  })

  it('pills only the bottom-most branch label when two branches share a commit', () => {
    const repo = repoWith({
      commits: {
        a: { id: 'a', parents: [], message: 'root', timestamp: 1, tree: {} },
      },
      branches: { main: 'a', develop: 'a' },
      head: { type: 'detached', commitId: 'a' },
    })

    const { container } = render(<CommitGraph repoState={repo} />)

    expect(container.querySelectorAll('.commit-graph-branch-pill')).toHaveLength(1)
    expect(container.querySelectorAll('.commit-graph-label-branch')).toHaveLength(2)
  })
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: FAIL — the 5 new tests fail (`.commit-graph-branch-pill`/`.commit-graph-head-pill` don't exist yet). All pre-existing tests (including the node-pill ones) still pass.

- [ ] **Step 3: Add the new color constants and sizing helpers**

In `src/components/CommitGraph/CommitGraph.tsx`, immediately after the existing `pillHeight()` function (right before `function nodeX(lane: number): number {`), add:

```ts
const DARK_LANE_COLORS = [
  '#123a63',
  '#1c4d29',
  '#5c430e',
  '#6b2e4c',
  '#4a3170',
  '#1f4e73',
]

function darkLaneColor(lane: number): string {
  return DARK_LANE_COLORS[lane % DARK_LANE_COLORS.length]
}

const HEAD_PILL_COLOR = '#e3b341'

const LABEL_PILL_PAD_X = 6
const LABEL_PILL_HEIGHT = 16
// Label text is 0.65rem vs. the commit message's 0.7rem — a smaller
// per-glyph estimate than CHAR_WIDTH_ESTIMATE, same monospace-width
// reasoning as that constant's comment.
const LABEL_CHAR_WIDTH_ESTIMATE = 6

function labelPillWidth(text: string): number {
  return text.length * LABEL_CHAR_WIDTH_ESTIMATE + LABEL_PILL_PAD_X * 2
}

function branchPillX(x: number, text: string): number {
  return pillX(x) - labelPillWidth(text)
}

function headPillX(x: number, text: string): number {
  return x - NODE_RADIUS - LABEL_GAP + LABEL_PILL_PAD_X - labelPillWidth(text)
}

function headPillY(labelBaselineY: number): number {
  return labelBaselineY - LABEL_PILL_HEIGHT + 5
}
```

- [ ] **Step 4: Replace the label rendering block with per-kind pill logic**

In `src/components/CommitGraph/CommitGraph.tsx`, find the existing block (inside the per-node `<g key={node.commitId}>`, right after the `<text className="commit-graph-message">` element):

```tsx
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
```

Replace it with:

```tsx
            {labels.map((label, index) => {
              const labelBaselineY = y + 4 - index * LABEL_LINE_HEIGHT

              if (label.kind === 'branch' && index === 0) {
                const width = labelPillWidth(label.text)
                return (
                  <g key={`${label.kind}-${label.text}`}>
                    <rect
                      className="commit-graph-branch-pill"
                      x={branchPillX(x, label.text)}
                      y={pillY(y)}
                      width={width}
                      height={pillHeight()}
                      rx={pillHeight() / 2}
                      fill={darkLaneColor(label.lane)}
                    />
                    <text
                      x={x - NODE_RADIUS - LABEL_GAP}
                      y={labelBaselineY}
                      textAnchor="end"
                      className="commit-graph-label commit-graph-label-branch"
                    >
                      {label.text}
                    </text>
                  </g>
                )
              }

              if (label.kind === 'head') {
                const width = labelPillWidth(label.text)
                return (
                  <g key={`${label.kind}-${label.text}`}>
                    <rect
                      className="commit-graph-head-pill"
                      x={headPillX(x, label.text)}
                      y={headPillY(labelBaselineY)}
                      width={width}
                      height={LABEL_PILL_HEIGHT}
                      rx={LABEL_PILL_HEIGHT / 2}
                      fill="none"
                      stroke={HEAD_PILL_COLOR}
                      strokeWidth={1.2}
                    />
                    <text
                      x={x - NODE_RADIUS - LABEL_GAP}
                      y={labelBaselineY}
                      textAnchor="end"
                      className="commit-graph-label commit-graph-label-head"
                      fill={HEAD_PILL_COLOR}
                    >
                      {label.text}
                    </text>
                  </g>
                )
              }

              return (
                <text
                  key={`${label.kind}-${label.text}`}
                  x={x - NODE_RADIUS - LABEL_GAP}
                  y={labelBaselineY}
                  textAnchor="end"
                  className={`commit-graph-label commit-graph-label-${label.kind}`}
                  fill={laneColor(label.lane)}
                >
                  {label.text}
                </text>
              )
            })}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm exec vitest run src/components/CommitGraph/CommitGraph.test.tsx`
Expected: PASS — all tests in the file, including the 5 new ones.

- [ ] **Step 6: Update CSS — branch label text color, remove HEAD underline**

In `src/components/CommitGraph/CommitGraph.css`, find:

```css
.commit-graph-label-head {
  text-decoration: underline;
}
```

Replace it with (empty rule removed entirely, since HEAD's distinguishing treatment is now its pill, and the branch label needs an explicit fill now that its `<text>` no longer gets an inline `fill` prop):

```css
.commit-graph-label-branch {
  fill: var(--color-text-on-dark-strong);
}
```

- [ ] **Step 7: Run the full test suite and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS — all test files.

Run: `pnpm exec tsc -b`
Expected: no output (clean).

- [ ] **Step 8: Manual visual check**

Run: `pnpm dev`, open the printed local URL, navigate to `/playground`, and run `git branch feature`, `git checkout feature`, a commit, `git checkout main` to produce a small graph with a branch label and HEAD both visible (on different commits, and — by checking out back onto a branch tip — also together on one commit). Confirm: the branch-name pill visibly touches the commit's node pill with a clear color seam (darker, no border); `HEAD` shows as a gold outline pill, not touching anything; tags/remote-tracking labels (if you have any in view) remain plain text. Stop the dev server (Ctrl+C) when done.

- [ ] **Step 9: Commit**

```bash
git add src/components/CommitGraph/CommitGraph.tsx src/components/CommitGraph/CommitGraph.css src/components/CommitGraph/CommitGraph.test.tsx
git commit -m "feat: add connected branch pill and outline HEAD pill to commit graph labels"
```
