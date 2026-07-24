# Uninitialized-repo gating design

## Problem

`RepoState` has no way to represent "not a git repo yet." `createEmptyRepo()` always produces a `head` pointing at an unborn branch, which is structurally identical to what `init` itself produces (`init.ts` just calls `createEmptyRepo()` under the hood). Every lesson's starting state — including the git-init lesson's — is therefore already "initialized" in every way the engine can observe.

This means the git-init lesson, and the Playground, let a user run `git status`/`git add`/`git commit`/etc. before ever running `git init`, with no error — unlike real git, which fails with `fatal: not a git repository` until `init` has run. The git-init lesson's starting state (`createEmptyRepo('not-yet-initialized')`) uses the branch name itself as an unchecked sentinel — nothing reads it.

## Design

### 1. Data model

`RepoState` (`src/git-engine/types.ts`) gains an optional field:

```ts
/** Set to false only for a repo that hasn't run `git init` yet. Absent or true means a real repo. */
initialized?: boolean
```

This follows the same convention already used by `mergeConflict?: MergeConflict` — a field present only when it's relevant, rather than a boolean threaded through every state. `createEmptyRepo()` (`src/git-engine/createEmptyRepo.ts`) is **not** changed — it continues to omit the field, so every existing call site (lessons, tests, fixtures, `init.ts` itself) keeps meaning "initialized" with no code change required.

### 2. Gating in the command layer

`executeCommand` (`src/command-parser/executeCommand.ts`) gains a single guard at the top of the function, before the `switch`:

```ts
if (repoState.initialized === false && command.type !== 'init') {
  return { repoState, output: ['error: not a git repository — run git init first'] }
}
```

This matches the existing lowercase `error: ...` tone used elsewhere in this file (e.g. the merge-conflict and dirty-working-tree errors). No git-engine operation (`status`, `add`, `commit`, ...) is touched or even called when the repo is uninitialized — the gate short-circuits before dispatch.

`init` itself is unaffected: it always runs, and its result (built from `createEmptyRepo(initialBranchName)`, which omits `initialized`) is implicitly `initialized: true` afterward — no explicit reset needed.

### 3. `gitInitLesson.ts`

`walkthroughStartingState` changes from the sentinel-branch-name hack to an explicit, honest flag:

```ts
walkthroughStartingState: { ...createEmptyRepo(), initialized: false },
```

(dropping the `'not-yet-initialized'` branch-name argument, which was never checked by anything).

### 4. `PlaygroundPage.tsx`

Per product decision, Playground also starts uninitialized, matching real-world git (a fresh folder is never a repo until `git init` runs). Both the initial `useState` value and `handleReset` switch from `createEmptyRepo()` to `{ ...createEmptyRepo(), initialized: false }`.

### 5. All other lesson content

No changes. Every other lesson (`git-add` through `git-pull`) already builds its starting state(s) from `createEmptyRepo()` with no `initialized` override, so they remain pre-initialized automatically — a learner working through, say, the merge lesson is never blocked by an init check they haven't been taught yet.

## Out of scope

- Distinguishing "Initialized empty Git repository" vs. "Reinitialized existing Git repository" output text for `git init` run twice — real git does this, but it's a cosmetic detail unrelated to this gate and not requested.
- `FileExplorer`/working-directory editing is unaffected — real git also allows editing files in a directory before `git init`; only `Terminal` git-command dispatch is gated.

## Testing

- `executeCommand.test.ts`: new tests asserting that with `initialized: false`, representative non-init commands (`status`, `add`, `commit`, `log`) return the "not a git repository" error and an unchanged `repoState`, and that `init` still succeeds and clears the block (a follow-up command after `init` works normally).
- `gitInitLesson.test.ts`: strengthen the existing "has a walkthrough starting state that is not already initialized" test to also assert `walkthroughStartingState.initialized === false`.
- `PlaygroundPage.test.tsx`: new test asserting a command typed before `git init` shows the error, and that running `git init` first unblocks subsequent commands.
