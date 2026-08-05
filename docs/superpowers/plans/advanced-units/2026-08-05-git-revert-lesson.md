# `git revert` Lesson — Design & Plan

Unit 4 ("Rewriting History"), lesson 2. Depends conceptually on `reset` (previous
lesson) existing so the contrast lands: "reset erases history, revert adds to it."
See `docs/superpowers/specs/2026-08-05-advanced-units-scope.md` for roster context.

## Metaphor seed

Crossing out a mistake in a paper logbook instead of tearing the page out: the
original entry is still there and visible, but a new entry right after it says
"undo the above." History only grows forward — nothing already written is erased,
which is exactly why `revert` (unlike `reset --hard`) is safe to use on a branch
other people have already pulled.

## Engine changes (`src/git-engine/operations/revert.ts`)

```ts
export function revert(repoState: RepoState, target: CommitId): RepoState
```

- Resolves `target` via the shared relative-ref resolver proposed in the `reset`
  plan (`resolveRelativeRef.ts`) — same `HEAD~n`/branch/commit-id acceptance.
- No-op when: `target` doesn't resolve, HEAD is unborn or detached-with-no-commits
  (can't commit), the tree is dirty (real git requires a clean tree to revert,
  same rationale as `checkout`'s existing dirty-block), a merge conflict is
  already in progress, or `target` is a merge commit (real git's `-m` flag
  disambiguates which parent to revert against — out of scope here; a revert of
  the initial/root commit is also rejected, since it has no parent to diff
  against, i.e. nothing to "undo" onto).
- Computes the inverse of `target`'s change: for each path where `target`'s tree
  differs from `target.parents[0]`'s tree, apply the *opposite* edit to the
  current HEAD tree (path added in target -> remove it from HEAD tree if
  unchanged since; path removed in target -> restore its pre-target content;
  path modified in target -> restore its pre-target content). This is the same
  "three-tree compare" shape `merge` already implements (base/ours/theirs), just
  with `target.parents[0]` as base, `target` as "theirs before," and current
  HEAD as "ours" — reuse `merge.ts`'s internal per-path resolution helper if it's
  written generically enough, otherwise duplicate the small comparison (three-way
  whole-file, no line-level diffing, consistent with the rest of this engine).
- **Conflict case**: if a path's current HEAD content differs from what it was at
  `target.parents[0]` (i.e. something *else* changed that same file since), this
  is a real conflict exactly like `merge`'s — reuse `RepoState.mergeConflict`
  verbatim (it's already a generic "there's an unresolved conflict in progress"
  flag, not merge-specific in name only by accident) so `checkoutSide`/`commit`'s
  existing conflict-resolution machinery works unmodified. No new conflict type.
- **Clean case**: creates a new commit, single parent (current HEAD), message
  `Revert "<target's original message>"`, tree = HEAD tree with the inverse
  patch applied. Branch ref moves to it.

No new `RepoState` fields — reuses `mergeConflict` as-is.

## Command parser

```ts
| { type: 'revert'; target: string }
```

- `git revert <target>` only (no `--no-commit`/`-n`, no `-m`, no `--continue` —
  those are real-git escape hatches this lesson doesn't need; if a conflict
  happens, resolution is the same `checkout --ours/--theirs` + `add` + `commit`
  arc already taught in the merge lesson, not a separate `revert --continue`
  command — keep this lesson's surface area small).
- Dispatch output: clean → `[main <shortId>] Revert "<original message>"`
  (mirrors real git's commit-confirmation style); conflict →
  `CONFLICT: revert of <shortTarget> conflicts with changes to <paths>` +
  the same "fix the files, git add them, then git commit" guidance `merge`
  already prints, reworded slightly for revert.

## Walkthrough sketch

Starting state: 3 commits — `c1` open cafe, `c2` add recipes, `c3` a commit that
accidentally drops a menu item ("Remove seasonal latte" — a deliberate mistake
the player needs to undo without losing `c1`/`c2`'s history).

1. `git log` — orient: three commits, `c3` is the one to undo.
2. `git revert HEAD` (or `git revert <c3-id>`) — narration: a new commit `c4`
   appears with message `Revert "Remove seasonal latte"`; `c3` is still there,
   unchanged, right above it.
3. `git log` again — four commits total, all visible; contrast explicitly drawn
   against what `reset --hard` would have done (erased `c3` from the branch
   entirely) in the narration text.
4. `cat`/open the menu file (via FileExplorer, read-only unless
   `allowsFileEditing` — not needed here, engine already restored it) to confirm
   the seasonal latte is back.

## Challenge sketch

Prompt: "A teammate's commit accidentally deleted the recipes file. Undo just
that change without touching anything committed after it." Starting state: 4
commits where commit 3 (not the tip) deletes `recipes.txt` and commit 4 makes an
unrelated edit to `menu.txt` — this makes the challenge require reverting a
non-HEAD commit (`git revert <c3-id>`, not just `git revert HEAD`), which is the
one meaningfully different skill beyond the walkthrough. Target: `branches.main`
tree has `recipes.txt` restored, `menu.txt`'s commit-4 edit still present, HEAD
still on `main`. No new `TargetStateDescriptor` field needed.

## Open risks / decisions

- Whether reverting a non-tip commit that conflicts with later changes is worth
  demonstrating in the challenge too, or whether that's a bridge too far for a
  first `revert` lesson — current recommendation is to keep the challenge
  conflict-free and let the merge lesson's existing conflict-resolution teaching
  carry over implicitly (the error message/recovery arc is identical).
- Depends on `reset` lesson's `resolveRelativeRef` helper landing first (or
  inlining a duplicate resolver here if sequencing changes).
