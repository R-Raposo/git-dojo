# localStorage Progress Persistence — Design Spec

**Date:** 2026-07-18
**Status:** Approved for planning
**Implements:** GitHub issue #9 ("Implement localStorage progress persistence")

## Summary

A small, UI-agnostic module that tracks and persists player progress (completed lessons, current world) to browser `localStorage`, with a safe in-memory fallback if `localStorage` is unavailable or its contents are corrupted. No accounts or backend, per the design spec's MVP persistence scope.

## Goals

- Track completed lesson IDs and the player's current world ID.
- Persist across page reloads via `localStorage`.
- Never crash the app if `localStorage` is unavailable (e.g. disabled, private browsing quota) or contains corrupted/malformed data — degrade to an in-memory-only fallback for the rest of the session instead.
- Expose a simple API other components can call: `getProgress()`, `markLessonComplete(lessonId)`, `setCurrentWorld(worldId)`, per #9's acceptance criteria.
- Structure the module so the fallback path is unit-testable without mocking the global `window.localStorage` object.

## Non-Goals (out of scope for this spec)

- Any UI wiring (progress display, "resume where you left off" screen) — future issues (#26, #27).
- Accounts, backend sync, or multi-device persistence — explicitly out of scope for MVP per the top-level design spec.
- Deriving "current world" automatically from completed lessons — an explicit setter is simpler and doesn't couple this module to lesson-ordering rules it has no other reason to know (see Design).
- Schema versioning/migration for the stored JSON shape — no prior shape exists yet to migrate from; corrupted or unrecognized data is simply treated as absent (see Design).

## Design

### File structure

```
src/progress/
  types.ts               — Progress, ProgressStore types
  createProgressStore.ts — the factory; storage-backend-agnostic
  createProgressStore.test.ts
  index.ts                — barrel: default singleton (backed by window.localStorage) + the factory
```

### Data shape

```ts
export interface Progress {
  completedLessonIds: string[]
  currentWorldId: string | null
}
```

`completedLessonIds` holds `ConceptLesson.id` values (already globally unique per lesson, e.g. `'git-init'` — see `src/lesson-content/types.ts` from issue #6), not `(worldId, lessonId)` pairs — a lesson ID is unambiguous on its own.

### `createProgressStore`

```ts
export interface ProgressStore {
  getProgress(): Progress
  markLessonComplete(lessonId: string): void
  setCurrentWorld(worldId: string): void
}

export function createProgressStore(storage: Storage): ProgressStore {
  let usingFallback = false
  let fallbackProgress: Progress = { completedLessonIds: [], currentWorldId: null }

  function loadProgress(): Progress {
    if (usingFallback) return fallbackProgress
    try {
      const raw = storage.getItem(STORAGE_KEY)
      if (raw === null) return { completedLessonIds: [], currentWorldId: null }
      const parsed: unknown = JSON.parse(raw)
      if (!isValidProgress(parsed)) {
        usingFallback = true
        return fallbackProgress
      }
      return parsed
    } catch {
      usingFallback = true
      return fallbackProgress
    }
  }

  function saveProgress(progress: Progress): void {
    if (usingFallback) {
      fallbackProgress = progress
      return
    }
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(progress))
    } catch {
      usingFallback = true
      fallbackProgress = progress
    }
  }

  return {
    getProgress: () => loadProgress(),
    markLessonComplete: (lessonId) => {
      const progress = loadProgress()
      if (progress.completedLessonIds.includes(lessonId)) return
      saveProgress({
        ...progress,
        completedLessonIds: [...progress.completedLessonIds, lessonId],
      })
    },
    setCurrentWorld: (worldId) => {
      saveProgress({ ...loadProgress(), currentWorldId: worldId })
    },
  }
}
```

(Illustrative — exact code finalized in the implementation plan.)

**Design notes:**

- **Storage is an injected dependency (`Storage` — the DOM interface `window.localStorage` implements), not a hardcoded global.** This is what makes the fallback path testable: a test passes a fake `Storage` implementation whose `getItem`/`setItem` throw, without touching global `window.localStorage` or needing `vi.resetModules()` between tests. Each test gets its own isolated store instance via `createProgressStore(fakeStorage)`.
- **Fallback is sticky for the store's lifetime, not re-attempted per call.** The first failure (thrown exception on read/write, or successfully-read JSON that fails shape validation) sets `usingFallback = true` permanently for that store instance. This is required by the "in-memory fallback survives within the session" behavior: if the store instead re-tried `storage.getItem`/`setItem` on every call, a persistently write-blocked `localStorage` (e.g. quota exceeded) would silently discard every `markLessonComplete` between calls instead of accumulating them in memory.
- **`markLessonComplete` is idempotent.** Calling it twice with the same `lessonId` is a no-op the second time (checked via `Array.includes` before writing) — matches `RepoState`-style operations elsewhere in the codebase where redundant calls don't produce spurious writes.
- **Corrupted data is detected by a runtime type guard, `isValidProgress`,** not just a `JSON.parse` try/catch — `JSON.parse` can successfully return a value that parses as valid JSON but doesn't match the `Progress` shape (e.g. leftover data from an unrelated key collision, or a future schema change). `isValidProgress` checks `completedLessonIds` is a string array and `currentWorldId` is `string | null` before trusting the parsed value.
- **No data is read/written until first use** (no module-side-effect on import) — `getProgress()`/`markLessonComplete()`/`setCurrentWorld()` each call `loadProgress()`/`saveProgress()` lazily, so importing the module never touches `localStorage` by itself (relevant for the default singleton in `index.ts`, which is constructed at module load time but doesn't perform any storage I/O until a consumer calls one of its methods).

### `src/progress/index.ts`

```ts
export type { Progress, ProgressStore } from './types'
export { createProgressStore } from './createProgressStore'

const defaultStore = createProgressStore(window.localStorage)
export const getProgress = defaultStore.getProgress
export const markLessonComplete = defaultStore.markLessonComplete
export const setCurrentWorld = defaultStore.setCurrentWorld
```

Free-function exports match the shape #9's acceptance criteria names directly (`markLessonComplete(id)`, `getProgress()`); `createProgressStore` is also exported for tests and for any future caller that needs an isolated store (none currently planned).

### Testing approach

`createProgressStore.test.ts`, using a hand-built fake `Storage` (an object literal implementing `getItem`/`setItem`, not the DOM's real `localStorage`, so failure modes can be triggered deterministically without touching jsdom's global):

- **Round-trip:** `markLessonComplete('git-init')` then a fresh `createProgressStore` instance over the *same* fake storage object sees `'git-init'` in `getProgress().completedLessonIds` — proves persistence survives a simulated reload (a new store instance stands in for a page reload, since the underlying storage object is what's shared).
- **Idempotence:** calling `markLessonComplete` twice with the same ID results in a single entry, not a duplicate.
- **`setCurrentWorld`:** sets and overwrites `currentWorldId`; independent of `completedLessonIds` (setting one doesn't clobber the other).
- **Unavailable storage:** a fake `Storage` whose `getItem`/`setItem` both throw — `getProgress()` returns empty progress without throwing, `markLessonComplete` doesn't throw, and a *second* call to `getProgress()` on the *same store instance* reflects the update (proving the in-memory fallback persists across calls within the instance's lifetime, not just "doesn't crash once").
- **Corrupted data:** a fake `Storage` whose `getItem` returns a JSON string that parses successfully but doesn't match `Progress` (e.g. `'{"foo":"bar"}'` or `'"just a string"'`) — `getProgress()` returns empty progress rather than throwing or returning the garbage value, and the store continues to function via the fallback (subsequent `markLessonComplete` calls are reflected in later `getProgress()` calls on the same instance).
- **Real `window.localStorage` smoke test (jsdom-provided):** one test using `createProgressStore(window.localStorage)` directly, to confirm the module works against the actual DOM `Storage` interface, not just the hand-built fake — catches any accidental reliance on fake-only behavior.

## Open Questions / Future Work

- Schema versioning for the stored JSON, if `Progress`'s shape ever needs to change in a backward-incompatible way — deferred; no prior shape exists yet, so there's nothing to migrate from.
- Wiring `getProgress`/`markLessonComplete`/`setCurrentWorld` into `WorldListPage`/`LessonPage` — issues #26/#27.
