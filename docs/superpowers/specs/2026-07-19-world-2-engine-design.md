# World 2 Engine & Command Layer — Design (issue #16)

## Goal

Implement the branching engine operations — `branch`, `checkout`/`switch`,
`merge` (fast-forward, clean 3-way, and conflict detection *and resolution*)
— plus their command-layer wiring, so the World 2 lessons (#17–#19) are pure
content. Follows the established conventions: pure `(state, args) -> state`
operations, invalid input is a no-op, immutability with structural sharing.

## Data-model changes (`src/git-engine/types.ts`)

- `FileStatus` gains `'conflicted'`.
- `RepoState` gains an optional field:

  ```ts
  mergeConflict?: MergeConflict

  export interface MergeConflict {
    theirBranchName: BranchName
    theirCommitId: CommitId
    conflictedPaths: FilePath[]
  }
  ```

  Present only while a conflicted merge is in progress. `createEmptyRepo`
  never sets it. Operations that end the merge (`commit`, `merge --abort`)
  produce a state without it.

## Engine operations (`src/git-engine/operations/`)

### `branch(repoState, branchName): RepoState`

Creates `branchName` pointing at the current HEAD commit. **Does not
switch.** No-op when: the name already exists, the name is empty, HEAD is
unborn (no commit yet), or a merge conflict is in progress.

### `listBranches(repoState): BranchListEntry[]` (read-only view)

`{ name: string; isCurrent: boolean }[]`, sorted by name — powers
`git branch` with no arguments.

### `checkout(repoState, target): RepoState`

`target` is a branch name (preferred) or, failing that, a commit id
(detached HEAD). Switching:

- HEAD moves to the branch (or detaches at the commit).
- Working directory **and** staging area are replaced by the target
  commit's tree.

**Same-commit exception**: when the target resolves to the commit HEAD is
already on (the `checkout -b` flow, or two branches pointing at one
commit), only HEAD moves — working directory and staging are left exactly
as they are, dirty or not, matching real git.

Otherwise no-op when: target matches neither a branch nor a commit, the
tree is dirty, or a merge conflict is in progress. **Dirty check**: every
path in working directory, staging, and HEAD tree must be `committed`
(working == staged == committed). Real git carries clean changes across
checkout; this model deliberately blocks instead — carrying is complex,
and "commit or unstage first" is the honest teaching simplification.
Checking out the branch you're already on is also a no-op (dispatch
reports it).

### `checkoutSide(repoState, side: 'ours' | 'theirs', filePaths): RepoState`

Only meaningful during a merge conflict (`mergeConflict` present) — no-op
otherwise. For each conflicted path: replaces the working-directory content
with our side's version (HEAD tree) or their side's version
(`theirCommitId`'s tree). Does **not** stage — the player then runs
`git add`, exactly like real `git checkout --ours/--theirs`. Paths not in
`conflictedPaths` are no-ops.

### `merge(repoState, branchName): RepoState`

Merges `branchName` into the current branch. No-op when: HEAD is detached
or unborn, the named branch doesn't exist, it is the current branch, the
tree is dirty, or a merge is already in progress. Otherwise three outcomes:

1. **Already up to date** — the target commit is HEAD's ancestor (or the
   same commit): state returned unchanged (dispatch prints it).
2. **Fast-forward** — HEAD's commit is an ancestor of the target: the
   current branch ref moves to the target commit; working directory and
   staging become the target tree. No new commit.
3. **3-way** — otherwise. The merge base is found by walking ancestors
   (BFS from HEAD; the first commit also reachable from the target,
   breaking ties toward the nearest). Per-path, with `base`/`ours`/
   `theirs` content (possibly absent):
   - `ours === theirs` → take it (both same, including both deleted).
   - only theirs changed from base → take theirs.
   - only ours changed from base → take ours.
   - both changed, differently → **conflict**.

   No conflicts: a merge commit is created — parents
   `[oursId, theirsId]`, message `Merge branch '<branchName>'`, tree = the
   merged tree; the current branch moves to it; working + staging = merged
   tree.

   Conflicts: **no commit is created.** The state gains `mergeConflict`
   (their branch/commit, sorted conflicted paths); non-conflicted merged
   paths update working + staging as usual; each conflicted path's
   *working* content becomes conflict-marker text:

   ```
   <<<<<<< HEAD
   <ours content>
   =======
   <theirs content>
   >>>>>>> <branchName>
   ```

   (staging keeps our pre-merge content for conflicted paths).

### `mergeAbort(repoState): RepoState`

No-op unless a conflict is in progress. Restores working directory and
staging to the HEAD commit's tree and removes `mergeConflict` — the
guaranteed escape hatch (no-stuck-states principle).

### Changes to existing operations

- **`commit`**: when `mergeConflict` is present — if any staged content
  still contains a line starting with `<<<<<<<`, no-op (unresolved);
  otherwise creates the merge commit with parents
  `[headCommitId, theirCommitId]`, tree = staging, clears `mergeConflict`.
  Normal behavior unchanged when no merge is in progress.
- **`status`**: a path returns `'conflicted'` while `mergeConflict` is
  present, the path is in `conflictedPaths`, and its working content still
  contains a `<<<<<<<` marker line. After `checkout --ours/--theirs`
  replaces the content it shows `modified`, after `git add` it shows
  `staged` — the natural resolution arc.
- `resolveHead` helpers: unchanged (already handle detached HEAD).

## Command layer

New `ParsedCommand` variants and `SUPPORTED_COMMAND_NAMES` entries
(`branch`, `checkout`, `switch`, `merge`):

```ts
| { type: 'branch'; branchName?: string }          // absent = list
| { type: 'checkout'; target: string; createBranch: boolean }
| { type: 'checkout-side'; side: 'ours' | 'theirs'; filePaths: string[] }
| { type: 'merge'; branchName: string }
| { type: 'merge-abort' }
```

Parsing:

- `git branch` → list; `git branch <name>` → create; anything else → usage.
- `git checkout <target>` → switch; `git checkout -b <name>` → create +
  switch; `git checkout --ours <file>...` / `--theirs <file>...` →
  `checkout-side`.
- `git switch <name>` → switch; `git switch -c <name>` → create + switch
  (pure alias of checkout at the command level; `switch` does not accept
  commit ids or `--ours/--theirs`).
- `git merge <branch>` → merge; `git merge --abort` → `merge-abort`.

Dispatch (`executeCommand`) inspects state *before* calling the engine so
no-ops get accurate messages:

- branch list → `* main` / `  feature` lines; create → no output; create
  failures → `a branch named 'X' already exists` / `cannot create a branch
  before the first commit`.
- checkout/switch → `Switched to branch 'X'`, `Switched to a new branch
  'X'`, or `HEAD is now at <commitId>` (detached); dirty →
  `error: your local changes would be overwritten — commit them or take
  them off the dock first`; already there → `Already on 'X'`; unknown →
  `error: 'X' matched no branch or commit`.
- checkout-side → no output on success; no conflict in progress →
  `error: --ours/--theirs only make sense during a merge conflict`.
- merge → `Already up to date`, `Fast-forward`, `Merge branch 'X'`, or on
  conflict `CONFLICT: both branches changed <paths>` + `fix the files,
  git add them, then git commit to finish the merge (or git merge
  --abort)`; blocked-dirty and other no-ops get matching errors.
- `git commit` during unresolved conflict →
  `error: unresolved conflicts — fix the files and git add them first`.
- merge-abort → `Merge aborted` / `error: no merge to abort`.

`parsedCommandsEqual` gains cases: `branch` (branchName equality),
`checkout` (target + createBranch), `checkout-side` (side + ordered
paths), `merge` (branchName), `merge-abort` (always true).

## Visualization

None needed: `computeGraphLayout` already renders arbitrary commit DAGs
from `RepoState` (merge commits have two parents; branches/HEAD are
labeled from state). This claim must be verified by running the existing
CommitGraph tests after the engine lands — no CommitGraph code changes are
in scope.

## Testing

Engine: per-op test files following `add.test.ts` conventions — creation/
no-op cases for `branch`; switch/detach/dirty-block/tree-replacement for
`checkout`; ours/theirs resolution for `checkoutSide`; already-up-to-date,
fast-forward (ref moves, no new commit), clean 3-way (merge commit,
two parents, correct tree), conflict (no commit, markers in working dir,
`mergeConflict` populated, staging intact), abort, and the full
resolution arc (`merge` → `checkoutSide` → `add` → `commit` yields a
two-parent commit and clears the conflict) for `merge`; immutability
checks throughout. Command layer: parser accept/reject cases per form;
dispatch message cases; equality cases. `status`/`commit` conflict
behavior tested alongside.

## Non-goals

- `git rebase`, `git branch -d`, renaming, multiple remotes — out of MVP.
- Carrying uncommitted changes across checkout (deliberately blocked).
- Octopus merges (>2 parents), recursive-merge base subtleties (criss-
  cross graphs pick one base deterministically).
- Any UI change.
