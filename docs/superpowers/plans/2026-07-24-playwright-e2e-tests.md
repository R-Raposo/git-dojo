# Playwright end-to-end tests — implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a real-browser Playwright end-to-end layer covering the `/playground`
route's core Terminal/FileExplorer/CommitGraph integration, plus the happy
path through the first three World 1 lessons (`git-init`, `git-add`,
`git-commit`) via `/learn/:lessonId`.

**Architecture:** `@playwright/test` runs against a production build served by
`vite preview`, with specs living in a new top-level `e2e/` directory
(sibling to `src/`) kept structurally separate from Vitest's
`src/**/*.test.tsx` specs. One spec file per flow area: `e2e/playground.spec.ts`
(three `test()` cases) and one file per lesson under `e2e/lessons/`.

**Tech Stack:** `@playwright/test` (Chromium only for v1), Vite's built-in
`preview` server, pnpm.

## Global Constraints

- Design spec: `docs/superpowers/specs/2026-07-24-playwright-e2e-tests-design.md`.
- No visual/screenshot regression testing.
- No CI wiring — this repo has no `.github/workflows/` yet; documenting the
  would-be CI command in this plan's README update is enough, per the
  design's open question 1.
- v1 covers exactly two areas: `/playground` (3 flows) and the first three
  World 1 lessons' happy path (`git-init`, `git-add`, `git-commit`) — no
  other lessons, no error-state/wrong-answer coverage.
- `webServer` runs against a production build (`vite preview`), not the dev
  server, per the design's resolved open question 2 — this avoids any test
  accidentally depending on `DevCommitGraphPage`, which is gated behind
  `import.meta.env.DEV` and therefore absent from a production build.
- Locators prefer accessible queries (`getByLabelText`, `getByRole`,
  `getByText`) over CSS class selectors, matching this repo's existing RTL
  test style — except where no accessible role exists for a container
  (e.g. `.terminal-history`), where a scoped CSS locator is the pragmatic
  choice.
- `npm test` (Vitest) must keep working unmodified and must not pick up
  `e2e/**` specs — `vite.config.ts`'s `test.exclude` needs `e2e/**` added.
- Package manager is pnpm (see `README.md`) — all commands in this plan use
  `pnpm`/`pnpm exec`, not `npm`.

---

## File Structure

- `playwright.config.ts` (new, repo root) — Playwright config: `testDir:
  './e2e'`, a single `chromium` project, `webServer` pointed at `vite
  preview`.
- `package.json` (modify) — new `"test:e2e": "playwright test"` script, plus
  `@playwright/test` as a devDependency.
- `vite.config.ts` (modify) — add `'e2e/**'` to `test.exclude` so Vitest
  never tries to run Playwright specs.
- `README.md` (modify) — document the one-time `playwright install` step and
  the new `pnpm run test:e2e` script in the Scripts table.
- `e2e/playground.spec.ts` (new) — three `test()` cases covering the
  `/playground` route: init+commit happy path, FileExplorer round-trip
  (create + edit + stage a file), and the Reset button.
- `e2e/lessons/git-init.spec.ts` (new) — the no-challenge lesson happy path.
- `e2e/lessons/git-add.spec.ts` (new) — walkthrough + challenge happy path.
- `e2e/lessons/git-commit.spec.ts` (new) — walkthrough + challenge happy
  path, with `CommitGraph` label assertions.

---

## Task 1: Playwright dependency, config, and scripts

**Files:**
- Create: `playwright.config.ts`
- Modify: `package.json`
- Modify: `vite.config.ts`
- Modify: `README.md`

**Interfaces:**
- Produces: a working `pnpm run test:e2e` command that Playwright picks up
  from `playwright.config.ts`'s `testDir: './e2e'`, and a `webServer` that
  builds and serves the app on `http://localhost:4173` before running specs.

- [ ] **Step 1: Install `@playwright/test` as a devDependency**

Run:
```bash
pnpm add -D @playwright/test
```

- [ ] **Step 2: Install the Chromium browser binary (one-time, manual, not npm-installable)**

Run:
```bash
pnpm exec playwright install chromium
```

Expected: downloads a Chromium build into Playwright's local cache. This is
a machine-local step — document it in `README.md` (step 4 below) so other
contributors know to run it once too.

- [ ] **Step 3: Create `playwright.config.ts`**

```ts
import { defineConfig, devices } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4173',
  },
  webServer: {
    command: 'pnpm run build && pnpm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
})
```

- [ ] **Step 4: Add the `test:e2e` script to `package.json`**

Modify the `"scripts"` block in `package.json` (currently at
`package.json:6-15`) to add one new entry after `"test:watch"`:

```json
    "test:watch": "vitest",
    "test:e2e": "playwright test"
```

- [ ] **Step 5: Exclude `e2e/**` from Vitest's file discovery**

Modify `vite.config.ts` (`vite.config.ts:12`), changing:

```ts
    exclude: [...configDefaults.exclude, '.claude/worktrees/**', '.worktrees/**'],
```

to:

```ts
    exclude: [
      ...configDefaults.exclude,
      '.claude/worktrees/**',
      '.worktrees/**',
      'e2e/**',
    ],
```

- [ ] **Step 6: Verify Vitest still passes and no longer sees `e2e/`**

Run: `pnpm test`
Expected: existing test suite passes exactly as before (no new failures,
no attempt to collect files from `e2e/` — that directory doesn't exist yet
at this point, so this step is really "prove Vitest is undisturbed"; it
becomes a real check once `e2e/` has files, verified again at the end of
Task 2).

- [ ] **Step 7: Update `README.md`**

Modify the Scripts table (`README.md:34-42`) to add a row after
`pnpm run test:watch`:

```markdown
| `pnpm run test:watch`   | Run tests in watch mode                                    |
| `pnpm run test:e2e`     | Run Playwright end-to-end tests (requires the one-time setup below) |
```

Add a new section after the Scripts table:

```markdown
## End-to-end tests

Playwright drives a real Chromium browser against a production build of the
app. One-time setup (browser binaries aren't installed via `pnpm install`):

\`\`\`bash
pnpm exec playwright install chromium
\`\`\`

Then run the suite:

\`\`\`bash
pnpm run test:e2e
\`\`\`

This builds the app and serves it via `vite preview` automatically — no
need to have `pnpm dev` running first. There is no CI pipeline in this repo
yet (no `.github/workflows/`), so this suite currently only runs locally;
wiring it into CI is out of scope until a separate "add CI" effort exists
(see `docs/superpowers/specs/2026-07-24-playwright-e2e-tests-design.md`,
open question 1).
```

- [ ] **Step 8: Commit**

```bash
git add package.json pnpm-lock.yaml playwright.config.ts vite.config.ts README.md
git commit -m "chore: add Playwright e2e test infrastructure"
```

---

## Task 2: `/playground` — init + commit happy path

**Files:**
- Create: `e2e/playground.spec.ts`

**Interfaces:**
- Consumes: `playwright.config.ts` from Task 1 (`testDir: './e2e'`, `chromium`
  project, `webServer` on port 4173).
- Produces: the first `test()` in `e2e/playground.spec.ts`; Tasks 3 and 4
  append further `test()` cases to this same file.

Locators used (confirmed against current source):
- Terminal input: `page.getByLabelText('git command input')`
  (`src/components/Terminal/Terminal.tsx:194-196`) — submit with `.press('Enter')`.
- Terminal output container: `page.locator('.terminal-history')`
  (`Terminal.tsx:169`).
- FileExplorer "+ File" button: `page.getByRole('button', { name: '+ File' })`
  (`src/components/FileExplorer/FileExplorer.tsx:186-193`).
- New-file name input: `page.getByLabelText('New file name')`
  (`FileExplorer.tsx:315-317`, label text is literally `New ${creatingKind} name`).
- CommitGraph: `page.getByRole('img', { name: 'Commit graph' })`
  (`src/components/CommitGraph/CommitGraph.tsx:79-82`).
- `executeCommand` output strings (`src/command-parser/executeCommand.ts`):
  `init` → `'Initialized empty Git repository'` (line 65); `commit` success →
  `` `[${branchLabel}] ${message}` `` (line 92), e.g. `[main] First save`.

- [ ] **Step 1: Write `e2e/playground.spec.ts` with the init+commit test**

```ts
import { test, expect } from '@playwright/test'

test.describe('Playground', () => {
  test('init, add, and commit a file, then see it in the commit graph', async ({
    page,
  }) => {
    await page.goto('/playground')
    const commandInput = page.getByLabelText('git command input')

    await commandInput.fill('git init')
    await commandInput.press('Enter')
    await expect(page.locator('.terminal-history')).toContainText(
      'Initialized empty Git repository',
    )

    await page.getByRole('button', { name: '+ File' }).click()
    await page.getByLabelText('New file name').fill('menu.txt')
    await page.getByLabelText('New file name').press('Enter')
    await expect(page.getByRole('button', { name: 'menu.txt' })).toBeVisible()

    await commandInput.fill('git add menu.txt')
    await commandInput.press('Enter')
    await commandInput.fill('git commit -m "First save"')
    await commandInput.press('Enter')
    await expect(page.locator('.terminal-history')).toContainText(
      '[main] First save',
    )

    const commitGraph = page.getByRole('img', { name: 'Commit graph' })
    await expect(commitGraph.getByText('First save')).toBeVisible()
  })
})
```

- [ ] **Step 2: Run it**

Run: `pnpm run test:e2e`
Expected: `1 passed` (this is the only test in the file so far).

- [ ] **Step 3: Commit**

```bash
git add e2e/playground.spec.ts
git commit -m "test: add playground init+commit e2e happy path"
```

---

## Task 3: `/playground` — FileExplorer round-trip

**Files:**
- Modify: `e2e/playground.spec.ts`

**Interfaces:**
- Consumes: same locators as Task 2, plus the FileExplorer inline editor:
  double-click a file entry (`FileExplorer.tsx:299-305`) opens a `<textarea>`
  labeled `Editing {path}` (`FileExplorer.tsx:242-247`) with `Save`/`Cancel`
  buttons (`FileExplorer.tsx:249-254`).
- Produces: a second `test()` case in the same `describe` block.

- [ ] **Step 1: Add the round-trip test**

Add this `test()` inside the existing `test.describe('Playground', ...)`
block in `e2e/playground.spec.ts`, after the first test:

```ts
  test('creates a file, edits its content, and stages it', async ({
    page,
  }) => {
    await page.goto('/playground')
    const commandInput = page.getByLabelText('git command input')

    await commandInput.fill('git init')
    await commandInput.press('Enter')

    await page.getByRole('button', { name: '+ File' }).click()
    await page.getByLabelText('New file name').fill('menu.txt')
    await page.getByLabelText('New file name').press('Enter')

    await page.getByRole('button', { name: 'menu.txt' }).dblclick()
    await page
      .getByLabelText('Editing menu.txt')
      .fill('Espresso\nFilter coffee\n')
    await page.getByRole('button', { name: 'Save' }).click()

    await commandInput.fill('git add menu.txt')
    await commandInput.press('Enter')
    await commandInput.fill('git status')
    await commandInput.press('Enter')

    await expect(page.locator('.terminal-history')).toContainText(
      'staged: menu.txt',
    )
  })
```

- [ ] **Step 2: Run it**

Run: `pnpm run test:e2e`
Expected: `2 passed`.

- [ ] **Step 3: Commit**

```bash
git add e2e/playground.spec.ts
git commit -m "test: add playground FileExplorer round-trip e2e case"
```

---

## Task 4: `/playground` — Reset button

**Files:**
- Modify: `e2e/playground.spec.ts`

**Interfaces:**
- Consumes: Reset button, exact text `Reset`
  (`src/routes/PlaygroundPage.tsx:30-36`); `executeCommand`'s
  uninitialized-repo gate message, exact string
  `'error: not a git repository — run git init first'`
  (`src/command-parser/executeCommand.ts:59-61` — note the em dash `—`,
  U+2014, not a hyphen).
- Produces: a third `test()` case, completing this file per the design doc's
  three-flow scope for `/playground`.

- [ ] **Step 1: Add the reset test**

Add this `test()` inside the same `describe` block, after the round-trip
test:

```ts
  test('reset clears history and returns to an uninitialized repo', async ({
    page,
  }) => {
    await page.goto('/playground')
    const commandInput = page.getByLabelText('git command input')

    await commandInput.fill('git init')
    await commandInput.press('Enter')
    await expect(page.locator('.terminal-history')).toContainText(
      'Initialized empty Git repository',
    )

    await page.getByRole('button', { name: 'Reset' }).click()
    await expect(page.locator('.terminal-history')).not.toContainText(
      'Initialized empty Git repository',
    )

    await commandInput.fill('git status')
    await commandInput.press('Enter')
    await expect(page.locator('.terminal-history')).toContainText(
      'error: not a git repository — run git init first',
    )
  })
```

- [ ] **Step 2: Run it**

Run: `pnpm run test:e2e`
Expected: `3 passed`.

- [ ] **Step 3: Commit**

```bash
git add e2e/playground.spec.ts
git commit -m "test: add playground reset button e2e case"
```

---

## Task 5: `git-init` lesson happy path

**Files:**
- Create: `e2e/lessons/git-init.spec.ts`

**Interfaces:**
- Consumes: `LessonPage`'s phase headings (`src/routes/LessonPage.tsx`):
  `<h2>Walkthrough</h2>` (line 120, phase `'walkthrough'`), `<h2>Lesson
  Complete!</h2>` (line 150, phase `'complete'`). `gitInitLesson`
  (`src/lesson-content/lessons/gitInitLesson.ts`) has no `challenge`, so
  `phase` goes straight from `'walkthrough'` to `'complete'` — no
  `'walkthroughComplete'`/`'challenge'` phase ever renders, and no "Start
  Challenge" button ever appears.
- Consumes: `UnitListPage`'s completion markup
  (`src/routes/UnitListPage.tsx:23-45`) — completed lessons get a `<span
  class="sr-only">completed</span>` sibling inside the `<li>`.
- Produces: nothing consumed by later tasks (each lesson spec is
  independent).

- [ ] **Step 1: Write `e2e/lessons/git-init.spec.ts`**

```ts
import { test, expect } from '@playwright/test'

test('git-init lesson: walkthrough completes the lesson directly', async ({
  page,
}) => {
  await page.goto('/learn/git-init')

  await expect(page.getByRole('heading', { name: 'Walkthrough' })).toBeVisible()
  await expect(
    page.getByText('Turn this folder into a Git repository.'),
  ).toBeVisible()

  const commandInput = page.getByLabelText('git command input')
  await commandInput.fill('git init')
  await commandInput.press('Enter')

  await expect(
    page.getByRole('heading', { name: 'Lesson Complete!' }),
  ).toBeVisible()
  await expect(
    page.getByRole('button', { name: 'Start Challenge' }),
  ).not.toBeVisible()

  await page.goto('/learn')
  const lessonItem = page.getByRole('listitem').filter({ hasText: 'git init' })
  await expect(lessonItem.getByText('completed')).toBeAttached()
})
```

- [ ] **Step 2: Run it**

Run: `pnpm run test:e2e e2e/lessons/git-init.spec.ts`
Expected: `1 passed`.

- [ ] **Step 3: Commit**

```bash
git add e2e/lessons/git-init.spec.ts
git commit -m "test: add git-init lesson e2e happy path"
```

---

## Task 6: `git-add` lesson happy path (walkthrough + challenge)

**Files:**
- Create: `e2e/lessons/git-add.spec.ts`

**Interfaces:**
- Consumes: `gitAddLesson`'s 6 walkthrough steps
  (`src/lesson-content/lessons/gitAddLesson.ts:51-86`, exact accepted
  commands: `status`, `add menu.txt`, `status`, `add .` (or equivalents),
  `restore --staged recipes.txt`, `status`) and its challenge
  (`gitAddLesson.ts:87-106`): `challengeStartingState.workingDirectory` has
  `menu.txt` (updated content), `recipes.txt` (baseline, already staged at
  baseline in `challengeStartingState.stagingArea`), `specials.txt` (new,
  untracked), `scratch.txt` (untracked, must stay untracked). Solving it
  requires exactly `git add menu.txt` and `git add specials.txt` —
  `recipes.txt` is already staged at the target's baseline content and
  `scratch.txt` must not be touched.
- Consumes: `LessonPage`'s `'walkthroughComplete'` phase heading
  `<h2>Walkthrough Complete!</h2>` (`LessonPage.tsx:133`) and its "Start
  Challenge" button (`LessonPage.tsx:135-141`, exact text `Start
  Challenge`), which on click resets `repoState` to
  `challenge.startingState` and remounts `Terminal`/`FileExplorer` via a
  bumped `key` (`LessonPage.tsx:92-99`) — this clears `.terminal-history`.

- [ ] **Step 1: Write `e2e/lessons/git-add.spec.ts`**

```ts
import { test, expect } from '@playwright/test'

test('git-add lesson: walkthrough then challenge happy path', async ({
  page,
}) => {
  await page.goto('/learn/git-add')
  const commandInput = page.getByLabelText('git command input')

  await expect(page.getByRole('heading', { name: 'Walkthrough' })).toBeVisible()

  const walkthroughCommands = [
    'git status',
    'git add menu.txt',
    'git status',
    'git add .',
    'git restore --staged recipes.txt',
    'git status',
  ]
  for (const command of walkthroughCommands) {
    await commandInput.fill(command)
    await commandInput.press('Enter')
  }

  await expect(
    page.getByRole('heading', { name: 'Walkthrough Complete!' }),
  ).toBeVisible()
  await expect(page.locator('.terminal-history')).toContainText(
    'untracked: recipes.txt',
  )

  await page.getByRole('button', { name: 'Start Challenge' }).click()

  await expect(
    page.getByRole('heading', { name: 'Your Challenge' }),
  ).toBeVisible()
  await expect(page.locator('.terminal-history')).not.toContainText(
    'untracked: recipes.txt',
  )

  await commandInput.fill('git add menu.txt')
  await commandInput.press('Enter')
  await commandInput.fill('git add specials.txt')
  await commandInput.press('Enter')

  await expect(
    page.getByRole('heading', { name: 'Lesson Complete!' }),
  ).toBeVisible()

  await page.goto('/learn')
  const lessonItem = page.getByRole('listitem').filter({ hasText: 'git add' })
  await expect(lessonItem.getByText('completed')).toBeAttached()
})
```

- [ ] **Step 2: Run it**

Run: `pnpm run test:e2e e2e/lessons/git-add.spec.ts`
Expected: `1 passed`.

- [ ] **Step 3: Commit**

```bash
git add e2e/lessons/git-add.spec.ts
git commit -m "test: add git-add lesson e2e happy path"
```

---

## Task 7: `git-commit` lesson happy path (walkthrough + challenge)

**Files:**
- Create: `e2e/lessons/git-commit.spec.ts`

**Interfaces:**
- Consumes: `gitCommitLesson`'s 3 walkthrough steps
  (`src/lesson-content/lessons/gitCommitLesson.ts:32-47`: `status`, `commit
  -m "First save"`, `log`) and its challenge (`gitCommitLesson.ts:48-60`):
  `challengeStartingState.workingDirectory` has `menu.txt` and
  `specials.txt`, both untracked, zero commits — target is any commit on
  `main` whose tree is exactly `{menu.txt, specials.txt}`. Solved by `git
  add .` then `git commit -m "..."` with any message.
- Consumes: `CommitGraph`'s empty state — `challengeStartingState` has no
  commits, so before the challenge is solved `CommitGraph` renders `<p
  class="commit-graph-empty">No commits yet.</p>` instead of the `role="img"`
  SVG (`src/components/CommitGraph/CommitGraph.tsx:47-49`) — a
  `getByRole('img', ...)` locator naturally resolves to zero elements at
  that point, which is what makes the "commit disappeared after reset"
  assertion in Step 1 below valid.

- [ ] **Step 1: Write `e2e/lessons/git-commit.spec.ts`**

```ts
import { test, expect } from '@playwright/test'

test('git-commit lesson: walkthrough then challenge happy path', async ({
  page,
}) => {
  await page.goto('/learn/git-commit')
  const commandInput = page.getByLabelText('git command input')
  const commitGraph = page.getByRole('img', { name: 'Commit graph' })

  await expect(page.getByRole('heading', { name: 'Walkthrough' })).toBeVisible()

  await commandInput.fill('git status')
  await commandInput.press('Enter')
  await commandInput.fill('git commit -m "First save"')
  await commandInput.press('Enter')
  await expect(commitGraph.getByText('First save')).toBeVisible()

  await commandInput.fill('git log')
  await commandInput.press('Enter')

  await expect(
    page.getByRole('heading', { name: 'Walkthrough Complete!' }),
  ).toBeVisible()

  await page.getByRole('button', { name: 'Start Challenge' }).click()
  await expect(
    page.getByRole('heading', { name: 'Your Challenge' }),
  ).toBeVisible()
  await expect(commitGraph.getByText('First save')).not.toBeVisible()

  await commandInput.fill('git add .')
  await commandInput.press('Enter')
  await commandInput.fill('git commit -m "Cafe is open"')
  await commandInput.press('Enter')

  await expect(commitGraph.getByText('Cafe is open')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Lesson Complete!' }),
  ).toBeVisible()

  await page.goto('/learn')
  const lessonItem = page
    .getByRole('listitem')
    .filter({ hasText: 'git commit' })
  await expect(lessonItem.getByText('completed')).toBeAttached()
})
```

- [ ] **Step 2: Run it**

Run: `pnpm run test:e2e e2e/lessons/git-commit.spec.ts`
Expected: `1 passed`.

- [ ] **Step 3: Run the full e2e suite once, all files together**

Run: `pnpm run test:e2e`
Expected: `7 passed` (3 playground + 1 git-init + 1 git-add + 1 git-commit).

- [ ] **Step 4: Commit**

```bash
git add e2e/lessons/git-commit.spec.ts
git commit -m "test: add git-commit lesson e2e happy path"
```

---

## Self-Review Notes

- **Spec coverage:** Task 1 covers the design doc's "Dependencies and
  config" section in full (devDependency, `playwright.config.ts` with
  `testDir`/single-`chromium`-project/`webServer`, the `test:e2e` script).
  Tasks 2-4 cover the three `/playground` flows verbatim from the design's
  "First test target" section. Tasks 5-7 cover the "Second test target"
  section added to the design doc in this same session (`git-init`,
  `git-add`, `git-commit`, plus the `/learn` progress-badge check called
  out there). Open question 2 (`vite dev` vs `vite preview`) is resolved in
  Task 1 in favor of `vite preview`, per the design doc's own
  recommendation.
- **Deliberately out of scope, matching the design doc's non-goals:** no
  screenshot testing, no CI workflow file (Task 1 only documents the
  local-only nature of the suite in `README.md`), no coverage of the
  remaining 11 lessons, no wrong-answer/error-state lesson coverage.
- **Type/locator consistency:** every `getByLabelText`/`getByRole` string
  used across Tasks 2-7 was checked against the actual current source
  (file:line citations inline in each task) rather than assumed from the
  design doc's prose — the design doc itself was written before this plan
  and could have drifted from exact strings.
