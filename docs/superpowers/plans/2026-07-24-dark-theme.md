# Dark Theme Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a full dark theme (grey + dark blue surfaces) with a navbar toggle, covering every route/component, persisted across visits with no flash-of-wrong-theme on load.

**Architecture:** A storage-agnostic `createThemeStore` factory (same pattern as `src/progress/createProgressStore.ts`) persists the chosen theme under `localStorage['git-game:theme']`. An inline `<script>` in `index.html` sets `document.documentElement.dataset.theme` synchronously before first paint (before React or any CSS-in-JS runs) to avoid a flash. A `useTheme()` hook reads/writes that same `dataset.theme` attribute and the store. A `:root[data-theme='dark']` CSS block in `src/index.css` overrides the existing light-mode custom properties (all consuming CSS already reads from these properties, so no other CSS file needs edits except `AppBackground.css`, which gets a new `--color-bg-graph` token so the decorative background can vary independently of the `--color-accent-rail` token used by real UI). A `ThemeToggle` icon button wired into `RootLayout`'s nav calls `toggleTheme()`.

**Tech Stack:** React 18 + TypeScript (strict), Vite, Vitest + React Testing Library, plain CSS custom properties (no CSS-in-JS).

## Global Constraints

- Storage key: `git-game:theme`, values are the literal strings `'light'` or `'dark'` — copied verbatim from the design spec.
- `createThemeStore`'s fallback is **not sticky** (unlike `createProgressStore`): each call re-attempts `storage` rather than permanently switching to in-memory mode after one failure — spec: "without progress's 'sticky forever' nuance, since a theme glitch is low-stakes and worth re-attempting `storage` on the next call."
- No per-component theme overrides, no third "auto" toggle UI state — spec non-goal.
- No layout/spacing/typography changes — color tokens only.
- No existing test may need to change color-value assertions — spec states no existing test asserts specific color values; if any change turns out to be needed, treat that as a signal something in this plan is wrong, not a green light to loosen an assertion.

---

## File Structure

- `src/theme/types.ts` — `Theme` type (`'light' | 'dark'`) and `ThemeStore` interface.
- `src/theme/createThemeStore.ts` — the storage-agnostic factory.
- `src/theme/createThemeStore.test.ts` — round-trip / fallback tests.
- `src/theme/resolveInitialTheme.ts` — `storage` override else `matchMedia` fallback, shared by the inline bootstrap logic's *runtime* (React-side) equivalent and directly unit-testable (the inline `<script>` itself is plain untestable markup, kept intentionally tiny).
- `src/theme/resolveInitialTheme.test.ts` — tests for the fallback precedence.
- `src/theme/useTheme.ts` — the hook.
- `src/theme/useTheme.test.tsx` — hook behavior tests.
- `src/theme/index.ts` — barrel (`createThemeStore`, `getTheme`, `setTheme`, `useTheme`, `Theme` type).
- `index.html` — add the inline flash-prevention `<script>`.
- `src/index.css` — add `--color-bg-graph` to `:root` and the new `:root[data-theme='dark']` override block.
- `src/components/AppBackground/AppBackground.css` — swap `--color-accent-rail` for `--color-bg-graph` on the two graph-fill rules.
- `src/components/ThemeToggle/ThemeToggle.tsx` + `.css` + `.test.tsx` — the toggle button.
- `src/routes/RootLayout.tsx` + `.css` — wire in `<ThemeToggle />`.

---

## Task 1: Theme types and storage-agnostic store

**Files:**
- Create: `src/theme/types.ts`
- Create: `src/theme/createThemeStore.ts`
- Test: `src/theme/createThemeStore.test.ts`

**Interfaces:**
- Produces: `Theme = 'light' | 'dark'`; `ThemeStore { getTheme(): Theme; setTheme(theme: Theme): void }`; `createThemeStore(storage: Storage): ThemeStore`.

- [ ] **Step 1: Write the failing tests**

```ts
// src/theme/createThemeStore.test.ts
import { describe, expect, it } from 'vitest'
import { createThemeStore } from './createThemeStore'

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
  return { getItem: fail, setItem: fail, removeItem: fail, clear: fail, key: fail, length: 0 }
}

function createStorageReturning(rawValue: string | null): Storage {
  return {
    getItem: () => rawValue,
    setItem: () => {},
    removeItem: () => {},
    clear: () => {},
    key: () => null,
    length: 0,
  }
}

describe('createThemeStore', () => {
  it('returns null from getTheme when nothing has been stored yet', () => {
    const store = createThemeStore(createMemoryStorage())
    expect(store.getTheme()).toBeNull()
  })

  it('persists a theme across a simulated reload (shared storage, fresh store instance)', () => {
    const storage = createMemoryStorage()
    const store1 = createThemeStore(storage)
    store1.setTheme('dark')

    const store2 = createThemeStore(storage)
    expect(store2.getTheme()).toBe('dark')
  })

  it('falls back to null when storage.getItem throws, without throwing', () => {
    const store = createThemeStore(createThrowingStorage())
    expect(() => store.getTheme()).not.toThrow()
    expect(store.getTheme()).toBeNull()
  })

  it('does not throw when storage.setItem throws', () => {
    const store = createThemeStore(createThrowingStorage())
    expect(() => store.setTheme('dark')).not.toThrow()
  })

  it('falls back to null when the stored value is not a recognized theme string', () => {
    const store = createThemeStore(createStorageReturning('sepia'))
    expect(store.getTheme()).toBeNull()
  })

  it('re-attempts storage on the next call after a prior failure (non-sticky fallback)', () => {
    let shouldThrow = true
    const storage: Storage = {
      getItem: () => {
        if (shouldThrow) throw new Error('storage unavailable')
        return 'dark'
      },
      setItem: () => {},
      removeItem: () => {},
      clear: () => {},
      key: () => null,
      length: 0,
    }
    const store = createThemeStore(storage)
    expect(store.getTheme()).toBeNull()
    shouldThrow = false
    expect(store.getTheme()).toBe('dark')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/theme/createThemeStore.test.ts`
Expected: FAIL — `Cannot find module './createThemeStore'`

- [ ] **Step 3: Write `src/theme/types.ts`**

```ts
export type Theme = 'light' | 'dark'

export interface ThemeStore {
  getTheme(): Theme | null
  setTheme(theme: Theme): void
}
```

- [ ] **Step 4: Write `src/theme/createThemeStore.ts`**

```ts
import type { Theme, ThemeStore } from './types'

const STORAGE_KEY = 'git-game:theme'

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark'
}

export function createThemeStore(storage: Storage): ThemeStore {
  return {
    getTheme(): Theme | null {
      try {
        const raw = storage.getItem(STORAGE_KEY)
        return isTheme(raw) ? raw : null
      } catch {
        return null
      }
    },
    setTheme(theme: Theme): void {
      try {
        storage.setItem(STORAGE_KEY, theme)
      } catch {
        // Low-stakes: the next getTheme()/setTheme() call simply re-attempts storage.
      }
    },
  }
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm vitest run src/theme/createThemeStore.test.ts`
Expected: PASS (6 tests)

- [ ] **Step 6: Commit**

```bash
git add src/theme/types.ts src/theme/createThemeStore.ts src/theme/createThemeStore.test.ts
git commit -m "feat: add storage-agnostic theme store"
```

---

## Task 2: `resolveInitialTheme` (storage-or-system-preference resolution)

**Files:**
- Create: `src/theme/resolveInitialTheme.ts`
- Test: `src/theme/resolveInitialTheme.test.ts`

**Interfaces:**
- Consumes: `ThemeStore` from Task 1 (`src/theme/types.ts`, `src/theme/createThemeStore.ts`).
- Produces: `resolveInitialTheme(store: ThemeStore, matchesDark: boolean): Theme` — pure function, no direct `window.matchMedia` call inside it, so it's trivially unit-testable; callers pass in the already-evaluated boolean.

- [ ] **Step 1: Write the failing tests**

```ts
// src/theme/resolveInitialTheme.test.ts
import { describe, expect, it } from 'vitest'
import { resolveInitialTheme } from './resolveInitialTheme'
import type { ThemeStore } from './types'

function storeReturning(theme: 'light' | 'dark' | null): ThemeStore {
  return { getTheme: () => theme, setTheme: () => {} }
}

describe('resolveInitialTheme', () => {
  it('uses the stored theme when one is present, regardless of system preference', () => {
    expect(resolveInitialTheme(storeReturning('light'), true)).toBe('light')
    expect(resolveInitialTheme(storeReturning('dark'), false)).toBe('dark')
  })

  it('falls back to dark when nothing is stored and the system prefers dark', () => {
    expect(resolveInitialTheme(storeReturning(null), true)).toBe('dark')
  })

  it('falls back to light when nothing is stored and the system does not prefer dark', () => {
    expect(resolveInitialTheme(storeReturning(null), false)).toBe('light')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/theme/resolveInitialTheme.test.ts`
Expected: FAIL — `Cannot find module './resolveInitialTheme'`

- [ ] **Step 3: Write `src/theme/resolveInitialTheme.ts`**

```ts
import type { Theme, ThemeStore } from './types'

export function resolveInitialTheme(store: ThemeStore, matchesDark: boolean): Theme {
  const stored = store.getTheme()
  if (stored !== null) return stored
  return matchesDark ? 'dark' : 'light'
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/theme/resolveInitialTheme.test.ts`
Expected: PASS (3 tests)

- [ ] **Step 5: Commit**

```bash
git add src/theme/resolveInitialTheme.ts src/theme/resolveInitialTheme.test.ts
git commit -m "feat: add resolveInitialTheme storage-or-system-preference resolver"
```

---

## Task 3: Inline flash-prevention script in `index.html`

**Files:**
- Modify: `index.html`

This step has no unit test — it's plain markup that runs before any JS module graph loads, and its only observable effect (`document.documentElement.dataset.theme` being correct at first paint) is a manual/visual check, not something Vitest+jsdom can meaningfully assert (jsdom has no real paint timing). Verification for this step is the manual check in its own step below, not an automated test.

- [ ] **Step 1: Add the inline script to `index.html`, before `main.tsx` loads**

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>Git Learning Game</title>
    <script>
      ;(function () {
        var stored = null
        try {
          stored = window.localStorage.getItem('git-game:theme')
        } catch (e) {
          stored = null
        }
        var theme =
          stored === 'light' || stored === 'dark'
            ? stored
            : window.matchMedia('(prefers-color-scheme: dark)').matches
              ? 'dark'
              : 'light'
        document.documentElement.dataset.theme = theme
      })()
    </script>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 2: Manual check — confirm the attribute is set before React mounts**

Run: `pnpm run dev`, open the app in a browser, open devtools, run `document.documentElement.dataset.theme` in the console.
Expected: `"light"` or `"dark"` (matching your OS preference, since nothing is stored yet).

- [ ] **Step 3: Commit**

```bash
git add index.html
git commit -m "feat: set initial theme attribute before first paint"
```

---

## Task 4: CSS token overrides for dark mode

**Files:**
- Modify: `src/index.css`
- Modify: `src/components/AppBackground/AppBackground.css`

**Interfaces:**
- Consumes: nothing from earlier tasks (pure CSS).
- Produces: `--color-bg-graph` token, consumed by `AppBackground.css`; `:root[data-theme='dark']` override block, consumed automatically by every component already reading the shared custom properties.

- [ ] **Step 1: Add `--color-bg-graph` to the existing light `:root` block in `src/index.css`**

Add this line inside the existing `:root { ... }` block (in the "metaphor accents" group, right after `--color-accent-error`):

```css
  --color-bg-graph: var(--color-accent-rail);
```

- [ ] **Step 2: Add the dark override block directly below the `:root` block in `src/index.css`**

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

Note: `--color-surface-dark` and `--color-text-on-dark` (used by `Terminal.css`, `CommitGraph.css`, `WhatIsGitPage.css`) are deliberately **not** overridden here — those tokens back the always-dark terminal/graph surfaces that are visually dark in both themes by design, independent of the light/dark toggle.

- [ ] **Step 3: Update `src/components/AppBackground/AppBackground.css` to use the new token**

Change:

```css
.app-bg-graph-node {
  fill: var(--color-accent-rail);
}

.app-bg-graph-edge {
  stroke: var(--color-accent-rail);
  stroke-width: 0.2;
}
```

to:

```css
.app-bg-graph-node {
  fill: var(--color-bg-graph);
}

.app-bg-graph-edge {
  stroke: var(--color-bg-graph);
  stroke-width: 0.2;
}
```

- [ ] **Step 4: Run the full test suite to confirm nothing broke**

Run: `pnpm vitest run`
Expected: PASS — no existing test asserts specific color values (per spec), so this is a no-regression check, not a targeted one.

- [ ] **Step 5: Manual check — toggle `data-theme` by hand and eyeball the app**

Run: `pnpm run dev`, open devtools console, run:
```js
document.documentElement.dataset.theme = 'dark'
```
Expected: page background, header, buttons, and the decorative background graph all switch to dark/grey colors; re-running with `'light'` reverts them.

- [ ] **Step 6: Commit**

```bash
git add src/index.css src/components/AppBackground/AppBackground.css
git commit -m "feat: add dark theme CSS token overrides"
```

---

## Task 5: `useTheme()` hook

**Files:**
- Create: `src/theme/useTheme.ts`
- Create: `src/theme/index.ts`
- Test: `src/theme/useTheme.test.tsx`

**Interfaces:**
- Consumes: `createThemeStore` (Task 1), `Theme` type (Task 1).
- Produces: `useTheme(): { theme: Theme; toggleTheme: () => void }`, and the barrel re-exports `createThemeStore`, `getTheme`, `setTheme`, `useTheme`, `Theme` for `ThemeToggle` (Task 6) to consume.

- [ ] **Step 1: Write the failing tests**

```tsx
// src/theme/useTheme.test.tsx
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useTheme } from './useTheme'

afterEach(() => {
  window.localStorage.clear()
  document.documentElement.dataset.theme = ''
})

describe('useTheme', () => {
  it('reads the initial theme from document.documentElement.dataset.theme', () => {
    document.documentElement.dataset.theme = 'dark'
    const { result } = renderHook(() => useTheme())
    expect(result.current.theme).toBe('dark')
  })

  it('toggleTheme flips the theme and updates the DOM attribute', () => {
    document.documentElement.dataset.theme = 'light'
    const { result } = renderHook(() => useTheme())

    act(() => {
      result.current.toggleTheme()
    })

    expect(result.current.theme).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
  })

  it('toggleTheme persists the new theme to localStorage', () => {
    document.documentElement.dataset.theme = 'light'
    const { result } = renderHook(() => useTheme())

    act(() => {
      result.current.toggleTheme()
    })

    expect(window.localStorage.getItem('git-game:theme')).toBe('dark')
  })

  it('toggling twice returns to the original theme', () => {
    document.documentElement.dataset.theme = 'light'
    const { result } = renderHook(() => useTheme())

    act(() => {
      result.current.toggleTheme()
      result.current.toggleTheme()
    })

    expect(result.current.theme).toBe('light')
    expect(document.documentElement.dataset.theme).toBe('light')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/theme/useTheme.test.tsx`
Expected: FAIL — `Cannot find module './useTheme'`

- [ ] **Step 3: Write `src/theme/useTheme.ts`**

```ts
import { useState } from 'react'
import { createThemeStore } from './createThemeStore'
import type { Theme } from './types'

const themeStore = createThemeStore(window.localStorage)

function readCurrentTheme(): Theme {
  const attr = document.documentElement.dataset.theme
  return attr === 'dark' ? 'dark' : 'light'
}

export function useTheme(): { theme: Theme; toggleTheme: () => void } {
  const [theme, setThemeState] = useState<Theme>(readCurrentTheme)

  function toggleTheme(): void {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    themeStore.setTheme(next)
    setThemeState(next)
  }

  return { theme, toggleTheme }
}
```

- [ ] **Step 4: Write `src/theme/index.ts`**

```ts
import { createThemeStore } from './createThemeStore'

export type { Theme, ThemeStore } from './types'
export { createThemeStore }
export { useTheme } from './useTheme'
export { resolveInitialTheme } from './resolveInitialTheme'

const defaultStore = createThemeStore(window.localStorage)
export const getTheme = defaultStore.getTheme
export const setTheme = defaultStore.setTheme
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm vitest run src/theme/useTheme.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 6: Commit**

```bash
git add src/theme/useTheme.ts src/theme/useTheme.test.tsx src/theme/index.ts
git commit -m "feat: add useTheme hook"
```

---

## Task 6: `ThemeToggle` component

**Files:**
- Create: `src/components/ThemeToggle/ThemeToggle.tsx`
- Create: `src/components/ThemeToggle/ThemeToggle.css`
- Test: `src/components/ThemeToggle/ThemeToggle.test.tsx`

**Interfaces:**
- Consumes: `useTheme` from `src/theme/index.ts` (Task 5).
- Produces: default-exported `ThemeToggle` component, no props, for `RootLayout` (Task 7) to render.

- [ ] **Step 1: Write the failing tests**

```tsx
// src/components/ThemeToggle/ThemeToggle.test.tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import ThemeToggle from './ThemeToggle'

afterEach(() => {
  window.localStorage.clear()
  document.documentElement.dataset.theme = ''
})

describe('ThemeToggle', () => {
  it('shows a "Switch to dark theme" button when the light theme is active', () => {
    document.documentElement.dataset.theme = 'light'
    render(<ThemeToggle />)
    expect(screen.getByRole('button', { name: 'Switch to dark theme' })).toBeInTheDocument()
  })

  it('shows a "Switch to light theme" button when the dark theme is active', () => {
    document.documentElement.dataset.theme = 'dark'
    render(<ThemeToggle />)
    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument()
  })

  it('flips the accessible name and the DOM attribute when clicked', async () => {
    document.documentElement.dataset.theme = 'light'
    const user = userEvent.setup()
    render(<ThemeToggle />)

    await user.click(screen.getByRole('button', { name: 'Switch to dark theme' }))

    expect(screen.getByRole('button', { name: 'Switch to light theme' })).toBeInTheDocument()
    expect(document.documentElement.dataset.theme).toBe('dark')
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/components/ThemeToggle/ThemeToggle.test.tsx`
Expected: FAIL — `Cannot find module './ThemeToggle'`

- [ ] **Step 3: Write `src/components/ThemeToggle/ThemeToggle.tsx`**

```tsx
import { useTheme } from '../../theme'
import './ThemeToggle.css'

function ThemeToggle() {
  const { theme, toggleTheme } = useTheme()
  const label = theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'

  return (
    <button type="button" className="theme-toggle" aria-label={label} onClick={toggleTheme}>
      {theme === 'dark' ? (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <circle cx="12" cy="12" r="5" fill="currentColor" />
          <g stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="12" y1="1" x2="12" y2="3" />
            <line x1="12" y1="21" x2="12" y2="23" />
            <line x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
            <line x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
            <line x1="1" y1="12" x2="3" y2="12" />
            <line x1="21" y1="12" x2="23" y2="12" />
            <line x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
            <line x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
          </g>
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            fill="currentColor"
            d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"
          />
        </svg>
      )}
    </button>
  )
}

export default ThemeToggle
```

- [ ] **Step 4: Write `src/components/ThemeToggle/ThemeToggle.css`**

```css
.theme-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: none;
  border-radius: 0.375rem;
  background: transparent;
  color: var(--color-text-muted);
  cursor: pointer;
  transition:
    color 0.12s ease,
    background 0.12s ease;
}

.theme-toggle:hover {
  color: var(--color-text);
  background: var(--color-border);
}
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `pnpm vitest run src/components/ThemeToggle/ThemeToggle.test.tsx`
Expected: PASS (3 tests)

- [ ] **Step 6: Commit**

```bash
git add src/components/ThemeToggle/ThemeToggle.tsx src/components/ThemeToggle/ThemeToggle.css src/components/ThemeToggle/ThemeToggle.test.tsx
git commit -m "feat: add ThemeToggle component"
```

---

## Task 7: Wire `ThemeToggle` into `RootLayout`

**Files:**
- Modify: `src/routes/RootLayout.tsx`
- Modify: `src/routes/RootLayout.css`
- Test: `src/routes/RootLayout.test.tsx` (create if it does not already exist; if it exists, add to it)

**Interfaces:**
- Consumes: default-exported `ThemeToggle` from `src/components/ThemeToggle/ThemeToggle.tsx` (Task 6).

- [ ] **Step 1: Check whether `src/routes/RootLayout.test.tsx` already exists**

Run: `ls src/routes/RootLayout.test.tsx`

If it exists, read it first and add the new test from Step 2 into its existing `describe` block instead of creating a new file. If it does not exist, create it fresh using Step 2 as the whole file (wrapped in a `describe('RootLayout', ...)` block with a `render` helper appropriate to how other route tests in this repo set up `MemoryRouter`/`RouterProvider` — check e.g. `src/routes/UnitListPage.test.tsx` for the established pattern before writing this file).

- [ ] **Step 2: Write the failing test**

```tsx
it('renders a theme toggle button in the header nav', () => {
  // render RootLayout using this file's existing render helper
  expect(screen.getByRole('button', { name: /switch to (dark|light) theme/i })).toBeInTheDocument()
})
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `pnpm vitest run src/routes/RootLayout.test.tsx`
Expected: FAIL — no button with that accessible name is rendered yet.

- [ ] **Step 4: Add `ThemeToggle` to `src/routes/RootLayout.tsx`**

```tsx
import { Link, Outlet, useLocation } from 'react-router-dom'
import AppBackground from '../components/AppBackground/AppBackground'
import ThemeToggle from '../components/ThemeToggle/ThemeToggle'
import './RootLayout.css'

function RootLayout() {
  const location = useLocation()

  return (
    <div className="root-layout">
      <AppBackground />
      <header className="root-layout-header">
        <Link to="/" className="root-layout-title">
          Git Learning Game
        </Link>
        <div className="root-layout-header-right">
          <nav className="root-layout-nav">
            <Link to="/what-is-git">What is git?</Link>
            <Link to="/learn">Learning</Link>
            <Link to="/playground">Playground</Link>
          </nav>
          <ThemeToggle />
        </div>
      </header>
      <main className="root-layout-main">
        {/* Keyed by pathname so navigating between routes that render the
            same component type (e.g. LessonPage's walkthrough vs. challenge
            routes) always remounts rather than reusing state across pages. */}
        <Outlet key={location.pathname} />
      </main>
    </div>
  )
}

export default RootLayout
```

- [ ] **Step 5: Add layout/spacing rules to `src/routes/RootLayout.css`**

Add this rule (the nav itself keeps its existing `.root-layout-nav` styles unchanged):

```css
.root-layout-header-right {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}
```

- [ ] **Step 6: Run the test to verify it passes**

Run: `pnpm vitest run src/routes/RootLayout.test.tsx`
Expected: PASS

- [ ] **Step 7: Run the full test suite**

Run: `pnpm vitest run`
Expected: PASS — every existing test still passes.

- [ ] **Step 8: Commit**

```bash
git add src/routes/RootLayout.tsx src/routes/RootLayout.css src/routes/RootLayout.test.tsx
git commit -m "feat: wire ThemeToggle into RootLayout nav"
```

---

## Task 8: Manual end-to-end verification

**Files:** none (verification only).

- [ ] **Step 1: Run the app and exercise the toggle**

Run: `pnpm run dev`, open the app in a browser.
Expected:
- Clicking the toggle switches every visible surface (background, header, buttons, Terminal container border, CommitGraph background, FileExplorer, Modal, ResizablePanels divider) to dark colors, and the decorative background graph switches from blue to light grey.
- Reloading the page keeps the chosen theme (no flash of the other theme before it settles).
- With `localStorage` cleared (devtools: `localStorage.clear()`) and the OS set to prefer dark, a fresh load starts in dark mode; with OS set to prefer light, a fresh load starts in light mode.

- [ ] **Step 2: Run the full test suite and linter one more time**

Run: `pnpm vitest run && pnpm run lint`
Expected: PASS, no lint errors.

- [ ] **Step 3: No commit for this task** — it's verification only, nothing to stage.

---

## Self-Review Notes

- **Spec coverage:** theme store (Task 1), flash prevention (Task 3), `useTheme` (Task 5), CSS token overrides incl. `--color-bg-graph` for `AppBackground` (Task 4), toggle component wired into nav (Tasks 6–7), persistence (Task 1 store + Task 5 hook), testing list from the spec (`createThemeStore.test.ts`, `useTheme.test.tsx`, `ThemeToggle.test.tsx`) all covered. `resolveInitialTheme` (Task 2) is included as a testable unit even though the inline `<script>` itself duplicates its logic in untestable markup — this keeps the documented resolution precedence under a real test instead of only living in HTML.
- **Placeholder scan:** no TBD/TODO left; every step has complete, runnable code.
- **Type consistency:** `Theme` (`'light' | 'dark'`) and `ThemeStore` (`getTheme(): Theme | null`, `setTheme(theme: Theme): void`) defined once in Task 1's `types.ts` and reused verbatim by `resolveInitialTheme` (Task 2), `useTheme` (Task 5), and the barrel (Task 5). `useTheme()`'s return shape (`{ theme: Theme; toggleTheme: () => void }`) matches what `ThemeToggle` (Task 6) destructures.
