# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project status

The app shell (issue #1) has landed: a Vite + React + TypeScript (strict mode) project at the repo root, managed with pnpm, with ESLint, Prettier, and Vitest + React Testing Library wired up, and a `react-router-dom` route shell (`WorldListPage` at `/`, `LessonPage` at `/world/:worldId/lesson/:lessonId`) with placeholder content only.

The git-engine repo-state data model (issue #2) has also landed: `src/git-engine/types.ts` defines the object model (`Commit`, `Head`, `RepoState`, `Remote`, etc.), and `createEmptyRepo()` provides the construction helper. Both live at the top level of `src/git-engine/`.

World 1's core operations (issue #3) have also landed: `init`, `add`, `commit`, `status`, `log`, `diff` are implemented as pure functions in `src/git-engine/operations/`, each exported from the barrel (`src/git-engine/index.ts`). An internal `resolveHead.ts` helper in that same folder (HEAD-commit/tree resolution shared by `commit`/`status`/`log`) is deliberately *not* exported from the barrel. `init`/`add`/`commit` return a new `RepoState`; `status`/`log`/`diff` are read-only computed views; invalid input is a no-op rather than an exception; immutability (fresh top-level object, shallow-copied nested containers, structural sharing for untouched fields) is enforced throughout. This split — model at the top level of `src/git-engine/`, operations in `src/git-engine/operations/` — is the convention for the remaining World 2/3 operations (`branch`/`checkout`/`merge`, `remote`/`clone`/`push`/`pull`/`fetch`). No command-input layer, visualization, lesson content, or validation logic exists yet; those are issue #4 onward.

The terminal command-input layer (issue #4) has also landed: `src/command-parser/` holds three pure, UI-agnostic pieces — `tokenize` (quote-aware string splitting), `parseCommand` (raw string -> typed `ParsedCommand` or a helpful error, given an optional allow-list of command names for future lesson-unlock restrictions), and `executeCommand` (dispatches a `ParsedCommand` to the matching `git-engine` operation and formats its result into terminal output lines) — all re-exported from `src/command-parser/index.ts`. `src/components/Terminal/Terminal.tsx` is the React component: a controlled `repoState`/`onRepoStateChange` pair, an input, and a scrolling history of echoed commands and their output. It is not yet embedded in any route — that's for a future lesson-content issue to wire up, same as the git-engine operations from issue #3 aren't wired to any route yet either.

**In progress:** Issue #5 (commit graph visualization component) has a written implementation plan at `docs/superpowers/plans/2026-07-16-commit-graph-visualization.md`, on branch `feature/commit-graph-visualization`, not yet executed. The plan splits the work into a pure `computeGraphLayout` function (`src/components/CommitGraph/computeGraphLayout.ts`, lane/depth assignment from a `RepoState`) and a `CommitGraph` SVG component that renders it, following the same pure-logic/dumb-component split as `command-parser`/`Terminal`. Pick up by resuming that plan (via `superpowers:subagent-driven-development` or `superpowers:executing-plans`) rather than re-planning from scratch.

See `README.md` for setup and the full command list.

## What this project is

A browser-based game (React + TypeScript + Vite) that teaches git concepts and commands. Every concept/command is taught through a four-beat "Concept Lesson": metaphor + explainer -> guided walkthrough -> open-ended goal-state challenge -> validation. Targets a wide skill range, from complete beginners to experienced devs uneasy with less-common git commands.

Full design: `docs/superpowers/specs/2026-07-10-git-learning-game-design.md`. Read it before starting implementation work — it defines the four-beat lesson structure, MVP scope (3 worlds / ~12 commands: init/add/commit/status/log/diff, branch/checkout/merge, remote/clone/push/pull/fetch), the architecture split below, and explicit non-goals for this phase (no rebase/reflog/cherry-pick/bisect/stash, no narrative/RPG framing or scoring systems, no accounts/backend, no desktop packaging or Steam/itch.io distribution yet).

## Architecture (per the design spec)

- **git-engine** — a UI-agnostic TypeScript module simulating git's object model (commits, branches, HEAD, working tree/staging area, a simulated remote as a second repo instance) as pure `(repoState, command) -> repoState` functions. Conceptually faithful to real git (correct fast-forward vs. 3-way merge detection, correct conflict detection) but not byte-for-byte compatible (no real SHA-1 object storage). This is the highest-risk, highest-value code since it's hand-rolled rather than wrapping real git — it should carry the heaviest test investment.
- **Command input layer** — a terminal-style UI component parsing a constrained subset of real git syntax (only commands/flags relevant to unlocked lessons) and dispatching to the engine.
- **Visualization layer** — a single commit-graph component (SVG/Canvas: nodes = commits, edges = parent links, colored branch/HEAD/remote-ref labels) reused across all lessons, re-rendered reactively from engine state. Per-concept metaphor illustrations are separate, smaller UI pieces shown alongside it, not replacing it.
- **Validation layer** — two checkers: a step-by-step comparator for guided walkthroughs (with a whitelist of accepted equivalent commands per step), and a structural, order-independent goal-state diff for open challenges (compares branch->commit mappings, HEAD position, file contents against a target descriptor).
- **Content data** — lessons, metaphors, walkthrough steps, and challenge goal-states are structured data (JSON/TS objects), not hardcoded per component, so new worlds/concepts are additive content rather than new engine/UI code.
- **Persistence** — browser `localStorage` only for MVP (completed lessons, current world). No accounts or backend.

## Work tracking

Work is tracked entirely in GitHub Issues/Projects, not in local TODO files:

- **Milestones = Worlds**: `Foundation & Core Loop`, `World 1: Saving Your Work`, `World 2: Branching Out`, `World 3: Working With Others`.
- **Labels = layer**: `type:engine`, `type:ui`, `type:content`, `type:validation`, `type:infra`.
- **Project board**: https://github.com/users/R-Raposo/projects/1 (Todo / In Progress / Done).
- Issue bodies note dependencies on other issues (e.g. every World 1 lesson issue depends on #3 and #6) — check these before starting an issue to confirm prerequisites are actually done, not just filed.

When picking up an issue to implement, use the writing-plans skill against it rather than working ad hoc. Commit the resulting plan to `docs/superpowers/plans/` (tracked alongside the design spec in `docs/superpowers/specs/`) rather than leaving it as a local scratch file.
