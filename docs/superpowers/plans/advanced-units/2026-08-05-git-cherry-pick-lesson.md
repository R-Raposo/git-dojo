# `git cherry-pick` Lesson — Design & Plan

Unit 4 ("Rewriting History"), lesson 3. First lesson needing the "replay a
commit's change onto a different parent" primitive — see the scope doc's
cross-cutting engine section. See
`docs/superpowers/specs/2026-08-05-advanced-units-scope.md` for roster context.

## Metaphor seed

Copying one page out of someone else's notebook into yours, in your own
handwriting — you take just that one entry's *content*, not their whole
notebook, and it becomes a new entry of your own with a new date. The original
page in their notebook is untouched.

## Prerequisite content note

This lesson needs at least two branches to be meaningful (cherry-picking a
commit only makes sense when it lives on a branch you're not on), so it must
come after Unit 2 (`branch`/`checkout`/`merge`) contextually, even though it's
filed under Unit 4. No code dependency, just a teaching-order note — the lesson's
`walkthroughStartingState` will include two diverged branches from the start.

## Engine changes (`src/git-engine/operations/cherryPick.ts`)

```ts
export function cherryPick(repoState: RepoState, target: CommitId): RepoState
```

- Resolves `target` via the shared relative-ref resolver (`reset` plan) — accepts
  a branch-tip name, `<branch>~n`, or a commit id. Real git usually names a
  specific commit id rather than a branch tip directly; both should resolve.
- No-op when: `target` doesn't resolve, tree is dirty, a merge/cherry-pick
  conflict is already in progress, `target` is a merge commit (same `-m`
  disambiguation issue as `revert` — out of scope), or `target` is already an
  ancestor of HEAD (nothing to pick — real git calls this "empty commit" and
  skips it; here, no-op with a dispatch message explaining why).
- Applies `target`'s change (diff against `target.parents[0]`) onto the
  *current* HEAD tree — this is the exact same three-tree resolution shape as
  `revert`'s inverse-patch, just applied forward instead of inverted. Recommend
  literally sharing the per-path three-way resolver proposed in the `revert`
  plan (name it something like `applyCommitDiff(baseTree, theirTree, ontoTree)`
  returning `{ tree, conflictedPaths }`) rather than writing a third copy —
  `revert` calls it with `(target.parents[0].tree, HEAD.tree, target.tree)`
  inverted appropriately, `cherry-pick` calls it with
  `(target.parents[0].tree, target.tree, HEAD.tree)` forward. If `revert` lands
  first, extracting this shared helper is a small refactor, not a rewrite.
- **Conflict case**: reuses `RepoState.mergeConflict` again (same justification
  as `revert` — it's already a generic in-progress-conflict flag). `checkoutSide`
  and `commit`'s existing conflict machinery works unmodified.
- **Clean case**: new commit, single parent (current HEAD), tree = resolved
  merge of HEAD tree + target's change, **message = target's original message**
  (this is cherry-pick's defining difference from a plain edit-and-commit: the
  message carries over by default, matching real git's `pick` behavior — no
  `-e`/edit-message flag needed for this lesson). Branch ref moves to it.

No new `RepoState` fields.

## Command parser

```ts
| { type: 'cherry-pick'; target: string }
```

- `git cherry-pick <target>` only (no `--continue`/`--abort`/`-n` — conflict
  resolution reuses the merge lesson's taught arc exactly like `revert`; an
  abort-equivalent isn't offered because `mergeAbort` already works generically
  against `mergeConflict` regardless of which command set it, so `git merge
  --abort` still works as the escape hatch here too — worth a one-line narration
  callout in the walkthrough/challenge prompt rather than a new `cherry-pick
  --abort` alias, to avoid bloating the parser for a command name real users
  rarely type in practice).
- Dispatch output: clean → `[main <shortId>] <original message>`; conflict →
  `CONFLICT: <shortTarget> conflicts with changes to <paths>` + the same
  fix/add/commit guidance, reworded for cherry-pick; already-ancestor no-op →
  `The previous cherry-pick is now empty` styled message (real git's actual
  phrasing) or simpler `nothing to cherry-pick — <target> is already part of
  this branch`.

## Walkthrough sketch

Starting state: `main` at `c2` (open cafe, add recipes); a `weekend-menu` branch
diverged from `c2` with one extra commit `c3` ("Add weekend brunch special") that
`main` doesn't have and isn't ready to fully merge yet (weekend-menu has other
half-finished commits too, to make "just this one" the actual lesson rather than
"just merge it").

1. `git log weekend-menu` (or `git checkout weekend-menu && git log`, if the
   engine's `log` doesn't take a branch argument yet — check `log.ts`'s current
   signature before committing to this step; fall back to checking out the
   branch first if needed) — see the commit to copy.
2. `git checkout main` — back on main.
3. `git cherry-pick <c3-id>` — narration: a new commit appears on `main` with the
   same message and content change, a new id, a new parent.
4. `git log` — confirm `main` now has the brunch special commit, `weekend-menu`'s
   other unfinished work is not present.

## Challenge sketch

Prompt: "A hotfix commit landed on the `experiment` branch by mistake — it
should also be on `main` right now, without pulling in `experiment`'s other,
unfinished commits." Target: `branches.main.tree` includes the hotfix's change
layered on `main`'s existing tree, `branches.experiment` unchanged, HEAD on
`main`. No new descriptor field needed.

## Open risks / decisions

- Whether `log <branchName>` (viewing another branch's history without checking
  it out) exists in the engine today — if not, this lesson either needs that
  small `log` extension or must route the walkthrough through an explicit
  `checkout` first. Verify `src/git-engine/operations/log.ts`'s signature before
  implementation; either path is a minor content-order change, not a design
  change.
- Shares the `applyCommitDiff` primitive with `revert` — coordinate whichever
  lesson is implemented first to leave the extraction point for the second.
