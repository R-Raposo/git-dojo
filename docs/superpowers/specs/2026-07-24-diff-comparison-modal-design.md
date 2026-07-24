# Two-pane diff comparison modal — design spec

Date: 2026-07-24
Issue: #45 (depends on #44 for the shared `Modal` shell)

## Summary

A modal, reusing the generic `src/components/Modal/Modal.tsx` introduced by
#44, that shows a conflicted file's two sides — "ours"/local and
"theirs"/remote (labeled from `RepoState.mergeConflict.theirBranchName`) —
side by side, read-only, during an active merge conflict. Reachable from
`FileExplorer` for a conflicted file. Purely a read-oriented view; actual
conflict resolution is unchanged (`git checkout --ours|--theirs`, `git add`,
`git commit`, `git merge --abort` via the Terminal, per existing #16 scope).

## Non-goals

- No git-engine or command-parser changes (per acceptance criteria) — the
  two sides are derived, not stored newly.
- No inline editing/resolution from within the diff modal itself. This is
  intentionally *not* a merge-conflict-resolution UI (e.g. no "accept left"/
  "accept right" buttons that call git-engine directly) — that would
  duplicate what `git checkout --ours/--theirs` already teaches in the
  World 2 merge lesson, undermining the lesson's terminal-first pedagogy.
- No line-level diff algorithm (no red/green highlighting of exact changed
  characters/lines within the file) unless scoped in during implementation
  — see open question 1.

## Deriving the two sides (no new data model needed)

Confirmed by reading `src/git-engine/operations/merge.ts:70-157`: when a
conflict is recorded, `repoState.branches[currentBranchName]` still points
at the pre-merge "ours" commit (only a clean/fast-forward merge moves the
branch pointer), and `mergeConflict.theirCommitId` is the "theirs" commit
id. So for a conflicted path:

```ts
const oursCommitId = repoState.branches[currentBranchName] // head.branchName
const oursContent = repoState.commits[oursCommitId].tree[path]
const theirsContent = repoState.commits[repoState.mergeConflict.theirCommitId].tree[path]
```

Both are always defined for a path listed in `conflictedPaths` (a path only
lands in `conflictedPaths` when both sides touched it relative to the merge
base — `merge.ts:107-120`). This means the modal needs no new `RepoState`
field — it reconstructs both sides from `commits`/`branches`/`mergeConflict`
already present. `head.branchName` gives the current branch name to index
`branches` with (works whether HEAD is on a branch or, per existing engine
invariants, merges are only initiated from a branch HEAD in the first
place — detached-HEAD merges aren't a case this engine supports today).

## Component shape

`src/components/DiffModal/DiffModal.tsx` (or colocated under
`FileExplorer/` — see open question 2):

```tsx
interface DiffModalProps {
  isOpen: boolean
  onClose: () => void
  path: FilePath
  oursLabel: string   // current branch name
  oursContent: string
  theirsLabel: string  // mergeConflict.theirBranchName
  theirsContent: string
}
```

Wrapped in `Modal` (from #44) with `title` derived from `path`. Inside,
two side-by-side `<pre>`/read-only-`<textarea>` panes in a CSS grid/flex
row, each with a heading labeling which side it is (`oursLabel`/
`theirsLabel` — using the actual branch names, not generic "left"/"right",
per the acceptance criteria's framing preference).

## `FileExplorer` integration

- A conflicted file needs a visual affordance in the listing distinguishing
  it from a normal file — `FileExplorer` currently has no concept of
  per-file git status at all (it only reads/writes `workingDirectory`
  content, deliberately kept git-agnostic per the original component
  design spec). This issue is the first time `FileExplorer` needs to know
  *which paths are conflicted*, which means it needs a new prop:

  ```tsx
  interface FileExplorerProps {
    workingDirectory: FileTree
    onWorkingDirectoryChange: (next: FileTree) => void
    readOnly?: boolean
    conflictedPaths?: FilePath[]   // new
    onViewDiff?: (path: FilePath) => void  // new, only called for a conflicted path
  }
  ```

  This is a deliberately narrow, additive prop pair — `FileExplorer` still
  does not know about `RepoState`, branches, or commits; it just receives a
  list of paths to flag and a callback to invoke. The parent page
  (`PlaygroundPage`/`LessonPage`) is what actually has `RepoState` and
  computes `oursContent`/`theirsContent` before rendering `DiffModal`.
- Entry point: double-clicking a conflicted file opens `DiffModal` instead
  of the (now-modal, per #44) content editor — editing conflict-marker text
  directly by hand is not the taught resolution flow, so it should not be
  the default double-click action for a conflicted file. A dedicated
  "View diff" action (toolbar button state, or an icon badge on the entry
  itself) is likely clearer than silently swapping what double-click does
  based on file state — see open question 3.
- The regular content editor (#44) should probably remain reachable for a
  conflicted file too (a user may want to see/edit the raw marker text) —
  this issue doesn't need to block that path, just add the diff view as an
  additional, more discoverable option.

## Test coverage shape

- A pure derivation helper (e.g. `getConflictSides(repoState, path)`)
  returning `{ oursContent, theirsContent, oursLabel, theirsLabel }`, unit
  tested against `merge.ts`-produced conflict states (fast-forward/clean/
  conflict fixtures already exist in that test file to model after).
- `DiffModal` RTL tests: renders both panes with correct labels/content,
  read-only (no onChange handlers wired), reuses `Modal`'s
  Escape/backdrop/focus-trap behavior (already covered by #44's `Modal`
  tests — no need to re-test that machinery here, just confirm `DiffModal`
  is wrapped in it).
- `FileExplorer` tests: conflicted-path visual flag renders, `onViewDiff`
  fires for a conflicted file's designated entry point.

## Open questions

1. **Line-level highlighting**: should the two panes do any diffing within
   themselves (highlight changed lines/words), or just show full raw
   content side by side with no highlighting? The issue's acceptance
   criteria only require "two side-by-side panes... showing which version,"
   not a diff algorithm. Given this project has zero diffing dependencies
   today (`git-engine`'s own `diff.ts` is a status-based file-level diff,
   not line-level), recommend shipping v1 with no line highlighting and
   revisiting if it reads as insufficient in practice — flagging as a
   scope call rather than deciding unilaterally.
2. **Component location**: `src/components/DiffModal/` (standalone,
   sibling to `FileExplorer`) vs. `src/components/FileExplorer/DiffModal.tsx`
   (nested, since today only `FileExplorer` triggers it). Leaning
   standalone since `Modal` itself is standalone and this keeps the
   dependency direction consistent, but flagging since it's a coin flip.
3. **Discoverability of "view diff" vs. double-click override**: doubling
   the meaning of double-click based on conflict state is implicit and
   easy to miss; an explicit toolbar button/badge is more discoverable but
   adds UI surface. Needs a product call, not just an engineering one.
4. **Multiple conflicted files**: if a merge conflicts on more than one
   path, does the modal offer any way to move to the "next conflicted
   file" without closing and reopening from the explorer? Not in the
   acceptance criteria; recommend v1 scopes to "one file per modal open,"
   revisit if dogfooding surfaces friction (same pattern as how #30/#36
   usability issues got filed after initial lessons shipped).
