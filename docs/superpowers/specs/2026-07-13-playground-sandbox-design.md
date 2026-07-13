# Playground Sandbox — Design

## Status

Approved by user on 2026-07-13. Not yet filed as a GitHub issue. Next step: file the issue (title suggestion: "Add a Playground sandbox route for manually exercising the Terminal"), then run the writing-plans skill against it to produce an implementation plan under `docs/superpowers/plans/`.

## Problem

Issue #4 (terminal command-input) landed and is fully unit/component tested, but it isn't wired into any route — by design, since the real integration (issue #26, LessonPage) depends on lesson content (#6), validators (#7/#8), and persistence (#9), none of which exist yet. That leaves no way to actually see or click around the Terminal in a running browser today. The same problem will recur for issue #5 (commit graph visualization) once it lands.

## Goal

A small, dev-facing sandbox route in the existing app (not a separate build/harness) where a developer can type real git commands into the live `Terminal` component and see the resulting `RepoState` change, without needing any lesson content, validation, or progress-persistence machinery to exist first. Explicitly not real lesson UI — it's throwaway scaffolding that later gets superseded (not extended) by #26.

## Design

### 1. Route & navigation

Add a new route as a sibling of the existing two in `src/router.tsx`:

```tsx
{ path: 'playground', element: <PlaygroundPage /> }
```

Add a plain-text link on `WorldListPage` to `/playground`, labeled to make clear it's a dev tool (e.g. "Playground (dev)"), not part of the world/lesson navigation flow.

### 2. `PlaygroundPage` component

New file: `src/routes/PlaygroundPage.tsx` — one file, following this repo's existing convention of single-file route components (see `WorldListPage.tsx`, `LessonPage.tsx`).

Behavior:
- Owns state: `const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())` (`createEmptyRepo` from `src/git-engine`).
- Renders `<Terminal repoState={repoState} onRepoStateChange={setRepoState} />` (from `src/components/Terminal/Terminal.tsx`) with **no** `supportedCommands` override — all six existing World-1 commands (`init`/`add`/`commit`/`status`/`log`/`diff`) are available, since this is a dev sandbox, not a lesson with unlock gating.
- Renders a read-only state-inspector panel alongside the Terminal: `<pre>{JSON.stringify(repoState, null, 2)}</pre>`, re-rendering live as `repoState` changes. This is a deliberate placeholder for the future commit-graph visualization (issue #5) — see "Future hook" below.
- Renders a "Reset" button that calls `setRepoState(createEmptyRepo())`, letting a developer start over without a full page reload.
- **No persistence.** State is plain in-memory `useState` — a refresh or navigating away always starts from an empty repo. This avoids taking a dependency on issue #9 (localStorage progress persistence), which doesn't exist yet, and avoids writing throwaway persistence logic that would just be deleted once #9 lands.

### 3. Testing

New file: `src/routes/PlaygroundPage.test.tsx` — React Testing Library, colocated next to the source file, matching the existing route-test convention (see `WorldListPage.test.tsx`).

Cases:
- Renders the Terminal's labeled input and the state-inspector panel showing the empty repo's JSON.
- Typing a command (e.g. `git init{Enter}`) into the Terminal updates the JSON panel to reflect the new `repoState`.
- Clicking "Reset" after making changes returns the JSON panel to the empty-repo state.

No new business logic is introduced by this page — `Terminal`, `createEmptyRepo`, and the git-engine operations all already have their own unit/component tests. `PlaygroundPage`'s tests only need to verify the wiring (state flows from Terminal into the page's state, into the JSON panel, and Reset works).

### 4. Future hook for the commit graph (issue #5)

Once #5 lands, a small follow-up change (not part of this issue) replaces the `<pre>` JSON panel with the graph component, fed the same `repoState`. This design deliberately does not try to anticipate issue #5's actual component API — the JSON panel is meant to be thrown away, not adapted, once something better exists.

## Non-goals

- Not a Storybook-style isolated dev harness — it's a normal route in the existing router, reachable by URL and linked from `WorldListPage`.
- Not lesson-gated — no `supportedCommands` restriction, no walkthrough/challenge validation, no progress tracking.
- Not persisted across reloads.
- Not intended to survive past issue #26 landing for real lesson pages — this is scaffolding, not a permanent feature.

## Testing approach

Component tests only (RTL), following the existing pattern for route components. No new pure-logic modules are introduced, so no separate unit-test layer is needed beyond what `Terminal` and `git-engine` already have.
