# Commit Graph Auto-Fit Zoom — Design

Follow-up to the pan-margin fix (`docs/superpowers/specs/2026-08-06-commit-graph-node-pill-design.md`
and the label-pills design doc, both already shipped). Addresses a
usability gap those left behind: a small graph (1-3 commits) always
renders at the same fixed default scale as a large one, so it looks tiny
and mostly-empty inside a panel sized for bigger graphs.

## Goal

The graph's default zoom scales with how much content it actually has —
a small graph zooms in to fill the panel, a large graph renders at its
current natural size (same as today) and relies on manual zoom/pan for
the rest. Only applies to `interactive={true}` graphs (`LessonPage`,
`PlaygroundPage`, the dev-only commit-graph gallery) — `WhatIsGitPage`'s
non-interactive illustrative demo has no zoom/pan concept and is
unaffected.

## Behavior

- **Re-fits on every graph shape change** (a new commit, branch, checkout,
  merge — anything that changes the commit graph's node/lane/row layout, or
  its ref-label layout, e.g. a `branch`/`checkout` that adds or removes a
  label at an already-laned commit without touching any count), resetting
  pan to the origin each time. Confirmed in conversation: this is
  preferred over "fit once on mount, then hands-off," since a graph
  growing from 1 to 5 to 10 commits during a lesson should keep looking
  right at each step, not stay locked to whatever fit the first commit.
- **Does NOT re-fit on unrelated `repoState` changes** — editing a file in
  the working directory, staging/unstaging, etc. don't change the commit
  graph's shape, so they must not reset the user's current zoom/pan.
  (See "Technical approach" for how the effect dependency is scoped to
  avoid this.)
- **Clamped to the existing manual zoom range, 1x–3x** (`MIN_SCALE`/
  `MAX_SCALE` in `zoomPan.ts`, unchanged). A tiny graph zooms in toward
  3x; a graph too large to fit at 1x renders at 1x, same as every graph
  does today — no new "zoomed out below 1x" rendering size is
  introduced. Both confirmed as the recommended options in conversation.
- **The "Reset" button now resets to the current fit scale**, not a fixed
  1x — consistent with treating fit scale as "the graph's natural
  starting point" rather than a separate concept from what Reset does.
- Manual zoom via the existing `+`/`−` controls still works from the fit
  scale as a new baseline, within the same 1x-3x bounds — e.g. if fit
  scale for a tiny graph is already 3x, `+` is disabled (already at max,
  same as today's disabled-at-max behavior) and `−` lets the user shrink
  back down if they want the smaller, unscaled view.

## Technical approach

### No `ResizeObserver` needed

The SVG is already sized via `style={{ aspectRatio: `${width} / ${height}` }}`
plus `width: 100%` (`CommitGraph.css`'s `.commit-graph { width: 100%;
height: auto; max-height: 100%; }`), so it always renders at exactly the
padded viewBox's own aspect ratio, filling whatever container box it's
given. That means "what fraction of the visible box is padding vs. real
content" is a pure ratio between numbers `CommitGraph` already computes —
independent of the container's actual on-screen pixel size, so no DOM
measurement or resize-event handling is required.

### Fit scale formula

Using the existing `contentWidth`/`contentHeight` (tight, unpadded — from
the pan-margin fix) and `width`/`height` (padded with `PAN_MARGIN`, same
fix):

```ts
function fitScale(contentWidth: number, contentHeight: number, width: number, height: number): number {
  const raw = Math.min(width / contentWidth, height / contentHeight)
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, raw))
}
```

`Math.min` of the two axis ratios (not `Math.max`) so the computed scale
never makes either axis overflow the box described by `width`/`height` —
both width and height fit within the visible area at the resulting scale,
*provided* `width`/`height` are the actual visible-window size, not the
fully doubled padded viewBox.

**What `CommitGraph.tsx` actually passes as `width`/`height` here**: not
the full padded viewBox size (`contentWidth + PAN_MARGIN * 2` /
`contentHeight + PAN_MARGIN * 2`, which is what the plain-English "`width`/
`height`" naming above might suggest) — it passes
`contentWidth + PAN_MARGIN` / `contentHeight + PAN_MARGIN`, a single
margin, not two. The content's own origin already sits one `PAN_MARGIN`
inside the visible window (the viewBox's `minX`/`minY` are
`contentMinX - PAN_MARGIN` / `-PAN_MARGIN`), so the content only has a
single margin's worth of slack between its own edge and the visible
window's far edge — not two. Passing the fully doubled `width`/`height`
here computes a scale that overflows the visible window by exactly one
`PAN_MARGIN` (caught and fixed as an Important finding in the final
whole-branch review of this feature — see `CommitGraph.tsx`'s call sites
and their surrounding comments for the corrected call).

### Applying it: a `useEffect` keyed on graph shape, not `repoState`

`DEFAULT_VIEW` (currently a module-level constant, `{ scale: MIN_SCALE, tx:
0, ty: 0 }`) becomes computed instead of constant. A `useEffect` recomputes
and applies it whenever the graph's *shape* changes:

```ts
const graphShapeKey = `${contentWidth}-${contentHeight}`

useEffect(() => {
  setView({
    scale: fitScale(contentWidth, contentHeight, contentWidth + PAN_MARGIN, contentHeight + PAN_MARGIN),
    tx: 0,
    ty: 0,
  })
  // eslint-disable-next-line react-hooks/exhaustive-deps -- deliberately
  // scoped to graph shape, not every repoState field (see design doc)
}, [graphShapeKey])
```

**Revision note**: the version originally shipped keyed off
`${layout.nodes.length}-${layout.laneCount}-${layout.rowCount}` instead —
raw node/lane/row counts. That was found (final whole-branch review) to
miss ref-only layout changes: a `git branch`/`git checkout` that adds or
removes a label at an already-laned commit tip changes no count, but does
change `topOffset`/`leftOverflow` and therefore `contentWidth`/
`contentHeight` — so no re-fit would fire even though the fit geometry had
moved. Keying directly off `contentWidth`/`contentHeight` (already
computed above this point in the function, at no extra cost) strictly
dominates the counts-based key: it catches everything the old key caught,
plus this gap.

`graphShapeKey` is a cheap, purpose-built signature: it changes exactly
when the rendered graph's *fit geometry* changes (a new commit, a new
branch creating a lane, a merge changing row layout, a ref label being
added/removed at any commit) and stays stable across unrelated `repoState`
mutations (editing a working-directory file, staging changes) that don't
touch `computeGraphLayout`'s output at all — meeting the "don't re-fit on
unrelated changes" requirement without needing deep-equality checks on
`repoState` itself.

The `handleReset` function changes from `setView(DEFAULT_VIEW)` (static)
to recomputing the same `fitScale(...)` call the effect uses — both paths
converge on one function, so "reset" and "shape changed" always produce
the identical result for a given graph.

### Non-interactive graphs unaffected

`WhatIsGitPage`'s non-interactive call site never constructs a `view`
state at all (`interactive` is false, so the whole zoom/pan branch of the
component is skipped) — this feature only exists inside the
`interactive` code path, so nothing here touches that rendering.

## Non-goals

- No change to `MIN_SCALE`/`MAX_SCALE` themselves (still 1-3, per the
  "same cap as manual zoom" and "floor at today's natural size" answers).
- No `ResizeObserver`/real pixel measurement — the ratio-based approach is
  judged sufficient and avoids a new class of resize-driven re-render.
- No auto-fit for non-interactive `CommitGraph` usage (`WhatIsGitPage`).
- No persistence of a user's manual zoom/pan across a graph-shape change —
  every shape change resets to the fresh fit scale, per the confirmed
  "re-fit on every change" behavior. A user mid-inspection when a new
  commit lands will see their view reset; accepted as the simpler,
  requested behavior over a "fit once" alternative.

## Testing

- `CommitGraph.test.tsx`: a 1-2 commit graph's initial `scale` (read from
  the `commit-graph-transform` group's `transform` attribute) is greater
  than `MIN_SCALE` (zoomed in to fill the panel) and at most `MAX_SCALE`.
  A graph large enough that `fitScale`'s raw computation would fall below
  `MIN_SCALE` renders at exactly `MIN_SCALE` (floor, not negative/below-1
  scale). Adding a commit (re-rendering with a `repoState` whose graph
  shape changed) updates the scale to the new graph's fit value and resets
  `tx`/`ty` to 0. Re-rendering with a `repoState` that changes only
  non-graph fields (e.g. `workingDirectory`) while `commits`/`branches`
  stay the same does NOT reset a manually-changed `tx`/`ty` (regression
  guard for the "don't re-fit on unrelated changes" requirement). Clicking
  "Reset" after manual zooming returns to the fit scale, not a fixed 1x.
