# Advanced Units — Scope & Sequencing (post-MVP)

## Why this exists

The original design spec (`docs/superpowers/specs/2026-07-10-git-learning-game-design.md`)
explicitly excludes "advanced git units: rebase (including interactive), reflog,
cherry-pick, bisect, stash, reset/revert, submodules, worktrees" from MVP scope,
while noting they're "acknowledged future directions." The MVP (Units 1-3) is now
fully built and playable. This doc scopes the next tier of content — one design +
implementation plan per lesson, written independently ahead of any issue being filed,
so the work is ready to pick up without further back-and-forth.

Nobody was available to answer scoping questions while these were written, so every
open question below was resolved with an explicit, documented decision rather than
left pending. Treat these as strong proposals, not commitments — revisit any of them
before filing GitHub issues or starting implementation.

## Roster and unit grouping

Two new units, placed after the existing three:

**Unit 4 — "Rewriting History"** (undoing and replaying work you already committed):
1. `git reset` — `docs/superpowers/plans/advanced-units/2026-08-05-git-reset-lesson.md`
   (design: `docs/superpowers/specs/2026-08-05-git-reset-lesson-design.md`)
2. `git revert` — `docs/superpowers/plans/advanced-units/2026-08-05-git-revert-lesson.md`
   (design: `docs/superpowers/specs/2026-08-05-git-revert-lesson-design.md`)
3. `git cherry-pick` — `docs/superpowers/plans/advanced-units/2026-08-05-git-cherry-pick-lesson.md`
   (design: `docs/superpowers/specs/2026-08-05-git-cherry-pick-lesson-design.md`)
4. `git rebase` (linear replay) — `docs/superpowers/plans/advanced-units/2026-08-05-git-rebase-lesson.md`
5. `git rebase -i` (interactive: reorder/squash/drop/reword) — `docs/superpowers/plans/advanced-units/2026-08-05-git-rebase-interactive-lesson.md`

**Unit 5 — "Recovery & Investigation"** (safety nets and history archaeology):
6. `git stash` — `docs/superpowers/plans/advanced-units/2026-08-05-git-stash-lesson.md`
7. `git reflog` — `docs/superpowers/plans/advanced-units/2026-08-05-git-reflog-lesson.md`
8. `git bisect` — `docs/superpowers/plans/advanced-units/2026-08-05-git-bisect-lesson.md`

Rationale for the split: Unit 4's lessons all rewrite/replay commit history the
player already made (reset/revert/cherry-pick/rebase share a "manipulate the
commit graph on purpose" theme and a natural teaching order — reset and revert as
the two undo strategies, cherry-pick as "take one commit," rebase as "take a whole
range," interactive rebase as "and edit the range while you're at it"). Unit 5's
lessons are about *not losing work* or *finding what broke* — a different mental
mode (safety net / detective), and reflog only becomes a satisfying lesson once
the player has already met reset/rebase (Unit 4) — you need to have done something
"dangerous" for reflog to feel like a superpower, so it's sequenced after Unit 4
even though it's conceptually the odd one out (a read-only history of HEAD
movements, not a working-tree operation).

## Also in scope: existing tracked content-gap issues

Five already-filed issues teach commands whose engine support has already landed,
with no lesson content yet. These aren't "advanced" in the Unit 4/5 sense — they're
straightforward backfill — but since the task was to also plan "topics already
identified in GitHub issues," each got its own (shorter) plan file too:

- #50 `git commit --amend` — `docs/superpowers/plans/advanced-units/2026-08-05-git-commit-amend-lesson.md`
- #52 `git tag` — `docs/superpowers/plans/advanced-units/2026-08-05-git-tag-lesson.md`
- #53 detached HEAD — `docs/superpowers/plans/advanced-units/2026-08-05-detached-head-lesson.md`
- #55 branch delete/rename — `docs/superpowers/plans/advanced-units/2026-08-05-branch-delete-rename-lesson.md`
- #57 remote branch delete — `docs/superpowers/plans/advanced-units/2026-08-05-remote-branch-delete-lesson.md`

These slot into existing units (1b, 2, 3) exactly as their issues already specify;
they don't need Unit 4/5 to exist first and could be picked up independently and
sooner. Unit 4/5 lessons should still be sequenced after these where a plan
references e.g. `unit-1b`, since #50 is also the issue that performs the Unit 1
split (`unit-1` -> `unit-1a`/`unit-1b`).

## Explicitly out of scope (not planned here)

- **Submodules, worktrees** — named as non-goals in the original spec and still
  excluded here. Both are project-organization features, not commit-graph
  concepts; teaching them well would need a second working directory /
  repo-of-repos concept the engine's `RepoState` (single working tree, single
  staging area) doesn't model and that a browser-based single-pane game has no
  natural UI for. Recommend leaving these excluded indefinitely rather than
  revisiting per-MVP-cycle.
- **`git blame`** — genuinely useful and engine-cheap (it's a read-only view over
  existing commit trees, similar to `log`/`diff`), but it has no natural
  walkthrough/challenge shape beyond "read some output," and no metaphor beat —
  it would be a weaker lesson than everything above. Worth a one-off `type:content`
  issue later if the backlog above ever runs dry; not planned as its own file here.
- **`git worktree`, `git submodule`, `git bisect run` (scripted bisection)** —
  same reasoning: real features, poor fit for this engine/UI's single-repo,
  single-pane, no-shell-execution model.

## Cross-cutting engine theme: all of Unit 4 needs one thing MVP never built

Every Unit 4 lesson (reset, revert, cherry-pick, rebase, interactive rebase) is a
variation on "walk some commits and rebuild new ones from them," and Unit 5's
`reflog` needs a per-repo history log that doesn't exist yet. Concretely:

- **No commit-history log exists.** `RepoState` has no record of "what HEAD/branch
  pointers used to be" — only current state. `git reflog`, and to a lesser extent
  a friendly "undo my last reset" safety net, need this. See the reflog plan for
  the proposed `RepoState.headHistory` addition — this is the single biggest new
  piece of engine machinery in this whole roster, and every other Unit 4/5 lesson
  is unaffected by it (they only produce new commits/move refs, same as existing
  operations).
- **Cherry-pick/rebase both need a "replay a commit's diff onto a new parent"
  primitive.** Real git computes a diff against the original parent and applies it;
  this engine has no diffing-as-patch concept (`diff.ts` only computes a
  read-only view for display, per-file, and nothing applies one). The plans below
  each independently propose the smallest version of this that works given the
  existing whole-tree-snapshot `Commit.tree` model (no line-level content merge —
  conflicts are still whole-file, exactly like today's `merge`), rather than
  inventing a shared "patch" abstraction up front. If both land, revisit whether
  they should share a helper (YAGNI until then — see cherry-pick and rebase plans'
  "Shared logic" notes).
- **Interactive rebase's UI is new territory.** Every existing lesson's "command
  input" is one line of terminal text. Interactive rebase's real-git UX is an
  editable multi-line todo list (`pick`/`squash`/`drop`/`reword` per commit) opened
  in an editor — there's no terminal-line equivalent. The interactive-rebase plan
  proposes a small dedicated UI piece (not a new Terminal feature) and flags this
  as the roster's highest UI risk/effort item; recommend building plain `rebase`
  first and treating interactive rebase as a stretch lesson, buildable later or
  dropped if the UI cost doesn't pay off.

## Suggested build order

1. `git reset` (no new engine primitive beyond existing branch-ref/tree operations)
2. `git revert` (reuses reset's "create/move commits" shape, adds one new commit)
3. `git cherry-pick` (first lesson needing the replay-a-commit primitive)
4. `git rebase` (reuses cherry-pick's primitive, looped)
5. `git reflog` (needs `headHistory` — do this before interactive rebase so players
   have a safety net once things get destructive)
6. `git stash` (independent of the above; can be done anytime, including first)
7. `git bisect` (independent; needs nothing new beyond `log`/`checkout`)
8. `git rebase -i` (highest cost/risk — last, and only if the new UI piece proves
   worth it)

Each plan file below is self-contained and doesn't assume the others have landed,
so this order is a recommendation, not a hard dependency chain, except where a
plan explicitly says it reuses another's primitive (cherry-pick -> rebase,
reset/cherry-pick -> reflog's headHistory being useful).
