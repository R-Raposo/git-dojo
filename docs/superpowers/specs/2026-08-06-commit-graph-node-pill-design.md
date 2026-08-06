# Commit Graph Node Pill Background — Design

## Goal

Give each commit node in `CommitGraph` a rounded-capsule ("pill") background
behind its circle + commit message, tinted with the color of the branch
(lane) it's on — a lightweight visual grouping cue, not a new interaction or
data concept. Chosen via a visual mockup pass (see conversation) — style "B":
bold-ish tinted fill with brighter message text for contrast.

## Visual spec

- **Shape**: a fully-rounded capsule (`rx` = half the pill's height), not a
  generic rounded rect.
- **Extent**: wraps the node circle and its commit-message text only. Ref
  labels (branch/HEAD/tag names, rendered to the *left* of the node) stay
  outside the pill, as plain unstyled text — keeping the pill's width
  independent of how many labels are stacked on a commit.
- **Color**: `laneColor(node.lane)` — the exact same color already used for
  the node's circle fill and its incoming edge's stroke. No new color
  concept; "the branch it's attached to" is already `node.lane`'s color
  throughout this component.
- **Fill opacity**: ~0.35 (vs. ~0.14 for the rejected "subtle" option) — bold
  enough to read as a grouping at a glance without fighting the graph lines
  for attention.
- **Message text color**: bumped from the current muted
  `var(--color-text-on-dark)` to a brighter/near-white color, since it now
  sits on a tinted fill instead of the plain dark background.
- **Scope**: applies everywhere `CommitGraph` renders — no new prop, no
  opt-out. All four current call sites (`LessonPage`, `PlaygroundPage`, the
  dev-only commit-graph gallery, `WhatIsGitPage`'s non-interactive
  auto-playing demo) pick it up automatically, since it's the same
  component.
- **Merge commits**: unaffected beyond the pill itself — the existing extra
  stroke ring around a merge commit's circle (`commit-graph-node-merge`)
  stays as-is, pill or no pill.

## Technical approach

Purely a rendering change inside `src/components/CommitGraph/CommitGraph.tsx`
and `CommitGraph.css`. `computeGraphLayout.ts` is untouched — it computes
lane/row/depth, not pixel widths or font metrics, and this change doesn't
need it to start.

### Sizing without DOM text measurement

`computeGraphLayout` is a pure function (no DOM access), and `CommitGraph`
itself never measures rendered text width today (existing message/label text
just renders at whatever width the browser gives it — see the `// nodes on
the same row had their unbounded-width message/label text` comment already
in `computeGraphLayout.ts`). Adding a real measurement pass (e.g. rendering
once, calling `getBBox()`, re-rendering) would be a new architectural
pattern for one cosmetic feature — not worth it here.

Instead, estimate width from character count, since the message font
(`.commit-graph-message`) is monospace at a fixed size:

```ts
const CHAR_WIDTH_ESTIMATE = 6.5 // px, tuned for .commit-graph-message's font-size/family
const PILL_PAD_X = 8 // px, horizontal padding beyond node edge / text end
const PILL_PAD_Y = 4 // px, vertical padding above/below the node circle

function pillWidth(message: string): number {
  return (
    NODE_RADIUS + LABEL_GAP + message.length * CHAR_WIDTH_ESTIMATE + PILL_PAD_X
  )
}
```

The pill's left edge sits at `x - NODE_RADIUS - PILL_PAD_X`; its right edge
at `x + pillWidth(message)`; height is `NODE_RADIUS * 2 + PILL_PAD_Y * 2`;
`rx` is half that height (true capsule). This slightly over- or
under-estimates real glyph width depending on the browser's monospace font
metrics, but always errs toward fully covering the text with a bit of extra
padding rather than clipping it — acceptable for a background decoration,
not something a test can (or needs to) assert pixel-exact.

### Rendering

One new `<rect>` per commit, first child inside the existing per-commit
`<g key={node.commitId}>`, so it paints behind the circle and text:

```tsx
<rect
  className="commit-graph-node-pill"
  x={x - NODE_RADIUS - PILL_PAD_X}
  y={y - NODE_RADIUS - PILL_PAD_Y}
  width={pillWidth(node.message) + NODE_RADIUS + PILL_PAD_X}
  height={NODE_RADIUS * 2 + PILL_PAD_Y * 2}
  rx={NODE_RADIUS + PILL_PAD_Y}
  fill={laneColor(node.lane)}
  fillOpacity={0.35}
/>
```

(Exact prop arithmetic to be finalized during implementation — the shape
above is illustrative, not final.)

### CSS

`.commit-graph-message`'s `fill` changes from `var(--color-text-on-dark)` to
a new, brighter token or literal (e.g. `#f0f6fc`-ish) for contrast against
the tinted pill. No other existing class needs to change; `.commit-graph-label`
(ref labels) and `.commit-graph-edge` are untouched.

## Non-goals

- No new `RepoState` or `computeGraphLayout` data — this is styling only.
- No opt-out prop — if a future call site genuinely needs the plain look,
  that's a new decision to make then, not speculative work now.
- No real text-measurement pass (`getBBox`/canvas `measureText`) — the
  character-count estimate is judged good enough for a background pill.
- Ref labels do not get their own pill (rejected option "D" from the visual
  mockup pass).

## Testing

- `CommitGraph.test.tsx`: assert one `.commit-graph-node-pill` rect per
  commit node, with `fill` matching that node's lane color; assert a longer
  commit message produces a wider pill than a shorter one (monotonicity, not
  an exact pixel value); assert the pill renders behind the circle/text (DOM
  order) so it doesn't visually cover them; assert merge-commit styling
  (`commit-graph-node-merge`) is unaffected by the pill's presence.
