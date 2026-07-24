# File Content Editor Modal Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace `FileExplorer`'s cramped in-pane inline file editor with a modal dialog, built on a new generic, reusable `Modal` component.

**Architecture:** `Modal` wraps the native HTML `<dialog>` element (`showModal()`/`close()`), controlled entirely by an `isOpen` boolean prop — no hand-rolled focus trap, no portal, no dependency. `FileExplorer`'s existing `editingFilePath`/`editingContent` state is unchanged; only the JSX that renders the editor moves from an inline conditional branch into `Modal`'s `children`.

**Tech Stack:** React 19 + TypeScript (strict), Vitest + React Testing Library + `@testing-library/user-event`, plain CSS (design-token custom properties from `src/index.css`), native HTML `<dialog>` (no new npm dependency).

## Global Constraints

- No git-engine or command-parser changes — this is a UI-only change to `FileExplorer` and a new standalone `Modal` component.
- No new dependency — the modal is built on native `<dialog>`, not a UI library.
- `Modal`'s `children` stay fully opaque (`React.ReactNode`) — `Modal` itself knows nothing about files, editors, or diffs (issue #45 reuses this same component later).
- Single **Save** button in the file editor — no separate Cancel button. The modal's own close button (top-left), Escape, and backdrop click all discard unsaved edits with **no confirmation prompt**.
- Modal open/close must animate (fade + slight scale, ~160-200ms, ease-out) — never an instant pop-in/pop-out — implemented via CSS `@starting-style` + `transition-behavior: allow-discrete`, respecting `prefers-reduced-motion` (collapse to ~instant, don't disable the rule entirely).
- Reuse the existing design-token custom properties (`src/index.css`: `--color-*`, `--space-*`, `--font-*`) and the existing `.btn`/`.btn-primary` button classes where applicable — no hardcoded colors/spacing.
- Design spec: `docs/superpowers/specs/2026-07-24-file-content-editor-modal-design.md`. Issue: #44.

---

### Task 1: `Modal` component (native `<dialog>`, jsdom test polyfill, tests)

**Files:**
- Create: `src/components/Modal/Modal.tsx`
- Create: `src/components/Modal/Modal.css`
- Create: `src/components/Modal/Modal.test.tsx`
- Modify: `src/test/setup.ts`

**Interfaces:**
- Produces: `Modal`, default export from `src/components/Modal/Modal.tsx`, props:
  ```ts
  interface ModalProps {
    isOpen: boolean
    onClose: () => void
    title: string
    children: React.ReactNode
  }
  ```
  Renders a `<dialog>` with implicit ARIA role `dialog`, accessible name equal to `title` (via `aria-labelledby`). Calling `.close()` on the underlying `<dialog>` (via the close button, a backdrop click, or a native Escape-triggered close in a real browser) invokes `onClose()`. The `<dialog>` node is always mounted; whether it is showing is driven purely by the `isOpen` prop.

**Background — why a jsdom polyfill is needed:** this project's jsdom (`jsdom@29.1.1`, confirmed via `node -e "require('jsdom')..."`) implements the `HTMLDialogElement` constructor and its `open` property (which correctly reflects the `open` attribute), but does **not** implement `showModal()`/`close()` — calling either throws `TypeError: ... is not a function`. Separately, Vitest's config (`vite.config.ts`) does not enable CSS processing for tests, so real stylesheets never apply during a test run regardless of what `Modal.css` contains — `display: none` must be toggled with an **inline style** in the polyfill for RTL's accessibility-tree-based queries (`getByRole`, `getByLabelText`, etc., which do inspect inline styles) to correctly treat a closed dialog as not-in-the-document.

- [ ] **Step 1: Write the failing polyfill + component test**

Create `src/components/Modal/Modal.test.tsx`:

```tsx
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Modal from './Modal'

describe('Modal', () => {
  it('is not in the document when isOpen is false', () => {
    render(
      <Modal isOpen={false} onClose={() => {}} title="Test modal">
        <p>Content</p>
      </Modal>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders as a dialog with the given accessible name when open', () => {
    render(
      <Modal isOpen onClose={() => {}} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )

    expect(screen.getByRole('dialog', { name: 'Editing a.txt' })).toBeInTheDocument()
    expect(screen.getByText('Content')).toBeInTheDocument()
  })

  it('calls onClose when the close button is clicked', async () => {
    const user = userEvent.setup()
    const handleClose = vi.fn()
    render(
      <Modal isOpen onClose={handleClose} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )

    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(handleClose).toHaveBeenCalledTimes(1)
  })

  it('calls onClose when the backdrop (the dialog element itself) is clicked', () => {
    const handleClose = vi.fn()
    render(
      <Modal isOpen onClose={handleClose} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )

    fireEvent.click(screen.getByRole('dialog'))

    expect(handleClose).toHaveBeenCalledTimes(1)
  })

  it('does not call onClose when clicking inside the modal content', async () => {
    const user = userEvent.setup()
    const handleClose = vi.fn()
    render(
      <Modal isOpen onClose={handleClose} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )

    await user.click(screen.getByText('Content'))

    expect(handleClose).not.toHaveBeenCalled()
  })

  it('closes when the isOpen prop flips to false', () => {
    const { rerender } = render(
      <Modal isOpen onClose={() => {}} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    rerender(
      <Modal isOpen={false} onClose={() => {}} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/components/Modal/Modal.test.tsx`
Expected: FAIL — `Cannot find module './Modal'` (the component doesn't exist yet).

- [ ] **Step 3: Add the jsdom `<dialog>` polyfill to test setup**

Modify `src/test/setup.ts` (currently just one import line) to:

```ts
import '@testing-library/jest-dom/vitest'

// jsdom implements the HTMLDialogElement constructor and its `open` property
// (which correctly reflects the `open` attribute) but not `showModal()`/
// `close()`. Vitest also doesn't process real stylesheets during tests, so
// `display: none` must be toggled here via an inline style for RTL's
// accessibility-tree queries (getByRole/getByLabelText) to correctly treat a
// closed dialog as absent, matching real-browser UA-stylesheet behavior.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true
    this.style.display = ''
  }
}

if (!HTMLDialogElement.prototype.close) {
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    const wasOpen = this.open
    this.open = false
    this.style.display = 'none'
    if (wasOpen) this.dispatchEvent(new Event('close'))
  }
}
```

- [ ] **Step 4: Implement `Modal`**

Create `src/components/Modal/Modal.tsx`:

```tsx
import { useEffect, useId, useRef } from 'react'
import './Modal.css'

interface ModalProps {
  isOpen: boolean
  onClose: () => void
  title: string
  children: React.ReactNode
}

function Modal({ isOpen, onClose, title, children }: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (isOpen) {
      dialog.showModal()
    } else {
      dialog.close()
    }
  }, [isOpen])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    function handleNativeClose() {
      onClose()
    }
    dialog.addEventListener('close', handleNativeClose)
    return () => dialog.removeEventListener('close', handleNativeClose)
  }, [onClose])

  function handleDialogClick(event: React.MouseEvent<HTMLDialogElement>) {
    if (event.target === dialogRef.current) {
      dialogRef.current?.close()
    }
  }

  return (
    <dialog ref={dialogRef} className="modal" aria-labelledby={titleId} onClick={handleDialogClick}>
      <div className="modal-panel">
        <button
          type="button"
          className="modal-close-button"
          aria-label="Close"
          onClick={() => dialogRef.current?.close()}
        >
          &times;
        </button>
        <h2 id={titleId} className="modal-title">
          {title}
        </h2>
        <div className="modal-body">{children}</div>
      </div>
    </dialog>
  )
}

export default Modal
```

- [ ] **Step 5: Run the test to verify it passes**

Run: `npx vitest run src/components/Modal/Modal.test.tsx`
Expected: PASS (all 6 tests)

- [ ] **Step 6: Add `Modal.css` (sizing, chrome, and the open/close animation)**

Create `src/components/Modal/Modal.css`:

```css
.modal {
  border: none;
  padding: 0;
  border-radius: 0.75rem;
  width: min(80vw, 60rem);
  height: min(80vh, 42rem);
  color: var(--color-text);
  background: var(--color-surface);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.25);

  opacity: 0;
  transform: scale(0.95);
  transition:
    opacity 180ms ease-out,
    transform 180ms ease-out,
    overlay 180ms ease-out allow-discrete,
    display 180ms ease-out allow-discrete;
}

.modal[open] {
  opacity: 1;
  transform: scale(1);
}

@starting-style {
  .modal[open] {
    opacity: 0;
    transform: scale(0.95);
  }
}

.modal::backdrop {
  background: rgb(15 13 10 / 0);
  transition:
    background-color 180ms ease-out,
    overlay 180ms ease-out allow-discrete,
    display 180ms ease-out allow-discrete;
}

.modal[open]::backdrop {
  background: rgb(15 13 10 / 0.5);
}

@starting-style {
  .modal[open]::backdrop {
    background: rgb(15 13 10 / 0);
  }
}

@media (prefers-reduced-motion: reduce) {
  .modal,
  .modal::backdrop {
    transition-duration: 1ms;
  }
}

.modal-panel {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  padding: var(--space-4);
  gap: var(--space-2);
}

.modal-close-button {
  align-self: flex-start;
  background: none;
  border: none;
  font-size: 1.25rem;
  line-height: 1;
  cursor: pointer;
  color: var(--color-text-muted);
  padding: var(--space-1) var(--space-2);
  border-radius: 0.25rem;
}

.modal-close-button:hover {
  color: var(--color-text);
  background: var(--color-bg);
}

.modal-title {
  margin: 0;
  font-size: 1rem;
  font-family: var(--font-code);
  color: var(--color-text-muted);
}

.modal-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
```

- [ ] **Step 7: Run the full test suite to check for regressions**

Run: `npx vitest run`
Expected: PASS — no existing test should be affected by this task (nothing else imports `Modal` yet).

- [ ] **Step 8: Commit**

```bash
git add src/components/Modal src/test/setup.ts
git commit -m "feat: add reusable Modal component built on native <dialog>"
```

**Note (test coverage gap, not a defect):** Escape-to-close is provided by the real browser's native `<dialog>`/`showModal()` behavior and is not something the jsdom polyfill above reproduces (the polyfill only stands in for `showModal()`/`close()`/the `close` event — it doesn't wire up any keyboard handling). This is not unit-testable in this project's Vitest/jsdom environment; real coverage for it would come from a Playwright e2e test (issue #29) driving an actual browser. Confirm Escape-to-close manually in Task 3 below.

---

### Task 2: Integrate `Modal` into `FileExplorer`'s content editor

**Files:**
- Modify: `src/components/FileExplorer/FileExplorer.tsx`
- Modify: `src/components/FileExplorer/FileExplorer.css`
- Modify: `src/components/FileExplorer/FileExplorer.test.tsx`

**Interfaces:**
- Consumes: `Modal` from `../Modal/Modal` (`{ isOpen, onClose, title, children }`, as produced in Task 1).
- No change to `FileExplorerProps` — still just `{ workingDirectory, onWorkingDirectoryChange, readOnly? }`.

**Current state (for context — already read in full during planning):** `FileExplorer.tsx` lines 240-256 currently render the inline editor as one branch of a ternary (`editingFilePath !== null ? <editor> : <listing>`), with a visible `<label htmlFor={editorInputId}>Editing {editingFilePath}</label>` immediately above the `<textarea>`, and two buttons: `Save` (calls `handleSaveEditor`) and `Cancel` (calls `handleCancelEditor`). `handleSaveEditor`/`handleCancelEditor` (lines 171-181) both already set `editingFilePath`/`editingContent` back to their closed state — nothing about their bodies needs to change.

- [ ] **Step 1: Write the failing tests for the new modal-based editor**

In `src/components/FileExplorer/FileExplorer.test.tsx`, replace the existing `'discards changes and returns to the listing on Cancel'` test (lines 254-267) — since there is no longer a Cancel button — with:

```tsx
  it('discards changes when the modal is dismissed via the Close button', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <FileExplorer workingDirectory={{ 'a.txt': 'old' }} onWorkingDirectoryChange={handleChange} />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'a.txt' }))
    await user.type(screen.getByLabelText('Editing a.txt'), ' more')
    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(handleChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
```

No other existing test in the `'FileExplorer content editor'` or `'FileExplorer live sync...'` blocks needs to change — they query the editor via `getByLabelText('Editing a.txt')` and the `Save` button by name, both of which remain valid once the textarea carries an `aria-label` (Step 3 below) instead of a `<label>` element.

- [ ] **Step 2: Run the tests to verify the new one fails**

Run: `npx vitest run src/components/FileExplorer/FileExplorer.test.tsx`
Expected: FAIL on the new test — `Unable to find role="button" and name "Close"` (no such button exists yet), since the component hasn't been changed.

- [ ] **Step 3: Replace the inline editor with `Modal` in `FileExplorer.tsx`**

Add the import at the top of `src/components/FileExplorer/FileExplorer.tsx` (alongside the existing imports):

```tsx
import Modal from '../Modal/Modal'
```

Replace the entire ternary block, from the line right after the closing `</nav>` down to the line right before the component's final `</div>` — i.e. everything currently at lines 240-339 of `FileExplorer.tsx`:

```tsx
      {editingFilePath !== null ? (
        <div className="file-explorer-editor">
          <label htmlFor={editorInputId}>Editing {editingFilePath}</label>
          <textarea
            id={editorInputId}
            value={editingContent}
            onChange={(event) => setEditingContent(event.target.value)}
          />
          <div className="file-explorer-editor-actions">
            <button type="button" className="btn btn-primary" onClick={handleSaveEditor}>
              Save
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleCancelEditor}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <ul className="file-explorer-listing">
          {entries.length === 0 && creatingKind === null && (
            <li className="file-explorer-empty">This folder is empty.</li>
          )}
          {entries.map((entry) =>
            renamingPath === entry.path ? (
              <li key={entry.path}>
                <label htmlFor={renameInputId} className="sr-only">
                  Rename {entry.name}
                </label>
                <input
                  id={renameInputId}
                  autoFocus
                  value={renameDraft}
                  onChange={(event) => {
                    setRenameDraft(event.target.value)
                    setRenameError(null)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') confirmRename()
                    if (event.key === 'Escape') {
                      setRenamingPath(null)
                      setRenameError(null)
                    }
                  }}
                  onBlur={confirmRename}
                />
                {renameError && <p className="file-explorer-error">{renameError}</p>}
              </li>
            ) : (
              <li key={entry.path}>
                <button
                  type="button"
                  className={[
                    'file-explorer-entry',
                    entry.isFolder ? 'file-explorer-entry-folder' : 'file-explorer-entry-file',
                    selection?.path === entry.path ? 'file-explorer-entry-selected' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => setSelection({ path: entry.path, isFolder: entry.isFolder })}
                  onDoubleClick={() => {
                    if (entry.isFolder) {
                      navigateTo(entry.path)
                    } else if (!readOnly) {
                      openEditor(entry.path)
                    }
                  }}
                  onKeyDown={(event) => handleEntryKeyDown(event, entry)}
                >
                  {entry.name}
                </button>
              </li>
            ),
          )}
          {creatingKind && (
            <li>
              <label htmlFor={createInputId} className="sr-only">
                New {creatingKind} name
              </label>
              <input
                id={createInputId}
                autoFocus
                value={createDraft}
                onChange={(event) => {
                  setCreateDraft(event.target.value)
                  setCreateError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') confirmCreate()
                  if (event.key === 'Escape') {
                    setCreatingKind(null)
                    setCreateError(null)
                  }
                }}
                onBlur={confirmCreate}
              />
              {createError && <p className="file-explorer-error">{createError}</p>}
            </li>
          )}
        </ul>
      )}
```

with:

```tsx
      <Modal
        isOpen={editingFilePath !== null}
        onClose={handleCancelEditor}
        title={`Editing ${editingFilePath ?? ''}`}
      >
        <div className="file-explorer-editor">
          <textarea
            id={editorInputId}
            aria-label={`Editing ${editingFilePath ?? ''}`}
            value={editingContent}
            onChange={(event) => setEditingContent(event.target.value)}
          />
          <div className="file-explorer-editor-actions">
            <button type="button" className="btn btn-primary" onClick={handleSaveEditor}>
              Save
            </button>
          </div>
        </div>
      </Modal>
      <ul className="file-explorer-listing">
        {entries.length === 0 && creatingKind === null && (
          <li className="file-explorer-empty">This folder is empty.</li>
        )}
        {entries.map((entry) =>
          renamingPath === entry.path ? (
            <li key={entry.path}>
              <label htmlFor={renameInputId} className="sr-only">
                Rename {entry.name}
              </label>
              <input
                id={renameInputId}
                autoFocus
                value={renameDraft}
                onChange={(event) => {
                  setRenameDraft(event.target.value)
                  setRenameError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') confirmRename()
                  if (event.key === 'Escape') {
                    setRenamingPath(null)
                    setRenameError(null)
                  }
                }}
                onBlur={confirmRename}
              />
              {renameError && <p className="file-explorer-error">{renameError}</p>}
            </li>
          ) : (
            <li key={entry.path}>
              <button
                type="button"
                className={[
                  'file-explorer-entry',
                  entry.isFolder ? 'file-explorer-entry-folder' : 'file-explorer-entry-file',
                  selection?.path === entry.path ? 'file-explorer-entry-selected' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                onClick={() => setSelection({ path: entry.path, isFolder: entry.isFolder })}
                onDoubleClick={() => {
                  if (entry.isFolder) {
                    navigateTo(entry.path)
                  } else if (!readOnly) {
                    openEditor(entry.path)
                  }
                }}
                onKeyDown={(event) => handleEntryKeyDown(event, entry)}
              >
                {entry.name}
              </button>
            </li>
          ),
        )}
        {creatingKind && (
          <li>
            <label htmlFor={createInputId} className="sr-only">
              New {creatingKind} name
            </label>
            <input
              id={createInputId}
              autoFocus
              value={createDraft}
              onChange={(event) => {
                setCreateDraft(event.target.value)
                setCreateError(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') confirmCreate()
                if (event.key === 'Escape') {
                  setCreatingKind(null)
                  setCreateError(null)
                }
              }}
              onBlur={confirmCreate}
            />
            {createError && <p className="file-explorer-error">{createError}</p>}
          </li>
        )}
      </ul>
```

The listing `<ul>` is no longer inside a ternary branch — it always renders now (the `Modal` is an overlay on top of it, invisible via `display: none` while closed thanks to Task 1's polyfill / the real browser's default `<dialog>` styling, so there's no need to hide the listing while the editor is open).

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/components/FileExplorer/FileExplorer.test.tsx`
Expected: PASS (all tests, including the new Close-button test)

- [ ] **Step 5: Remove the now-unused editor-actions/Cancel-button CSS and confirm no leftover references**

`src/components/FileExplorer/FileExplorer.css` keeps `.file-explorer-editor`, `.file-explorer-editor label`, `.file-explorer-editor textarea`, and `.file-explorer-editor-actions` (all still used — the editor markup still exists, just nested inside `Modal` now instead of the old ternary branch). Nothing to delete here: `.file-explorer-editor label` no longer matches any element (the `<label>` element was removed in Step 3 in favor of `aria-label`), but leaving an unused CSS rule around when its sibling rules for the same block (`.file-explorer-editor`, `.file-explorer-editor textarea`) are still in active use is a minor, low-risk cleanup — remove just the `.file-explorer-editor label` rule (lines 121-125 in the original file) since it now targets nothing:

```css
.file-explorer-editor label {
  font-size: 0.8125rem;
  color: var(--color-text-muted);
  font-family: var(--font-code);
}
```

Delete this rule entirely from `FileExplorer.css`.

- [ ] **Step 6: Run the full test suite**

Run: `npx vitest run`
Expected: PASS — full suite green, no regressions in other components.

- [ ] **Step 7: Run the linter and type-check**

Run: `npm run lint && npx tsc -b --noEmit`
Expected: no errors (in particular, confirm there's no unused-import or unused-variable lint error for anything removed in Step 3, e.g. if `editorInputId`'s `useId()` call becomes unused — it isn't, since it's now the `textarea`'s `id`, unchanged).

- [ ] **Step 8: Commit**

```bash
git add src/components/FileExplorer/FileExplorer.tsx src/components/FileExplorer/FileExplorer.css src/components/FileExplorer/FileExplorer.test.tsx
git commit -m "feat: open FileExplorer's file editor in a Modal instead of inline"
```

---

### Task 3: Manual browser verification (animation, Escape, real-`<dialog>` behavior)

This task has no automated test — it exists because Task 1's jsdom polyfill only stands in for `showModal()`/`close()`, and cannot exercise real CSS transitions, `@starting-style`/`allow-discrete` behavior, or the browser's native Escape handling. Per this project's own standing rule for UI work ("start the dev server and use the feature in a browser before reporting the task as complete"), these must be checked by hand.

**Files:** none (verification only — record any follow-up fixes as new commits against the files touched in Tasks 1-2).

- [ ] **Step 1: Start the dev server**

Run: `npm run dev`
Expected: Vite prints a local URL (typically `http://localhost:5173`).

- [ ] **Step 2: Open the Playground and trigger the editor**

Navigate to `/playground`, create a file via the FileExplorer's "+ File" button, then double-click it.
Expected: the modal fades and scales in over ~150-200ms (no instant pop), the backdrop darkens with a matching fade, and the close button appears top-left with an "×" glyph.

- [ ] **Step 3: Check each dismiss path animates on the way out**

Try, one at a time (reloading between if state gets confusing): clicking the close button, clicking the backdrop (outside the panel), and pressing Escape.
Expected: each closes with a reverse fade/scale-out, not an instant disappearance. If any path pops instantly, check the following before treating it as a bug: confirm the browser being tested actually supports `@starting-style`/`transition-behavior: allow-discrete` (current Chrome/Edge/Safari/Firefox all do as of this writing) — an unsupported browser will simply skip the animation.

- [ ] **Step 4: Check the Save button closes with the same animation**

Type something in the editor, click Save.
Expected: modal closes with the same animated transition, and the typed content is reflected in the FileExplorer/Terminal (`git status`/`git diff`) afterward.

- [ ] **Step 5: Check `prefers-reduced-motion`**

In Chrome DevTools, open the Command Menu (Ctrl+Shift+P) → "Rendering" → "Emulate CSS media feature prefers-reduced-motion: reduce", then repeat Steps 2-3.
Expected: modal still opens/closes correctly, just without a perceptible animation (near-instant).

- [ ] **Step 6: If any step above revealed a bug, fix it and repeat this task**

Any CSS/JS fix goes in `src/components/Modal/Modal.css` or `Modal.tsx` from Task 1. Re-run `npx vitest run` after any such fix to confirm no regression, then commit:

```bash
git add src/components/Modal
git commit -m "fix: correct Modal open/close animation behavior found during manual verification"
```

(Skip this step's commit if nothing needed fixing.)
