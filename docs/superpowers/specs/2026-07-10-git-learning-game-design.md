# Git Learning Game — Design Spec

**Date:** 2026-07-10
**Status:** Approved for planning (MVP scope)

## Summary

A browser-based game that teaches git concepts and commands through short, concept-specific lessons: each command/concept gets its own metaphor, a guided walkthrough, and then an open-ended challenge validated against a target repo state. Targets a wide skill range — complete beginners learning `add`/`commit` through senior devs who use git daily but avoid interactive rebase. This spec covers the MVP: three worlds, ~12 core commands, proving the full lesson loop end-to-end before any advanced-git or narrative/commercial work is considered.

## Goals

- Teach git *concepts*, not just command syntax — every lesson explains the "why" via a metaphor before the "how."
- Support learners across the whole skill spectrum by structuring content in progressively harder worlds.
- Prove a repeatable content format (the "Concept Lesson") that scales to advanced git topics in a future version without architecture changes.
- Keep the door open to desktop packaging and commercial distribution (Steam/itch.io) later without committing to that work now.

## Non-Goals (out of scope for this spec)

- Advanced git worlds: rebase (including interactive), reflog, cherry-pick, bisect, stash, reset/revert, submodules, worktrees.
- Narrative/RPG framing, characters, plot arcs, points/currency/scoring systems.
- User accounts, cloud save, multiplayer or social features.
- Desktop packaging (Tauri/Electron) and Steam/itch.io store integration.
- Mobile/touch support.

These are acknowledged future directions; the architecture below avoids decisions that would block them, but no work on them happens in this phase.

## Audience

Spans complete beginners (never used version control) to experienced developers who use git day-to-day but are uneasy with less-common commands. The MVP's three worlds target the beginner-to-competent range; later worlds (not in this spec) would target the advanced range.

## Core Content Unit: The Concept Lesson

Every git concept or command is taught through the same four-beat structure:

1. **Explainer + metaphor** — a short explanation of the concept paired with a metaphor and small illustration/animation specific to that concept (e.g., staging area as a "loading dock," branches as parallel timelines, remote as a "shared mailbox"). Each concept has its own metaphor; there is no overarching story connecting them.
2. **Guided walkthrough** — a worked example where the game shows the expected command sequence step by step, narrating the resulting repo-state change after each command. A reasonable set of equivalent commands/flags is accepted at each step (e.g., `git checkout -b X` accepted in place of `git branch X` + `git checkout X`).
3. **Goal-state challenge** — the player is shown a starting repo state and a target end state (commit graph shape, branch positions, HEAD location, file contents) and must free-type commands to reach it, with no step-by-step hints. A command reference panel is available on demand but not forced.
4. **Validation** — success is determined by comparing the *final* simulated repo state to the target state (structural, order-independent comparison), not by matching an exact command sequence. Multiple valid solutions pass.

Concept Lessons are grouped into **Worlds** (thematic groupings), which unlock roughly in order. Each lesson gets a completion checkmark. Progression uses light gamification (worlds, levels, checkmarks) — no characters, plot, or currency systems.

## MVP Scope: Worlds & Commands

**World 1 — "Saving Your Work"**
Commands: `init`, `add`, `commit`, `status`, `log`, `diff`
Metaphor seeds: staging area as a loading dock; commits as save points; `log` as a history book.

**World 2 — "Branching Out"**
Commands: `branch`, `checkout`/`switch`, `merge` (fast-forward and simple 3-way, including a basic conflict)
Metaphor seeds: branches as parallel timelines; merge as timelines rejoining; conflicts as two people editing the same sentence.

**World 3 — "Working With Others"**
Commands: `remote`, `clone`, `push`, `pull`, `fetch`
Metaphor seeds: remote as a shared mailbox; push/pull as sending/receiving mail; fetch vs. pull distinction taught explicitly as a common point of confusion.

~12 commands, 3 worlds, ~12 Concept Lessons total. This scope exists to prove the full lesson loop (metaphor → walkthrough → challenge → validation) end-to-end before deciding whether/how to build advanced worlds.

## Architecture

**Tech stack:** React + TypeScript + Vite. No backend for MVP. Chosen with an eye toward later desktop wrapping (Tauri or Electron) for Steam/itch.io distribution, though that packaging work is out of scope here.

**Simulated git engine** (`packages/git-engine` or equivalent module) — the single source of truth for repo state, UI-agnostic and independently testable:
- *Objects modeled:* commits (parent pointer(s), message, timestamp, tree snapshot), branches (named refs to a commit), HEAD (may point to a branch or, for detached-HEAD support, directly to a commit), a minimal working tree + staging area (per-file state: untracked / modified / staged / committed), and a simulated remote (a second repo instance the local repo syncs against for push/pull/fetch/clone).
- *Operations:* pure functions of the form `(repoState, command) -> repoState`, mirroring real git semantics closely enough to teach correctly — not required to be byte-for-byte compatible with real git internals (e.g., no real SHA-1 object storage), but conceptually faithful (correct parent-chain behavior, correct fast-forward vs. 3-way merge detection, correct conflict detection).
- This is the highest-risk, highest-value component since it's hand-rolled rather than using real git — it gets the heaviest test investment.

**Command input layer** — a terminal-style input component parsing a constrained subset of real git syntax (only the commands/flags relevant to unlocked lessons), dispatching to the engine. Invalid/unsupported commands produce a helpful error rather than a crash.

**Visualization layer** — a commit-graph component (SVG/Canvas) rendering nodes (commits), edges (parent links), and colored labels (branches, HEAD, remote-tracking refs), re-rendered reactively from engine state. This single graph component is reused across all lessons and challenges. Per-concept metaphor illustrations/animations are separate, smaller UI elements shown alongside the graph — they do not replace it.

**Validation layer:**
- *Guided walkthroughs:* compares each typed command against an expected-step list, with a whitelist of accepted equivalent commands per step.
- *Goal-state challenges:* structural diff between current engine state and a target-state descriptor (branch → commit mappings, HEAD position, file contents), order-independent.

**Content data** — lessons, metaphors, walkthrough steps, and challenge goal-states are defined as structured data (JSON/TS objects) rather than hardcoded per-component, so future worlds are primarily additive content rather than new engine/UI code.

**Persistence** — browser `localStorage` stores progress (completed lessons, current world). No accounts or backend for MVP; this also keeps a future desktop wrapper simple since `localStorage` behaves the same inside Tauri/Electron.

## Testing Approach

- **Git engine:** unit tests per operation (init, add, commit, branch, checkout, merge including conflicts, remote clone/push/pull/fetch), covering happy paths and edge cases (merge conflicts, checkout with uncommitted changes, fast-forward vs. 3-way merge detection, detached HEAD).
- **Validation layer:** unit tests per goal-state comparator, including order-independence and equivalent-command whitelisting.
- **UI:** component-level tests for the terminal input parser (valid/invalid command handling) and graph rendering given known engine states.
- No end-to-end/browser automation planned for MVP — the hand-rolled engine is where correctness risk concentrates, so it gets priority coverage.

## Open Questions / Future Work

- Whether/how to expand into advanced worlds (rebase, reflog, cherry-pick, bisect, stash, reset/revert) — likely a v2 spec once the MVP loop is validated.
- Desktop packaging approach (Tauri vs. Electron) and Steam/itch.io distribution requirements — deferred until commercialization is pursued.
- Whether progression should eventually need cross-device sync (would require accounts/backend) — deferred; `localStorage` is sufficient for MVP.
