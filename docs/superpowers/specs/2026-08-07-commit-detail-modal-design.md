# Commit Detail Modal — Design

Issue: [#76](https://github.com/R-Raposo/git-dojo/issues/76)

Written 2026-08-07, revised 2026-12-24. The revision adds a collapsed
details section, keyboard access, hash copying and a shared wrapper component.
It opens beside the commit as a popover instead of a centered modal, and
replaces the click handling, which would not have worked (see "Click vs. drag"
below).

## Summary

Selecting a commit in an interactive `CommitGraph`, by click, tap or
keyboard, opens a small popover beside it, with two levels of information:

- **Basic info, always visible:** the commit message, the commit hash with a
  copy button, and the files the commit changed, each marked added, modified
  or deleted.
- **Details, collapsed by default:** parent commits, and the refs pointing at
  the commit.

It applies to `LessonPage`, `PlaygroundPage` and the dev-only
`DevCommitGraphPage`. `WhatIsGitPage`'s auto-playing demo is unchanged.

## Decisions

- **No file contents.** Only paths and change types are shown. Viewing
  before/after content is a possible follow-up.
- **Files are compared with the first parent only** (`parents[0]`). A root
  commit has no parent, so all its files are "added".
- **Details are collapsed every time the popover opens**, including when the
  same commit is reopened. The choice is not remembered.
- **Hashes are shown in full**, as `git log` prints them in this app. Lesson
  fixtures use hand-written ids, which may not stay unique when shortened.

## 1. `diffCommit` (git-engine)

`src/git-engine/operations/diffCommit.ts`, a read-only computed view like
`status`/`log`/`diff`, exported from the barrel with its types:

```ts
export type CommitFileChangeStatus = 'added' | 'modified' | 'deleted'

export interface CommitFileChange {
  path: FilePath
  status: CommitFileChangeStatus
}

export function diffCommit(repoState: RepoState, commitId: CommitId): CommitFileChange[]
```

`Commit.tree` is a full snapshot, so this compares two flat maps: the
commit's tree and its first parent's tree (`{}` for a root commit). Paths
with equal content are omitted. Results are sorted by path. An unknown
`commitId` returns `[]`, following the engine's no-exception convention.

An empty file has content `''`, so presence is tested with `undefined`, not
truthiness.

The existing `DiffStatus` (`'modified' | 'removed'`) is not reused: it
describes working tree vs. staging and has no "added" case.

## 2. `CommitGraph` changes

One new optional prop:

```ts
onCommitSelect?: (commitId: CommitId, anchor: { x: number; y: number }) => void
```

It only has an effect with `interactive`. Without it, rendering and semantics
stay as they are today. `anchor` is a viewport point: the pointer position for a
click or tap, or the center of the commit's circle for the keyboard.
`CommitGraph` knows nothing about popovers.

### Selectable nodes

When active, each commit's `<g>` gets `role="button"`, `tabIndex={0}`, an
`aria-label` of `Show commit: <message>`, a pointer cursor, and a visible
`:focus-visible` style. It responds to `click`, and to Enter and Space
(`preventDefault` so Space does not scroll).

The whole `<g>` is the target: circle, message pill, branch pill and ref
labels. The `HEAD` pill is painted in a separate pass above all nodes, so it
gets `pointer-events: none` when selection is active and never blocks a commit
underneath it.

The `<svg>` currently has `role="img"`, which hides its children from
assistive technology. With `onCommitSelect` active it becomes `role="group"`,
keeping the "Commit graph" label. Unit and e2e tests that find an interactive
graph by the `img` role need updating.

### Click vs. drag

Today `handlePointerDown` captures the pointer on the viewport immediately.
In Chromium 149, using a minimal page with the same structure:

| Capture on press | Plain click on a node | Drag within a node |
| --- | --- | --- |
| Yes (today) | click goes to the viewport, not the node | click goes to the viewport |
| No | click reaches the node | click also reaches the node |

So neither always nor never capturing works. Instead:

1. `pointerdown` records the origin only: no capture, no dragging state.
2. Once `pointermove` is more than 4 screen pixels from the origin, panning
   starts: capture the pointer and set the dragging state.
3. A press released before that is a click and reaches the node. A drag has
   captured the pointer by release, so its click goes to the viewport.
4. If the pointer leaves the viewport before panning starts, the recorded
   origin is cleared. Otherwise a release outside would go unseen, and the
   graph would start panning on the next hover.

This applies to every interactive graph. The dragging class now appears after
the first qualifying move, not on press, so the existing test for it changes.

## 3. `CommitDetailPopover`

`src/components/CommitDetailPopover/CommitDetailPopover.tsx`:

```ts
interface CommitDetailPopoverProps {
  isOpen: boolean
  /** Viewport point to open beside. */
  anchor: { x: number; y: number }
  onClose: () => void
  commit: Commit
  changes: CommitFileChange[]
  /** Resolved parent commits, first parent first. */
  parents: Commit[]
  refs: GraphLabel[]
}
```

### Shell

It uses the browser's Popover API (`popover="auto"`), not the `Modal`
component. `Modal` is a centered, page-blocking dialog, which suits editing a
file. Here the player is glancing at a commit and then returning to the graph
or terminal. The native popover provides:

- **One at a time.** Opening one closes any other, including across the
  separate graphs in the dev gallery.
- **Closing on an outside click or Escape.** The click still does its normal
  job: another commit opens that commit, and the terminal takes focus.
- **No clipping.** It renders in the top layer, above the panels'
  `overflow: hidden`.

This was checked in Chromium 149 together with the click/drag rules above,
including the closing animation and focus returning to the commit on Escape.

The element has `role="dialog"`, is labelled by its title, and has
`tabIndex={-1}`. It receives focus on opening. `onClose` is driven by the
native `toggle` event, so every way of closing updates React state. There is
no backdrop and the page is not dimmed.

### Position

A pure function, `placePopover(anchor, size, viewport)`, returns `left` and
`top`:

- Prefer below and to the right of the anchor, with an 8px gap.
- Flip to the left or above when that side does not fit.
- Finally clamp to stay 8px inside the viewport. On a phone this effectively
  centers it.

It is about `22rem` wide, capped at the viewport width minus the margins, and
at most `70vh` tall, scrolling inside. Expanding the details makes it taller, so
a size change re-clamps the current position. It moves only as far as needed to
stay on screen and never flips sides while open. It closes when the window is
resized or the page scrolls, because its anchor would no longer line up.
Scrolling inside the popover does not close it.

### Animation

It fades and scales from 0.95 over 180ms in both directions, the timing the
`Modal` already uses, with `transform-origin` at the anchor so it grows out of
the commit. As in `Modal.css`, closing uses `allow-discrete` transitions on
`display` and `overlay`, and `prefers-reduced-motion` reduces it to 1ms.

### Look

It uses existing tokens only: `--color-surface`, `--color-border`, `--space-*`,
`--font-ui` for text, and `--font-code` for hashes, paths and ref names. It
shares the `Modal`'s corner radius and shadow, and works in both themes. The
details section matches the command reference sections. Icon buttons are inline
SVGs in the style of `CommandReferenceToggle`, each with an `aria-label` and
`title`.

### Content

Every value has a visible label.

- **Header:** a small "Commit message" label above the message, which is the
  title, with a close (×) icon button at the top right. The header stays in
  view when the content scrolls.
- **Commit hash:** the full id with a copy icon button beside it.
- **Changed files:** each row has the path and a visible word (Added /
  Modified / Deleted), so meaning never depends on color alone. With no
  changes it reads "No files changed."
- **Merge note:** for a commit with two or more parents, a line above the
  list: "Compared with the first parent, <message>."
- **Details:** a native `<details>`, closed initially, containing:
  - **Parent commit** or **Parent commits**: the message of each, with its id
    labelled "Hash". A root commit reads "None. This is the first commit."
  - **Pointing here**: each ref's name and kind (Branch, Remote branch, Tag).
    `HEAD` is described as "Your current position". With none it reads "No branches or tags point here."

Parents are plain text, not links to another commit.

### Copying the hash

The button, labelled "Copy commit hash", writes the full id with
`navigator.clipboard.writeText`. The full id is what `checkout`, `reset`,
`revert`, `cherry-pick` and `tag` accept in this app; shortened ids are not
recognized.

- **Success:** the icon becomes a check and the label "Copied" for two
  seconds, announced through a polite live region.
- **Failure** (permission denied or clipboard unavailable): it shows "Couldn't
  copy. Select the hash to copy it." The hash is always selectable text.

The popover stays open after copying. Clicking the terminal closes it and
focuses the input, ready to paste.

### Close button placement

The existing `Modal` has its × at the top left. It moves to the top right so
the file editor and this popover match: title on the left, × on the right, on
one row. This is a CSS change only. The button stays first in the DOM, so
keyboard order and the dialog's initial focus do not change.

## 4. `InspectableCommitGraph`

`src/components/InspectableCommitGraph/InspectableCommitGraph.tsx` takes only
`repoState`. It renders `<CommitGraph interactive onCommitSelect>` and the
popover, and holds the selected commit and anchor. The three pages swap their
`CommitGraph` for it and need no state of their own.

- It derives `changes` with `diffCommit`, and `refs` by filtering
  `computeGraphLayout(repoState).labels`, so refs always match the graph.
- The selection and the open flag are separate state. Closing clears only the
  flag, so content stays in place during the close animation.
- The popover content is keyed by a counter incremented on each open, which
  collapses the details and clears any "Copied" state.
- **Clicking the commit that is already open closes it.** The browser closes
  the popover before the node's `click` fires, which would then reopen it. The
  wrapper therefore notes which commit was open at `pointerdown` and ignores
  the click if it is the same one.
- If the selected commit is no longer in `repoState.commits` (for example,
  after a reset), no popover is rendered.

## Testing

- **`diffCommit`:** added, modified, deleted and unchanged files; empty-file
  content; root commit; sorting; unknown id; a merge whose parents differ,
  proving the second is ignored.
- **`CommitGraph`:** click, Enter and Space report the right id and anchor; no
  button semantics without the prop or without `interactive`; movement under
  4px does not pan and movement over it does; leaving before the threshold
  cancels.
- **`placePopover`:** default side, each flip, and clamping on a small
  viewport.
- **`CommitDetailPopover`:** labels and basic info visible; details closed
  initially; root, merge, no-changes and no-refs cases; close button; copy
  success and failure. If jsdom lacks `showPopover`/`hidePopover`,
  `src/test/setup.ts` gets a small stand-in, as it has for `<dialog>`.
- **`InspectableCommitGraph`:** opens for the chosen commit; details collapse
  again on reopening; survives the commit disappearing.
- **Playwright (`/playground`, required because jsdom reproduces neither
  capture nor native dismissal):**
  - a click opens the popover near the commit and inside the viewport
  - a drag that starts and ends on a commit pans without opening it
  - another commit replaces it, and the same commit or an outside click
    closes it
  - keyboard opening works, and Escape returns focus to the commit
  - a copied hash pasted into the terminal works with `git checkout`
- **Manual check:** the file editor's close button at desktop and mobile
  widths, light and dark themes, the animation both ways, reduced
  motion, the mobile Graph tab with touch, and tabbing to a commit that is
  panned out of view.

## Non-goals

- File contents or line-level diffs.
- Moving between commits from inside the popover.
- Showing the commit date: lesson fixtures use invented timestamps.
- Accepting shortened hashes in commands.
- Changes to `Modal` or the file editor beyond the close button's position.
- Changes to `WhatIsGitPage` or to the existing `diff` operation.
