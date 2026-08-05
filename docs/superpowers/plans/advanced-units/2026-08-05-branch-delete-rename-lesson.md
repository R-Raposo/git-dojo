# Branch Delete/Rename Lesson — Plan (issue #55)

Content-only — engine (`deleteBranch.ts`, `renameBranch.ts`) and command
parser (`-d`/`-D` delete, `-m` rename) are already implemented and wired.
Slots into Unit 2 ("Branching Out") as the coda after `merge` — "clean up a
branch once its work has landed."

## Metaphor seed

Once a side-timeline's work has been folded back into the main one (merged),
the label pointing at it is just clutter — deleting it removes the bookmark,
not the memories (the commits themselves stay reachable through `main`'s own
history, since they're now part of it). Renaming is the unrelated other half
of this lesson: fixing a name chosen before the work took shape, distinct
enough from delete that the explainer should clearly separate "these are two
different tools taught together because they're both branch housekeeping,"
not "these are related operations."

## Walkthrough sketch

Starting state: `main` at 2 commits, a `weekend-menu` branch already merged
into `main` (fast-forward or otherwise — reuse the `merge` lesson's own
post-merge fixture shape if convenient) so its deletion is safe and
uneventful.

1. `git branch` — orient: `main` and `weekend-menu` both listed, on `main`.
2. `git branch -d weekend-menu` — narration: safe delete, since its work is
   already part of `main`'s history; git would refuse this if it weren't
   (worth a one-line mention of the `-D` force-delete escape hatch in prose,
   not a scripted step — keep the walkthrough to the safe path).
3. `git branch` — confirm only `main` remains.
4. `git branch -m main trunk` (or similarly named) — narration: renames the
   current branch in place; HEAD (which was pointing at `main` by name) now
   points at `trunk` by name instead, same commit.
5. `git branch` — confirm the new name, star still on it.

## Challenge sketch

Prompt: "Your `hotfix` branch's work already landed on main — clean it up.
Then rename `main` to `trunk` to match the team's new convention." Target:
`branches` contains `trunk` (not `main`) with the expected tree,
`head: { type: 'branch', branchName: 'trunk' }`.

**Confirmed validator gap** (checked `src/validation/validateGoalState.ts`
directly): the branch check only iterates `Object.entries(target.branches)`
and asserts each *listed* branch exists with a matching tree — it never
checks `repoState.branches` for anything *not* listed. So a branch absent from
`target.branches` is genuinely "don't care," not "must not exist" — this
challenge as scoped **cannot verify `hotfix` was actually deleted** using
existing validation. Two ways forward: (a) add a `deletedBranches?: string[]`
field to `TargetStateDescriptor`, checked by a new few-line loop in
`validateGoalState` asserting `repoState.branches[name] === undefined`; or
(b) narrow this challenge to rename-only and demonstrate delete in the
walkthrough exclusively (ungraded), leaving deletion unverified by design.
Recommend (a) — it's a small, mechanical validator addition consistent with
how `remotes`/`tags` already do existence-only checks, just inverted.

## Open risks / decisions

- **Needs a small validation-layer change before this challenge is fully
  gradable**: see the confirmed gap above. Not blocking for the walkthrough or
  for a rename-only challenge, but required for a delete-verifying challenge.
- Rename mid-HEAD (renaming the branch you're currently on) vs. renaming a
  branch you're not on — real git supports both (`-m <new>` for current,
  `-m <old> <new>` for any branch); recommend teaching only the "rename
  current branch" form in the walkthrough and allowing either in the
  challenge's accepted commands, mirroring how other lessons scope down to the
  common case first.
