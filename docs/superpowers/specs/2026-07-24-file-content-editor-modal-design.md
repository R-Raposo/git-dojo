# File Content Editor modal — design spec

Date: 2026-07-24
Issue: #44

## Summary

Replace `FileExplorer`'s current in-pane inline editor (the content area swaps
to a `<textarea>` in place of the folder listing — see
`src/components/FileExplorer/FileExplorer.tsx:240-256`) with a modal dialog,
so editing a file's content isn't constrained by the explorer's footprint.
This is purely a presentation change to the existing double-click-to-edit /
pencil-button entry points — no new state ownership, no controlled-component
contract change (`FileExplorer` still only calls `onWorkingDirectoryChange`),
no git-engine or command-parser changes.

## Non-goals

- No change to *what* triggers editing (double-click a file, pencil toolbar
  button with a file selected, F2/Enter keyboard paths already routing to
  `openEditor`) — only *where* the editing surface renders.
- No rich-text/syntax-highlighted editing. Same plain `<textarea>` as today,
  just in a bigger surface.
- No new git-engine/`RepoState` fields. The modal edits
  `workingDirectory[path]` exactly like the inline editor does today.
- Does not itself solve #45 (diff comparison modal), but its modal shell
  (overlay, focus trap, Escape-to-close, dismiss-on-backdrop-click) is built
  to be reused by that follow-up — see "Shared modal shell" below.

## Core design decision: a small reusable `Modal` component

There is currently no modal primitive anywhere in the codebase (confirmed —
no `role="dialog"` usage exists). Since #45 explicitly depends on this
issue for "the shared modal shell," this issue should introduce a generic,
content-agnostic `src/components/Modal/Modal.tsx` rather than building
modal chrome bespoke to the file editor:

```tsx
interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}
```

- Renders `null` when `isOpen` is false (no portal needed — CSS
  `position: fixed` overlay is sufficient given the app has no existing
  stacking-context/z-index system to conflict with; confirm during
  implementation that no ancestor establishes a stacking context that would
  clip a `fixed` child).
- `role="dialog" aria-modal="true" aria-labelledby` wired to a heading built
  from `title`.
- Escape key calls `onClose`.
- Focus is trapped within the modal while open and moved to the modal's
  first focusable element (or a close button) on open; returned to the
  triggering element (the file entry that was double-clicked) on close.
  This mirrors `FileExplorer`'s existing keyboard-navigable design ethos
  (see the component's existing F2/Enter handling).
- Clicking the backdrop closes the modal (same affordance as Escape/close
  button — no separate "unsaved changes" confirmation, per the "no new
  state model" non-goal below).
- `children` is fully opaque to `Modal` — it doesn't know about files,
  editors, or diffs. This is what makes it reusable by #45's two-pane diff
  view without dragging file-editing concerns into it.

## `FileExplorer` integration

`FileExplorer`'s existing editor state (`editingFilePath`, `editingContent`)
is unchanged in shape and ownership — only the JSX branch at
`FileExplorer.tsx:240-256` changes from an inline conditional render to:

```tsx
<Modal isOpen={editingFilePath !== null} onClose={handleCancelEditor} title={`Editing ${editingFilePath}`}>
  <textarea value={editingContent} onChange={...} />
  <div className="file-explorer-editor-actions">
    <button onClick={handleSaveEditor}>Save</button>
    <button onClick={handleCancelEditor}>Cancel</button>
  </div>
</Modal>
```

`handleSaveEditor`/`handleCancelEditor` are unchanged — they already call
`onWorkingDirectoryChange` and clear `editingFilePath`/`editingContent`,
which is exactly what closing the modal should do either way (Escape/
backdrop click routes to `handleCancelEditor`, matching today's Cancel
behavior — no autosave-on-dismiss).

Everything else about `FileExplorer` (toolbar, breadcrumb, folder listing,
create/rename/delete) is untouched — the acceptance criteria explicitly
scope this to the double-click-to-edit entry point only.

## Sizing / layout

The modal should be large relative to the viewport (e.g. ~70-80% width/height
capped at a max, per usual modal conventions) so it meaningfully improves on
the cramped inline textarea — exact sizing left to implementation using the
existing design-token system (`src/index.css` custom properties), not
hardcoded pixel values, consistent with how the rest of the app avoids
hardcoded sizing.

## Test coverage shape

- `Modal` itself: isolated RTL tests — opens/closes on `isOpen` prop, Escape
  closes, backdrop click closes, focus moves into the modal on open and
  back to the trigger on close, focus stays trapped (Tab from the last
  focusable element cycles to the first).
- `FileExplorer`: existing edit-flow tests (double-click opens, Save/Cancel
  behavior) continue to pass unchanged in *behavior*, but should be updated
  to query through the modal's dialog role rather than assuming inline DOM
  placement.

## Open questions

1. **Focus-trap implementation**: hand-roll (a `keydown` listener cycling
   `Tab`/`Shift+Tab` through `querySelectorAll` of focusable elements inside
   the modal ref) or pull in a small dependency? The project has zero UI
   dependencies beyond React itself (`package.json` — no headless-UI/Radix/
   Reach). Hand-rolling keeps that posture but is easy to get subtly wrong
   (elements added/removed while open, `tabindex="-1"` elements, etc.).
   Recommend hand-rolling a minimal version scoped to this app's actual
   modal contents (a textarea + two buttons; later two read-only panes for
   #45) rather than a fully general trap, but flagging the dependency
   question since it recurs for #45 too.
2. **Portal vs. in-place render**: is there any existing ancestor
   (`ResizablePanels`, `.file-explorer` itself) with `overflow: hidden` or a
   CSS `transform` that would clip or mis-position a `position: fixed`
   modal? Needs a quick empirical check in the browser during implementation
   — if so, `createPortal` to `document.body` is the fix and should be
   built into `Modal` from the start rather than retrofitted.
3. **Unsaved-changes confirmation**: acceptance criteria don't ask for a
   "discard changes?" prompt on Escape/backdrop-click when the textarea has
   been edited but not saved — today's inline Cancel button already discards
   silently, so the modal preserves that behavior by default. Worth a
   product call on whether that's still fine once editing feels more
   "committed to" in a modal — flagging rather than deciding.
