# localStorage Progress Persistence Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement GitHub issue #9 — a small, UI-agnostic module (`src/progress/`) that tracks and persists player progress (completed lessons, current world) to `localStorage`, with a safe in-memory fallback if storage is unavailable or its contents are corrupted.

**Architecture:** A `createProgressStore(storage: Storage)` factory returning `{ getProgress, markLessonComplete, setCurrentWorld }`, storage-backend-agnostic so the fallback path is unit-testable without touching global `window.localStorage`. `src/progress/index.ts` exports the factory plus a default singleton (`getProgress`/`markLessonComplete`/`setCurrentWorld` as free functions) backed by the real `window.localStorage`.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies.

## Global Constraints

- No new npm dependencies.
- New files live in `src/progress/`.
- Progress is never used to gate or restrict anything — it is pure tracking data (per the revised scope on issues #26/#27: no lesson/world locking, no command-gating). This module has no notion of "locked" state and must not introduce one.
- The storage key is the literal string `'git-game:progress'`, defined once as a module-private constant in `createProgressStore.ts` (not exported from the barrel).
- `Storage` (the injected parameter type) is the DOM interface `window.localStorage` implements — never hardcode `window.localStorage` inside `createProgressStore.ts` itself; only `src/progress/index.ts`'s default singleton references the real global.
- The first failure (thrown exception on `storage.getItem`/`storage.setItem`, or successfully-parsed JSON that fails the `Progress` shape check) permanently switches that store instance to an in-memory fallback for the rest of its lifetime — never re-attempt `storage` access after the first failure on a given instance.
- `markLessonComplete` is idempotent: calling it twice with the same `lessonId` must not create a duplicate entry.
- None of `getProgress`/`markLessonComplete`/`setCurrentWorld` may throw, regardless of what `storage` does.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: `createProgressStore` + default singleton

**Files:**
- Create: `src/progress/types.ts`
- Create: `src/progress/createProgressStore.ts`
- Test: `src/progress/createProgressStore.test.ts`
- Create: `src/progress/index.ts`

**Interfaces:**
- Produces: `Progress`, `ProgressStore` types; `createProgressStore(storage: Storage): ProgressStore` function — all exported from `src/progress/index.ts`. Default free-function exports `getProgress`, `markLessonComplete`, `setCurrentWorld` (bound to a `window.localStorage`-backed singleton), also from `src/progress/index.ts`.
- Consumes: nothing from other project modules — this is a leaf module with no dependency on `git-engine`/`lesson-content`/`validation`.

- [ ] **Step 1: Write the failing tests**

Create `src/progress/createProgressStore.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { createProgressStore } from './createProgressStore'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size
    },
  }
}

function createThrowingStorage(): Storage {
  const fail = (): never => {
    throw new Error('storage unavailable')
  }
  return {
    getItem: fail,
    setItem: fail,
    removeItem: fail,
    clear: fail,
    key: fail,
    length: 0,
  }
}

function createStorageReturning(rawValue: string): Storage {
  return {
    getItem: () => rawValue,
    setItem: () => {},
    removeItem: () => {},
    clear: () => {},
    key: () => null,
    length: 0,
  }
}

describe('createProgressStore', () => {
  it('persists completed lessons across a simulated reload (shared storage, fresh store instance)', () => {
    const storage = createMemoryStorage()
    const store1 = createProgressStore(storage)
    store1.markLessonComplete('git-init')

    const store2 = createProgressStore(storage)
    expect(store2.getProgress().completedLessonIds).toEqual(['git-init'])
  })

  it('does not add a duplicate entry when marking the same lesson complete twice', () => {
    const store = createProgressStore(createMemoryStorage())
    store.markLessonComplete('git-init')
    store.markLessonComplete('git-init')
    expect(store.getProgress().completedLessonIds).toEqual(['git-init'])
  })

  it('sets and overwrites currentWorldId without affecting completedLessonIds', () => {
    const store = createProgressStore(createMemoryStorage())
    store.markLessonComplete('git-init')
    store.setCurrentWorld('world-1')
    store.setCurrentWorld('world-2')
    expect(store.getProgress()).toEqual({
      completedLessonIds: ['git-init'],
      currentWorldId: 'world-2',
    })
  })

  it('falls back to in-memory tracking when storage is unavailable, without throwing', () => {
    const store = createProgressStore(createThrowingStorage())

    expect(() => store.getProgress()).not.toThrow()
    expect(store.getProgress()).toEqual({ completedLessonIds: [], currentWorldId: null })

    expect(() => store.markLessonComplete('git-init')).not.toThrow()
    expect(store.getProgress().completedLessonIds).toEqual(['git-init'])
  })

  it('falls back to in-memory tracking when stored data does not match the Progress shape', () => {
    const objectShapeStore = createProgressStore(createStorageReturning('{"foo":"bar"}'))
    expect(objectShapeStore.getProgress()).toEqual({ completedLessonIds: [], currentWorldId: null })
    objectShapeStore.markLessonComplete('git-init')
    expect(objectShapeStore.getProgress().completedLessonIds).toEqual(['git-init'])

    const primitiveShapeStore = createProgressStore(createStorageReturning('"just a string"'))
    expect(primitiveShapeStore.getProgress()).toEqual({ completedLessonIds: [], currentWorldId: null })
  })
})
```

> **Post-implementation note (2026-07-18):** a 6th test, "works against the real window.localStorage implementation," was originally planned here but removed during task review. This project's actual Node/Vitest/jsdom environment has a broken `window.localStorage` (no working `getItem`/`setItem`/`removeItem`/`clear`), so the test was silently falling through to the in-memory fallback path and passing without exercising real storage I/O at all — providing no genuine coverage beyond what the fallback tests above already give. Removed rather than patched around (the initial patch attempt required an out-of-scope `vite.config.ts` edit and a global `Storage.prototype`/`vi.stubGlobal` polyfill that didn't fix the underlying issue). The 5 tests above are the actual, shipped test suite.

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/progress/createProgressStore.test.ts`
Expected: FAIL — `createProgressStore.ts` doesn't exist yet (module not found).

- [ ] **Step 3: Write the types**

Create `src/progress/types.ts`:

```ts
export interface Progress {
  completedLessonIds: string[]
  currentWorldId: string | null
}

export interface ProgressStore {
  getProgress(): Progress
  markLessonComplete(lessonId: string): void
  setCurrentWorld(worldId: string): void
}
```

- [ ] **Step 4: Write the implementation**

Create `src/progress/createProgressStore.ts`:

```ts
import type { Progress, ProgressStore } from './types'

const STORAGE_KEY = 'git-game:progress'

function createEmptyProgress(): Progress {
  return { completedLessonIds: [], currentWorldId: null }
}

function isValidProgress(value: unknown): value is Progress {
  if (typeof value !== 'object' || value === null) return false
  const candidate = value as Record<string, unknown>
  return (
    Array.isArray(candidate.completedLessonIds) &&
    candidate.completedLessonIds.every((id) => typeof id === 'string') &&
    (candidate.currentWorldId === null || typeof candidate.currentWorldId === 'string')
  )
}

export function createProgressStore(storage: Storage): ProgressStore {
  let usingFallback = false
  let fallbackProgress: Progress = createEmptyProgress()

  function loadProgress(): Progress {
    if (usingFallback) return fallbackProgress
    try {
      const raw = storage.getItem(STORAGE_KEY)
      if (raw === null) return createEmptyProgress()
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

- [ ] **Step 5: Write the barrel with the default singleton**

Create `src/progress/index.ts`:

```ts
import { createProgressStore } from './createProgressStore'

export type { Progress, ProgressStore } from './types'
export { createProgressStore }

const defaultStore = createProgressStore(window.localStorage)
export const getProgress = defaultStore.getProgress
export const markLessonComplete = defaultStore.markLessonComplete
export const setCurrentWorld = defaultStore.setCurrentWorld
```

- [ ] **Step 6: Run tests to verify they pass**

Run: `pnpm exec vitest run src/progress/createProgressStore.test.ts`
Expected: PASS (5 tests — see the post-implementation note above)

- [ ] **Step 7: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites green.

Run: `pnpm exec eslint src/progress`
Expected: no errors.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 8: Commit**

```bash
git add src/progress/types.ts src/progress/createProgressStore.ts src/progress/createProgressStore.test.ts src/progress/index.ts
git commit -m "feat: implement localStorage progress persistence"
```

---

## Not in scope for this plan

- Any UI wiring (progress display, checkmarks, "resume where you left off") — issues #26/#27.
- Lesson/world locking or command-gating of any kind — explicitly out of scope per the revised #26/#27 scope (2026-07-18): progress is pure tracking, never an access-control mechanism.
- Schema versioning/migration for the stored JSON shape — deferred per the design spec's Open Questions.

## Verification

1. `pnpm exec vitest run` — all tests pass, including the 5 new `createProgressStore` tests.
2. `pnpm exec tsc -b` — no type errors (strict mode).
3. `pnpm exec eslint .` — no lint errors.
