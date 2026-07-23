# File Explorer component — design spec

Date: 2026-07-23

## Summary

A new, isolated `FileExplorer` component that visually represents the repo's
file/folder structure as a simplified Windows-Explorer-style UI, with the
ability to create, rename, delete, and edit the content of files and folders.
It replaces `WorkingDirectoryEditor` entirely and is usable in both
`PlaygroundPage` and `LessonPage`.

## Non-goals

- No git-engine data model changes. `RepoState.workingDirectory` /
  `stagingArea` remain `Record<FilePath, FileContent>` — flat, path-keyed.
- No staging/committing/branching actions inside the explorer. It is a pure
  file/folder manager; git plumbing stays exclusively in the Terminal.
- No command-parser changes. The explorer never produces `ParsedCommand`s —
  it mutates `workingDirectory` directly, the same way
  `WorkingDirectoryEditor`'s `onWriteFile` already does today.
- Drag-to-reposition / floating-window behavior is NOT built now, but the
  component must not be hard-coded to assume a fixed layout slot (see
  "Future-proofing for a floating window" below).

## Core architectural decisions

### Folders are inferred, not modeled (mirrors real git)

Real git has no first-class "folder" object — a folder exists only because
it contains a tracked file, and a genuinely empty folder cannot be committed.
This component embraces that limitation rather than smoothing it over:

- Folder structure is derived purely by splitting `workingDirectory`'s
  `/`-delimited path keys.
- A folder that contains at least one file is a *real* folder — it will
  survive being committed, checked out, etc., exactly like real git.
- A folder the user creates via the UI with no file in it yet is an
  **empty folder** — see below.

### Empty folders: internal, branch-independent UI state

Clicking "new folder" adds a path to a set of "user-created empty folder
paths" held as internal component state (not part of `workingDirectory`,
not part of `RepoState` at all). This state:

- Is **not cleared or affected by branch checkouts** — real git doesn't
  touch untracked empty directories on checkout either, so this is
  consistent with the "mirror real git" decision, not an exception to it.
- Is purely a UI affordance: git will never track these folders. If the
  user never adds a file inside one, it simply never becomes part of any
  commit — same as a real empty directory sitting in a git working tree.
- Once a file is added under an empty-folder path, that folder becomes
  "real" (derivable from `workingDirectory` itself); the manual entry
  becomes redundant but harmless (dedup'd when building the rendered tree).

### Live sync with the current branch

The explorer takes `workingDirectory` as a prop and renders directly from
it every render — it never caches or owns file content itself. Since
git-engine's `checkout`/`merge` operations already overwrite
`RepoState.workingDirectory` to match the target branch's committed tree,
switching branches via the Terminal automatically flows through to the
explorer with no extra plumbing required.

## Component API

```tsx
interface FileExplorerProps {
  workingDirectory: FileTree // Record<FilePath, FileContent>
  onWorkingDirectoryChange: (next: FileTree) => void
}
```

Same controlled-component shape as `Terminal`/`CommitGraph`: the parent page
(`PlaygroundPage`, `LessonPage`) owns `RepoState` and passes/merges
`workingDirectory` through, exactly like `WorkingDirectoryEditor`'s
`onWriteFile` callback does today, just generalized from "write one file"
to "replace the whole tree" so renames/deletes/multi-path folder operations
can be expressed in one call.

All other state (current folder path, selection, which file's content
editor is open, which item is being renamed, the empty-folder path set) is
internal to `FileExplorer` — no other component needs it.

## UI / interaction model

Single-pane Windows-Explorer-style navigation (not an expand/collapse tree):

- **Breadcrumb** at the top shows the current folder path (root ellipsis
  →  each path segment as a clickable crumb that navigates back up to it).
- **Main pane** lists the immediate children (files and folders) of the
  current path only — not a full recursive tree.
- **Double-click a folder** navigates into it (updates current path,
  breadcrumb grows).
- **Double-click a file** (or the pencil toolbar button, with the file
  selected) opens its content in a simple text editor — the pane's content
  area swaps to a textarea with Save/Cancel, replacing the folder listing
  until closed.
- **Toolbar buttons:**
  - `+` — create a new file in the current folder (inline-editable name,
    starts empty).
  - folder-with-`+` — create a new empty folder in the current folder
    (added to the internal empty-folder set).
  - trash — delete the selected file or folder (deleting a folder deletes
    every tracked file whose path starts with that folder's prefix, and
    removes it from the empty-folder set if present).
  - pencil — open the content editor for the selected file (same as
    double-click).
  - rename icon — enter inline rename mode for the selected item (F2 also
    triggers this). Renaming a folder rewrites the path prefix of every
    file under it in one `onWorkingDirectoryChange` call; renaming an empty
    folder just updates its entry in the internal set.
- **Selection** is single-select, scoped to the current folder's listing;
  selecting an item enables trash/pencil/rename.

## Future-proofing for a floating window

Not built now, but the component must not assume it's permanently embedded
in one fixed layout slot, since:
(a) it's reused in both `PlaygroundPage` and `LessonPage`, and
(b) a later iteration may let the user drag it as a floating window, like a
real Explorer window.

Concretely, this means:

- `FileExplorer` renders its own self-contained "window chrome" (a bordered
  panel with its own toolbar + breadcrumb + content area) sized via normal
  `width: 100%; height: 100%`, rather than assuming flex-grow behavior
  specific to `ResizablePanels`.
- It takes no props about its position/size/container — a parent decides
  that (a `ResizablePanels` pane today; potentially an absolutely-positioned
  draggable wrapper later without changing `FileExplorer` itself).
- Internal state (current path, selection, open editor) lives in the
  component regardless of what kind of container it's mounted in, so remounting
  it inside a different wrapper doesn't require new plumbing.

## Integration points

- **`PlaygroundPage`**: `WorkingDirectoryEditor` is deleted; `FileExplorer`
  replaces it, wired to the same `repoState.workingDirectory` /
  `handleWriteFile`-equivalent (`handleWorkingDirectoryChange`) the page
  already threads through to `Terminal`.
- **`LessonPage`**: `FileExplorer` is added, nested in a `ResizablePanels`
  stacked above `Terminal` within the existing Terminal column (lesson
  content | [FileExplorer / Terminal] | CommitGraph). No command-gating —
  consistent with the project's existing stance that `Terminal` always
  exposes full capability regardless of lesson/progress state.
- `src/components/WorkingDirectoryEditor/` (component + CSS + test) is
  deleted once `FileExplorer` covers its capability.

## Open items for the implementation plan (not blocking spec approval)

- Exact CSS/visual styling (icons, spacing) — left to implementation,
  should reuse the existing design-token system (`src/index.css` custom
  properties) and the `.btn` classes where applicable for toolbar buttons.
- Test coverage shape (likely: a pure tree-derivation helper tested in
  isolation, plus component-level RTL tests for navigation/create/rename/
  delete/edit interactions).
