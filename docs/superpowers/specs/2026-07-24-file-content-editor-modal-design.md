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

## Core design decision: a small reusable `Modal` component built on native `<dialog>`

There is currently no modal primitive anywhere in the codebase (confirmed —
no `role="dialog"` usage exists). Since #45 explicitly depends on this
issue for "the shared modal shell," this issue should introduce a generic,
content-agnostic `src/components/Modal/Modal.tsx` rather than building
modal chrome bespoke to the file editor.

**Resolved (2026-07-24): built on the native HTML `<dialog>` element**,
using `dialogRef.current.showModal()`/`.close()` rather than hand-rolled
overlay + focus-trap logic. This was chosen specifically to keep the
implementation simple, per the product decision that this should be "just
a big text area within a modal with a close button, no extra tooling or
features":

- The browser gives Escape-to-close, focus trapping while open, and
  restoring focus to the trigger element on close **for free** — no
  hand-rolled `keydown`/`Tab` cycling code, no dependency needed.
- `showModal()` renders `<dialog>` in the browser's top layer, so it can
  never be clipped or mis-positioned by an ancestor's `overflow`/`z-index`/
  `transform` — this was checked empirically (`FileExplorer.css` uses
  `overflow: hidden`, `ResizablePanels.css` uses `overflow: auto`, neither
  has a `transform`, so a `position: fixed` approach would in fact have
  been fine too — but `<dialog>` makes the question moot entirely rather
  than relying on that continuing to hold as the CSS evolves).
- Clicking the built-in backdrop (`::backdrop` pseudo-element) does *not*
  close a native `<dialog>` by default — that needs a small explicit
  click handler comparing `event.target` against the dialog element itself,
  the one bit of custom wiring still needed.

### Open/close animation (added 2026-07-24, per product direction)

No sudden pop-in/pop-out — the modal and its backdrop should animate open
and closed with a small, simple, "cute" transition rather than appearing/
disappearing instantly.

- **Effect**: fade + slight scale — opacity `0 -> 1` and `scale(0.95) ->
  scale(1)` on the dialog panel, opacity `0 -> 1` on the `::backdrop`.
  Short duration (~160-200ms), `ease-out` on the way in, a touch springier
  (e.g. a small overshoot via `cubic-bezier`) is fine for "cute" but should
  stay subtle — this is chrome around a text editor, not the main event.
- **Mechanism**: native `<dialog>` normally shows/hides via the `display`
  and `open` attribute toggling *instantly* (no transition runs on `display:
  none <-> block` by default), so animating it needs modern CSS support:
  `@starting-style` (defines the "from" state for the entry transition) and
  `transition-behavior: allow-discrete` (lets a transition run across the
  `display`/`overlay` discrete property change). Both ship in current
  Chrome/Edge/Safari/Firefox — reasonable to rely on since nothing in this
  repo commits to legacy-browser support today (no browserslist config,
  no polyfills anywhere).
- **Exit animation is the fiddly part**: calling `.close()` removes the
  dialog from the top layer *immediately*, which would cut a closing
  animation short. Handling this cleanly needs `Modal` to intercept close
  requests (Escape/backdrop/close-button/`onClose`-caller), add a
  `data-closing` class that kicks off the exit transition, and only call
  the real `dialogRef.current.close()` after the transition ends
  (`transitionend`, or a `setTimeout` matching the duration as a fallback
  for the rare case the transition doesn't fire, e.g. `prefers-reduced-motion`
  stripping it down to 0ms). `isOpen` becoming `false` triggers this
  intercepted-close path rather than calling `.close()` directly.
- **`prefers-reduced-motion`**: respect it — collapse the transition
  duration to ~0 (instant open/close) rather than disabling the feature
  outright, consistent with how `HomePage`'s existing animated background
  graph already handles `prefers-reduced-motion`.

```tsx
interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}
```

- Mounts a `<dialog>` unconditionally; a `useEffect` calls `showModal()`/
  `close()` as `isOpen` changes, keeping React (not the DOM) the source of
  truth for open/closed state.
- `aria-labelledby` wired to a heading built from `title` (native `<dialog>`
  already gets an implicit modal role from the browser, so no explicit
  `role="dialog"`/`aria-modal` attributes are needed).
- A close button rendered top-left inside the dialog, matching a Windows
  Explorer window's chrome — this is the only visual "furniture" `Modal`
  itself renders; everything else is `children`.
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
  <button className="btn btn-primary" onClick={handleSaveEditor}>Save</button>
</Modal>
```

**Resolved (2026-07-24) — close semantics:**
- The `Modal`'s own top-left close button, Escape, and backdrop click all
  route to `onClose` (→ `handleCancelEditor`), which discards any unsaved
  textarea edits with **no confirmation prompt** — a deliberate product
  decision, not an oversight (see below).
- A single **Save** button (not "Save" + "Cancel") saves the content via
  `handleSaveEditor` (calls `onWorkingDirectoryChange`) and closes the
  modal in one action. There is no separate Cancel button — closing via
  any of the three dismiss paths above already discards, making a
  redundant Cancel button unnecessary next to the close button.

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

- `Modal` itself: isolated RTL tests — `showModal()`/`close()` called as
  `isOpen` changes, Escape closes (native `<dialog>` `cancel` event ->
  `onClose`), backdrop click closes (via the explicit `event.target`
  check), close button closes.
- `FileExplorer`: existing edit-flow tests (double-click opens, Save
  behavior) continue to pass unchanged in *behavior*, but should be updated
  to query through the dialog (`getByRole('dialog')`, which `<dialog>`
  exposes natively) rather than assuming inline DOM placement. Note:
  jsdom's `<dialog>` support (`showModal`/`close`/`open` property) should be
  double-checked against the project's jsdom version during implementation
  — if gaps exist, `HTMLDialogElement.prototype.showModal` may need a
  test-setup polyfill/mock in `src/test/setup.ts`.

## Decisions (resolved 2026-07-24)

1. **Focus-trap implementation**: use the native `<dialog>` element's
   `showModal()` instead of hand-rolling a focus trap or adding a
   dependency — the browser provides trapping, Escape-to-close, and
   focus-restore-on-close for free. Chosen per explicit product direction
   to keep this simple (no extra tooling beyond a big textarea in a modal
   with a close button).
2. **Portal vs. in-place render**: checked empirically — no ancestor
   (`FileExplorer.css`, `ResizablePanels.css`) uses `transform`, only
   `overflow: hidden`/`auto`, so a `position: fixed` modal would not have
   been clipped. Moot regardless: `<dialog>`'s `showModal()` renders in the
   browser's top layer, immune to ancestor overflow/z-index/transform by
   construction, so no portal is needed.
3. **Close semantics**: one **Save** button (saves and closes, no separate
   Cancel). The modal's own close button (rendered top-left, matching a
   Windows Explorer window) plus Escape plus backdrop-click all discard
   unsaved edits with no confirmation prompt — explicit product decision,
   not a gap.
