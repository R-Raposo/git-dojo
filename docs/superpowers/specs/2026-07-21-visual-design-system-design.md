# Visual Design System — Design Spec

**Date:** 2026-07-21
**Status:** Approved for planning
**Implements:** GitHub issue #41 ("Visual styling pass for WorldListPage / LessonPage / Terminal / CommitGraph")

## Summary

The app currently has no real visual design: `WorldListPage` and `LessonPage` are bare unstyled HTML, and `Terminal`/`CommitGraph` are dark GitHub-dark-style panels with hardcoded hex colors and no shared token system. This spec defines a light-themed design system — built as swappable CSS custom-property tokens rather than hardcoded values, so a future re-theme (e.g. a dark theme) is a token swap, not a rewrite — plus a metaphor system that gives different command groups different visual treatment (rail/track imagery for branch/merge structure, dock/cargo imagery for staging/commit/remote operations, a green growth accent for branch-creation actions, and deliberately no metaphor for read-only inspection commands), plus a concrete layout for `LessonPage` (three resizable columns) and a first real layout pass for `PlaygroundPage` (previously a dev-only afterthought, now styled as a neutral sandbox since it is slated to become a real player-facing feature).

This is a visual design system spec, not a component-by-component implementation plan — that follows separately once this is approved.

## Goals

- A token-based design system (CSS custom properties for color, typography, spacing) with one fully-specified light theme, structured so a second theme could be added later without restructuring components.
- A defined metaphor-to-component mapping: rail/track for `CommitGraph` (branch/checkout/merge), dock/cargo for `Terminal` staging+commit output and World 3 (remote/clone/push/pull/fetch), a green accent for growth-type actions, and explicitly plain/metaphor-free treatment for `status`/`log`/`diff` output.
- Sans-serif UI typography for headings/body/nav; monospace typography (matching `Terminal`/`CommitGraph`'s existing `Cascadia Code`/`Fira Code`/Consolas stack) for all git terms wherever they appear — command names, branch/commit ids, file paths — including inline in lesson prose, not just inside `Terminal`.
- `Terminal` and `CommitGraph` keep their existing dark-panel treatment (a deliberate "dark device in a light page" pattern), restyled to consume the shared token system instead of hardcoded hex, without a material visual change to today's look.
- A concrete `LessonPage` layout: header band (lesson name + one-line goal) on top, then three columns — lesson content (left), `Terminal` with history growing upward (middle), `CommitGraph` growing upward (right) — with two draggable divider handles letting the player resize the three columns, each column enforcing a sensible minimum width. Sizes are in-memory only, resetting to defaults on navigation/reload (no persistence).
- `WorldListPage` gets a real layout (world cards, restyled ✓-complete marker using the green accent, de-emphasized dev-only Playground link) using the shared token system, with light-touch "journey" framing via the rail accent — no new illustration work.
- `PlaygroundPage` gets a real layout/styling pass using the shared token system, but explicitly no rail/dock/nature metaphor treatment — styled clean and neutral, since it's slated to become a real free-play feature rather than a dev-only sandbox.

## Non-Goals (out of scope for this spec)

- Per-lesson metaphor illustrations / `illustrationKey` (issue #38) — separate content effort, not visual-system work.
- A dark theme — the token system is structured to support one later; only the light theme is specified now.
- Icon fidelity/literalness for rail and dock/cargo motifs (abstract geometric vs. illustrative) — deferred to implementation time, decided per-component as each is actually built.
- A future file-system-view panel representing repo contents in `LessonPage` — noted as a layout extension point (the column layout should not preclude adding a fourth region later) but not designed here.
- Issue #37 (on-demand command reference panel) and #40 (aggregate world/lesson progress count) — separate features, not addressed by this visual pass even though they touch the same pages.
- Persisting resizable-column sizes across sessions — explicitly deferred; sizes reset to defaults on reload.
- Rethinking lesson-content metaphors (the café fixture theme used in walkthrough/challenge content) — this spec covers visual design language only, not lesson content.
- Site-wide information-architecture restructuring: a real landing/home page distinct from `WorldListPage`, a "what is git?" info page, and renaming the "world" concept — surfaced during this design conversation but deliberately deferred to its own follow-up spec, since it touches routing, content authoring, and a rename of a core content-layer abstraction (`src/lesson-content/worlds.ts`, `World` type, `WORLDS`/`LESSONS` registry), not just visual styling. The navbar styled in this spec covers only today's routes (`WorldListPage`, `PlaygroundPage`) and is structured not to block that follow-up.

## Design

### Design tokens (`src/index.css` or a new `src/styles/tokens.css`)

CSS custom properties defined on `:root`, theme-agnostic names so a future theme is an additional block of overrides, not a rename:

```css
:root {
  /* surface */
  --color-bg: #faf8f5;           /* light neutral, off-white/cream, not stark white */
  --color-surface: #ffffff;       /* card/panel surfaces */
  --color-surface-dark: #0d1117;  /* Terminal/CommitGraph panel background (existing value) */
  --color-border: #e2ddd4;

  /* text */
  --color-text: #1f2328;
  --color-text-muted: #6b7280;
  --color-text-on-dark: #c9d1d9;  /* existing Terminal/CommitGraph text color */

  /* metaphor accents */
  --color-accent-rail: #3b6ea5;      /* branch/merge structure (CommitGraph) */
  --color-accent-dock: #b8763e;      /* staging/commit/remote (Terminal output, World 3) */
  --color-accent-growth: #4a8b5c;    /* branch-creation/checkout-type actions, ✓ complete */
  --color-accent-error: #d1453b;

  /* typography */
  --font-ui: system-ui, 'Segoe UI', Roboto, sans-serif;
  --font-code: 'Cascadia Code', 'Fira Code', Consolas, monospace;

  /* spacing scale */
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 0.75rem;
  --space-4: 1rem;
  --space-6: 1.5rem;
  --space-8: 2rem;
}
```

`Terminal.css`/`CommitGraph.css` are updated to reference `--color-surface-dark`, `--color-text-on-dark`, `--font-code`, etc. in place of their current hardcoded hex/font-family values — same visual result, now token-driven.

### Metaphor-to-component mapping

| Component / command group | Treatment |
|---|---|
| `CommitGraph` (branch/checkout/merge) | Rail metaphor: branch lines styled with `--color-accent-rail`; merge commits get a visually distinct "junction" treatment vs. a regular commit; commits conceptually modeled as coupled cars (not fixed stations), since this framing is what lets the metaphor extend to future rearrangement-style operations without contradiction; HEAD marker styled as a position/locomotive indicator. Layout algorithm (`computeGraphLayout.ts`) is unchanged — this is a restyle of existing SVG output, not a new layout. |
| `Terminal` staging/commit output (add/commit) | `--color-accent-dock` used for staging-related success output and prompts. |
| World 3 (remote/clone/push/pull/fetch) | Same `--color-accent-dock` family — a remote is "another port," push/pull is cargo moving between ports, extending the dock metaphor rather than introducing a new one. |
| `status`/`log`/`diff` output | No metaphor styling — plain, high-legibility monospace text only (`--color-text-on-dark` on `--color-surface-dark`, no accent color). |
| Branch-creation/checkout-type actions, ✓ lesson-complete marker | `--color-accent-growth` (green). |
| `WorldListPage` | Light-touch "journey" framing using `--color-accent-rail`, not a new illustrated map. |
| `PlaygroundPage` | No metaphor accent at all — neutral, using only base surface/text/border tokens, matching the plain treatment given to inspection commands. |

### `LessonPage` layout (`src/routes/LessonPage.tsx` + new CSS)

```
+----------------------------------------------------------+
| Header: lesson name + one-line goal statement             |
+------------------+----|--------------------+----|---------+
| Lesson content   | || | Terminal            | || | CommitGraph |
| (left column)    | || | (middle column)     | || | (right col) |
|                  | || | history grows       | || | grows       |
|                  | || | upward              | || | upward      |
+------------------+----+----------------------+----+---------+
```

- Three-column CSS grid/flex layout; two draggable divider elements (`||` above) between left↔middle and middle↔right.
- Each divider updates that column's width in component state (`useState` for column width fractions or pixel widths) on drag; each column has a `min-width` clamp so no column can be dragged to zero/unusable size.
- Sizes are session-only: component state, not persisted to `localStorage`; a fresh mount always starts at default proportions (e.g. roughly even thirds, or content-column-favored default — exact default ratio decided at implementation time).
- `Terminal`'s command history and `CommitGraph`'s rendering already grow in a fixed direction internally; "grows upward" here is about layout/scroll anchoring (newest entry nearest the input / top of the graph) rather than a change to either component's own data model.
- This is genuinely interactive/layout functionality, not pure CSS — the implementation plan should treat the drag-handle behavior as its own small piece of work (state + pointer-event handling), separate from token/CSS styling.

### `WorldListPage` layout

- Each world renders as a card (`--color-surface` background, `--color-border`, `--space-4`/`--space-6` padding, subtle shadow) instead of a plain list.
- Lessons within a world render as a row/list; the existing ✓-complete marker (from `getProgress()`) is restyled using `--color-accent-growth`.
- The dev-only Playground link stays small and muted (`--color-text-muted`), visually de-emphasized since it isn't player-facing content.
- Shared max-width content column and consistent vertical rhythm (spacing scale) — neither route currently has any layout constraints today.

### `PlaygroundPage` layout

- Same token system (surfaces, spacing, typography) as the other routes, but no accent-color/metaphor treatment applied — a neutral sandbox shell, reflecting its shift from dev-only tool to a real player-facing feature.

### Navbar (`src/routes/RootLayout.tsx`)

`RootLayout` already has a minimal `<header>` (just a "Git Learning Game" link home) — styled but not restructured here. A larger site-wide navigation/IA change (a real landing page, a "what is git?" page, and renaming the "world" concept) surfaced during this design conversation but is explicitly **out of scope for this spec** — see Non-Goals. What's in scope now is styling the navbar for *today's* routes only:

- Horizontal top bar (`--color-surface` background, `--color-border` bottom border, `--space-4` horizontal padding).
- App title/logo on the left (`--font-ui`, links to `/`), current `WorldListPage`/`PlaygroundPage` links styled as nav items using base text tokens (no metaphor accent — consistent with the plain treatment given to non-command-specific chrome).
- Structured so that adding more nav items later (once the IA follow-up spec lands) is additive — no layout assumption here should need to be undone.

## Open Questions / Future Work

- Exact default column-width ratios for `LessonPage`'s three-column layout — decided at implementation time.
- Icon literalness (abstract geometric vs. illustrative) for rail/dock motifs — decided per-component as each is implemented.
- Whether/how a future file-system-view panel fits into `LessonPage`'s column layout as a fourth region — noted as an extension point, not designed now.
- A dark theme, built on top of the same token names, once the light theme has shipped and been used for a while.
