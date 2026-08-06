# Commit Graph Branch/HEAD Label Pills — Design

Follow-up to `docs/superpowers/specs/2026-08-06-commit-graph-node-pill-design.md`
(the node pill background, already shipped). This adds pill backgrounds to
two of the four ref-label kinds `CommitGraph` renders to the left of each
node: branch names and `HEAD`. Tag and remote-tracking labels are explicitly
out of scope (see Non-goals) — deliberate, to keep this change contained.

## Goal

- The branch-name label at a commit gets its own pill, visually *connected*
  to that commit's existing node pill by genuinely **overlapping** it — not
  touching edge-to-edge. The overlap zone blends into a third, visibly
  distinct tone via ordinary SVG alpha compositing (the node pill's existing
  translucent fill, painted on top of the branch pill's opaque fill in that
  zone) — no new color or gradient needed.
- The `HEAD` label gets its own pill, independent of branch/lane color: an
  outline-only gold pill, floating (not touching or overlapping anything),
  distinguishing it as a pointer/marker rather than a branch.

Chosen via a visual mockup pass (see conversation) — option "C": darker
solid fill with no border for the branch pill, outline-only for HEAD.

**Revision note**: the first version of this doc described the branch pill
as touching the node pill edge-to-edge with zero overlap. That was a
transcription error — the actual approved mockup had the two pills
overlapping by ~24px, which is what produced the "third color" effect in
the screenshot. This revision corrects the spec to match what was actually
approved, and also fixes a HEAD-pill alignment/spacing bug the edge-to-edge
version's implementation had (see "HEAD label pill" below).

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

- **No border/stroke** — the blended seam comes entirely from compositing,
  not a drawn line.
- **Shape/height**: identical capsule shape to the node pill (`rx` = half
  height), same height, same vertical position (both centered on the node's
  row) — so the two pills' top/bottom edges line up exactly across the
  overlap.
- **Overlap**: the branch pill's right edge extends **24px past** the node
  pill's left edge (i.e. 24px into the node pill's own territory), rather
  than stopping at it. Paint order matters for this to look right: the
  branch pill (opaque) must be painted *before* (behind) the node pill
  (translucent), so the node pill's existing `fillOpacity={0.35}` lets the
  branch pill's darker color show through in the overlap band — that's the
  entire "third color" effect, achieved with zero new color values.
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
- **Not touching or overlapping anything** — floats above the branch/node
  pill's row with a clear vertical gap. Its right edge aligns with the
  node pill's left edge (`pillX(x)`) — i.e. the *original*, non-overlap-
  extended seam position, not the branch pill's overlap-extended edge —
  so it reads as sitting above the seam rather than above the blend zone.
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
- Per-corner rounding (flat on the overlapping side, rounded on the outer
  side) — both pills use the same full capsule shape (`rx` = half height);
  the visual mockup that was approved used this simpler shape too, and the
  overlap/blend alone is what reads as "connected but not seamless."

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

### Branch pill geometry — overlap + paint order

```ts
const BRANCH_PILL_OVERLAP = 24

function branchPillWidth(text: string): number {
  return labelPillWidth(text) + BRANCH_PILL_OVERLAP
}

function branchPillX(x: number, text: string): number {
  return pillX(x) - labelPillWidth(text) // left edge unchanged from before —
    // only the width/right edge grows, via branchPillWidth above
}
```

Rendered rect: `x={branchPillX(x, label.text)}`, `y={pillY(y)}`,
`width={branchPillWidth(label.text)}`, `height={pillHeight()}`,
`rx={pillHeight() / 2}`, `fill={darkLaneColor(label.lane)}` (solid, no
`fillOpacity`).

**Paint order is load-bearing here.** For the overlap band to show the
blended third tone, the branch pill must be painted *before* the node pill
in the SVG (earlier siblings paint first; later ones composite on top). The
current per-node rendering order is node-pill → circle → message text →
labels loop (which is where the branch pill currently lives, *after* the
node pill) — backwards for this effect. This requires restructuring: pull
the branch-pill rect out of the labels loop and render it as its own
element *before* the node-pill rect, keeping the branch-pill *text* (and
every other label) in the existing loop, since only the pill's paint order
matters for blending — the text can render wherever, on top of everything,
same as today.

Text stays at its current position formula
(`x - NODE_RADIUS - LABEL_GAP`, `textAnchor="end"`) — unaffected by the
wider pill.

### HEAD pill geometry — fixed alignment, no overlap

```ts
function headPillX(x: number, text: string): number {
  return pillX(x) - labelPillWidth(text) // same right-edge reference as the
    // branch pill's *original*, non-overlap-extended position
}

function headPillY(labelBaselineY: number): number {
  return labelBaselineY - 22
}
```

Where `labelBaselineY` is the same `y + 4 - index * LABEL_LINE_HEIGHT` value
already used for that label's `<text>` element. The `-22` offset is derived
directly (not a guess): it's tuned so that when HEAD immediately follows one
branch (the common case, `index === 1`), `headPillY`'s resulting rect bottom
edge (`headPillY(labelBaselineY) + LABEL_PILL_HEIGHT`) sits 4px above the
branch/node pill row's top edge (`pillY(y)`) — verified algebraically:
`labelBaselineY = y - 8` at index 1, so `headPillY = y - 30`, bottom edge
`= y - 14`, and `pillY(y) = y - 10`, leaving exactly a 4px gap. At index 0
(HEAD alone, no branch — e.g. detached HEAD) there's no vertical collision
risk at all regardless of this formula, since HEAD's pill sits entirely to
the *left* of the node/commit pill's x-range at that row, not stacked above
it. At index ≥ 2 (rare — two+ branches on one commit, then HEAD) there's
strictly *more* clearance than the index-1 case, so the same formula stays
safe.

*(This replaces the previous version's `headPillX`/`headPillY`, which used
a different, inconsistent right-edge reference for the X coordinate than
the branch pill — causing a visible ~2px rightward misalignment — and an
insufficient vertical offset that let the HEAD pill's bottom edge dip into
the branch pill's top edge by several pixels. Both were real bugs in the
first implementation, not just cosmetic mockup drift.)*

Rendered rect: `fill="none"`, `stroke={HEAD_PILL_COLOR}`,
`strokeWidth={1.2}`, `rx={LABEL_PILL_HEIGHT / 2}`. Text `fill` becomes
`HEAD_PILL_COLOR` instead of `laneColor(label.lane)`.

### Rendering logic change

Per node, render order becomes: **branch pill (if `labels[0]?.kind ===
'branch'`) → node pill → circle → message text → the `labels.map(...)`
loop**, where that loop renders: the branch label's *text only* (its pill
was already rendered above) when `kind === 'branch' && index === 0`; a full
pill + text for `kind === 'head'`; and the existing plain `<text>` for
everything else (tags, remote-tracking, any non-zero-index branch label) —
unchanged from today.

## Testing

- `CommitGraph.test.tsx`: a commit with a branch label renders a
  `.commit-graph-branch-pill` rect whose right edge (`x + width`) equals the
  node pill's left edge **plus `BRANCH_PILL_OVERLAP`** (not equals it
  exactly, per the corrected overlap behavior); its `fill` is the commit's
  `darkLaneColor`, not `laneColor`; it appears *before* `.commit-graph-node-pill`
  in DOM order (paint-order regression guard for the blend effect). A commit
  with `HEAD` renders a `.commit-graph-head-pill` rect with `fill="none"`
  and `stroke="#e3b341"`, whose right edge (`x + width`) equals the node
  pill's left edge exactly (the *non*-overlap-extended reference) and whose
  bottom edge (`y + height`) is strictly less than the node pill's top edge
  (`y`) — i.e. no vertical overlap. A commit with both `HEAD` and a branch
  label renders both pills, at different rows. A commit with a tag or
  remote-tracking label (no branch/HEAD) renders no pill for that label —
  plain text only, same as before this change. The two-branches-on-one-commit
  edge case renders exactly one `.commit-graph-branch-pill` (for the bottom
  one).
