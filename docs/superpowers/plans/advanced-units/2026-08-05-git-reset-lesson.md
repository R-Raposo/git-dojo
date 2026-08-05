# `git reset` Lesson — Design & Plan

Unit 4 ("Rewriting History"), lesson 1. See
`docs/superpowers/specs/2026-08-05-advanced-units-scope.md` for roster context.

## Metaphor seed

Rewinding a save file to an earlier point — you choose how much of the "current
room state" (staging area, working directory) survives the rewind. Three modes,
three amounts of stuff kept: `--soft` keeps everything (only the save-point marker
moves), `--mixed` (default) un-does your staging but leaves the room as you left
it, `--hard` puts the room back exactly as it was at that save point too.

## Scope decision: which modes to teach

Real `git reset` has three modes (`--soft`, `--mixed`, `--hard`) and two forms
(reset the current branch to a commit; reset a single path out of staging, i.e.
today's `restore --staged` in this engine). This lesson teaches **all three modes
against a commit**, not the single-path form — that form is already taught by the
existing `add` lesson's `git restore --staged <file>` (issue #11), and teaching it
twice under two names would confuse rather than reinforce. `commandName` for this
lesson is a new `'reset'` engine command distinct from `restore`.

## Engine changes (`src/git-engine/operations/reset.ts`)

```ts
export type ResetMode = 'soft' | 'mixed' | 'hard'

export function reset(repoState: RepoState, target: CommitId, mode: ResetMode): RepoState
```

- No-op when: `target` doesn't resolve to a known commit, HEAD is detached and
  that's fine actually (real git allows resetting a detached HEAD — no reason to
  block it here), a merge conflict is in progress (must abort or resolve first,
  same precedent as `checkout`).
- Resolves `target` the same way `merge`/`checkout` resolve branch/commit
  arguments (accepts a branch name, a commit id, or `HEAD~<n>` — see "command
  parser" below for why `HEAD~n` needs to exist for this lesson to be useful at
  all).
- **`soft`**: moves the current branch ref (or detached HEAD) to `target`.
  Working directory and staging area untouched.
- **`mixed`** (default when no flag given, matching real git): moves the ref like
  `soft`, and also replaces the staging area with `target`'s tree (working
  directory untouched) — this is "unstage everything and rewind the ref," the
  most common real-world use (undo a commit, keep the edits, re-stage
  selectively).
- **`hard`**: moves the ref like `soft`, and replaces *both* staging area and
  working directory with `target`'s tree — the only mode that can discard
  uncommitted work, so the command parser/dispatch layer should print a plain
  factual warning in its output line (not a blocking confirmation — this engine
  has no confirmation-prompt precedent anywhere, and adding one here would be a
  new UI concept for one command).

No new `RepoState` fields. This is a pure ref-move + tree-replacement, same shape
as `checkout`.

### `HEAD~<n>` parent-walk resolution

`reset` is not very teachable if the only way to name a target is a branch name
or a full commit id the player has to copy-paste from `git log` output. Real
git's `HEAD~1`/`HEAD~2` relative syntax is the natural fit. Propose adding a small
shared resolver (`src/git-engine/operations/resolveRelativeRef.ts`, alongside the
existing non-exported `resolveHead.ts` convention) that parses `HEAD`, `HEAD~n`,
`<branch>~n`, and falls back to treating the string as a literal commit id/branch
name — walking `parents[0]` `n` times (first-parent only; merge commits' second
parent is not addressable here, matching the roster's "no octopus/criss-cross
subtlety" precedent already set by `merge`'s non-goals). This resolver is useful
enough to `revert`/`cherry-pick`/`rebase` too (all of them accept `HEAD~n`-style
arguments in real git) — build it once here, reuse everywhere else in Unit 4.

## Command parser (`src/command-parser/`)

```ts
| { type: 'reset'; target: string; mode: 'soft' | 'mixed' | 'hard' }
```

- `git reset --soft <target>` / `git reset --hard <target>` / `git reset <target>`
  (mixed, implicit) / `git reset --mixed <target>`.
- `git reset` with no target at all → usage error (bare `git reset` in real git
  means "reset to HEAD, mixed," which is a no-op for this lesson's purposes and
  not worth the confusion of a command that appears to do nothing when typed
  bare — reject it with a "specify what to reset to" message instead).
- Dispatch output: `soft`/`mixed` → nothing printed (matches real git's silence);
  `hard` → `HEAD is now at <shortTarget>` (matches real git's actual message
  shape, and doubles as the "yes this really happened" confirmation in place of a
  blocking prompt).

## Walkthrough sketch (café fixture, reusing existing commit-id/message style)

Starting state: 3 commits on `main` (`c1` open cafe, `c2` add recipes, `c3` a
typo'd commit — e.g. "Add weekend specials (typo in name)" — with a staged fix
already sitting in the staging area, to make `--mixed`'s effect visible).

1. `git log` (orient: three commits, staged fix waiting).
2. `git reset --soft HEAD~1` — narration: the branch pointer moves back one
   commit; staging/working untouched (the "fix" is still staged, exactly as
   before — nothing about the room changed, only the marker).
3. `git reset HEAD~1` (mixed) from a fresh copy of the same starting state, or
   continuing — narration: this time staging resets to match the new HEAD too;
   the fix's edits are still in the *working* directory, just unstaged.
4. `git status` to see the "modified, not staged" result of step 3.

## Challenge sketch

Prompt: "Your last commit accidentally included an unfinished experiment file.
Undo that commit, but keep the experiment's file contents on disk so you can
finish it later, then commit properly without it." Target: exercises `--mixed`
(or `--soft` + manual unstage) then a follow-up clean commit — `TargetStateDescriptor`
asserts `branches.main.tree` matches the pre-experiment commit plus the intended
fix, `stagingArea` empty, working directory still holding the experiment file
untracked. This is checkable with existing `TargetStateDescriptor` fields — no
new descriptor field needed.

## Open risks / decisions for a future reviewer

- Whether `--hard`'s data-loss framing needs a stronger UI treatment than a plain
  output line (e.g. a distinct terminal-output color) — deferred to whoever
  implements, not blocking design.
- `HEAD~n` resolver is new shared infrastructure — review it once, since three
  other lessons (`revert`, `cherry-pick`, `rebase`) depend on it existing and
  being correct.
