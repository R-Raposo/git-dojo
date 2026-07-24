# Dark theme design

## Problem

The app has one visual theme (light, landed in issue #41 as a CSS
custom-property token system). There's no dark theme and no way for a
user to switch — everything is hardcoded to light values in
`src/index.css`'s `:root` block.

## Goals

- A full dark theme (grey + dark blue surfaces) covering every route
  and component: buttons, inputs, Terminal, CommitGraph, FileExplorer,
  Modal, ResizablePanels, and body text/fonts.
- The decorative animated background graph (`AppBackground`) switches
  to a light grey in dark mode so it stays visible against the dark
  background, instead of its current blue tint.
- A small icon toggle in the navbar (right of the existing nav links)
  lets the user switch themes on the fly, with no page reload.
- The chosen theme persists across visits.

## Non-goals

- No per-component theme overrides or a third "auto" UI toggle state
  beyond the initial system-preference fallback described below.
- No redesign of layout, spacing, or typography — this is a color-only
  pass reusing the existing token system from issue #41.

## Design

### Theme storage (`src/theme/`)

A new standalone module, following the same storage-agnostic factory
pattern as `src/progress/createProgressStore.ts`:

- `createThemeStore(storage: Storage)` returns `{ getTheme, setTheme }`
  bound to `storage`, persisting under the key `git-game:theme` (value
  `'light'` or `'dark'`). If `storage.getItem`/`setItem` throws, or the
  stored value isn't a recognized theme string, the store silently
  falls back to an in-memory value for that call rather than
  throwing — same resilience posture as progress, without progress's
  "sticky forever" nuance, since a theme glitch is low-stakes and
  worth re-attempting `storage` on the next call.
- `resolveInitialTheme(storage)`: if `storage` has an explicit stored
  theme, use it. Otherwise fall back to
  `window.matchMedia('(prefers-color-scheme: dark)').matches`.
- The default export singleton (`getTheme`/`setTheme`, mirroring
  `src/progress/index.ts`'s shape) is bound to `window.localStorage`.

### Avoiding a flash of the wrong theme

A theme resolved only after React mounts would cause a visible flash
of the default theme before switching. To avoid this, a small inline
`<script>` in `index.html` (no framework dependency, runs before the
app's JS bundle) reads `localStorage['git-game:theme']` — falling back
to `matchMedia('(prefers-color-scheme: dark)')` if absent — and sets
`document.documentElement.dataset.theme` synchronously, before first
paint.

### `useTheme()` hook

`src/theme/useTheme.ts`: a React hook that reads the current value of
`document.documentElement.dataset.theme` (already set by the inline
script by the time React mounts) as its initial state, and exposes:

```ts
const { theme, toggleTheme } = useTheme()
```

`toggleTheme()` flips the theme, writes the new value to
`document.documentElement.dataset.theme`, and calls `setTheme()` from
the theme store to persist it.

### CSS token overrides (`src/index.css`)

All colors in the codebase already flow through the `:root` custom
properties defined in `src/index.css` — verified no other CSS file in
`src/` hardcodes a color literal. Dark mode is therefore a pure
token-swap block, added directly below the existing `:root` block:

```css
:root[data-theme='dark'] {
  --color-bg: #1a1d21;
  --color-surface: #0d1117;
  --color-border: #30363d;
  --color-text: #c9d1d9;
  --color-text-muted: #8b949e;
  --color-accent-rail: #5b9bd5;
  --color-accent-dock: #d99a5b;
  --color-accent-growth: #6fcf87;
  --color-accent-error: #e5534b;
  --color-bg-graph: #8b95a1;
}
```

`--color-bg-graph` is a new token added to *both* the light `:root`
block (`--color-bg-graph: var(--color-accent-rail);`, preserving
today's blue tint) and the dark override above (light grey). It exists
so the decorative background graph can vary independently of the rail
accent color used elsewhere in real UI (CommitGraph, buttons).
`src/components/AppBackground/AppBackground.css` switches its
`.app-bg-graph-node`/`.app-bg-graph-edge` fill/stroke from
`var(--color-accent-rail)` to `var(--color-bg-graph)`.

No other component CSS file needs edits — every other file already
references the shared variables rather than hardcoding colors.

### Toggle component

`src/components/ThemeToggle/ThemeToggle.tsx` + `.css`: a small
icon-only `<button>` using `useTheme()` directly (no props — it's a
single global toggle, not a controlled component like `Terminal` or
`FileExplorer`). Renders an inline SVG sun icon when the dark theme is
active (click switches to light) or an inline SVG moon icon when the
light theme is active (click switches to dark). `aria-label` names the
action ("Switch to dark theme" / "Switch to light theme") rather than
the icon, so it reads clearly for screen readers.

Wired into `src/routes/RootLayout.tsx`, placed after the existing nav
links inside `.root-layout-nav` (or immediately after it, still within
the header) — `src/routes/RootLayout.css` gets a small addition for
its layout/spacing, no other changes.

### Testing

- `src/theme/createThemeStore.test.ts` (mirrors
  `createProgressStore.test.ts`'s structure): get/set round-trip,
  fallback behavior when `storage` throws, fallback behavior when the
  stored value is malformed/unrecognized.
- `src/theme/useTheme.test.tsx`: toggling flips
  `document.documentElement.dataset.theme` and persists via the store.
- `src/components/ThemeToggle/ThemeToggle.test.tsx`: clicking toggles
  the rendered icon and `aria-label`.
- No existing test needs to change — no existing test asserts on
  specific color values.

## Open questions

None — all resolved during brainstorming.
