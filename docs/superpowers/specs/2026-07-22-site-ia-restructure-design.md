# Site IA Restructure: Rename "World" → "Unit", New Home Page, "What is git?" Page — Design Spec

**Date:** 2026-07-22
**Status:** Approved for planning
**Implements:** GitHub issue #43 ("Restructure site IA: real landing page, \"what is git?\" page, and rename \"worlds\""), and resolves #39 ("Decide the fate of currentWorldId") by deletion.

## Summary

The current site conflates "home" with the world/lesson list (`WorldListPage` at `/`), has no page explaining what git is or why someone would learn it, and uses "world" as the name for a lesson-group concept that's no longer liked. This spec renames `world` → `unit` throughout the codebase and content, introduces a real landing page and a "What is git?" explainer page, adds a top nav connecting all of it, and flattens the lesson URL scheme so unit membership — a content/UI grouping concept — no longer appears in routes at all. It also deletes the dead `ProgressState.currentWorldId` field (#39) rather than carrying it forward under a new name, since no consumer for it exists in this design.

## Goals

- Rename `world` → `unit` across the content layer (`src/lesson-content/worlds.ts` → `units.ts`, `World` type → `Unit`, `WORLDS`/`WORLDS` ids → `UNITS`/`unit-1` etc., `ConceptLesson.worldId` → `unitId`), the route layer, and all prose references (`CLAUDE.md`, existing spec docs).
- A flattened lesson route, `/learn/:lessonId` (+ `/learn/:lessonId/challenge`), resolved purely by lesson id — matching how `LessonPage` already looks lessons up today (via the `LESSONS` registry, unique by id) — with no unit segment in the URL.
- A dedicated units list at `/learn` (today's `WorldListPage` content, renamed and moved off `/`).
- A new home page at `/` with a static hero, primary CTA into `/learn`, secondary link to `/what-is-git`, and a decorative animated graph background.
- A new "What is git?" page at `/what-is-git`: static explanatory copy beside an animated `CommitGraph` demo (scripted init → commit → branch → merge sequence).
- A top nav present on every route: site name → `/`, "What is git?" → `/what-is-git`, "Learning" → `/learn`, "Playground" → `/playground`.
- Delete `ProgressState.currentWorldId` and `setCurrentWorld` from `src/progress/` — resolves #39.

## Non-Goals (out of scope for this spec)

- Visual design tokens/styling mechanics — those are #41's scope (already specced in `2026-07-21-visual-design-system-design.md`); this spec defines *what pages and routes exist and what they contain*, not new color/spacing tokens. The nav bar, home page, and what-is-git page should consume the existing token system rather than introduce a parallel one.
- A progress-aware home page CTA ("Continue Unit 2") — the home CTA is static; no `getProgress()` read on `/`. If a "continue where you left off" feature is wanted later, it's a new, separate proposal (and would need to reintroduce some form of current-unit tracking, deliberately deleted here).
- Interactive (user-paced) demos on `/what-is-git` — the `CommitGraph` sequence there auto-plays; no click-to-advance controls.
- Rethinking lesson content, café-fixture theming, or per-lesson metaphor illustrations (#38) — unrelated to this IA work.
- `/playground` and `/dev/commit-graph` — unchanged by this spec.

## Design

### 1. Rename: `world` → `unit`

- `src/lesson-content/worlds.ts` → `src/lesson-content/units.ts`: `World` interface → `Unit` (`id`/`title`/`tagline`/`lessons` fields unchanged in shape), `WORLDS` → `UNITS`, `deriveLessons` unchanged in behavior, now reads/validates against `unitId`.
- `ConceptLesson.worldId` (`src/lesson-content/types.ts`) → `unitId`, updated in all 14 lesson files under `src/lesson-content/lessons/`.
- Id values: `world-1`/`world-2`/`world-3` → `unit-1`/`unit-2`/`unit-3` (and any fixture/test lesson ids following the same pattern).
- Barrel re-exports (`src/lesson-content/index.ts`) updated: `Unit`, `UNITS`, `LESSONS` (unchanged name — it was never world-specific).
- `CLAUDE.md` and `docs/superpowers/specs/2026-07-10-git-learning-game-design.md`: all "world" prose references updated to "unit" (including the Milestones-as-Worlds work-tracking convention — GitHub milestones themselves are out of scope for this spec to rename, since that's a project-management change, not a code change; note the mismatch in `CLAUDE.md` if the milestone names aren't updated alongside).
- All test fixtures (`LessonPage.test.tsx`, `WorldListPage.test.tsx` → `UnitListPage.test.tsx`, etc.) updated to use `unitId`/`unit-*` naming.

### 2. Routing

```
/                          -> new home page (HomePage)
/learn                     -> units list (UnitListPage, was WorldListPage)
/learn/:lessonId           -> lesson (LessonPage, unchanged internal phases)
/learn/:lessonId/challenge -> jump straight to a lesson's challenge phase (issue #34's route, moved)
/what-is-git               -> new explainer page (WhatIsGitPage)
/playground                -> unchanged (PlaygroundPage)
/dev/commit-graph          -> unchanged, DEV-gated (DevCommitGraphPage)
```

`LessonPage` already resolves lessons purely via `useParams<{ lessonId: string }>()` against the `LESSONS` registry — `worldId`/`unitId` was never used for lookup, only to reconstruct the challenge link (`src/routes/LessonPage.tsx:121`). That link changes to read `lesson.unitId` off the already-resolved lesson object instead of a route param, so dropping the segment from the URL requires no new lookup logic — just deleting the param and its one existing usage site.

`WorldListPage.tsx` is renamed `UnitListPage.tsx`; its content (unit cards, per-lesson ✓ marks, dev Playground link) is unchanged by this spec — only its route (`/learn` instead of `/`) and internal naming (`unitId` instead of `worldId`) change. (Any further layout/styling changes to this page remain #41's concern.)

### 3. Top nav (new component)

A horizontal bar rendered on every route (via a layout route wrapping `<Outlet />` in `router.tsx`):

| Label | Target |
|---|---|
| "Git Learning Game" (site name/logo) | `/` |
| "What is git?" | `/what-is-git` |
| "Learning" | `/learn` |
| "Playground" | `/playground` |

No active-route highlighting behavior is specified here — a reasonable default (e.g. a bottom border on the current route) is left to implementation, consuming the #41 token system.

### 4. Home page (`/`)

Static hero: tagline copy, primary CTA button into `/learn` ("Start Learning"), secondary link into `/what-is-git` ("What is git?"). No progress-awareness, no `getProgress()` read.

Behind the hero content, a **decorative animated graph background**: an abstract network of nodes and connecting lines, slowly drifting/pulsing, rendered as low-opacity SVG (`pointer-events: none`, `z-index` below the hero text). This is explicitly *not* a `CommitGraph` render and carries no git semantics — pure ambient decoration, independent of the literal demo on `/what-is-git`. Respects `prefers-reduced-motion`: when set, the animation freezes on a single static frame (nodes/edges still rendered, no motion) rather than being removed entirely.

### 5. "What is git?" page (`/what-is-git`)

Static explanatory copy in 2-3 short sections (what version control is, why it matters, what this game teaches), laid out beside an animated `CommitGraph` demo:

- The existing `CommitGraph` component is fed a scripted, hand-authored sequence of fixture `RepoState` snapshots (init → first commit → branch → second commit on branch → merge), similar in spirit to the fixtures already used in `DevCommitGraphPage`.
- The sequence auto-plays on a loop (or restarts when the component scrolls into view — implementation's choice, not load-bearing to this spec), advancing through the snapshots at a fixed interval.
- No user interaction, no click-to-advance controls, no new lesson-content schema involvement — this is presentational only, built from a new small local fixture array colocated with `WhatIsGitPage`, not integrated into `src/lesson-content/`.

### 6. `ProgressState.currentWorldId` — deleted (#39)

`src/progress/`: `ProgressState.currentWorldId` field and the `setCurrentWorld` export are deleted entirely (not renamed to `currentUnitId`). No code in this spec's design reads or writes current-unit tracking; carrying the field forward under a new name would just be renaming dead code. `createProgressStore`'s shape validation is updated to no longer expect/tolerate the field.

## Testing

- Rename-only changes (types, ids, field names) are covered by updating existing tests in place (`LessonPage.test.tsx`, `UnitListPage.test.tsx`, lesson content-integrity tests) — no new test *behavior*, just renamed fixtures/assertions.
- New route behavior (`/`, `/learn`, `/what-is-git`, flattened `/learn/:lessonId`) gets component tests analogous to existing route tests: `HomePage`/`WhatIsGitPage` render their static content and CTA links resolve to the right paths; `LessonPage`'s challenge-link construction is tested against `lesson.unitId` instead of a route param.
- The animated backgrounds (home page decorative graph, what-is-git `CommitGraph` sequence) are visual/presentational — verified by manual browser check (per this project's UI-change convention), not asserted against in Vitest/RTL beyond confirming the components mount without error.
- `src/progress/` tests: existing `currentWorldId`/`setCurrentWorld` test cases are deleted (not adapted), since the feature is removed, not renamed.
