# Lesson Action Buttons & Mobile Theme Toggle Placement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `LessonPage`'s "Skip to Challenge" and "Back to units" links into icon buttons placed side by side in one action row, and move `RootLayout`'s theme toggle out of the collapsible hamburger dropdown so it's always visible next to the hamburger button on mobile.

**Architecture:** A new small presentational component, `LessonActionLink` (an icon + label styled as a `.btn`/`.btn-secondary` `<Link>`), replaces all three plain `Back to units` links and the `Skip to Challenge` link in `LessonPage.tsx`; `Skip to Challenge` moves from its old spot near the walkthrough narration into a new `.lesson-page-actions` row alongside `Back to units` at the bottom of the lesson content. Separately, `RootLayout.tsx`'s JSX is restructured so `ThemeToggle` and the collapsible nav panel become siblings of the hamburger button inside one `.root-layout-header-controls` wrapper (instead of `ThemeToggle` living inside the panel that gets hidden/absolutely-positioned on mobile) — this is a pure DOM-reordering change; no new CSS is needed for `RootLayout` because the existing mobile media query already takes the nav panel out of flow via `position: absolute`, so `ThemeToggle` naturally lands next to the hamburger once it's no longer nested inside that panel.

**Tech Stack:** React 19 + TypeScript (strict), Vitest + React Testing Library + `@testing-library/user-event`, plain CSS with the existing custom-property token system (`src/index.css`). No new dependencies — icons are inline SVGs matching `ThemeToggle`'s existing convention.

## Global Constraints

- No new dependencies (no icon library).
- Icons are inline `<svg>` using `currentColor`, matching `src/components/ThemeToggle/ThemeToggle.tsx`'s existing style.
- Every existing test must keep passing unmodified unless a task explicitly says otherwise — `getByRole('link', { name: /back to units/i })` and `getByRole('link', { name: /skip to challenge/i })` queries must still resolve (same accessible text, icons must be `aria-hidden`).
- Above 480px, `RootLayout`'s desktop header layout must stay pixel-identical to today (title on the left; nav then theme toggle grouped at the right, in that order).
- Follow existing conventions: components live in `src/components/<Name>/<Name>.tsx` + `.css` + `.test.tsx`; use the existing `.btn`/`.btn-secondary` classes from `src/index.css` rather than inventing new button styling.

---

## File Structure

New files:
- `src/components/LessonActionLink/LessonActionLink.tsx` + `.css` + `.test.tsx` — icon-button-styled `Link` (Task 1).

Modified files:
- `src/routes/LessonPage.tsx` — replace the three `Back to units` links and the `Skip to Challenge` link with `LessonActionLink`; consolidate the challenge-skip and back-to-units links into one action row (Task 2).
- `src/routes/LessonPage.css` — add `.lesson-page-actions` row styling (Task 2).
- `src/routes/LessonPage.test.tsx` — add a test asserting both action buttons render side by side during the walkthrough phase (Task 2).
- `src/routes/RootLayout.tsx` — move `ThemeToggle` out of the collapsible nav panel (Task 3).
- `src/routes/RootLayout.css` — add `.root-layout-header-controls` (Task 3).
- `src/routes/RootLayout.test.tsx` — add a test asserting the theme toggle is not nested inside the collapsible nav panel (Task 3).

---

### Task 1: `LessonActionLink` component

**Files:**
- Create: `src/components/LessonActionLink/LessonActionLink.tsx`
- Create: `src/components/LessonActionLink/LessonActionLink.css`
- Test: `src/components/LessonActionLink/LessonActionLink.test.tsx`

**Interfaces:**
- Consumes: nothing from other tasks.
- Produces: default export `LessonActionLink`, props `{ to: string; icon: 'back' | 'forward'; children: ReactNode; onClick?: () => void }`. Renders a `react-router-dom` `Link` styled as `.btn .btn-secondary .lesson-action-link`, with an `aria-hidden` inline SVG icon before the label text. Tasks 2 and 3... (Task 3 doesn't use this — only Task 2 consumes it.) Task 2 imports `LessonActionLink` from `../components/LessonActionLink/LessonActionLink`.

- [ ] **Step 1: Write the failing tests**

Create `src/components/LessonActionLink/LessonActionLink.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import LessonActionLink from './LessonActionLink'

function renderLink(icon: 'back' | 'forward') {
  render(
    <MemoryRouter>
      <LessonActionLink to="/somewhere" icon={icon}>
        Some Label
      </LessonActionLink>
    </MemoryRouter>,
  )
}

describe('LessonActionLink', () => {
  it('renders as a link with the given label and target', () => {
    renderLink('back')

    const link = screen.getByRole('link', { name: 'Some Label' })
    expect(link).toHaveAttribute('href', '/somewhere')
  })

  it('applies the shared button styling classes', () => {
    renderLink('back')

    const link = screen.getByRole('link', { name: 'Some Label' })
    expect(link).toHaveClass('btn', 'btn-secondary', 'lesson-action-link')
  })

  it('renders a decorative, non-focusable icon that does not affect the accessible name', () => {
    renderLink('forward')

    const link = screen.getByRole('link', { name: 'Some Label' })
    const icon = link.querySelector('svg')
    expect(icon).toHaveAttribute('aria-hidden', 'true')
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm test -- src/components/LessonActionLink/LessonActionLink.test.tsx`
Expected: FAIL — `Cannot find module './LessonActionLink'`

- [ ] **Step 3: Implement `LessonActionLink`**

Create `src/components/LessonActionLink/LessonActionLink.tsx`:

```tsx
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import './LessonActionLink.css'

interface LessonActionLinkProps {
  to: string
  icon: 'back' | 'forward'
  children: ReactNode
  onClick?: () => void
}

function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M19 12H5M11 18l-6-6 6-6"
      />
    </svg>
  )
}

function ForwardIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
      <path
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 6l6 6-6 6M12 6l6 6-6 6"
      />
    </svg>
  )
}

function LessonActionLink({ to, icon, children, onClick }: LessonActionLinkProps) {
  return (
    <Link to={to} className="btn btn-secondary lesson-action-link" onClick={onClick}>
      {icon === 'back' && <BackIcon />}
      <span>{children}</span>
      {icon === 'forward' && <ForwardIcon />}
    </Link>
  )
}

export default LessonActionLink
```

- [ ] **Step 4: Add the stylesheet**

Create `src/components/LessonActionLink/LessonActionLink.css`:

```css
.lesson-action-link {
  gap: var(--space-2);
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test -- src/components/LessonActionLink/LessonActionLink.test.tsx`
Expected: PASS (3 tests)

- [ ] **Step 6: Commit**

```bash
git add src/components/LessonActionLink/
git commit -m "feat: add LessonActionLink, an icon-button-styled router link"
```

---

### Task 2: `LessonPage` action row

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Modify: `src/routes/LessonPage.css`
- Modify: `src/routes/LessonPage.test.tsx`

**Interfaces:**
- Consumes: `LessonActionLink` from `src/components/LessonActionLink/LessonActionLink` (Task 1), with props `{ to, icon: 'back' | 'forward', children, onClick? }`.
- Produces: nothing consumed by later tasks.

This task removes the old inline `Skip to Challenge` `Link` (previously rendered next to the walkthrough's `CommandLine`) and the three standalone `Back to units` `Link`s, replacing them with `LessonActionLink`. The main lesson-content's `Skip to Challenge` and `Back to units` move into one `.lesson-page-actions` row at the very bottom of `lessonContent`.

- [ ] **Step 1: Write the failing test**

Read `src/routes/LessonPage.test.tsx` first (to see the existing fixtures/helpers — `challengeLesson`, `renderLessonPage`, `gitInitLesson`), then add this test inside the existing `describe('"Skip to Challenge" link during the walkthrough', ...)` block (after the last `it` in that block, before its closing `})`):

```tsx
    it('renders side by side with "Back to units" in one action row during the walkthrough', () => {
      renderLessonPage(challengeLesson.id)

      const skipLink = screen.getByRole('link', { name: /skip to challenge/i })
      const backLink = screen.getByRole('link', { name: /back to units/i })

      expect(skipLink.parentElement).toBe(backLink.parentElement)
    })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/routes/LessonPage.test.tsx`
Expected: FAIL — today, `skipLink` and `backLink` have different parent elements (the walkthrough narration `div` vs. `lessonContent`'s top-level).

- [ ] **Step 3: Update `LessonPage.tsx`**

Read the current file first. Add the import (alongside the other component imports, keeping the existing alphabetical-ish grouping):

```tsx
import LessonActionLink from '../components/LessonActionLink/LessonActionLink'
```

Replace the three fallback returns' `<Link to="/learn">Back to units</Link>` with `<LessonActionLink to="/learn" icon="back">Back to units</LessonActionLink>` (there are two of these — the "lesson not found" fallback near the top of the component, and the "no challenge for this lesson" fallback just below it):

```tsx
  if (!maybeLesson) {
    return (
      <section>
        <h1>Lesson not found</h1>
        <p>There is no lesson with id "{lessonId}".</p>
        <LessonActionLink to="/learn" icon="back">
          Back to units
        </LessonActionLink>
      </section>
    )
  }

  const lesson: ConceptLesson = maybeLesson

  if (startInChallenge && !lesson.challenge) {
    return (
      <section>
        <h1>{lesson.title}</h1>
        <p>No challenge for this lesson.</p>
        <LessonActionLink to="/learn" icon="back">
          Back to units
        </LessonActionLink>
      </section>
    )
  }
```

Replace the `lessonContent` block's walkthrough section and trailing `Back to units` link — find:

```tsx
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
```

and replace it with:

```tsx
      {phase === 'walkthrough' && (
        <div>
          <h2>Walkthrough</h2>
          <p>
            <InlineMarkup text={lesson.walkthrough[walkthroughStepIndex].narration} />
          </p>
          <CommandLine command={lesson.walkthrough[walkthroughStepIndex].command} />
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
      <div className="lesson-page-actions">
        {phase === 'walkthrough' && lesson.challenge && (
          <LessonActionLink to={`/learn/${lesson.id}/challenge`} icon="forward">
            Skip to Challenge
          </LessonActionLink>
        )}
        <LessonActionLink to="/learn" icon="back">
          Back to units
        </LessonActionLink>
      </div>
    </div>
  )
```

Since `Link` (from `react-router-dom`) is no longer used directly inside the JSX bodies you just edited, check whether it's still used elsewhere in the file — it is, for `useParams`/`Link` isn't otherwise referenced... actually check: `Link` is still imported for `react-router-dom`'s `Link`. Search the file for remaining `<Link` usages after this edit — there should be none left, since every `Link` usage in `LessonPage.tsx` was one of the ones just replaced. Remove `Link` from the `react-router-dom` import line:

```tsx
import { useParams } from 'react-router-dom'
```

(This was previously `import { Link, useParams } from 'react-router-dom'`.)

- [ ] **Step 4: Add the action-row stylesheet**

Read `src/routes/LessonPage.css` first, then append:

```css
.lesson-page-actions {
  display: flex;
  gap: var(--space-3);
  margin-top: var(--space-4);
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test -- src/routes/LessonPage.test.tsx`
Expected: PASS (all tests, old and new)

- [ ] **Step 6: Run the full suite**

Run: `pnpm test`
Expected: PASS (confirms no other file imported `Link` transitively through `LessonPage`, and that removing the unused import doesn't break the TypeScript build — run `pnpm build` too if `pnpm test` doesn't type-check strictly enough to catch an unused-import lint error)

- [ ] **Step 7: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.css src/routes/LessonPage.test.tsx
git commit -m "feat: turn lesson Skip to Challenge and Back to units into a side-by-side icon button row"
```

---

### Task 3: `RootLayout` mobile theme toggle placement

**Files:**
- Modify: `src/routes/RootLayout.tsx`
- Modify: `src/routes/RootLayout.css`
- Modify: `src/routes/RootLayout.test.tsx`

**Interfaces:**
- Consumes: nothing from Tasks 1–2 — fully independent.
- Produces: nothing consumed by later tasks.

- [ ] **Step 1: Write the failing test**

Read `src/routes/RootLayout.test.tsx` first, then add this test at the end of the `describe('RootLayout', ...)` block (after the last existing `it`, before the closing `})`):

```tsx
  it('keeps the theme toggle outside the collapsible mobile nav panel', () => {
    renderRootLayout()

    const themeToggle = screen.getByRole('button', { name: /switch to (dark|light) theme/i })
    const navPanel = document.getElementById('root-layout-mobile-nav')

    expect(navPanel).not.toBeNull()
    expect(navPanel!.contains(themeToggle)).toBe(false)
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm test -- src/routes/RootLayout.test.tsx`
Expected: FAIL — today, `ThemeToggle` is nested inside `#root-layout-mobile-nav`, so `navPanel.contains(themeToggle)` is `true`.

- [ ] **Step 3: Restructure `RootLayout.tsx`**

Read the current file first. Replace the `<header>` block:

```tsx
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
```

with:

```tsx
      <header className="root-layout-header">
        <Link to="/" className="root-layout-title" onClick={closeMobileNav}>
          <img
            src={`${import.meta.env.BASE_URL}gitdojo.png`}
            alt=""
            className="root-layout-logo"
          />
          GitDojo
        </Link>
        <div className="root-layout-header-controls">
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
          </div>
          <ThemeToggle />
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
        </div>
      </header>
```

Note what changed: `ThemeToggle` and the mobile-nav panel are no longer direct children of `.root-layout-header` alongside the menu button — they're now all three nested inside a new `.root-layout-header-controls` wrapper, with the nav panel appearing *before* `ThemeToggle` (preserving today's desktop left-to-right order of nav-then-toggle) and `ThemeToggle` appearing *before* the menu button (so on mobile, where the nav panel is taken out of flow by its existing `position: absolute` rule, `ThemeToggle` and the menu button end up adjacent, toggle first).

- [ ] **Step 4: Add the wrapper stylesheet**

Read `src/routes/RootLayout.css` first, then add this rule right after `.root-layout-title`'s block (or anywhere before the `.root-layout-header-right` rule — exact position in the file doesn't matter, just keep it out of the `@media` block since it must apply at every width):

```css
.root-layout-header-controls {
  display: flex;
  align-items: center;
  gap: var(--space-4);
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm test -- src/routes/RootLayout.test.tsx`
Expected: PASS (all tests, old and new)

- [ ] **Step 6: Run the full suite**

Run: `pnpm test`
Expected: PASS

- [ ] **Step 7: Manually verify desktop and mobile layouts**

Start the dev server (`pnpm dev`) and check `/` at a desktop width (e.g. 1280px) and at 360px using browser dev-tools device emulation:
- Desktop (≥481px): header shows title on the left; nav links then the theme toggle grouped together at the right, in that order — pixel-identical to before this task.
- Mobile (≤480px): header shows title on the left; theme toggle immediately to the left of the hamburger button, both always visible; clicking the hamburger still opens/closes the nav dropdown below the header, and the theme toggle doesn't move or disappear when the dropdown opens.

- [ ] **Step 8: Commit**

```bash
git add src/routes/RootLayout.tsx src/routes/RootLayout.css src/routes/RootLayout.test.tsx
git commit -m "fix: keep the theme toggle visible next to the hamburger button on mobile"
```

---

## Self-Review Notes

- **Spec coverage:** icon buttons for Skip to Challenge / Back to units (Tasks 1–2), side-by-side layout (Task 2), consistent styling across all three Back to units spots (Task 2), theme toggle out of the hamburger dropdown and next to the hamburger button (Task 3) — every discussed requirement has a task.
- **Placeholder scan:** no TBD/TODO markers; every step has real code or an exact command.
- **Type consistency:** `LessonActionLink`'s `{ to, icon: 'back' | 'forward', children, onClick? }` props (Task 1) are used identically in Task 2's four call sites (two fallback returns, one forward-icon Skip to Challenge, one back-icon Back to units).
