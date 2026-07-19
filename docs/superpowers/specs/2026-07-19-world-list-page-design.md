# World List Page Design (Issue #27)

**Date:** 2026-07-19
**Issue:** [#27 — Wire WorldListPage to real lesson content + progress](https://github.com/R-Raposo/git-game/issues/27)
**Depends on:** #6 (lesson content schema, landed), #9 (localStorage progress, landed)

## Goal

Replace `WorldListPage`'s placeholder with a real world/lesson list driven by lesson
content data, with completed lessons visually marked from localStorage progress.
Adding a new lesson must be purely an edit inside `src/lesson-content/` — no page
code changes.

## Decisions made during brainstorming

- **All three MVP worlds render today**, including Worlds 2 and 3 which have no
  authored lessons yet. Worlds are content data, so the full game shape is visible
  from day one; authoring a world's first lesson later changes nothing on this page.
- **`currentWorldId` stays unused.** The progress store tracks it, but nothing sets
  or reads it in this issue. Wiring it without a consumer is speculative; deferred
  until a real feature (e.g. a "continue" affordance) needs it.
- **The canonical registry moves to lesson-content.** `src/routes/lessons.ts`
  (added during #30 purely as a test seam) is deleted. Content ownership follows
  the design spec's "content data" principle.
- **No lesson/world locking** (per the issue's revised non-goals): progress only
  decorates; every lesson is always navigable.

## Content model

New file `src/lesson-content/worlds.ts`:

```ts
export interface World {
  id: string                 // 'world-1' | 'world-2' | 'world-3'
  title: string              // e.g. "Saving Your Work"
  tagline: string            // one-liner shown under the title
  lessons: ConceptLesson[]   // ordered; empty until a world's lessons are authored
}

export const WORLDS: World[]                          // ordered, all 3 MVP worlds
export const LESSONS: Record<string, ConceptLesson>   // derived from WORLDS at module init
```

- `WORLDS` lists the three worlds from the game design spec:
  `world-1` "Saving Your Work" (lessons: `[gitInitLesson]`),
  `world-2` "Branching Out" (lessons: `[]`),
  `world-3` "Working With Others" (lessons: `[]`).
- `LESSONS` is derived by flattening `WORLDS` — a plain mutable `Record`, preserving
  the test seam established in #30. Derivation happens once at module init, so a
  test injecting a fixture lesson after import must insert it in both places it
  would naturally appear: the target world's `lessons` array (for the list) and
  `LESSONS` (for route resolution). Both are deliberately mutable for this reason.
- **Authoring invariant:** while deriving `LESSONS`, if a lesson's own `worldId`
  differs from the id of the world listing it, or two lessons share an id, the module
  throws at init. Any test importing the barrel then fails immediately, surfacing
  authoring mistakes at the source.
- Both `WORLDS` and `LESSONS` (and the `World` type) are re-exported from the
  lesson-content barrel (`src/lesson-content/index.ts`).

## LessonPage refactor

- Delete `src/routes/lessons.ts`.
- `LessonPage.tsx` imports `LESSONS` from `../lesson-content` instead. No behavior
  change.
- `LessonPage.test.tsx` keeps its fixture-injection seam, importing `LESSONS` from
  `../lesson-content`.

## WorldListPage

Replaces the placeholder entirely:

- `<h1>Worlds</h1>`, then one `<section>` per `WORLDS` entry, in array order:
  - World title as `<h2>`, tagline as a paragraph.
  - A list of lesson links, in array order, each linking to
    `/world/{world.id}/lesson/{lesson.id}` with the lesson's `title` as link text.
  - A world with zero lessons renders "No lessons yet." in place of the list.
- The existing Playground dev link stays.
- No new styling beyond what already exists — visual polish is out of scope.

## Progress display

- `getProgress().completedLessonIds` is read on render.
- A completed lesson's list item shows a visible "✓" marker alongside the link, with
  accessible text (e.g. the marker carries `aria-label="completed"` or the link's
  accessible name includes "completed").
- Progress never gates rendering or navigation: every lesson link always renders
  and always works, regardless of completion state anywhere else.

## Testing

`WorldListPage` component tests (RTL + memory router):

1. All three world titles render, in order, with World 1 listing "git init".
2. Worlds without lessons show the "No lessons yet." empty state.
3. With `git-init` marked complete in progress, its entry shows the completed
   marker; an uncompleted fixture lesson doesn't.
4. Clicking a lesson link navigates to that lesson's `LessonPage` regardless of
   completion state elsewhere (e.g. a World 2 fixture lesson is reachable with
   World 1 untouched).
5. Additive-content test: injecting a fixture lesson (into its world's `lessons`
   array and `LESSONS`, per the seam above) makes it render with a link whose href
   targets its lesson route — no page-code edit involved.

`worlds.ts` tests: registry shape (3 worlds, ordered, ids match the design spec) and
the authoring invariant (mismatched `worldId` throws, duplicate lesson id throws).

`LessonPage.test.tsx`: only the `LESSONS` import location changes.

## Non-goals

- Lesson/world locking or gating of any kind.
- Setting or reading `currentWorldId`.
- Visual/styling polish beyond the existing app baseline.
- World 2/3 lesson content (issues #16-#25).
