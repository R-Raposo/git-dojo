# Dev Commit-Graph Gallery Design

## Purpose

Give developers a dev-only page that renders several `CommitGraph` instances side by side, each fed a different hand-authored `RepoState`, so layout/legibility changes to `CommitGraph`/`computeGraphLayout` (e.g. the issue #35 label-overlap fix) can be eyeballed across a range of repo shapes in one place, without having to click through multiple lessons or manually type commands in the Terminal to reproduce a given shape.

This is a developer tool, not a player-facing feature: no interactivity, no persistence, no lesson content, absent entirely from production.

## Architecture

A single new page component, `DevCommitGraphPage`, registered as a route only when `import.meta.env.DEV` is true, so it (and its route registration) is excluded from production route trees and eligible for dead-code elimination from production bundles. It renders a static array of named `RepoState` fixtures, each in its own labeled card containing a title, a one-line description, and a `CommitGraph` instance. Purely a display gallery — no `Terminal`, no engine mutation, no `localStorage`/progress interaction.

## Components & File Structure

- **`src/routes/DevCommitGraphPage.tsx`** — the page component. Imports the fixture list from `devCommitGraphFixtures.ts` and maps over it, rendering one `<section>` card per fixture (title, description, `<CommitGraph repoState={...} />`), arranged in a responsive grid.
- **`src/routes/devCommitGraphFixtures.ts`** — exports an array of `{ id: string; title: string; description: string; repoState: RepoState }` fixtures, built with `createEmptyRepo()` plus literal commit/branch objects. Hand-authored commit ids and timestamps (never `crypto.randomUUID()`/`Date.now()`), reusing the existing café-themed fixture universe (`menu.txt`/`recipes.txt`/`specials.txt`) for consistency with lesson content.
- **Router wiring**: in the existing router setup, one additional route entry is added conditionally, e.g.:
  ```ts
  ...(import.meta.env.DEV
    ? [{ path: '/dev/commit-graph', element: <DevCommitGraphPage /> }]
    : [])
  ```
- **UI access**: `WorldListPage` already has a dev-labeled Playground link (issue #27). A second dev-labeled link to `/dev/commit-graph` is added next to it, gated the same way (only rendered when `import.meta.env.DEV` is true), so the gallery is reachable through normal UI navigation, not only by typing the URL.

## Fixtures (initial set)

Eight `RepoState` fixtures, covering the main structural shapes `CommitGraph` can render:

1. **Empty repo** — no commits.
2. **Linear history** — single lane, several sequential commits.
3. **Two branches diverging at the same depth** — the minimal reproduction of issue #35's overlap bug.
4. **Three+ branches diverging at the same depth** — issue #35's actual reported scenario (matches the fixture already used in `computeGraphLayout.test.ts`/`CommitGraph.test.tsx`/the git-merge lesson).
5. **Fast-forwardable branch** — a branch strictly ahead of `main`, no divergence.
6. **Completed three-way merge** — a merge commit with two parents, both source branches visible.
7. **Merge conflict in progress** — `RepoState.mergeConflict` populated, conflicted paths present, mirroring the git-merge lesson's conflict walkthrough state.
8. **Remote-tracking branch sharing a commit with local HEAD** — `origin/main` and local `main`/`HEAD` labels stacked on the same commit, exercising the existing per-label vertical-offset stacking (distinct from the row-overlap issue #35 fixed).

## Data Flow & Testing

No data flow beyond fixtures → props: this page is a pure function of its static fixture array, with no `RepoState` mutation and no engine/validation/progress module involved.

Testing:
- **Fixture content-integrity test** (`devCommitGraphFixtures.test.ts`), mirroring the existing lesson-content-integrity test pattern: asserts the fixture array has the expected count and unique ids/titles, and that each `RepoState` is structurally well-formed enough for `computeGraphLayout` to accept without throwing.
- **Page rendering test** (`DevCommitGraphPage.test.tsx`): asserts one card and one `CommitGraph` (one `<svg>`) render per fixture.
- **Route-registration test**: asserts the dev route is present in the router when `import.meta.env.DEV` is true, and confirms (via code review, since Vitest always runs in dev-like mode) that the registration is written as conditional on that flag rather than unconditional.

No changes are needed to `CommitGraph.tsx` or `computeGraphLayout.ts` — this is new content consuming those existing, unmodified components.

## Non-Goals

- No interactivity (no Terminal, no editable repo state, no controls to add/remove commits).
- No production visibility of any kind — route, link, and fixtures are all dev-only.
- No new `CommitGraph`/`computeGraphLayout` functionality — this only exercises what already exists.
