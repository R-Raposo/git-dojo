# Git Learning Game

A browser-based game that teaches git concepts and commands. Every command or
concept is taught through a four-beat "Concept Lesson": a metaphor and
explainer, a guided walkthrough, an open-ended goal-state challenge, and
validation against the resulting repo state. It targets a wide skill range,
from complete beginners to experienced developers who are uneasy with
less-common git commands.

The MVP covers three worlds and ~12 core commands: `init`/`add`/`commit`/
`status`/`log`/`diff` (plus `restore --staged` for unstaging), `branch`/
`checkout`/`merge`, and `remote`/`clone`/`push`/`pull`/`fetch` — all three
worlds are now playable end to end. See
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

| Command                 | Description                                                |
| ----------------------- | ---------------------------------------------------------- |
| `pnpm dev`              | Start the Vite dev server                                  |
| `pnpm run build`        | Typecheck (`tsc -b`) and build for production into `dist/` |
| `pnpm run lint`         | Run ESLint                                                 |
| `pnpm run format`       | Format the codebase with Prettier                          |
| `pnpm run format:check` | Check formatting without writing changes                   |
| `pnpm test`             | Run the test suite once                                    |
| `pnpm run test:watch`   | Run tests in watch mode                                    |
