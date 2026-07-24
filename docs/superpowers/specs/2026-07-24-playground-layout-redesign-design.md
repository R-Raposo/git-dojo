# Playground layout redesign — design spec

Date: 2026-07-24

## Summary

`PlaygroundPage` (`src/routes/PlaygroundPage.tsx`) predates the visual design
system (#41) and the `FileExplorer`/`ResizablePanels` components landed
since. It's currently a vertically stacked page: an `<h1>` + description
paragraph, a Reset button, a fixed-height File Explorer box, a flex row of
Terminal + CommitGraph, and a raw `JSON.stringify(repoState)` dump at the
bottom. This redesign brings it in line with `LessonPage`'s panel-based
layout and removes the JSON dump entirely.

## Non-goals

- No behavior changes to reset semantics, `RepoState` handling, or the
  Terminal/CommitGraph/FileExplorer components themselves.
- No new debug affordance replacing the JSON panel (no toggle, no
  collapsible raw-state view) — it is removed outright, not hidden.
- No changes to `LessonPage` itself — this spec only touches
  `PlaygroundPage.tsx`/`.css`/`.test.tsx`.
- No lesson-content-equivalent text (metaphor/explainer copy, tips,
  instructions) is introduced. Playground stays content-free.

## Layout

**Top bar** — a slim row above the panel layout: "Playground" title on the
left, the Reset button on the right. Replaces the current stacked `<h1>` +
description paragraph + Reset button. No description text is carried over.

**Panel structure** — full viewport height, using the same
`calc(100vh - var(--layout-header-height) - (var(--space-6) * 2))` formula
`LessonPage` uses for `.lesson-page`. One outer horizontal `ResizablePanels`:

- **First (left):** an inner vertical `ResizablePanels` — `FileExplorer` on
  top, `Terminal` below. Same nesting `LessonPage` uses inside
  `lesson-page-terminal`, with the same default split
  (`orientation="vertical"`, `defaultFirstPercent={35}`).
- **Second (right):** `CommitGraph`, full height, matching
  `lesson-page-graph`'s sizing rules (`height: 100%`, `max-height: none`).

The outer split uses the same defaults as `LessonPage`'s outer panel
(`defaultFirstPercent={70}`, `minFirstPercent={60}`) for visual consistency
between the two pages.

`Terminal` keeps `showCommandAccents={false}` (Playground stays
metaphor-free per the visual design system spec) and the existing
`key={`terminal-${resetCount}`}` remount-on-reset pattern; `FileExplorer`
keeps its matching `key={`explorer-${resetCount}`}`.

## JSON panel removal

The `<pre data-testid="repo-state-panel">{JSON.stringify(repoState, null, 2)}</pre>`
block is deleted, along with the `.playground-repo-state` CSS rule. Nothing
replaces it — no toggle, no collapsed-by-default panel.

## Test changes

`PlaygroundPage.test.tsx` has eight tests that currently assert on parsed
JSON from `repo-state-panel`. Each is rewritten to assert against visible UI
instead, following the pattern already used in `LessonPage.test.tsx`:

- Assertions on `head`/branch name -> assert via `Terminal` output lines
  (e.g. the echoed command and its result text) or a `CommitGraph` branch
  label, whichever the specific test's existing command sequence already
  produces on screen.
- Assertions on `commits` contents (message, tree) -> assert via
  `CommitGraph` node/label text (commit message already rendered there, per
  the existing "renders a commit graph node after a commit is made" test)
  and/or `git log`/`git show`-style Terminal output where the command
  already used by the test produces that text.
- Assertions on `workingDirectory` contents -> assert via `FileExplorer`'s
  own rendered file entries (already how tests write files into it) or
  `git diff`/`git status` Terminal output, matching what the test's command
  sequence already types.
- Assertions on `stagingArea` contents -> assert via `git status`/`git diff`
  Terminal output text, consistent with how staging state is surfaced
  elsewhere in the app (there is no dedicated staging-area UI to query
  directly).
- The two Reset-behavior tests (state resets, Terminal scrollback clears,
  no duplicate FileExplorer/Terminal on repeated Reset) keep asserting via
  Terminal/FileExplorer presence/absence exactly as today, just dropping
  the JSON-panel half of each assertion.

No test is deleted outright — each keeps its original intent (verify a
specific state transition happened), just observed through visible UI
instead of the JSON panel.

## Styling

`PlaygroundPage.css` is rewritten following `LessonPage.css`'s patterns:

- `.playground-page`: height calc (as above), full-width, no more
  `max-width: 64rem` centering (matching `LessonPage`'s `90rem` full-width
  panel treatment rather than the old narrow centered column).
- A new slim top-bar rule for the title/Reset row.
- Sub-panel padding/sizing rules mirroring `.lesson-page-terminal` and
  `.lesson-page-graph` (renamed to a `playground-` prefix) for the
  Explorer/Terminal column and the CommitGraph column respectively.
- The old `.playground-explorer` (fixed `24rem` box), `.playground-workspace`
  (flex row), and `.playground-repo-state` rules are all deleted.

## Out of scope / open follow-ups

None — this is a self-contained layout change to one route.
