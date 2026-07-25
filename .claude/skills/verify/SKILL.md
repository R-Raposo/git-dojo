---
name: verify
description: Build, launch, and drive this app to verify a change end-to-end in a real browser.
---

# Verifying Good2Git changes

## Build & launch

`node`/`pnpm` are not on PATH in tool shells. Prefix every command:

- Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
- PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

Start the dev server in the background: `pnpm dev` (Vite, serves on `http://localhost:5173`, ready within ~2s).

## Drive

Use the Playwright MCP browser tools (`mcp__plugin_playwright_playwright__browser_*`).

Flows worth driving:

- **Lesson flow**: navigate to `/world/world-1/lesson/git-init`. The Terminal input is the `git command input` textbox — it should be `[active]` (auto-focused) on load. Type commands with `submit: true`. The four-beat flow: explainer text -> "Walkthrough" heading + step narration -> (if the lesson has a challenge) "Your Challenge" heading + Terminal remount -> "Lesson Complete!" heading.
- **Not-found fallback**: any unknown lesson id (e.g. `/world/world-1/lesson/nope`) renders "Lesson not found".
- **Progress persistence**: `localStorage` key is `good2git:progress`, shape `{"completedLessonIds":[...],"currentWorldId":...}`.
- **Playground**: `/playground` embeds the same Terminal + CommitGraph against a scratch repo.

## Gotchas

- Playwright MCP drops snapshots/console logs into `.playwright-mcp/` and screenshots into the cwd — delete them before committing (`rm -rf .playwright-mcp *.png`).
- Accessibility snapshots (`browser_snapshot`) are enough to assert headings/output lines; screenshots only needed for visual evidence.
