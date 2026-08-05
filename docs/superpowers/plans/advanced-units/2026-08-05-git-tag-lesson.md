# `git tag` Lesson — Plan (issue #52)

Content-only — engine (`tag.ts`/`listTags.ts`) and command parser
(`{ type: 'tag'; tagName?: string }`) are already fully implemented and wired
(`RepoState.tags?: Record<BranchName, CommitId>` already exists in
`src/git-engine/types.ts`, and `TargetStateDescriptor.tags?: string[]` already
exists for existence-only validation — same pattern as `remotes`). Slots into
`unit-1b` ("Working with History"), after the `git commit --amend` lesson
(#50) per that issue's ordering.

## Metaphor seed

A labeled bookmark on a specific save point — marking a release/milestone
rather than tracking ongoing work the way a branch does. Explicit contrast
with `branch` (already taught in Unit 2, so this lesson can assume the player
has met it): a branch moves forward as you commit; a tag never moves once
placed, because nothing "commits onto" a tag.

## Walkthrough sketch

Starting state: 3 commits on `main`, the tip representing a stable, ready-to-
ship state (e.g. "Finalize weekend menu for launch").

1. `git log` — orient: three commits, tip is the one worth marking.
2. `git tag v1.0` — narration: a fixed label on the current commit, distinct
   from the `main` branch pointer that will keep moving.
3. Make one more commit (`git add`/`git commit` on a new small change) —
   `main` moves forward; narration explicitly calls out that `v1.0` did not.
4. `git log` (or a `git tag`-with-no-args listing, if taught) — `v1.0` still
   names the older commit, `main` now ahead of it.

## Challenge sketch

Prompt: "Mark the current commit as a release checkpoint named v1.0 before
continuing work." Target: `tags: ['v1.0']` (existence-only, per the existing
descriptor's documented semantics — which commit it points at is deliberately
unchecked, matching how `remotes` is validated). No new descriptor field
needed — this is the simplest challenge to express in the entire backlog.

## Open risks / decisions

- Whether to also teach `git tag` (no args, list) and/or deleting a tag in the
  walkthrough — recommend explainer-prose-only mention for both, keeping the
  walkthrough to create + observe-it-doesn't-move (3-4 steps), consistent with
  this project's established lesson length for a single-concept command like
  `git-branch`.
- No engine/parser work at all — purely a content PR, the fastest item to ship
  in the whole backlog if picked up standalone.
