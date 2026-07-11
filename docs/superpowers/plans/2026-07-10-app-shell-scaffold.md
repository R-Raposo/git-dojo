# App Shell Scaffold Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stand up the React + TypeScript + Vite app shell (GitHub issue #1) — tooling, a World-list/Lesson-view route shell with placeholder content, and lint/format/test scripts — with no game logic yet.

**Architecture:** Scaffold via `create-vite`'s `react-ts` template (with its built-in ESLint option, not Oxlint), turn on TypeScript strict mode, add Prettier for formatting, add Vitest + React Testing Library for component tests, then replace the generated demo `App` with a `react-router-dom` route tree: a `RootLayout` (header + `<Outlet/>`) with an index `WorldListPage` and a `/world/:worldId/lesson/:lessonId` `LessonPage`, both placeholder content only. All work happens on a feature branch, not directly on `main`.

**Tech Stack:** React 19, TypeScript ~6 (strict mode), Vite 8, ESLint 10 + typescript-eslint, Prettier 3, Vitest 4 + @testing-library/react 16, react-router-dom 7, pnpm 11. All versions and every command below were verified together in a throwaway sandbox scaffold before writing this plan (dev server, strict typecheck, lint, format, tests, and build all passed).

## Global Constraints

- Tech stack is React + TypeScript + Vite — no backend, no accounts (per design spec `docs/superpowers/specs/2026-07-10-git-learning-game-design.md`).
- This issue is shell-only: no git-engine, no lesson content, no game logic — placeholder pages only.
- Package manager is **pnpm** (v11.3.0, installed via `winget install pnpm.pnpm` on this machine — not npm).
- TypeScript runs in **strict mode** (`"strict": true` in both `tsconfig.app.json` and `tsconfig.node.json`).
- All commits happen on a feature branch — never commit directly to `main`.
- Persistence (`localStorage`) and the git-engine/validation layers are out of scope for this issue — do not add them.

---

## Branch setup (before Task 1)

- [ ] **Step 1: Confirm we're not on the trunk branch, then create and check out a feature branch**

```bash
git branch --show-current
```

Expected: prints `main`. Since we're on trunk, create a feature branch before committing anything:

```bash
git checkout -b feature/app-shell-scaffold
```

Expected: `Switched to a new branch 'feature/app-shell-scaffold'`. Every commit in Tasks 1–5 below happens on this branch. Merging it into `main` is **not** part of this plan — once all tasks are done and verified, use the `finishing-a-development-branch` skill (or open a PR) rather than merging directly.

---

### Task 1: Scaffold the Vite + React + TypeScript project with ESLint and strict mode

**Files:**
- Create (via generator, then moved to repo root): `package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `eslint.config.js`, `.gitignore`, `public/favicon.svg`, `src/main.tsx`, `src/App.tsx`, `src/App.css`, `src/index.css`, `src/assets/react.svg`, `src/assets/vite.svg`, `src/assets/hero.png`, `public/icons.svg`
- Modify: `tsconfig.app.json`, `tsconfig.node.json` (enable strict mode)

**Interfaces:**
- Produces: `package.json` with scripts `dev`, `build`, `lint`, `preview` — later tasks add `format`, `format:check`, `test`, `test:watch` to this same file.

- [ ] **Step 1: Scaffold into a throwaway subdirectory**

Run from the repo root (`C:\Users\Azoro\repos\git-game`):

```bash
pnpm create vite vite-scaffold-tmp --template react-ts --eslint --no-interactive
```

Expected: prints `Scaffolding project in .../vite-scaffold-tmp...` then `Done.` A `vite-scaffold-tmp/` directory now exists containing `package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `eslint.config.js`, `.gitignore`, `public/`, `src/`.

- [ ] **Step 2: Move the generated files into the repo root and delete the scratch directory**

```bash
mv vite-scaffold-tmp/.gitignore .
mv vite-scaffold-tmp/eslint.config.js .
mv vite-scaffold-tmp/index.html .
mv vite-scaffold-tmp/package.json .
mv vite-scaffold-tmp/public .
mv vite-scaffold-tmp/src .
mv vite-scaffold-tmp/tsconfig.json .
mv vite-scaffold-tmp/tsconfig.app.json .
mv vite-scaffold-tmp/tsconfig.node.json .
mv vite-scaffold-tmp/vite.config.ts .
rm -rf vite-scaffold-tmp
```

Expected: `git status` now shows the moved files as untracked at the repo root; `CLAUDE.md` and `docs/` are untouched.

- [ ] **Step 3: Rename the package and page title**

In `package.json`, change:

```json
  "name": "vite-scaffold-tmp",
```
to:
```json
  "name": "git-game",
```

In `index.html`, change:

```html
    <title>vite-scaffold-tmp</title>
```
to:
```html
    <title>Git Learning Game</title>
```

- [ ] **Step 4: Install dependencies**

```bash
pnpm install
```

Expected: exits 0, creates `pnpm-lock.yaml` and `node_modules/`.

- [ ] **Step 5: Enable TypeScript strict mode**

In `tsconfig.app.json`, the generated file does **not** set `"strict"` — add it. Change:

```json
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",

    /* Linting */
    "noUnusedLocals": true,
```
to:
```json
    "moduleDetection": "force",
    "noEmit": true,
    "jsx": "react-jsx",

    /* Type safety */
    "strict": true,

    /* Linting */
    "noUnusedLocals": true,
```

In `tsconfig.node.json`, change:

```json
    "moduleDetection": "force",
    "noEmit": true,

    /* Linting */
    "noUnusedLocals": true,
```
to:
```json
    "moduleDetection": "force",
    "noEmit": true,

    /* Type safety */
    "strict": true,

    /* Linting */
    "noUnusedLocals": true,
```

- [ ] **Step 6: Verify the dev server serves the default app shell**

```bash
pnpm dev
```

Expected: prints a local URL (e.g. `http://localhost:5173/`). Open it in a browser and confirm the default Vite + React demo page (with a "Get started" heading and a counter button) loads with no console errors. Stop the server with Ctrl+C.

- [ ] **Step 7: Verify lint, strict typecheck, and build**

```bash
pnpm run lint
pnpm exec tsc -b
pnpm run build
```

Expected: `lint` and `tsc -b` produce no output (no errors — strict mode passes cleanly against the generated demo code); `build` prints a `dist/` summary ending in `✓ built in ...ms`.

- [ ] **Step 8: Commit**

```bash
git add .gitignore eslint.config.js index.html package.json pnpm-lock.yaml public src tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts
git commit -m "chore: scaffold Vite + React + TypeScript app shell with strict mode"
```

---

### Task 2: Add Prettier formatting

**Files:**
- Create: `.prettierrc.json`, `.prettierignore`
- Modify: `eslint.config.js`, `package.json`

**Interfaces:**
- Consumes: `eslint.config.js` from Task 1 (the `defineConfig([...])` array with a `files: ['**/*.{ts,tsx}']` block whose `extends` array currently ends with `reactRefresh.configs.vite`).
- Produces: `pnpm run format` / `pnpm run format:check` scripts other tasks' verification steps will call.

- [ ] **Step 1: Install Prettier and the ESLint/Prettier bridge**

```bash
pnpm add -D prettier eslint-config-prettier
```

- [ ] **Step 2: Add Prettier config**

Create `.prettierrc.json`:

```json
{
  "semi": false,
  "singleQuote": true
}
```

(Matches the code style `create-vite`'s template already uses, so this doesn't reformat Task 1's generated files.)

Create `.prettierignore`:

```
dist
node_modules
pnpm-lock.yaml
```

(The lockfile is machine-generated and managed by pnpm — don't let Prettier reformat it.)

- [ ] **Step 3: Disable ESLint stylistic rules that conflict with Prettier**

In `eslint.config.js`, add the import and append `eslintConfigPrettier` as the **last** entry in `extends` (order matters — it must override the rules before it):

```js
import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import eslintConfigPrettier from 'eslint-config-prettier'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
      eslintConfigPrettier,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
])
```

- [ ] **Step 4: Add format scripts**

In `package.json`, add to `"scripts"`:

```json
    "format": "prettier --write .",
    "format:check": "prettier --check .",
```

- [ ] **Step 5: Run format and verify**

```bash
pnpm run format:check
```

Expected: may warn that some files (e.g. `src/index.css`, `README.md`) need formatting — this is fine, it means Prettier found real style deltas in generated files.

```bash
pnpm run format
pnpm run format:check
```

Expected: the second `format:check` prints `All matched files use Prettier code style!`.

- [ ] **Step 6: Verify lint still passes**

```bash
pnpm run lint
```

Expected: no output (no errors) — `eslint-config-prettier` only disables stylistic rules, so this should be unaffected.

- [ ] **Step 7: Commit**

```bash
git add .prettierrc.json .prettierignore eslint.config.js package.json src
git commit -m "chore: add Prettier formatting"
```

---

### Task 3: Add Vitest + React Testing Library with a smoke test

**Files:**
- Modify: `vite.config.ts`, `package.json`
- Create: `src/test/setup.ts`, `src/App.test.tsx`

**Interfaces:**
- Consumes: `src/App.tsx` (Task 1's generated demo component, still present — renders an `<h1>Get started</h1>` heading).
- Produces: `vitest` test environment (jsdom + `@testing-library/jest-dom` matchers globally set up via `src/test/setup.ts`) that Task 4's route tests build on. `pnpm test` script other tasks' verification steps will call.

- [ ] **Step 1: Install test dependencies**

```bash
pnpm add -D vitest jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event
```

- [ ] **Step 2: Wire Vitest into the Vite config**

Replace `vite.config.ts` with:

```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
  },
})
```

- [ ] **Step 3: Add the jest-dom matcher setup file**

Create `src/test/setup.ts`:

```ts
import '@testing-library/jest-dom/vitest'
```

- [ ] **Step 4: Write a smoke test against the existing demo App**

Create `src/App.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the get started heading', () => {
    render(<App />)
    expect(
      screen.getByRole('heading', { name: /get started/i }),
    ).toBeInTheDocument()
  })
})
```

- [ ] **Step 5: Add test scripts**

In `package.json`, add to `"scripts"`:

```json
    "test": "vitest run",
    "test:watch": "vitest",
```

- [ ] **Step 6: Run the tests**

```bash
pnpm test
```

Expected: `Test Files  1 passed (1)` / `Tests  1 passed (1)`.

- [ ] **Step 7: Verify strict typecheck and build still pass**

```bash
pnpm exec tsc -b
pnpm run build
```

Expected: both succeed with no errors (confirms the `/// <reference types="vitest/config" />` triple-slash directive resolves correctly against `tsconfig.node.json`, and that `vitest`'s own types satisfy strict mode).

- [ ] **Step 8: Commit**

```bash
git add vite.config.ts package.json src/test src/App.test.tsx
git commit -m "test: add Vitest and React Testing Library"
```

---

### Task 4: Add World-list / Lesson-view routing and remove the demo app

**Files:**
- Create: `src/routes/RootLayout.tsx`, `src/routes/WorldListPage.tsx`, `src/routes/WorldListPage.test.tsx`, `src/routes/LessonPage.tsx`, `src/routes/LessonPage.test.tsx`, `src/router.tsx`
- Modify: `src/main.tsx`, `src/index.css`
- Delete: `src/App.tsx`, `src/App.css`, `src/App.test.tsx`, `src/assets/react.svg`, `src/assets/vite.svg`, `src/assets/hero.png`, `public/icons.svg`

**Interfaces:**
- Consumes: `src/main.tsx` from Task 1 (currently renders `<App />` inside `<StrictMode>`); Vitest/RTL setup from Task 3.
- Produces: `router` (named export from `src/router.tsx`, a `createBrowserRouter` result) that `src/main.tsx` renders via `<RouterProvider router={router} />`. Route path for a lesson is `/world/:worldId/lesson/:lessonId`, read in `LessonPage` via `useParams<{ worldId: string; lessonId: string }>()`.

- [ ] **Step 1: Install the router**

```bash
pnpm add react-router-dom
```

- [ ] **Step 2: Write the failing WorldListPage test**

Create `src/routes/WorldListPage.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import WorldListPage from './WorldListPage'
import LessonPage from './LessonPage'

describe('WorldListPage', () => {
  it('renders a worlds heading and a link into a lesson', () => {
    const router = createMemoryRouter(
      [
        { path: '/', element: <WorldListPage /> },
        { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      ],
      { initialEntries: ['/'] },
    )
    render(<RouterProvider router={router} />)

    expect(
      screen.getByRole('heading', { name: /worlds/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /open a placeholder lesson/i }),
    ).toBeInTheDocument()
  })
})
```

- [ ] **Step 3: Write the failing LessonPage test**

Create `src/routes/LessonPage.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import WorldListPage from './WorldListPage'
import LessonPage from './LessonPage'

describe('LessonPage', () => {
  it('renders the world and lesson ids from the route params', () => {
    const router = createMemoryRouter(
      [
        { path: '/', element: <WorldListPage /> },
        { path: '/world/:worldId/lesson/:lessonId', element: <LessonPage /> },
      ],
      { initialEntries: ['/world/2/lesson/3'] },
    )
    render(<RouterProvider router={router} />)

    expect(screen.getByText(/world 2, lesson 3/i)).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /back to worlds/i }),
    ).toBeInTheDocument()
  })
})
```

- [ ] **Step 4: Run the tests to confirm they fail**

```bash
pnpm test
```

Expected: FAIL — both files error on `Failed to resolve import "./WorldListPage"` / `"./LessonPage"` (neither module exists yet).

- [ ] **Step 5: Implement WorldListPage**

Create `src/routes/WorldListPage.tsx`:

```tsx
import { Link } from 'react-router-dom'

function WorldListPage() {
  return (
    <section>
      <h1>Worlds</h1>
      <p>World content is not implemented yet.</p>
      <Link to="/world/1/lesson/1">Open a placeholder lesson</Link>
    </section>
  )
}

export default WorldListPage
```

- [ ] **Step 6: Implement LessonPage**

Create `src/routes/LessonPage.tsx`:

```tsx
import { Link, useParams } from 'react-router-dom'

function LessonPage() {
  const { worldId, lessonId } = useParams<{
    worldId: string
    lessonId: string
  }>()

  return (
    <section>
      <h1>Lesson placeholder</h1>
      <p>
        World {worldId}, lesson {lessonId}. Lesson content is not implemented
        yet.
      </p>
      <Link to="/">Back to worlds</Link>
    </section>
  )
}

export default LessonPage
```

- [ ] **Step 7: Run the tests to confirm they pass**

```bash
pnpm test
```

Expected: `Test Files  2 passed (2)` (the old `src/App.test.tsx` still passes too, unaffected — it's deleted in Step 10).

- [ ] **Step 8: Add the root layout**

Create `src/routes/RootLayout.tsx`:

```tsx
import { Link, Outlet } from 'react-router-dom'

function RootLayout() {
  return (
    <div>
      <header>
        <Link to="/">Git Learning Game</Link>
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}

export default RootLayout
```

- [ ] **Step 9: Wire up the router and mount it**

Create `src/router.tsx`:

```tsx
import { createBrowserRouter } from 'react-router-dom'
import RootLayout from './routes/RootLayout'
import WorldListPage from './routes/WorldListPage'
import LessonPage from './routes/LessonPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <RootLayout />,
    children: [
      { index: true, element: <WorldListPage /> },
      { path: 'world/:worldId/lesson/:lessonId', element: <LessonPage /> },
    ],
  },
])
```

Replace `src/main.tsx` with:

```tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import './index.css'
import { router } from './router'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
```

- [ ] **Step 10: Delete the demo app and its assets**

```bash
rm src/App.tsx src/App.css src/App.test.tsx
rm src/assets/react.svg src/assets/vite.svg src/assets/hero.png
rmdir src/assets
rm public/icons.svg
```

- [ ] **Step 11: Replace the demo stylesheet with a minimal base**

Replace `src/index.css` with:

```css
:root {
  color-scheme: light dark;
}

body {
  margin: 0;
  font-family:
    system-ui,
    'Segoe UI',
    Roboto,
    sans-serif;
}
```

- [ ] **Step 12: Run full verification**

```bash
pnpm test
pnpm exec tsc -b
pnpm run lint
pnpm run format:check
pnpm run build
```

Expected: `pnpm test` shows `Test Files  2 passed (2)` (the deleted `App.test.tsx` is gone, so only the two route tests remain); `tsc -b`, `lint` produce no output; `format:check` prints `All matched files use Prettier code style!` (run `pnpm run format` first if it warns); `build` succeeds.

- [ ] **Step 13: Manually verify navigation in the browser**

```bash
pnpm dev
```

Open the printed URL. Confirm:
- The page shows a "Worlds" heading, placeholder text, and an "Open a placeholder lesson" link.
- Clicking it navigates to a page showing "World 1, lesson 1" and a "Back to worlds" link.
- Clicking "Back to worlds" returns to the Worlds page.

Stop the server with Ctrl+C.

- [ ] **Step 14: Commit**

```bash
git add src public package.json
git commit -m "feat: add World list and Lesson view route shell"
```

---

### Task 5: Add README.md and update CLAUDE.md with real commands

**Files:**
- Create: `README.md` (replaces the generic `create-vite` boilerplate readme that was never committed — see note below)
- Modify: `CLAUDE.md`

**Interfaces:**
- None (documentation only).

**Note:** Task 1 never copied over `create-vite`'s generated `README.md` (it wasn't in Task 1's "Files: Create" list), so there's nothing to overwrite — this task creates the project's first `README.md` from scratch.

- [ ] **Step 1: Write README.md**

Create `README.md`:

```markdown
# Git Learning Game

A browser-based game that teaches git concepts and commands. Every command or
concept is taught through a four-beat "Concept Lesson": a metaphor and
explainer, a guided walkthrough, an open-ended goal-state challenge, and
validation against the resulting repo state. It targets a wide skill range,
from complete beginners to experienced developers who are uneasy with
less-common git commands.

The MVP covers three worlds and ~12 core commands: `init`/`add`/`commit`/
`status`/`log`/`diff`, `branch`/`checkout`/`merge`, and `remote`/`clone`/
`push`/`pull`/`fetch`. See
`docs/superpowers/specs/2026-07-10-git-learning-game-design.md` for the full
design spec.

## Tech stack

React + TypeScript (strict mode) + Vite, no backend. See `CLAUDE.md` for the
full architecture breakdown.

## Getting started

Requires [pnpm](https://pnpm.io/). Install dependencies and start the dev
server:

```bash
pnpm install
pnpm dev
```

## Scripts

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the Vite dev server |
| `pnpm run build` | Typecheck (`tsc -b`) and build for production into `dist/` |
| `pnpm run lint` | Run ESLint |
| `pnpm run format` | Format the codebase with Prettier |
| `pnpm run format:check` | Check formatting without writing changes |
| `pnpm test` | Run the test suite once |
| `pnpm run test:watch` | Run tests in watch mode |
```

- [ ] **Step 2: Replace the "Project status" section in CLAUDE.md**

In `CLAUDE.md`, replace:

```markdown
## Project status

No application code exists yet. This repository currently contains only the design spec and GitHub project-management scaffolding (issues, milestones, labels, project board). The first implementation issue is #1 ("Scaffold React + TypeScript + Vite app shell") in the "Foundation & Core Loop" milestone.

**Once that lands, update this file** with real build/lint/test commands and adjust the architecture section below to match the actual code layout.
```

with:

```markdown
## Project status

The app shell (issue #1) has landed: a Vite + React + TypeScript (strict mode) project at the repo root, managed with pnpm, with ESLint, Prettier, and Vitest + React Testing Library wired up, and a `react-router-dom` route shell (`WorldListPage` at `/`, `LessonPage` at `/world/:worldId/lesson/:lessonId`) with placeholder content only. No git-engine, lesson content, or validation logic exists yet.

See `README.md` for setup and the full command list.
```

- [ ] **Step 3: Final verification pass**

```bash
pnpm dev
```
(confirm it still serves, then Ctrl+C)
```bash
pnpm run build
pnpm run lint
pnpm run format:check
pnpm test
```

Expected: all succeed with no errors, matching Task 4 Step 12's output.

- [ ] **Step 4: Commit**

```bash
git add README.md CLAUDE.md
git commit -m "docs: add project README and document real build/lint/test commands"
```

---

## After all tasks: don't merge directly

Once Tasks 1–5 are committed on `feature/app-shell-scaffold` and verified, do **not** merge or push directly to `main`. Use the `finishing-a-development-branch` skill (or open a PR) to integrate the branch — that's a separate step outside this plan.

## Self-Review Notes

- **Spec coverage:** `pnpm dev` serves an app shell (Task 1/4) ✓; World list + Lesson view placeholder pages (Task 4) ✓; lint/format/test scripts wired (Tasks 1–3) ✓; pnpm + strict TypeScript + feature branch + README (this session's additional requirements) ✓.
- **Placeholder scan:** no TBD/"add error handling"/hand-waved steps — every step has exact commands or exact file contents.
- **Type consistency:** `LessonPage`'s `useParams<{ worldId: string; lessonId: string }>()` keys match the router's `:worldId/:lessonId` path segments defined in `src/router.tsx`; both route test files use the same route table shape.
