# World 2 Lessons — Design (issues #17–#19)

## Goal

Author the three World 2 Concept Lessons — `git branch` (#17),
`git checkout` / `git switch` (#18), `git merge` incl. conflict resolution
(#19) — as pure content on top of the World 2 engine (issue #16 /
`2026-07-19-world-2-engine-design.md`). Requires that engine work to be
implemented first; no further engine/parser/validation/UI changes.

## Shared decisions

- Café theme continues (`menu.txt`, `recipes.txt`); branch names are
  content-flavored (`weekend-menu`, `recipes-update`, `price-hike`,
  `holiday-menu`).
- Lesson order in `WORLDS[1].lessons`: branch → checkout → merge.
- All three lessons get challenges — branching commands mutate state the
  goal-state validator can fully see (branch → commit map, HEAD).
- Fixture states hand-author commits (`c1`, `c2`, …, fixed timestamps);
  trees stay tiny (1–2 files) so the commit graph reads clearly.
- Walkthrough starting states are always clean trees (working == staging ==
  HEAD tree) except where a lesson deliberately says otherwise — checkout
  teaching moments come from switching, not dirty-tree errors (the dirty
  block is discoverable in the challenge/playground, not scripted).

## Lesson designs

### git branch (#17)

- **Explainer**: a branch is a movable name pointing at a commit; creating
  one adds a second name for "here" — it does not switch to it, and
  costs nothing. **Metaphor** (spec seed): parallel timelines — an
  alternate save file that starts exactly where you are now.
- **Walkthrough** (two commits of history on `main`):
  1. `git branch` — list: one branch, starred as current.
  2. `git branch weekend-menu` — create the timeline.
  3. `git branch` — two names, star still on `main`: creating ≠ switching.
- **Challenge**: create a branch named `experiment` (target: `main` and
  `experiment` both at the current tree, HEAD still on `main`).

### git checkout / git switch (#18)

- **Explainer**: checkout moves HEAD — your "you are here" marker — to
  another branch, and your working directory reshapes itself to that
  timeline's contents. `git switch` is the modern, branch-only spelling;
  `git checkout -b` / `git switch -c` create and switch in one step.
  **Metaphor**: stepping through the door into the alternate workshop —
  same building, but the benches rearrange to how that timeline left them.
- **Walkthrough** (`main` at `c1`; `weekend-menu` at `c2` with a changed
  menu):
  1. `git branch` — see both timelines.
  2. `git checkout weekend-menu` — switch; narration points at the menu
     content change and the HEAD label moving in the graph.
  3. `git log` — this timeline has the extra save point.
  4. `git switch main` — the modern spelling walks you back.
  5. `git checkout -b espresso-experiments` — create + switch in one step.
- **Challenge**: from `main`, end up on a new branch `spring-menu` created
  from `holiday-menu`'s tip (target: HEAD on `spring-menu`;
  `spring-menu` and `holiday-menu` at the holiday tree; `main` untouched).
  Canonical: `git checkout holiday-menu` then `git checkout -b
  spring-menu` (or `switch`/`switch -c`).

### git merge (#19)

- **Explainer**: merge brings another branch's work into yours. Three
  outcomes: fast-forward (your branch simply catches up), a merge commit
  (both sides changed different things — git combines them, the commit
  has two parents), and conflict (both sides changed the *same* thing —
  git stops and asks you to pick). **Metaphor**: weaving timelines back
  into one rope; a conflict is two writers editing the same sentence —
  someone has to choose the final wording.
- **Walkthrough** (richest state in the game: `main` at `c1`; three
  branches off `c1`: `recipes-update` (`c2`, new recipes), `weekend-menu`
  (`c3`, new menu), `price-hike` (`c4`, recipes changed *differently*
  than `c2`)):
  1. `git merge recipes-update` — Fast-forward; narration: nothing to
     combine, main just catches up.
  2. `git log` — the tip moved, no new commit.
  3. `git merge weekend-menu` — clean 3-way; a two-parent merge commit
     appears in the graph.
  4. `git merge price-hike` — CONFLICT on `recipes.txt`; narration
     explains the marker text now sitting in the file.
  5. `git status` — the file shows `conflicted`.
  6. `git checkout --ours recipes.txt` — keep our version (narration also
     names `--theirs` as the other choice).
  7. `git add recipes.txt` — mark it resolved.
  8. `git commit -m "Merge price-hike"` — the merge concludes; two
     parents. (Narration mentions `git merge --abort` as the escape hatch
     it didn't need.)
- **Challenge**: `main` and `holiday-menu` both changed `menu.txt` since
  their common base. Merge `holiday-menu` into `main` and resolve the
  conflict **keeping the holiday version**, any commit message (target:
  HEAD on `main`; `main` and `holiday-menu` at the holiday tree — reached
  via merge → `checkout --theirs menu.txt` → `add` → `commit`). Prompt
  reminds: `git merge --abort` restarts if it goes sideways.

## Testing

Per-lesson content-integrity tests as in World 1: canonical replay
advances the walkthrough to completion and produces the expected state
(for merge: the expected branch tips, parent counts, and cleared
`mergeConflict`); challenges are not satisfied initially, satisfied by the
canonical solution; the merge challenge additionally verifies the
`--theirs` resolution path and that `git add .`-style detours stay
recoverable.

## Non-goals

- Rebase, branch deletion, detached-HEAD teaching (checkout of commit ids
  stays playground-only), multi-conflict merges (single conflicted file
  per scenario).
- README/engine/UI changes.
