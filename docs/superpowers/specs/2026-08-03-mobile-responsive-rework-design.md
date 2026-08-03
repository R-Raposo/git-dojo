# Mobile-responsive rework — design

Date: 2026-08-03

## Problem

The app currently has no mobile support. `RootLayout`'s nav is a plain, non-wrapping
flex row with no hamburger/collapse behavior. `LessonPage` and `PlaygroundPage` are
built on nested `ResizablePanels` trees, pinned to `calc(100vh - header - spacing)`,
assuming a wide horizontal layout and mouse-only divider dragging (`mousedown`/
`mousemove`/`mouseup` — no touch events). Below roughly tablet width these pages
become unusable: panels get squeezed past readability and dividers can't be dragged
on a touchscreen at all. No breakpoint/token convention exists for handling this
(only `WhatIsGitPage.css` has a single precedent `@media (max-width: 48rem)` query
for its two-column grid).

Goal: make the entire app usable on phone-sized viewports, while leaving the desktop
experience visually and structurally unchanged.

## Breakpoint strategy

A single breakpoint, **480px (30rem)**, applied everywhere — nav, page layouts,
grids. No per-component breakpoints. This is defined once as a JS constant
(`MOBILE_BREAKPOINT_PX = 480` in `src/hooks/useIsMobile.ts`) and mirrored as `30rem`
in CSS media queries, so the JS-side hook and CSS media queries can't drift apart.
Above 480px, nothing changes — existing desktop/tablet layout, styling, and behavior
stay exactly as they are today.

## Shared infrastructure (new)

- **`useIsMobile()` hook** (`src/hooks/useIsMobile.ts`) — wraps
  `window.matchMedia('(max-width: 480px)')`, re-evaluates on viewport resize, returns
  a boolean. Used anywhere a component needs to mount a genuinely different React
  tree for mobile (not just different CSS), specifically `LessonPage` and
  `PlaygroundPage` — mounting *both* the desktop `ResizablePanels` tree and a mobile
  tab tree at once would double-mount `Terminal`/`FileExplorer`/`CommitGraph`,
  breaking `Terminal`'s auto-focus-on-mount and duplicating engine-driven UI state.
  The nav hamburger does not need this hook — its markup doesn't fork by device,
  only its CSS presentation does.

- **`MobileTabs` component** (`src/components/MobileTabs/`) — a generic, reusable
  segmented tab switcher: `{ tabs: { id: string; label: string; content: ReactNode
  }[], defaultTabId: string }`. Renders a `tablist`/`tab`/`tabpanel` ARIA structure.
  Not specific to lessons or the playground — a plain UI shell any page can use.

## Hamburger nav (`RootLayout`)

Below 480px, the inline nav row (`RootLayout.tsx:12-29`, currently a plain flex row
of 3 `Link`s + `ThemeToggle`) collapses behind a hamburger button. Both the
hamburger button and the slide-down panel (same links + `ThemeToggle`) are always
present in the DOM; a CSS media query controls which presentation (inline row vs.
hamburger + collapsible panel) is visible. The panel's open/closed state is local
React boolean state on `RootLayout`, toggled by the hamburger button — this is
independent of `useIsMobile()`, since the nav's DOM structure doesn't change, only
its layout/visibility does.

## `LessonPage` / `PlaygroundPage` mobile layout

When `useIsMobile()` is `true`, each page swaps its nested-`ResizablePanels` tree for
a `MobileTabs` instance. When `false`, each renders the existing `ResizablePanels`
tree completely unchanged (byte-for-byte the current desktop behavior).

- **`LessonPage` tabs**: Lesson (explainer/walkthrough text) → Workspace
  (`FileExplorer` above `Terminal`, fixed CSS split — no draggable divider, since
  `ResizablePanels`' divider is mouse-only and touch support isn't in scope) →
  Graph (`CommitGraph`, `interactive`). Default tab: Lesson.
- **`PlaygroundPage` tabs**: Workspace (`FileExplorer` above `Terminal`, same fixed
  split) → Graph. Default tab: Workspace.

The Workspace split uses a plain fixed CSS ratio (`FileExplorer` ~35%, `Terminal`
~65%) rather than `ResizablePanels`, since dragging isn't usable on touch and a
resizable divider isn't a requirement for the mobile experience.

## `FileExplorer` touch affordance

The current file-open trigger is a mouse `dblclick`, which has no direct touch
equivalent (a double-tap gesture is not standard/reliable on mobile web). This
changes to a single-tap/click open trigger, used on both mobile and desktop for
consistency (one interaction model, not two parallel ones) — a small, independent
change from the tab rework above, but needed for `FileExplorer` to be usable at all
inside the mobile Workspace tab.

## Other pages

- **`UnitListPage`**: the lesson-card CSS Grid gets a `@media (max-width: 30rem)`
  query collapsing to a single column, following the exact pattern already
  established in `WhatIsGitPage.css`.
- **`HomePage` / `WhatIsGitPage`**: audit-and-fix only where something actually
  breaks at narrow widths (hero text sizing, etc.) — both are already simple/mostly
  static layouts, `WhatIsGitPage` already has a working breakpoint for its one
  two-column section. No structural rework expected here.
- **`Modal`**: verify/adjust `max-width`/sizing so the file-content editing modal
  doesn't overflow a phone-width viewport.

## Independence of the work

Items below are structured so most can be implemented, reviewed, and merged
independently of each other:

1. Shared infra (`useIsMobile`, `MobileTabs`) — foundational, needed by item 3.
2. Hamburger nav (`RootLayout`) — independent of everything else.
3. `LessonPage`/`PlaygroundPage` mobile tab layout — depends only on item 1.
4. `FileExplorer` touch affordance — independent; benefits item 3 but not blocked by
   it (desktop `dblclick` users are unaffected either way once this ships).
5. `UnitListPage` grid breakpoint — independent, CSS-only.
6. `HomePage`/`WhatIsGitPage`/`Modal` audit-and-fix pass — independent, CSS-only.

## Testing

Manual viewport testing (browser dev-tools device emulation) across all reworked
pages at several widths (360px, the 480px boundary, 768px, desktop), plus a real
touch-device check that `CommitGraph`'s existing pointer-event-based pan/zoom
(landed under issue #59) actually works via touch — expected to already work since
it's pointer-event-based rather than mouse-event-specific, but this must be verified
rather than assumed. No new automated e2e coverage is planned as part of this work
unless follow-up scope calls for it; existing Playwright specs (`e2e/`) are unaffected
since desktop behavior/DOM above 480px is unchanged.

## Non-goals

- No draggable/resizable panel dividers on mobile (fixed split only).
- No new breakpoints beyond the single 480px one.
- No changes to `git-engine`, `command-parser`, or `validation` — this is UI/CSS/
  layout-composition work only.
- No PWA/native-app packaging, offline support, or install prompts.
