# CommitGraph zoom, pan, and reset controls — design

**Issue:** [#59](https://github.com/R-Raposo/good2git/issues/59) — Add zoom, pan, and reset controls to CommitGraph
**Date:** 2026-08-03

## Problem

As a repo's commit history grows (branches, merges, remote-tracking refs, tags),
`CommitGraph`'s SVG gets crowded and hard to read, with no way to get a better
view. Found via dogfooding.

## Scope

Affects every route that renders `CommitGraph`: `LessonPage`, `PlaygroundPage`,
`DevCommitGraphPage`, and `WhatIsGitPage`'s auto-playing fixture demo. These do
not all want the same treatment — `WhatIsGitPage`'s demo auto-advances through
hand-authored fixture frames with no user-controlled `repoState` and no existing
interaction model; adding drag/zoom there would fight the auto-play rather than
help it.

This is a self-contained viewer-interaction feature. `computeGraphLayout.ts`'s
layout algorithm is unaffected — only how the resulting SVG is displayed changes.

## Component API

`CommitGraph` gains one new optional prop:

```ts
interface CommitGraphProps {
  repoState: RepoState
  interactive?: boolean // default false
}
```

`interactive={false}` (or omitted) renders exactly the current markup/behavior —
a bare `<svg viewBox="0 0 width height">`, no wrapper div, no controls. This is a
strict behavioral no-op for any caller that doesn't opt in, so `WhatIsGitPage`
needs no code change at all.

### Call-site decisions

| Route | `interactive` |
|---|---|
| `LessonPage` | `true` |
| `PlaygroundPage` | `true` |
| `DevCommitGraphPage` | `true` |
| `WhatIsGitPage` demo | `false` (default, unchanged) |

## Architecture

When `interactive`, `CommitGraph` renders:

```
<div class="commit-graph-viewport">   <!-- overflow: hidden; cursor: grab/grabbing -->
  <svg viewBox="0 0 width height">
    <g transform="translate(tx,ty) scale(s)">
      ...existing edges, nodes, labels — unchanged...
    </g>
  </svg>
  <div class="commit-graph-controls">  <!-- floating overlay, corner of viewport -->
    <button aria-label="Zoom in">+</button>
    <button aria-label="Zoom out">-</button>
    <button aria-label="Reset view">Reset</button>
  </div>
</div>
```

- `viewBox` stays exactly as computed today (natural content width/height) —
  zoom/pan is applied entirely via the `<g>` transform, not by recomputing
  `viewBox`.
- Zoom/pan state (`scale`, `translateX`, `translateY`) is local component state
  (`useState`), not lifted into `RepoState` or any parent — it's pure viewer
  state, not domain state, and isn't persisted anywhere (no localStorage). This
  also means:
  - A fresh mount of `CommitGraph` always starts at the default view
    (`scale=1, tx=0, ty=0`), for free, via the `useState` initializer — no
    extra reset logic needed. Lesson-to-lesson navigation (which remounts
    `CommitGraph` the same way `Terminal` remounts on lesson change) gets a
    fresh default view along with it.
  - When `interactive`, `repoState` changing (the player runs another command)
    does **not** touch zoom/pan state — the user's current view is preserved.
    Reset is the only way back to the default view, reached via the Reset
    button.

## Interaction behavior

**Buttons**
- `+`/`-` step `scale` by ±25%, clamped to `[1, 3]`. `1` = fit-to-container,
  matching today's non-interactive rendering exactly.
- `-` disables at `scale === 1`; `+` disables at `scale === 3` — clear signal
  the user has hit a bound.
- Reset is always enabled (including at the default state — a harmless no-op)
  and sets `scale=1, tx=0, ty=0`.

**Drag-to-pan**
- Available at all zoom levels (not gated behind `scale > 1`).
- Implemented with Pointer Events (`pointerdown`/`pointermove`/`pointerup`) on
  the viewport div, so mouse and touch both work.
- Pan delta updates `tx`/`ty`, clamped so the graph's content bounding box can
  never be dragged fully out of the viewport — the user can always drag back
  toward center to recover, and can never end up looking at a blank canvas with
  no way back except Reset.
- Cursor feedback: `cursor: grab` at rest, `cursor: grabbing` while a drag is
  in progress (mousedown→mouseup), toggled via a CSS class on drag state.
  Non-interactive mode keeps the default cursor.

**Accessibility**
- Controls are real `<button>` elements, focusable, each with a descriptive
  `aria-label`, styled with the app's shared button style (per the visual
  design system pass documented in `CLAUDE.md`).

## Testing

- Pure helper functions for zoom-step and pan-clamp math, extracted so they're
  unit-testable without simulating real pointer events.
- RTL tests on `CommitGraph`:
  - `interactive=false` (and omitted) renders no `commit-graph-controls` div
    and no viewport wrapper — regression guard for `WhatIsGitPage`, the one
    call site staying non-interactive, and for the default-prop case generally.
  - Button clicks update the `<g>` transform as expected.
  - Buttons disable at their zoom bounds.
  - Reset restores `scale=1, tx=0, ty=0` after zoom/pan changes.

## Non-goals

- No changes to `computeGraphLayout.ts`'s layout algorithm.
- No scroll-wheel/trackpad zoom (buttons only, per the issue's explicit ask).
- No persistence of zoom/pan state across mounts, lessons, or reloads.
- `WhatIsGitPage`'s demo is explicitly out of scope for interactivity.
