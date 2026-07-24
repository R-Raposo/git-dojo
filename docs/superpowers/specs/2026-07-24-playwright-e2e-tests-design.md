# Playwright end-to-end tests — design spec

Date: 2026-07-24
Issue: #29 (`priority:low`)

## Summary

Add `@playwright/test` as a real-browser end-to-end layer sitting above the
existing Vitest + RTL component tests, targeting actual user flows (typing
into the real `Terminal` DOM input, observing the real `CommitGraph`/
`FileExplorer` rendering) rather than jsdom-simulated component behavior.

## Correcting the issue body against current code

The issue's stated first target (`/playground`, "read the rendered JSON
state-inspector panel") is stale: that debug JSON dump was removed by the
playground layout redesign (`docs/superpowers/specs/2026-07-24-playground-layout-redesign-design.md`)
in favor of `FileExplorer` + `CommitGraph`. There is no raw state-inspection
surface left in the UI at all — every test must assert against rendered DOM
(terminal output lines, `FileExplorer` listing entries, `CommitGraph` SVG
node/label text), not a JSON blob. This makes assertions slightly more
verbose but is actually a better fit for "closer to actual user interaction"
than the original plan was.

## Non-goals

- No visual/screenshot regression testing (Playwright's screenshot-diffing)
  — out of scope unless a future issue asks for it specifically.
- No CI wiring in this pass beyond what's needed to run locally and
  document how CI *would* run it — there is currently no `.github/workflows/`
  directory in this repo at all (confirmed: none exists), so adding
  Playwright to CI is really "add CI," a materially bigger and separate
  scope decision than "add Playwright." Flagged as open question 1.
- No attempt to cover every lesson — per the issue body's own "longer term"
  framing, v1 targets `/playground` only, since it's the one route with no
  lesson-content dependency and the most mechanically simple to assert
  against (no walkthrough/challenge state machine to drive).
- Does not replace or duplicate any existing Vitest/RTL coverage — those
  stay as the fast, cheap layer; Playwright is additive for flows that
  specifically benefit from a real browser (real focus/keyboard events,
  real CSS layout for `ResizablePanels` drag behavior, multi-component
  integration that RTL's jsdom already approximates well enough elsewhere).

## Scope for v1

### Dependencies and config

- `@playwright/test` as a devDependency, plus `playwright install` for
  browser binaries (document this as a manual one-time setup step in
  `README.md`, since browser binaries aren't npm-installable in the normal
  sense).
- `playwright.config.ts` at the repo root, sibling to `vite.config.ts`:
  - `webServer`: `{ command: 'npm run dev', url: 'http://localhost:5173', reuseExistingServer: !process.env.CI }`
    (or `vite preview` against a production build — see open question 2 for
    the tradeoff).
  - `testDir`: a new `e2e/` directory at the repo root (sibling to `src/`),
    keeping Playwright specs structurally separate from `src/**/*.test.tsx`
    Vitest specs — this also lets `vitest.config`'s `include`/`exclude` and
    Playwright's `testDir` never need to coordinate/exclude each other.
  - A single `chromium` project for v1 (no need for the full
    chromium/firefox/webkit matrix on day one — easy to add projects later
    without restructuring anything).
- `package.json` gets a new script, `"test:e2e": "playwright test"`,
  left deliberately separate from `"test"` (which stays Vitest-only) so
  `npm test` remains the fast everyday loop and e2e is opt-in/CI-only.

### First test target: `/playground`

Concrete flows to cover, using the locators already confirmed to exist in
today's DOM:

1. **Init + commit happy path**: navigate to `/playground`, type
   `git init` into the terminal input (`getByLabelText('git command input')`
   — confirmed present via `Terminal.tsx`'s `sr-only` label), then
   `git add <file>` after creating a file via `FileExplorer`'s "+ File"
   toolbar button, then `git commit -m "..."`, and assert the commit
   appears in `CommitGraph`'s rendered SVG (by querying its label text) and
   that `Terminal`'s history shows the expected success line.
2. **FileExplorer round-trip**: create a file via the "+ File" button,
   type content by opening its editor (double-click, or the pencil/Edit
   toolbar button once #44 lands — a modal at that point rather than
   inline), save, then `git add`/`git status` from the terminal and assert
   the file shows as staged.
3. **Reset button**: run a few commands, click "Reset," assert the
   terminal history clears and `FileExplorer`/`CommitGraph` return to the
   empty/uninitialized state (`repoState.initialized === false` shows up
   as `executeCommand`'s "not a git repository" error on any command other
   than `init`, per the uninitialized-repo-gating work — a good
   browser-observable assertion that doesn't need internal state access).

This set exercises the full `Terminal` + `FileExplorer` + `CommitGraph`
integration through real DOM events, which is exactly the gap RTL's jsdom
environment can't fully close (real focus management on `Terminal`'s
autofocus-on-mount behavior, real double-click semantics, `ResizablePanels`'
drag-to-resize divider — none of these are covered end-to-end today).

## Test coverage shape

- e2e specs live in `e2e/playground.spec.ts` for v1 (one file; split further
  once it grows unwieldy — no need to over-structure a single initial
  target).
- Locators should prefer accessible queries (`getByLabelText`, `getByRole`,
  visible text) over CSS class selectors, matching the existing RTL test
  style in this repo (`FileExplorer.test.tsx`, `Terminal` tests) rather than
  introducing a different query philosophy for this one layer.

## Open questions

1. **CI wiring**: this repo has no CI pipeline at all yet (no
   `.github/workflows/`). Should this issue also stand up a minimal GitHub
   Actions workflow (`npm ci && npm run build && npm test && npx playwright
   install --with-deps chromium && npm run test:e2e`), or is that
   explicitly out of scope until a separate "add CI" issue exists? The
   original issue's `priority:low` label suggests the latter, but running
   Playwright tests that nobody ever executes (no CI, easy to forget
   locally) risks the suite silently rotting — flagging for a call on
   whether a bare-minimum CI workflow should ride along with this issue
   specifically to keep it from bit-rotting.
2. **`vite dev` vs. `vite preview` (production build) for `webServer`**:
   dev server is faster to start and matches "what a contributor already
   has running locally," but a production build is closer to what real
   users hit and catches build-only issues (e.g. anything relying on dev-only
   behavior). Given `DevCommitGraphPage` is explicitly gated behind
   `import.meta.env.DEV` (per `router.tsx`), running e2e against a dev
   server would need to make sure no test accidentally depends on that
   route being present — recommend `vite preview` (production-like) for
   that reason, but flagging since it adds a build step to the local e2e
   loop.
3. **Fixture/reset strategy between tests**: each Playwright test gets a
   fresh page load (a fresh `/playground` mount resets `RepoState` via
   `PlaygroundPage`'s own `useState` initializer), so no shared-state
   cleanup should be needed between tests — but this should be verified
   empirically once the first spec is written, rather than assumed.
4. **Lesson-flow coverage timing**: the issue's own body defers "full
   lesson flows" to "longer term." Given all World 1-3 lesson content has
   since landed (unlike when #29 was originally filed), is `/playground`
   still the right v1 target, or would a single concrete lesson (e.g.
   `git-init`, the simplest one, already used as the canonical example
   throughout this codebase's docs) now be equally cheap and more
   representative of the actual product experience? Leaving this as a
   scope call for whoever picks up the implementation plan rather than
   deciding it here, since the issue as filed is explicit about
   `/playground` being the intended first target.
