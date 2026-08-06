# Commit Graph Branch/HEAD Label Pills — Design

Follow-up to `docs/superpowers/specs/2026-08-06-commit-graph-node-pill-design.md`
(the node pill background, already shipped). This adds pill backgrounds to
two of the four ref-label kinds `CommitGraph` renders to the left of each
node: branch names and `HEAD`. Tag and remote-tracking labels are explicitly
out of scope (see Non-goals) — deliberate, to keep this change contained.

## Goal

- The branch-name label at a commit gets its own pill, visually *connected*
  to that commit's existing node pill (shares an edge, no gap) but not
  seamless — a distinct, darker solid fill makes the seam visible even
  though the two pills touch.
- The `HEAD` label gets its own pill, independent of branch/lane color: an
  outline-only gold pill, floating (not touching anything), distinguishing
  it as a pointer/marker rather than a branch.

Chosen via a visual mockup pass (see conversation) — option "C": darker
solid fill with no border for the branch pill (the color jump alone creates
the seam), outline-only for HEAD.

## Visual spec

### Branch label pill

- **Applies to**: the branch-name label immediately adjacent to a commit's
  node — i.e., the label at stack index 0 for that commit, when its kind is
  `'branch'`. Because `computeGraphLayout`'s label list always pushes
  `'branch'` entries before `'head'`/`'remote-tracking'`/`'tag'` (see
  `computeGraphLayout.ts`'s `labels` construction), a branch label is always
  at index 0 for its commit whenever one exists there — it's already
  "closest to the node" today, this just gives that specific slot a pill.
- **Fill**: a solid, non-transparent darker shade of the commit's own lane
  color — a new parallel array, `DARK_LANE_COLORS`, indexed the same way as
  the existing `LANE_COLORS`:

  | Lane color (`LANE_COLORS`) | Dark variant (`DARK_LANE_COLORS`) |
  |---|---|
  | `#58a6ff` | `#123a63` |
  | `#3fb950` | `#1c4d29` |
  | `#d29922` | `#5c430e` |
  | `#f778ba` | `#6b2e4c` |
  | `#a371f7` | `#4a3170` |
  | `#79c0ff` | `#1f4e73` |

- **No border/stroke** — the seam between the branch pill and the node pill
  is purely a fill-color jump (solid dark vs. the node pill's translucent
  lighter tint), not a drawn line.
- **Shape/height**: identical capsule shape to the node pill (`rx` = half
  height), same height, same vertical position (both centered on the node's
  row) — so the two pills' top/bottom edges line up exactly when they touch.
- **Touching**: the branch pill's right edge is exactly the node pill's left
  edge (no gap, no overlap).
- **Text color**: the existing brighter/near-white token
  (`--color-text-on-dark-strong`, added by the node-pill work) — same as the
  commit message text, for consistency.

### HEAD label pill

- **Applies to**: any label with `kind === 'head'`, regardless of its stack
  position (it can be the only label on a commit — e.g. detached HEAD — or
  stacked above a branch label).
- **Fill**: none (`fill="none"`) — outline only.
- **Stroke**: a new literal gold color, `#e3b341`, used for both the pill's
  border and the "HEAD" text itself. Deliberately not reused from any
  existing lane color or the `--color-accent-*` token set — those tokens
  carry other meanings elsewhere (issue #41's rail/dock/growth metaphor
  system) and swap value between light/dark site themes, whereas
  `CommitGraph` always renders on a fixed dark background regardless of site
  theme (same reasoning as `--color-text-on-dark`/`-strong` already being
  theme-independent literals).
- **Not touching anything** — floats at its existing stack position with its
  existing gap, same as today's plain-text HEAD label.
- **`.commit-graph-label-head`'s existing `text-decoration: underline`,
  removed** — redundant once the outline pill itself is the distinguishing
  treatment; keeping both would look cluttered.

### Known overlap, accepted

Lane color `#d29922` (amber) and HEAD's gold (`#e3b341`) are in the same hue
family. If a branch on that lane and HEAD are both labels on the same
commit, the branch's dark-amber solid pill and HEAD's gold outline pill will
share a hue. Judged acceptable: one is a solid fill, the other pure outline
— different enough visual weight that they won't be mistaken for each
other. Not addressed further here.

### Edge case: two branches on the same commit

If two branch refs point at the exact same commit, only the bottom-most one
(stack index 0) gets the connected pill treatment per the rule above; the
second stacks above as **plain text**, same as tags/remote-tracking render
today. Not worth the extra complexity of chaining a third pill on top for a
rare case (real git users don't typically keep two branch names on one
commit for long).

## Non-goals

- Tag and remote-tracking labels — stay plain text, unstyled. (Explicit
  scope decision, confirmed in conversation.)
- Chaining more than two pills together (e.g. HEAD pill touching the branch
  pill) — HEAD stays a floating, non-touching pill regardless of what else
  is stacked at that commit.
- Per-corner rounding (flat on the touching side, rounded on the outer side)
  — both pills use the same full capsule shape (`rx` = half height); the
  visual mockup that was approved used this simpler shape too, and the
  color-jump alone is what reads as "connected but not seamless."

## Technical approach

Same file scope as the node-pill work: `src/components/CommitGraph/CommitGraph.tsx`
and `.css`. No `computeGraphLayout.ts` changes — `GraphLabel` already carries
everything needed (`kind`, `lane`, `text`, `commitId`).

### New constants (alongside the existing `PILL_PAD_X`/`PILL_PAD_Y`/`CHAR_WIDTH_ESTIMATE`)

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
const LABEL_CHAR_WIDTH_ESTIMATE = 6 // labels are 0.65rem vs. the message's 0.7rem

function labelPillWidth(text: string): number {
  return text.length * LABEL_CHAR_WIDTH_ESTIMATE + LABEL_PILL_PAD_X * 2
}
```

### Branch pill geometry

Reuses the existing `pillX`/`pillY`/`pillHeight` from the node-pill work
(same row, same height, right edge touching):

```ts
function branchPillX(x: number, text: string): number {
  return pillX(x) - labelPillWidth(text)
}
```

Rendered rect: `x={branchPillX(x, label.text)}`, `y={pillY(y)}`,
`width={labelPillWidth(label.text)}`, `height={pillHeight()}`,
`rx={pillHeight() / 2}`, `fill={darkLaneColor(label.lane)}` (no
`fillOpacity` override — solid).

Text stays at its current position formula
(`x - NODE_RADIUS - LABEL_GAP`, `textAnchor="end"`) — the pill is sized to
comfortably contain it, not the other way around; no text-position change
needed for the branch case.

### HEAD pill geometry

```ts
function headPillX(x: number, text: string): number {
  return x - NODE_RADIUS - LABEL_GAP + LABEL_PILL_PAD_X - labelPillWidth(text)
}

function headPillY(labelBaselineY: number): number {
  return labelBaselineY - LABEL_PILL_HEIGHT + 5
}
```

Where `labelBaselineY` is the same `y + 4 - index * LABEL_LINE_HEIGHT` value
already used for that label's `<text>` element. (`headPillY`'s `+5` is a
rough vertical-centering fudge around the text baseline — may need a small
visual tweak during implementation, not load-bearing on any test.)

Rendered rect: `fill="none"`, `stroke={HEAD_PILL_COLOR}`,
`strokeWidth={1.2}`, `rx={LABEL_PILL_HEIGHT / 2}`. Text `fill` becomes
`HEAD_PILL_COLOR` instead of `laneColor(label.lane)`.

### Rendering logic change

In the existing `labels.map((label, index) => ...)` block, branch on
`label.kind` (and, for `'branch'`, on `index === 0`) to choose which of the
three treatments (connected dark pill / floating outline pill / current
plain text) to render, per the rules in "Visual spec" above. Tags and
remote-tracking labels, and any non-zero-index branch label, keep rendering
exactly as they do today — same `<text>` element, same classes, untouched.

## Testing

- `CommitGraph.test.tsx`: a commit with a branch label renders a
  `.commit-graph-branch-pill` rect whose right edge (`x + width`) equals the
  node pill's left edge (`x`) exactly; its `fill` is the commit's
  `darkLaneColor`, not `laneColor`. A commit with `HEAD` renders a
  `.commit-graph-head-pill` rect with `fill="none"` and
  `stroke="#e3b341"`. A commit with both `HEAD` and a branch label renders
  both pills, at different rows. A commit with a tag or remote-tracking
  label (no branch/HEAD) renders no pill for that label — plain text only,
  same as before this change. The two-branches-on-one-commit edge case
  renders exactly one `.commit-graph-branch-pill` (for the bottom one).
