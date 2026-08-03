# Mobile-Responsive Rework Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the entire app usable on phone-sized viewports (hamburger nav, tabbed Lesson/Playground layout, touch-friendly file browsing, responsive grid/hero/modal) without changing anything about the desktop/tablet experience above 480px.

**Architecture:** A single JS/CSS breakpoint (480px / 30rem) gates two kinds of changes: (1) CSS-only presentation swaps (hamburger nav, grid columns, hero spacing, modal sizing) driven purely by `@media` queries, and (2) full React-tree swaps (`LessonPage`/`PlaygroundPage` switching from the nested `ResizablePanels` desktop layout to a new `MobileTabs` layout) driven by a `useIsMobile()` hook, since mounting both trees at once would double-mount stateful components (`Terminal`, `FileExplorer`, `CommitGraph`).

**Tech Stack:** React 19 + TypeScript (strict), Vitest + React Testing Library + `@testing-library/user-event`, plain CSS with the existing custom-property token system (`src/index.css`).

## Global Constraints

- Single breakpoint everywhere: **480px / 30rem**. No other breakpoints are introduced.
- `MOBILE_BREAKPOINT_PX = 480` (defined once in `src/hooks/useIsMobile.ts`) is the single source of truth for the JS side; every CSS media query in this plan uses the literal `30rem` (480px at the browser default 16px root font size) to match it.
- Above 480px, desktop/tablet behavior, DOM structure, and CSS must be pixel-identical to what exists today — every existing test must keep passing unmodified unless a task explicitly says otherwise.
- No new dependencies.
- No changes to `git-engine`, `command-parser`, or `validation` — UI/CSS/layout-composition only.
- Follow existing code conventions: components live in `src/components/<Name>/<Name>.tsx` + `.css` + `.test.tsx`; route pages live in `src/routes/`.

---

## File Structure

New files:
- `src/hooks/useIsMobile.ts` + `src/hooks/useIsMobile.test.ts` — the mobile-breakpoint hook (Task 1).
- `src/components/MobileTabs/MobileTabs.tsx` + `.css` + `.test.tsx` — generic tab switcher (Task 2).

Modified files:
- `src/test/setup.ts` — add a default `window.matchMedia` polyfill (Task 1).
- `src/routes/RootLayout.tsx` + `.css` + `.test.tsx` — hamburger nav (Task 3).
- `src/components/FileExplorer/FileExplorer.tsx` + `.test.tsx` — tap-to-open (Task 4).
- `src/routes/LessonPage.tsx` + `.css` + `.test.tsx` — mobile tab layout (Task 5).
- `src/routes/PlaygroundPage.tsx` + `.css` + `.test.tsx` — mobile tab layout (Task 6).
- `src/routes/UnitListPage.css` — single-column grid on mobile (Task 7).
- `src/routes/RootLayout.css` — shared `--space-4` main-padding tweak on mobile (Task 7, since it lives alongside the other RootLayout media query).
- `src/routes/HomePage.css` — hero spacing/CTA stacking on mobile (Task 8).
- `src/components/Modal/Modal.css` — wider modal on mobile (Task 8).

---

### Task 1: `useIsMobile` hook + test-environment polyfill

**Files:**
- Create: `src/hooks/useIsMobile.ts`
- Test: `src/hooks/useIsMobile.test.ts`
- Modify: `src/test/setup.ts`

**Interfaces:**
- Produces: `MOBILE_BREAKPOINT_PX: number` (480) and `useIsMobile(): boolean`, both exported from `src/hooks/useIsMobile.ts`. Every later task that needs to fork behavior by viewport imports `useIsMobile` from here.

jsdom (used by Vitest) does not implement `window.matchMedia` — calling it throws. Since `useIsMobile` will be called unconditionally by `LessonPage`/`PlaygroundPage` in later tasks, every existing test for those pages would break the moment the hook is wired in, unless a default polyfill exists first. This task adds that polyfill (defaulting to "not mobile", matching every existing test's implicit assumption of a desktop-width render) before any consuming component is touched.

- [ ] **Step 1: Add the default `matchMedia` polyfill to the test setup file**

Read the current file first, then add this block at the end of `src/test/setup.ts`:

```ts
// jsdom does not implement window.matchMedia at all. Default every query to
// "not matching" so components that call useIsMobile() render their desktop
// branch during tests unless a test explicitly stubs matchMedia to simulate
// a mobile viewport (see src/hooks/useIsMobile.test.ts for the pattern).
if (!window.matchMedia) {
  window.matchMedia = function matchMedia(query: string): MediaQueryList {
    return {
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    } as MediaQueryList
  }
}
```

- [ ] **Step 2: Write the failing test for `useIsMobile`**

Create `src/hooks/useIsMobile.test.ts`:

```ts
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { MOBILE_BREAKPOINT_PX, useIsMobile } from './useIsMobile'

function createMockMediaQueryList(matches: boolean) {
  return {
    matches,
    media: '',
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }
}

describe('useIsMobile', () => {
  it('returns false when the viewport is wider than the breakpoint', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(createMockMediaQueryList(false)))

    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(false)

    vi.unstubAllGlobals()
  })

  it('returns true when the viewport starts at or below the breakpoint', () => {
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(createMockMediaQueryList(true)))

    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(true)

    vi.unstubAllGlobals()
  })

  it('updates when the media query match state changes (e.g. a resize)', () => {
    const mql = createMockMediaQueryList(false)
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(mql))

    const { result } = renderHook(() => useIsMobile())
    expect(result.current).toBe(false)

    const changeHandler = mql.addEventListener.mock.calls[0][1] as (event: {
      matches: boolean
    }) => void
    act(() => {
      changeHandler({ matches: true })
    })
    expect(result.current).toBe(true)

    vi.unstubAllGlobals()
  })

  it('removes its change listener on unmount', () => {
    const mql = createMockMediaQueryList(false)
    vi.stubGlobal('matchMedia', vi.fn().mockReturnValue(mql))

    const { unmount } = renderHook(() => useIsMobile())
    const changeHandler = mql.addEventListener.mock.calls[0][1]
    unmount()

    expect(mql.removeEventListener).toHaveBeenCalledWith('change', changeHandler)
    vi.unstubAllGlobals()
  })

  it('queries the media list using the 480px breakpoint', () => {
    const matchMediaSpy = vi.fn().mockReturnValue(createMockMediaQueryList(false))
    vi.stubGlobal('matchMedia', matchMediaSpy)

    renderHook(() => useIsMobile())

    expect(matchMediaSpy).toHaveBeenCalledWith(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`)
    vi.unstubAllGlobals()
  })
})
```

- [ ] **Step 3: Run the test to verify it fails**

Run: `pnpm test -- src/hooks/useIsMobile.test.ts`
Expected: FAIL — `Cannot find module './useIsMobile'` (the module doesn't exist yet).

- [ ] **Step 4: Implement `useIsMobile`**

Create `src/hooks/useIsMobile.ts`:

```ts
import { useEffect, useState } from 'react'

export const MOBILE_BREAKPOINT_PX = 480

function getMobileMediaQuery(): MediaQueryList {
  return window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`)
}

export function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = useState(() => getMobileMediaQuery().matches)

  useEffect(() => {
    const mediaQuery = getMobileMediaQuery()
    setIsMobile(mediaQuery.matches)

    function handleChange(event: MediaQueryListEvent) {
      setIsMobile(event.matches)
    }

    mediaQuery.addEventListener('change', handleChange)
    return () => mediaQuery.removeEventListener('change', handleChange)
  }, [])

  return isMobile
}
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `pnpm test -- src/hooks/useIsMobile.test.ts`
Expected: PASS (5 tests)

- [ ] **Step 6: Run the full test suite to confirm the polyfill didn't break anything else**

Run: `pnpm test`
Expected: PASS (all existing tests still green)

- [ ] **Step 7: Commit**

```bash
git add src/hooks/useIsMobile.ts src/hooks/useIsMobile.test.ts src/test/setup.ts
git commit -m "feat: add useIsMobile hook and matchMedia test polyfill"
```

---

### Task 2: `MobileTabs` component

**Files:**
- Create: `src/components/MobileTabs/MobileTabs.tsx`
- Create: `src/components/MobileTabs/MobileTabs.css`
- Test: `src/components/MobileTabs/MobileTabs.test.tsx`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: default export `MobileTabs`, props `{ tabs: { id: string; label: string; content: ReactNode }[]; defaultTabId: string }`. Every tab's `content` stays mounted in the DOM at all times (hidden via the native `hidden` attribute, not conditionally rendered) so that stateful children — `Terminal`'s command history, `FileExplorer`'s current folder/selection — survive switching tabs. Tasks 5 and 6 rely on this persistence guarantee.

- [ ] **Step 1: Write the failing tests**

Create `src/components/MobileTabs/MobileTabs.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import MobileTabs from './MobileTabs'

function renderTabs() {
  return render(
    <MobileTabs
      defaultTabId="a"
      tabs={[
        { id: 'a', label: 'Tab A', content: <div data-testid="content-a">A content</div> },
        { id: 'b', label: 'Tab B', content: <div data-testid="content-b">B content</div> },
      ]}
    />,
  )
}

describe('MobileTabs', () => {
  it("shows the default tab's content and hides the others", () => {
    renderTabs()
    expect(screen.getByTestId('content-a')).toBeVisible()
    expect(screen.getByTestId('content-b')).not.toBeVisible()
  })

  it('keeps every tab panel mounted in the DOM so switching tabs preserves component state', () => {
    renderTabs()
    expect(screen.getByTestId('content-a')).toBeInTheDocument()
    expect(screen.getByTestId('content-b')).toBeInTheDocument()
  })

  it('switches the visible panel when a different tab is clicked', async () => {
    const user = userEvent.setup()
    renderTabs()

    await user.click(screen.getByRole('tab', { name: 'Tab B' }))

    expect(screen.getByTestId('content-a')).not.toBeVisible()
    expect(screen.getByTestId('content-b')).toBeVisible()
  })

  it('marks the active tab with aria-selected="true" and others "false"', async () => {
    const user = userEvent.setup()
    renderTabs()

    expect(screen.getByRole('tab', { name: 'Tab A' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Tab B' })).toHaveAttribute('aria-selected', 'false')

    await user.click(screen.getByRole('tab', { name: 'Tab B' }))

    expect(screen.getByRole('tab', { name: 'Tab A' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('tab', { name: 'Tab B' })).toHaveAttribute('aria-selected', 'true')
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test -- src/components/MobileTabs/MobileTabs.test.tsx`
Expected: FAIL — `Cannot find module './MobileTabs'`

- [ ] **Step 3: Implement `MobileTabs`**

Create `src/components/MobileTabs/MobileTabs.tsx`:

```tsx
import { useState } from 'react'
import type { ReactNode } from 'react'
import './MobileTabs.css'

export interface MobileTab {
  id: string
  label: string
  content: ReactNode
}

interface MobileTabsProps {
  tabs: MobileTab[]
  defaultTabId: string
}

function MobileTabs({ tabs, defaultTabId }: MobileTabsProps) {
  const [activeTabId, setActiveTabId] = useState(defaultTabId)

  return (
    <div className="mobile-tabs">
      <div className="mobile-tabs-list" role="tablist">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            id={`mobile-tab-${tab.id}`}
            aria-selected={tab.id === activeTabId}
            aria-controls={`mobile-tabpanel-${tab.id}`}
            className={
              tab.id === activeTabId
                ? 'mobile-tabs-tab mobile-tabs-tab-active'
                : 'mobile-tabs-tab'
            }
            onClick={() => setActiveTabId(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.id}
          className="mobile-tabs-panel"
          role="tabpanel"
          id={`mobile-tabpanel-${tab.id}`}
          aria-labelledby={`mobile-tab-${tab.id}`}
          hidden={tab.id !== activeTabId}
        >
          {tab.content}
        </div>
      ))}
    </div>
  )
}

export default MobileTabs
```

- [ ] **Step 4: Add the stylesheet**

Create `src/components/MobileTabs/MobileTabs.css`:

```css
.mobile-tabs {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.mobile-tabs-list {
  flex-shrink: 0;
  display: flex;
  border-bottom: 1px solid var(--color-border);
}

.mobile-tabs-tab {
  flex: 1;
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  padding: var(--space-3) var(--space-2);
  font-family: var(--font-ui);
  font-weight: 600;
  font-size: 0.9375rem;
  color: var(--color-text-muted);
  cursor: pointer;
}

.mobile-tabs-tab-active {
  color: var(--color-text);
  border-bottom-color: var(--color-accent-rail);
}

.mobile-tabs-panel {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test -- src/components/MobileTabs/MobileTabs.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 6: Commit**

```bash
git add src/components/MobileTabs/
git commit -m "feat: add MobileTabs, a generic tab switcher for mobile layouts"
```

---

### Task 3: `RootLayout` hamburger nav

**Files:**
- Modify: `src/routes/RootLayout.tsx`
- Modify: `src/routes/RootLayout.css`
- Modify: `src/routes/RootLayout.test.tsx`

**Interfaces:**
- Consumes: nothing from Tasks 1–2 (this is pure CSS-driven visibility, no `useIsMobile` needed — see the design spec's reasoning).
- Produces: nothing consumed by later tasks — fully independent.

- [ ] **Step 1: Write the failing tests**

Read `src/routes/RootLayout.test.tsx` first (already read above), then replace its contents with:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import RootLayout from './RootLayout'

function renderRootLayout() {
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: <RootLayout />,
        children: [
          { index: true, element: <div>Home</div> },
          { path: 'learn', element: <div>Learn page</div> },
        ],
      },
    ],
    { initialEntries: ['/'] },
  )
  render(<RouterProvider router={router} />)
}

describe('RootLayout', () => {
  it('renders a theme toggle button in the header nav', () => {
    renderRootLayout()
    expect(screen.getByRole('button', { name: /switch to (dark|light) theme/i })).toBeInTheDocument()
  })

  it('renders a hamburger menu button that is closed by default', () => {
    renderRootLayout()
    const menuButton = screen.getByRole('button', { name: /open menu/i })
    expect(menuButton).toHaveAttribute('aria-expanded', 'false')
  })

  it('opens the mobile nav panel when the hamburger button is clicked, and closes it again on a second click', async () => {
    const user = userEvent.setup()
    renderRootLayout()

    const menuButton = screen.getByRole('button', { name: /open menu/i })
    await user.click(menuButton)

    expect(screen.getByRole('button', { name: /close menu/i })).toHaveAttribute(
      'aria-expanded',
      'true',
    )

    await user.click(screen.getByRole('button', { name: /close menu/i }))
    expect(screen.getByRole('button', { name: /open menu/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('closes the mobile nav panel after a nav link is clicked', async () => {
    const user = userEvent.setup()
    renderRootLayout()

    await user.click(screen.getByRole('button', { name: /open menu/i }))
    await user.click(screen.getByRole('link', { name: 'Learning' }))

    expect(screen.getByRole('button', { name: /open menu/i })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })
})
```

- [ ] **Step 2: Run the tests to verify the new ones fail**

Run: `pnpm test -- src/routes/RootLayout.test.tsx`
Expected: FAIL — no element with accessible name `/open menu/i` exists yet.

- [ ] **Step 3: Update `RootLayout.tsx`**

Replace the full contents of `src/routes/RootLayout.tsx`:

```tsx
import { useEffect, useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import AppBackground from '../components/AppBackground/AppBackground'
import ThemeToggle from '../components/ThemeToggle/ThemeToggle'
import './RootLayout.css'

function RootLayout() {
  const location = useLocation()
  const [isMobileNavOpen, setIsMobileNavOpen] = useState(false)

  useEffect(() => {
    setIsMobileNavOpen(false)
  }, [location.pathname])

  function closeMobileNav() {
    setIsMobileNavOpen(false)
  }

  return (
    <div className="root-layout">
      <AppBackground />
      <header className="root-layout-header">
        <Link to="/" className="root-layout-title" onClick={closeMobileNav}>
          <img
            src={`${import.meta.env.BASE_URL}gitdojo.png`}
            alt=""
            className="root-layout-logo"
          />
          GitDojo
        </Link>
        <button
          type="button"
          className="root-layout-menu-button"
          aria-label={isMobileNavOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={isMobileNavOpen}
          aria-controls="root-layout-mobile-nav"
          onClick={() => setIsMobileNavOpen((open) => !open)}
        >
          <span className="root-layout-menu-icon" aria-hidden="true" />
        </button>
        <div
          id="root-layout-mobile-nav"
          className={
            isMobileNavOpen
              ? 'root-layout-header-right root-layout-header-right-open'
              : 'root-layout-header-right'
          }
        >
          <nav className="root-layout-nav">
            <Link to="/what-is-git" onClick={closeMobileNav}>
              What is git?
            </Link>
            <Link to="/learn" onClick={closeMobileNav}>
              Learning
            </Link>
            <Link to="/playground" onClick={closeMobileNav}>
              Playground
            </Link>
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

- [ ] **Step 4: Update `RootLayout.css`**

Read the current file first, then add `position: relative` to `.root-layout-header` and append the hamburger/mobile-nav rules:

```css
.root-layout-header {
  position: relative;
  height: var(--layout-header-height);
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 var(--space-6);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}
```

Then append at the end of the file:

```css
.root-layout-menu-button {
  display: none;
  align-items: center;
  justify-content: center;
  width: 2.5rem;
  height: 2.5rem;
  background: none;
  border: 1px solid var(--color-border);
  border-radius: 0.5rem;
  cursor: pointer;
  padding: 0;
}

.root-layout-menu-icon,
.root-layout-menu-icon::before,
.root-layout-menu-icon::after {
  display: block;
  width: 1.25rem;
  height: 2px;
  background: var(--color-text);
  border-radius: 1px;
}

.root-layout-menu-icon {
  position: relative;
}

.root-layout-menu-icon::before,
.root-layout-menu-icon::after {
  content: '';
  position: absolute;
  left: 0;
}

.root-layout-menu-icon::before {
  top: -6px;
}

.root-layout-menu-icon::after {
  top: 6px;
}

@media (max-width: 30rem) {
  .root-layout-menu-button {
    display: inline-flex;
  }

  .root-layout-header-right {
    display: none;
    position: absolute;
    top: 100%;
    left: 0;
    right: 0;
    flex-direction: column;
    align-items: stretch;
    gap: var(--space-2);
    background: var(--color-surface);
    border-bottom: 1px solid var(--color-border);
    padding: var(--space-4) var(--space-6);
    z-index: 1;
  }

  .root-layout-header-right-open {
    display: flex;
  }

  .root-layout-nav {
    flex-direction: column;
    gap: var(--space-3);
  }

  .root-layout-main {
    padding: var(--space-4);
  }
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test -- src/routes/RootLayout.test.tsx`
Expected: PASS (4 tests)

- [ ] **Step 6: Run the full suite**

Run: `pnpm test`
Expected: PASS (all tests, including every other route's tests that render inside `RootLayout` indirectly or not — this change doesn't alter any other route's own test file)

- [ ] **Step 7: Commit**

```bash
git add src/routes/RootLayout.tsx src/routes/RootLayout.css src/routes/RootLayout.test.tsx
git commit -m "feat: collapse header nav into a hamburger menu below 480px"
```

---

### Task 4: `FileExplorer` tap-to-open

**Files:**
- Modify: `src/components/FileExplorer/FileExplorer.tsx`
- Modify: `src/components/FileExplorer/FileExplorer.test.tsx`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: nothing consumed by later tasks — independent. (Tasks 5/6 embed `FileExplorer` either way; this task changes its interaction model regardless of which page hosts it.)

The existing `dblclick`-to-open behavior has no touch equivalent, so this adds a second interaction path: clicking an entry that is *already selected* opens it (folder navigate / file editor), matching common mobile file-manager "tap to select, tap again to open" conventions. The existing `dblclick` handler is left untouched (still works standalone on desktop) — a real double-click just triggers the new single-click-when-selected path on its second click, then the (now redundant but harmless) `dblclick` handler fires too.

- [ ] **Step 1: Write the failing tests**

Read `src/components/FileExplorer/FileExplorer.test.tsx` first, then add this new `describe` block to the end of the file (keep all existing content):

```tsx
describe('tap-to-open (touch-friendly single-tap-twice)', () => {
  it('a single click on an unselected entry only selects it, without opening', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer workingDirectory={{ 'readme.md': 'hi' }} onWorkingDirectoryChange={() => {}} />,
    )

    await user.click(screen.getByRole('button', { name: 'readme.md' }))

    expect(screen.queryByLabelText('Editing readme.md')).not.toBeInTheDocument()
  })

  it('opens a folder on a second click after it is already selected', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'src/index.ts': 'code' }}
        onWorkingDirectoryChange={() => {}}
      />,
    )

    const folderButton = screen.getByRole('button', { name: 'src' })
    await user.click(folderButton)
    await user.click(folderButton)

    expect(screen.getByRole('button', { name: 'index.ts' })).toBeInTheDocument()
  })

  it("opens a file's editor on a second click after it is already selected", async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer workingDirectory={{ 'readme.md': 'hi' }} onWorkingDirectoryChange={() => {}} />,
    )

    const fileButton = screen.getByRole('button', { name: 'readme.md' })
    await user.click(fileButton)
    await user.click(fileButton)

    expect(screen.getByLabelText('Editing readme.md')).toBeInTheDocument()
  })

  it('does not open a read-only file on a second click', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'readme.md': 'hi' }}
        onWorkingDirectoryChange={() => {}}
        readOnly
      />,
    )

    const fileButton = screen.getByRole('button', { name: 'readme.md' })
    await user.click(fileButton)
    await user.click(fileButton)

    expect(screen.queryByLabelText('Editing readme.md')).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the tests to verify the new ones fail**

Run: `pnpm test -- src/components/FileExplorer/FileExplorer.test.tsx`
Expected: FAIL — the two "opens ... on a second click" tests fail (nothing opens yet); the other two already pass by coincidence of current behavior.

- [ ] **Step 3: Update the entry button's `onClick` handler**

In `src/components/FileExplorer/FileExplorer.tsx`, find the entry `<button>` (around line 291) and replace its `onClick`:

```tsx
onClick={() => {
  if (selection?.path === entry.path) {
    if (entry.isFolder) {
      navigateTo(entry.path)
    } else if (!readOnly) {
      openEditor(entry.path)
    }
  } else {
    setSelection({ path: entry.path, isFolder: entry.isFolder })
  }
}}
```

(Leave `onDoubleClick` and `onKeyDown` on the same button unchanged.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm test -- src/components/FileExplorer/FileExplorer.test.tsx`
Expected: PASS (all tests, old and new)

- [ ] **Step 5: Run the full suite**

Run: `pnpm test`
Expected: PASS (confirms `PlaygroundPage.test.tsx`'s `writeFileViaExplorer` helper, which does a single click on an unselected file before clicking "Edit", still behaves as before)

- [ ] **Step 6: Commit**

```bash
git add src/components/FileExplorer/FileExplorer.tsx src/components/FileExplorer/FileExplorer.test.tsx
git commit -m "feat: open a selected FileExplorer entry on a second tap, not just double-click"
```

---

### Task 5: `LessonPage` mobile tab layout

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Modify: `src/routes/LessonPage.css`
- Modify: `src/routes/LessonPage.test.tsx`

**Interfaces:**
- Consumes: `useIsMobile()` from `src/hooks/useIsMobile` (Task 1), `MobileTabs` from `src/components/MobileTabs/MobileTabs` (Task 2).
- Produces: nothing consumed by later tasks.

The refactor extracts the lesson-content, file-explorer, terminal, and graph JSX into local variables so both the existing desktop `ResizablePanels` tree and a new mobile `MobileTabs` tree can reference the same elements — the desktop return path is otherwise byte-for-byte what exists today, so every existing test (which renders with `matches: false` by default per Task 1's polyfill) keeps passing unmodified.

- [ ] **Step 1: Write the failing tests**

Read `src/routes/LessonPage.test.tsx` first (to see the existing fixtures/helpers), then add these imports at the top (alongside the existing ones) and this new `describe` block at the end of the file:

Add to the top of the file, after the existing imports:

```tsx
import { afterEach } from 'vitest'
```

(Check whether `afterEach` is already imported from `'vitest'` in the existing `describe`/`expect`/`it` import line — if so, just add `afterEach` to that existing import instead of a separate line.)

Add this helper near the other test helpers (after `renderLessonChallengePage`):

```tsx
function stubMobileViewport() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: true,
      media: '',
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  )
}
```

This also requires importing `vi` from `'vitest'` — add it to the existing vitest import line.

Add this new `describe` block at the end of the file:

```tsx
describe('LessonPage mobile layout', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders a Lesson/Workspace/Graph tab switcher instead of the resizable desktop layout', () => {
    stubMobileViewport()
    renderLessonPage(gitInitLesson.id)

    expect(screen.getByRole('tab', { name: 'Lesson' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Workspace' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Graph' })).toBeInTheDocument()
    expect(screen.queryByTestId('resizable-panels-column')).not.toBeInTheDocument()
  })

  it('shows the Lesson tab by default, with the walkthrough narration visible', () => {
    stubMobileViewport()
    renderLessonPage(gitInitLesson.id)

    expect(screen.getByText(gitInitLesson.walkthrough[0].narration)).toBeVisible()
  })

  it('still lets a typed command in the Terminal (under the Workspace tab) advance the walkthrough', async () => {
    stubMobileViewport()
    const user = userEvent.setup()
    renderLessonPage(gitInitLesson.id)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    await user.click(screen.getByRole('tab', { name: 'Lesson' }))
    expect(screen.getByRole('heading', { name: /lesson complete/i })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the tests to verify the new ones fail**

Run: `pnpm test -- src/routes/LessonPage.test.tsx`
Expected: FAIL — no `tab` role elements exist yet (the mobile tree doesn't exist).

- [ ] **Step 3: Refactor `LessonPage.tsx` to extract shared JSX and add the mobile branch**

Replace the full contents of `src/routes/LessonPage.tsx`:

```tsx
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import CommandLine from '../components/CommandLine/CommandLine'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import FileExplorer from '../components/FileExplorer/FileExplorer'
import InlineMarkup from '../components/InlineMarkup/InlineMarkup'
import MobileTabs from '../components/MobileTabs/MobileTabs'
import ResizablePanels from '../components/ResizablePanels/ResizablePanels'
import Terminal from '../components/Terminal/Terminal'
import { useIsMobile } from '../hooks/useIsMobile'
import { createEmptyRepo } from '../git-engine'
import type { FileTree, RepoState } from '../git-engine'
import { LESSONS } from '../lesson-content'
import type { ConceptLesson } from '../lesson-content'
import { markLessonComplete } from '../progress'
import { advanceWalkthrough, validateGoalState } from '../validation'
import type { ExecuteResult, ParsedCommand } from '../command-parser'
import './LessonPage.css'

type LessonPhase = 'walkthrough' | 'walkthroughComplete' | 'challenge' | 'complete'

interface LessonPageProps {
  startInChallenge?: boolean
}

function LessonPage({ startInChallenge = false }: LessonPageProps) {
  const { lessonId } = useParams<{ lessonId: string }>()
  const maybeLesson = lessonId ? LESSONS[lessonId] : undefined
  const startInChallengeReady = startInChallenge && maybeLesson?.challenge !== undefined
  const isMobile = useIsMobile()

  const [repoState, setRepoState] = useState<RepoState>(() => {
    if (startInChallengeReady) {
      return maybeLesson!.challenge!.startingState
    }
    return maybeLesson?.walkthroughStartingState ?? createEmptyRepo()
  })
  const [phase, setPhase] = useState<LessonPhase>(
    startInChallengeReady ? 'challenge' : 'walkthrough',
  )
  const [walkthroughStepIndex, setWalkthroughStepIndex] = useState(0)
  const [terminalResetKey, setTerminalResetKey] = useState(0)

  if (!maybeLesson) {
    return (
      <section>
        <h1>Lesson not found</h1>
        <p>There is no lesson with id "{lessonId}".</p>
        <Link to="/learn">Back to units</Link>
      </section>
    )
  }

  const lesson: ConceptLesson = maybeLesson

  if (startInChallenge && !lesson.challenge) {
    return (
      <section>
        <h1>{lesson.title}</h1>
        <p>No challenge for this lesson.</p>
        <Link to="/learn">Back to units</Link>
      </section>
    )
  }

  function handleCommandExecuted(command: ParsedCommand, result: ExecuteResult) {
    if (phase === 'walkthrough') {
      const advance = advanceWalkthrough(
        lesson.walkthrough,
        walkthroughStepIndex,
        command,
        result.repoState !== repoState,
      )
      if (advance.outcome === 'matched') {
        setWalkthroughStepIndex(advance.nextStepIndex)
        if (advance.complete) {
          if (lesson.challenge) {
            setPhase('walkthroughComplete')
          } else {
            setPhase('complete')
            markLessonComplete(lesson.id)
          }
        }
      }
    } else if (phase === 'challenge' && lesson.challenge) {
      if (validateGoalState(result.repoState, lesson.challenge.target)) {
        setPhase('complete')
        markLessonComplete(lesson.id)
      }
    }
  }

  function handleWorkingDirectoryChange(next: FileTree) {
    setRepoState((previous) => ({ ...previous, workingDirectory: next }))
  }

  function handleStartChallenge() {
    if (!lesson.challenge) {
      return
    }
    setPhase('challenge')
    setRepoState(lesson.challenge.startingState)
    setTerminalResetKey((key) => key + 1)
  }

  const lessonContent = (
    <div className="lesson-page-content">
      <p>
        <InlineMarkup text={lesson.explainer.explainerText} />
      </p>
      {phase === 'walkthrough' && (
        <div>
          <h2>Walkthrough</h2>
          <p>
            <InlineMarkup text={lesson.walkthrough[walkthroughStepIndex].narration} />
          </p>
          <CommandLine command={lesson.walkthrough[walkthroughStepIndex].command} />
          {lesson.challenge && <Link to={`/learn/${lesson.id}/challenge`}>Skip to Challenge</Link>}
        </div>
      )}
      {phase === 'walkthroughComplete' && lesson.challenge && (
        <div>
          <h2>Walkthrough Complete!</h2>
          <p>
            <InlineMarkup text={lesson.challenge.walkthroughCompleteText} />
          </p>
          <button type="button" className="btn btn-primary" onClick={handleStartChallenge}>
            Start Challenge
          </button>
        </div>
      )}
      {phase === 'challenge' && lesson.challenge && (
        <div>
          <h2>Your Challenge</h2>
          <p>
            <InlineMarkup text={lesson.challenge.promptText} />
          </p>
        </div>
      )}
      {phase === 'complete' && <h2>Lesson Complete!</h2>}
      <Link to="/learn">Back to units</Link>
    </div>
  )

  const explorerElement = (
    <FileExplorer
      key={terminalResetKey}
      workingDirectory={repoState.workingDirectory}
      onWorkingDirectoryChange={handleWorkingDirectoryChange}
      readOnly={!lesson.allowsFileEditing}
    />
  )

  const terminalElement = (
    <Terminal
      key={terminalResetKey}
      repoState={repoState}
      onRepoStateChange={setRepoState}
      onCommandExecuted={handleCommandExecuted}
    />
  )

  const graphElement = (
    <div className="lesson-page-graph">
      <CommitGraph repoState={repoState} interactive />
    </div>
  )

  if (isMobile) {
    return (
      <section className="lesson-page lesson-page-mobile">
        <header className="lesson-page-header">
          <h1>{lesson.title}</h1>
          <p className="lesson-page-goal">
            <InlineMarkup text={lesson.explainer.metaphorText} />
          </p>
        </header>
        <MobileTabs
          defaultTabId="lesson"
          tabs={[
            { id: 'lesson', label: 'Lesson', content: lessonContent },
            {
              id: 'workspace',
              label: 'Workspace',
              content: (
                <div className="lesson-page-workspace-mobile">
                  <div className="lesson-page-workspace-mobile-explorer">{explorerElement}</div>
                  <div className="lesson-page-workspace-mobile-terminal">{terminalElement}</div>
                </div>
              ),
            },
            { id: 'graph', label: 'Graph', content: graphElement },
          ]}
        />
      </section>
    )
  }

  return (
    <section className="lesson-page">
      <ResizablePanels
        dividerLabel="Resize lesson panel and commit graph columns"
        defaultFirstPercent={70}
        minFirstPercent={65}
        first={
          <div className="lesson-page-left-group">
            <header className="lesson-page-header">
              <h1>{lesson.title}</h1>
              <p className="lesson-page-goal">
                <InlineMarkup text={lesson.explainer.metaphorText} />
              </p>
            </header>
            <ResizablePanels
              dividerLabel="Resize lesson content and terminal columns"
              maxFirstPercent={60}
              first={lessonContent}
              second={
                <div className="lesson-page-terminal">
                  <ResizablePanels
                    orientation="vertical"
                    dividerLabel="Resize file explorer and terminal rows"
                    defaultFirstPercent={35}
                    first={explorerElement}
                    second={terminalElement}
                  />
                </div>
              }
            />
          </div>
        }
        second={graphElement}
      />
    </section>
  )
}

export default LessonPage
```

- [ ] **Step 4: Add mobile styles to `LessonPage.css`**

Read the current file first, then append:

```css
.lesson-page-mobile {
  height: calc(100vh - var(--layout-header-height) - (var(--space-4) * 2));
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.lesson-page-mobile .lesson-page-header {
  flex-shrink: 0;
}

.lesson-page-mobile .mobile-tabs {
  flex: 1;
  min-height: 0;
}

.lesson-page-mobile .lesson-page-content {
  height: 100%;
  overflow-y: auto;
}

.lesson-page-workspace-mobile {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.lesson-page-workspace-mobile-explorer {
  height: 35%;
  min-height: 0;
  overflow: hidden;
  border-bottom: 1px solid var(--color-border);
}

.lesson-page-workspace-mobile-terminal {
  height: 65%;
  min-height: 0;
}

.lesson-page-workspace-mobile-terminal .terminal {
  height: 100%;
}

.lesson-page-mobile .lesson-page-graph {
  height: 100%;
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test -- src/routes/LessonPage.test.tsx`
Expected: PASS (all tests, old and new)

- [ ] **Step 6: Run the full suite**

Run: `pnpm test`
Expected: PASS (confirms the desktop-branch refactor didn't change behavior for any test that doesn't stub `matchMedia`)

- [ ] **Step 7: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.css src/routes/LessonPage.test.tsx
git commit -m "feat: switch LessonPage to a tabbed layout on mobile"
```

---

### Task 6: `PlaygroundPage` mobile tab layout

**Files:**
- Modify: `src/routes/PlaygroundPage.tsx`
- Modify: `src/routes/PlaygroundPage.css`
- Modify: `src/routes/PlaygroundPage.test.tsx`

**Interfaces:**
- Consumes: `useIsMobile()` (Task 1), `MobileTabs` (Task 2).
- Produces: nothing consumed by later tasks.

Same pattern as Task 5, one tab fewer (no lesson-content tab).

- [ ] **Step 1: Write the failing tests**

Read `src/routes/PlaygroundPage.test.tsx` first, then add `vi` to its existing `'vitest'` import (alongside `describe`, `expect`, `it`), add this helper after the `writeFileViaExplorer` helper:

```tsx
function stubMobileViewport() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockReturnValue({
      matches: true,
      media: '',
      addEventListener: () => {},
      removeEventListener: () => {},
    }),
  )
}
```

And add this new `describe` block at the end of the file:

```tsx
describe('PlaygroundPage mobile layout', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('renders a Workspace/Graph tab switcher instead of the resizable desktop layout', () => {
    stubMobileViewport()
    render(<PlaygroundPage />)

    expect(screen.getByRole('tab', { name: 'Workspace' })).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Graph' })).toBeInTheDocument()
    expect(screen.queryByTestId('resizable-panels-column')).not.toBeInTheDocument()
  })

  it('shows the Workspace tab by default, with the Terminal input visible', () => {
    stubMobileViewport()
    render(<PlaygroundPage />)

    expect(screen.getByLabelText(/git command input/i)).toBeVisible()
  })

  it('still supports the init/add/commit flow via the Terminal on the Workspace tab', async () => {
    stubMobileViewport()
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    await user.click(screen.getByRole('tab', { name: 'Graph' }))
    expect(screen.getByText('add readme')).toBeInTheDocument()
  })
})
```

This also needs `afterEach` imported from `'vitest'` — add it to the existing import line.

- [ ] **Step 2: Run the tests to verify the new ones fail**

Run: `pnpm test -- src/routes/PlaygroundPage.test.tsx`
Expected: FAIL — no `tab` role elements exist yet.

- [ ] **Step 3: Refactor `PlaygroundPage.tsx`**

Replace the full contents of `src/routes/PlaygroundPage.tsx`:

```tsx
import { useState } from 'react'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import FileExplorer from '../components/FileExplorer/FileExplorer'
import MobileTabs from '../components/MobileTabs/MobileTabs'
import ResizablePanels from '../components/ResizablePanels/ResizablePanels'
import Terminal from '../components/Terminal/Terminal'
import { useIsMobile } from '../hooks/useIsMobile'
import { createEmptyRepo } from '../git-engine'
import type { FileTree, RepoState } from '../git-engine'
import './PlaygroundPage.css'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>({
    ...createEmptyRepo(),
    initialized: false,
  })
  const [resetCount, setResetCount] = useState(0)
  const isMobile = useIsMobile()

  function handleReset() {
    setRepoState({ ...createEmptyRepo(), initialized: false })
    setResetCount((count) => count + 1)
  }

  function handleWorkingDirectoryChange(next: FileTree) {
    setRepoState((previous) => ({ ...previous, workingDirectory: next }))
  }

  const topbar = (
    <header className="playground-page-topbar">
      <h1>Playground</h1>
      <button
        type="button"
        className="btn btn-secondary playground-reset-button"
        onClick={handleReset}
      >
        Reset
      </button>
    </header>
  )

  const explorerElement = (
    <FileExplorer
      key={`explorer-${resetCount}`}
      workingDirectory={repoState.workingDirectory}
      onWorkingDirectoryChange={handleWorkingDirectoryChange}
    />
  )

  const terminalElement = (
    <Terminal
      key={`terminal-${resetCount}`}
      repoState={repoState}
      onRepoStateChange={setRepoState}
      showCommandAccents={false}
    />
  )

  const graphElement = (
    <div className="playground-graph">
      <CommitGraph repoState={repoState} interactive />
    </div>
  )

  if (isMobile) {
    return (
      <section className="playground-page playground-page-mobile">
        {topbar}
        <MobileTabs
          defaultTabId="workspace"
          tabs={[
            {
              id: 'workspace',
              label: 'Workspace',
              content: (
                <div className="playground-workspace-mobile">
                  <div className="playground-workspace-mobile-explorer">{explorerElement}</div>
                  <div className="playground-workspace-mobile-terminal">{terminalElement}</div>
                </div>
              ),
            },
            { id: 'graph', label: 'Graph', content: graphElement },
          ]}
        />
      </section>
    )
  }

  return (
    <section className="playground-page">
      {topbar}
      <ResizablePanels
        dividerLabel="Resize explorer/terminal and commit graph columns"
        defaultFirstPercent={70}
        minFirstPercent={65}
        first={
          <div className="playground-terminal">
            <ResizablePanels
              orientation="vertical"
              dividerLabel="Resize file explorer and terminal rows"
              defaultFirstPercent={35}
              first={explorerElement}
              second={terminalElement}
            />
          </div>
        }
        second={graphElement}
      />
    </section>
  )
}

export default PlaygroundPage
```

- [ ] **Step 4: Add mobile styles to `PlaygroundPage.css`**

Read the current file first, then append:

```css
.playground-page-mobile {
  height: calc(100vh - var(--layout-header-height) - (var(--space-4) * 2));
  display: flex;
  flex-direction: column;
  gap: var(--space-3);
}

.playground-page-mobile .mobile-tabs {
  flex: 1;
  min-height: 0;
}

.playground-workspace-mobile {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.playground-workspace-mobile-explorer {
  height: 35%;
  min-height: 0;
  overflow: hidden;
  border-bottom: 1px solid var(--color-border);
}

.playground-workspace-mobile-terminal {
  height: 65%;
  min-height: 0;
}

.playground-workspace-mobile-terminal .terminal {
  height: 100%;
}

.playground-page-mobile .playground-graph {
  height: 100%;
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test -- src/routes/PlaygroundPage.test.tsx`
Expected: PASS (all tests, old and new)

- [ ] **Step 6: Run the full suite**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add src/routes/PlaygroundPage.tsx src/routes/PlaygroundPage.css src/routes/PlaygroundPage.test.tsx
git commit -m "feat: switch PlaygroundPage to a tabbed layout on mobile"
```

---

### Task 7: `UnitListPage` grid breakpoint

**Files:**
- Modify: `src/routes/UnitListPage.css`

**Interfaces:**
- Consumes: nothing. CSS-only, no JS changes — jsdom doesn't evaluate `@media` queries or compute layout, so this task has no meaningful automated test; verification is manual (folded into Task 9).

- [ ] **Step 1: Append the mobile breakpoint rule**

Read the current file first, then append:

```css
@media (max-width: 30rem) {
  .unit-card-lessons {
    grid-template-columns: 1fr;
  }

  .unit-card {
    padding: var(--space-4);
  }
}
```

- [ ] **Step 2: Run the full test suite (confirms nothing else broke)**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 3: Commit**

```bash
git add src/routes/UnitListPage.css
git commit -m "style: collapse the unit lesson grid to a single column below 480px"
```

---

### Task 8: `HomePage` and `Modal` mobile polish

**Files:**
- Modify: `src/routes/HomePage.css`
- Modify: `src/components/Modal/Modal.css`

**Interfaces:**
- Consumes: nothing. CSS-only — same as Task 7, verification is manual (Task 9). `WhatIsGitPage.css` already has a working `48rem` breakpoint collapsing its two-column grid, which fully covers it below 480px too, so it needs no change here.

- [ ] **Step 1: Append the mobile breakpoint rule to `HomePage.css`**

Read the current file first, then append:

```css
@media (max-width: 30rem) {
  .home-hero {
    padding: var(--space-4);
  }

  .home-logo {
    width: 6rem;
    height: 6rem;
  }

  .home-hero h1 {
    font-size: 1.5rem;
  }

  .home-cta-group {
    flex-direction: column;
  }

  .home-cta-group .btn {
    width: 100%;
  }
}
```

- [ ] **Step 2: Append the mobile breakpoint rule to `Modal.css`**

Read the current file first, then append:

```css
@media (max-width: 30rem) {
  .modal {
    width: 92vw;
    height: 85vh;
  }

  .modal-panel {
    padding: var(--space-3);
  }
}
```

- [ ] **Step 3: Run the full test suite**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add src/routes/HomePage.css src/components/Modal/Modal.css
git commit -m "style: tighten HomePage hero and Modal sizing below 480px"
```

---

### Task 9: Manual cross-page verification

**Files:** none (verification only — no code changes)

This task has no automated test of its own; it exists to actually confirm the CSS-only tasks (7, 8) and the JS-branching tasks (3, 5, 6) look and behave correctly together in a real (or emulated) browser, since jsdom cannot render layout or evaluate media queries.

- [ ] **Step 1: Start the dev server**

Run: `pnpm dev`

- [ ] **Step 2: Verify each page at four widths using browser dev-tools device emulation**

Widths to check: 360px, 479px (just below the breakpoint), 481px (just above), 768px, and a normal desktop width (e.g. 1280px). Pages: `/`, `/what-is-git`, `/learn`, `/learn/git-init`, `/learn/git-init/challenge` (or any lesson with a challenge), `/playground`.

Confirm:
- At ≤480px: hamburger menu replaces the inline nav on every page; `LessonPage`/`PlaygroundPage` show the Lesson/Workspace/Graph (or Workspace/Graph) tab bar, not the resizable desktop layout; `UnitListPage` lesson tiles are a single column; the file-content-edit `Modal` fits on-screen without horizontal scrolling.
- At ≥481px: every page is pixel-identical to how it looked before this work — no leftover mobile styling bleeding through.
- Tapping a `FileExplorer` entry once selects it; tapping the same (already-selected) entry again opens it (folder navigates, file opens the edit modal).
- Switching between the Workspace and Graph (and Lesson) tabs preserves Terminal command history and FileExplorer's current folder — they must not reset when you switch away and back.

- [ ] **Step 3: Verify `CommitGraph` touch pan/zoom on a real touch device or Chrome DevTools touch emulation**

Open `/playground`, make at least one commit, switch to the Graph tab (mobile) or view the graph panel (desktop), and confirm pinch-to-zoom / drag-to-pan work via touch input. This is expected to already work since `CommitGraph`'s zoom/pan (issue #59) is pointer-event-based, not mouse-event-specific — this step is verifying that expectation, not implementing anything new. If it does NOT work, stop and report back rather than attempting a fix under this task — that would be new scope requiring its own task.

- [ ] **Step 4: Report results**

Summarize what was checked and any issues found. If everything in Steps 2–3 checks out, this plan is complete. If something is broken, note it precisely (page, width, what's wrong) so a follow-up task can be scoped — do not silently patch things while "verifying."

---

## Self-Review Notes

- **Spec coverage:** breakpoint strategy (Task 1's `MOBILE_BREAKPOINT_PX`), shared infra (Tasks 1–2), hamburger nav (Task 3), Lesson/Playground mobile layout (Tasks 5–6), FileExplorer touch affordance (Task 4), UnitListPage/HomePage/Modal polish (Tasks 7–8), testing (Task 9) — every spec section has a task.
- **Placeholder scan:** no TBD/TODO markers; every step has real code or an exact command.
- **Type consistency:** `useIsMobile(): boolean` and `MOBILE_BREAKPOINT_PX: number` (Task 1) are used identically in Tasks 5–6. `MobileTabs`'s `{ tabs, defaultTabId }` props (Task 2) are used identically in Tasks 5–6, with `tabs[].id` values (`'lesson'`/`'workspace'`/`'graph'` or `'workspace'`/`'graph'`) matching their `label`s (`'Lesson'`/`'Workspace'`/`'Graph'`) referenced in each task's own tests.
