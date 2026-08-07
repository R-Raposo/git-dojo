# Commit Detail Modal — Design

Issue: [#76](https://github.com/R-Raposo/git-dojo/issues/76)

## Summary

Clicking a commit node in an interactive `CommitGraph` opens a modal
(reusing the generic `src/components/Modal/Modal.tsx` shell from issue
#44) showing that commit's full message and the list of files it changed
relative to its first parent — added/modified/deleted, one row per path,
no file content shown. Applies only to `interactive={true}` `CommitGraph`
usages (`LessonPage`, `PlaygroundPage`, the dev-only `DevCommitGraphPage`
gallery) — `WhatIsGitPage`'s auto-playing home-page demo is unaffected,
matching the existing `interactive`-gated precedent set by issue #59
(zoom/pan/reset).

## Scope decisions (confirmed in conversation)

- **v1 shows a file list only** (path + added/modified/deleted badge), not
  file content. Viewing a changed file's actual before/after content is an
  explicit, deliberate follow-up once a file-diff viewer exists elsewhere
  in the app (there is design precedent for that shape already, in the
  still-unimplemented issue #45 two-pane conflict-diff modal) — not built
  here.
- **Merge commits diff against their first parent only** (`parents[0]`),
  matching real git's default `git show`/`git log -p` behavior on a merge
  commit. This also uniformly handles the root-commit case (see below) —
  no separate merge-commit code path is needed.
- **Only interactive `CommitGraph` call sites** get the click-to-open
  interaction.

## 1. New git-engine helper: `diffCommit`

`src/git-engine/operations/diffCommit.ts`, a new read-only computed view —
same category as the existing `status`/`log`/`diff` operations (per
`CLAUDE.md`'s architecture note: `status`/`log`/`diff` are read-only
computed views, not `RepoState`-mutating operations).

```ts
import type { CommitId, FilePath, FileTree, RepoState } from '../types'

export type CommitFileChangeStatus = 'added' | 'modified' | 'deleted'

export interface CommitFileChange {
  path: FilePath
  status: CommitFileChangeStatus
}

export function diffCommit(repoState: RepoState, commitId: CommitId): CommitFileChange[] {
  const commit = repoState.commits[commitId]
  const parentTree: FileTree = commit.parents[0]
    ? repoState.commits[commit.parents[0]].tree
    : {}
  const tree = commit.tree

  const paths = new Set([...Object.keys(parentTree), ...Object.keys(tree)])
  const result: CommitFileChange[] = []
  for (const path of paths) {
    const before = parentTree[path]
    const after = tree[path]
    if (before === after) continue
    const status: CommitFileChangeStatus =
      before === undefined ? 'added' : after === undefined ? 'deleted' : 'modified'
    result.push({ path, status })
  }
  return result
}
```

Confirmed by research: `Commit.tree` (`src/git-engine/types.ts:15`) is
already a full-snapshot `FileTree` (`Record<FilePath, FileContent>`,
`types.ts:7`), not a delta — so diffing two commits is exactly comparing
two flat maps, with no tree-walking needed. A root commit has
`parents.length === 0`, so `parentTree` falls back to `{}` and every path
in `tree` shows as `'added'` — this is the same code path a merge or
regular commit uses, no `if (isRoot)` branch required.

**Not reusing the existing `DiffStatus` type** (`types.ts:65`,
`'modified' | 'removed'`, used by `diff.ts`'s working-tree-vs-staging
comparison) — it lacks an `'added'` case (that existing `diff` operation
iterates `stagingArea`'s own keys, so a path that's only staged-as-new
already can't produce a bare "added" state distinct from "modified" in
that function's model) and uses `'removed'` rather than `'deleted'`.
`CommitFileChangeStatus` is a deliberately separate type for a
conceptually different comparison (two full commit snapshots, not
working-tree-vs-staging).

Barrel export (`src/git-engine/index.ts`), following the existing
`ResetMode`/`BranchListEntry` convention for operation-local types:

```ts
export { diffCommit } from './operations/diffCommit'
export type { CommitFileChange, CommitFileChangeStatus } from './operations/diffCommit'
```

## 2. `CommitDetailModal` component

New standalone component, `src/components/CommitDetailModal/CommitDetailModal.tsx`
— sibling to `Modal`, `FileExplorer`, etc., not nested under `CommitGraph`
(same reasoning as issue #45's design doc: keeps the dependency direction
consistent with `Modal` itself being standalone).

```tsx
interface CommitDetailModalProps {
  isOpen: boolean
  onClose: () => void
  commit: Commit | null
  changes: CommitFileChange[]
}
```

Renders `<Modal isOpen={isOpen} onClose={onClose} title={commit?.message ?? ''}>`
with the file list as children — one row per `CommitFileChange`, showing
`path` and a small badge/marker for `status` (`+`/`~`/`-` or similar,
exact visual styling is an implementation-time call following the app's
existing token system, not a design-doc-level decision). `commit`/`changes`
are passed in already-resolved rather than the modal taking a `commitId`
and looking things up itself — keeps this component as presentation-only,
matching `Modal`'s own "dumb, controlled" shape, and keeps `diffCommit`
call sites explicit in the parent page.

## 3. Wiring into `CommitGraph`

`CommitGraph` gains one new optional prop:

```ts
interface CommitGraphProps {
  repoState: RepoState
  interactive?: boolean
  onCommitClick?: (commitId: CommitId) => void  // new
}
```

Optional and additive — a call site that doesn't pass it (or passes
`interactive={false}`) sees no behavior change at all. Attached to each
commit node's `<g>` (the block at `CommitGraph.tsx:442-530`, keyed by
`node.commitId` — already the exact id `onCommitClick` needs, no new
lookup required) only inside the `interactive` render branch:

```tsx
<g
  key={node.commitId}
  onClick={interactive && onCommitClick ? () => onCommitClick(node.commitId) : undefined}
  style={interactive && onCommitClick ? { cursor: 'pointer' } : undefined}
>
```

`CommitGraph` itself owns no modal state and never imports `Modal` or
`CommitDetailModal` — it only reports "this commit id was clicked" via the
callback, the same separation `FileExplorer` already keeps from
`git-engine` (`FileExplorer` doesn't know about branches/commits either,
per its own design spec). Each parent page (`LessonPage`, `PlaygroundPage`,
`DevCommitGraphPage`) owns a `selectedCommitId: CommitId | null` state,
passes `onCommitClick={setSelectedCommitId}` to `CommitGraph`, and renders:

```tsx
<CommitDetailModal
  isOpen={selectedCommitId !== null}
  onClose={() => setSelectedCommitId(null)}
  commit={selectedCommitId ? repoState.commits[selectedCommitId] : null}
  changes={selectedCommitId ? diffCommit(repoState, selectedCommitId) : []}
/>
```

## Risks / things to verify during implementation

- **Click vs. drag-pan conflict.** The interactive viewport `<div>`
  (`CommitGraph.tsx`) already has `onPointerDown`/`onPointerMove`/
  `onPointerUp` handlers for pan-dragging, and `handlePointerDown` calls
  `event.currentTarget.setPointerCapture(...)` on that viewport div, not
  on individual nodes. Pointer capture redirects subsequent *pointer*
  events, but the browser's native `click` event is dispatched separately
  based on where `pointerdown`/`pointerup` landed — this should mean a
  plain click-without-drag on a node still fires `click` normally, and an
  actual drag (pointerdown on a node, then a real pointermove distance,
  then pointerup) should *not* also fire a stray click that opens the
  modal — but this needs a real manual/e2e-level check, not just a jsdom
  unit test (jsdom's synthetic event dispatch doesn't always match real
  browser click-suppression-after-drag behavior). Flagged as a concrete
  test-plan item, not assumed safe.

## Testing

- `diffCommit` unit tests (`src/git-engine/operations/diffCommit.test.ts`):
  added/modified/deleted classification, a commit with no changes vs. its
  parent produces `[]`, root commit (`parents: []`) treats every path as
  `'added'`, a merge commit (two parents) diffs against `parents[0]` only
  — construct a fixture where the two parents differ from each other to
  prove the second parent is genuinely ignored, not diffed-and-merged.
- `CommitDetailModal` RTL tests: renders the commit message as the modal
  title, renders one row per `CommitFileChange` with correct path/status,
  renders nothing file-list-related when `changes` is empty. Reuses
  `Modal`'s own Escape/backdrop/focus-trap test coverage from issue #44 —
  no need to re-test that machinery here.
- `CommitGraph` tests: clicking a node's `<g>` fires `onCommitClick` with
  that node's `commitId`; `onCommitClick` is not attached (no `onClick`
  handler / no pointer-cursor style) when `interactive` is `false` or
  `onCommitClick` is omitted; a plain click on a node still fires
  `onCommitClick` when the graph is otherwise pannable (a jsdom-level
  sanity check, with the real click-vs-drag risk above still flagged for
  manual/e2e verification, not considered fully covered by this).
- Integration: at least one of `LessonPage`/`PlaygroundPage` wires
  `onCommitClick` through to a rendered `CommitDetailModal` and opening it
  via a click shows the expected file list for a known fixture commit.

## Non-goals

- No file content viewing (before/after) — explicit v1 scope cut, see
  above.
- No line-level diffing anywhere in this feature.
- No change to `WhatIsGitPage`'s non-interactive demo.
- No change to the existing `diff`/`DiffStatus` (working-tree-vs-staging)
  operation or type — `diffCommit`/`CommitFileChangeStatus` are additive
  and separate.
- No UI for navigating between commits from within the modal (e.g.
  "next"/"previous" commit) — one commit per modal open, close and click
  another node to inspect a different one.
