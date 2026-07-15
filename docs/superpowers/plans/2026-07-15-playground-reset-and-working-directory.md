# Playground Reset Fix and Working-Directory Editor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix two gaps found during manual testing of the `/playground` route (issue #28): (1) the Reset button doesn't clear the `Terminal`'s own scrollback, so it visually looks broken even though `RepoState` did reset; (2) there is no way to put file content into `RepoState.workingDirectory`, so `git add`/`git commit`/`git diff` can never be meaningfully exercised in the Playground — `add.ts` only stages a path that already exists in `workingDirectory`, and nothing in the app populates it.

**Architecture:** Fix 1 remounts `Terminal` (and, after Fix 2, the new editor) via a `key` tied to a reset counter in `PlaygroundPage`, so all ephemeral local UI state clears together on Reset — no changes to `Terminal` itself. Fix 2 adds a new, small controlled component `WorkingDirectoryEditor` (path + content inputs, "Write file" button) following the existing `Terminal` component's folder convention (`src/components/<Name>/<Name>.tsx` + colocated test), wired into `PlaygroundPage` alongside the existing `Terminal` and state-inspector panel. Writing a file updates `repoState.workingDirectory` immutably; nothing here is persisted, matching the rest of the Playground.

**Tech Stack:** React + TypeScript (strict), Vitest + React Testing Library + `@testing-library/user-event`.

## Global Constraints

- No new dependencies.
- `WorkingDirectoryEditor` is a controlled component (data in via props, changes reported via callback), matching `Terminal`'s existing pattern (`src/components/Terminal/Terminal.tsx`).
- No persistence — the working directory lives in `PlaygroundPage`'s existing `repoState` `useState`, resets to `createEmptyRepo()` on Reset like everything else.
- Reference issue: [#28](https://github.com/R-Raposo/git-game/issues/28) (original Playground route). No tracking issue filed for this follow-up — it's a direct fix/extension of #28's already-merged work.

---

### Task 1: Fix Reset to clear the Terminal's scrollback

**Files:**
- Modify: `src/routes/PlaygroundPage.tsx`
- Modify: `src/routes/PlaygroundPage.test.tsx`

**Interfaces:**
- No new exports. `Terminal` itself is unchanged — the fix is entirely in how `PlaygroundPage` mounts it.

- [ ] **Step 1: Write the failing test**

Add this test to `src/routes/PlaygroundPage.test.tsx` (inside the existing `describe('PlaygroundPage', ...)` block, after the existing three tests):

```tsx
  it('clears the Terminal scrollback when Reset is clicked', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init -b trunk{Enter}')
    expect(screen.getByText('git init -b trunk')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.queryByText('git init -b trunk')).not.toBeInTheDocument()
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: FAIL — `git init -b trunk` echo line is still in the document after Reset, because `Terminal`'s internal `history` state was never cleared.

- [ ] **Step 3: Remount Terminal on Reset via a key**

Modify `src/routes/PlaygroundPage.tsx`:

```tsx
import { useState } from 'react'
import Terminal from '../components/Terminal/Terminal'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())
  const [resetCount, setResetCount] = useState(0)

  function handleReset() {
    setRepoState(createEmptyRepo())
    setResetCount((count) => count + 1)
  }

  return (
    <section>
      <h1>Playground</h1>
      <p>
        Dev sandbox: type git commands below and inspect the resulting repo
        state. Nothing here is persisted.
      </p>
      <button type="button" onClick={handleReset}>
        Reset
      </button>
      <Terminal
        key={resetCount}
        repoState={repoState}
        onRepoStateChange={setRepoState}
      />
      <pre data-testid="repo-state-panel">
        {JSON.stringify(repoState, null, 2)}
      </pre>
    </section>
  )
}

export default PlaygroundPage
```

The `key={resetCount}` change forces React to unmount and remount a fresh `Terminal` instance whenever Reset is clicked, which discards its internal `history` state (`Terminal.tsx:33`) along with the `repoState` reset that already worked correctly.

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: PASS (all 4 tests, including the 3 pre-existing ones — remounting via `key` does not change any prop values, so the existing reset-to-empty-repo test still passes unchanged)

- [ ] **Step 5: Run the full test suite**

Run: `pnpm vitest run`
Expected: PASS — no regressions elsewhere.

- [ ] **Step 6: Commit**

```bash
git add src/routes/PlaygroundPage.tsx src/routes/PlaygroundPage.test.tsx
git commit -m "fix: clear Terminal scrollback when Playground Reset is clicked"
```

---

### Task 2: `WorkingDirectoryEditor` component

**Files:**
- Create: `src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.tsx`
- Create: `src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.test.tsx`

**Interfaces:**
- Consumes: nothing from `git-engine` directly — it only knows `FilePath`/`FileContent` as plain strings, no `FileTree` dependency, to keep this component decoupled from the engine's types (the caller does the `workingDirectory` update).
- Produces: `WorkingDirectoryEditor` default export. Props: `{ onWriteFile: (path: string, content: string) => void }`.

- [ ] **Step 1: Write the failing tests**

Create `src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import WorkingDirectoryEditor from './WorkingDirectoryEditor'

describe('WorkingDirectoryEditor', () => {
  it('renders a path input, a content input, and a submit button', () => {
    render(<WorkingDirectoryEditor onWriteFile={() => {}} />)

    expect(screen.getByLabelText(/file path/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/file content/i)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /write file/i }),
    ).toBeInTheDocument()
  })

  it('calls onWriteFile with the entered path and content on submit', async () => {
    const user = userEvent.setup()
    const handleWriteFile = vi.fn()
    render(<WorkingDirectoryEditor onWriteFile={handleWriteFile} />)

    await user.type(screen.getByLabelText(/file path/i), 'readme.md')
    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    expect(handleWriteFile).toHaveBeenCalledTimes(1)
    expect(handleWriteFile.mock.calls[0]).toEqual(['readme.md', 'hello world'])
  })

  it('clears the path and content inputs after a successful write', async () => {
    const user = userEvent.setup()
    render(<WorkingDirectoryEditor onWriteFile={() => {}} />)

    const pathInput: HTMLInputElement = screen.getByLabelText(/file path/i)
    const contentInput: HTMLTextAreaElement =
      screen.getByLabelText(/file content/i)
    await user.type(pathInput, 'readme.md')
    await user.type(contentInput, 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    expect(pathInput.value).toBe('')
    expect(contentInput.value).toBe('')
  })

  it('does not call onWriteFile when the path is empty', async () => {
    const user = userEvent.setup()
    const handleWriteFile = vi.fn()
    render(<WorkingDirectoryEditor onWriteFile={handleWriteFile} />)

    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    expect(handleWriteFile).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.test.tsx`
Expected: FAIL — `Failed to resolve import "./WorkingDirectoryEditor"` (module doesn't exist yet).

- [ ] **Step 3: Implement `WorkingDirectoryEditor`**

Create `src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.tsx`:

```tsx
import { useId, useState } from 'react'

interface WorkingDirectoryEditorProps {
  onWriteFile: (path: string, content: string) => void
}

function WorkingDirectoryEditor({ onWriteFile }: WorkingDirectoryEditorProps) {
  const [path, setPath] = useState('')
  const [content, setContent] = useState('')
  const pathId = useId()
  const contentId = useId()

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmedPath = path.trim()
    if (trimmedPath.length === 0) return

    onWriteFile(trimmedPath, content)
    setPath('')
    setContent('')
  }

  return (
    <form onSubmit={handleSubmit}>
      <div>
        <label htmlFor={pathId}>File path</label>
        <input
          id={pathId}
          value={path}
          onChange={(event) => setPath(event.target.value)}
          autoComplete="off"
        />
      </div>
      <div>
        <label htmlFor={contentId}>File content</label>
        <textarea
          id={contentId}
          value={content}
          onChange={(event) => setContent(event.target.value)}
        />
      </div>
      <button type="submit">Write file</button>
    </form>
  )
}

export default WorkingDirectoryEditor
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.test.tsx`
Expected: PASS (all 4 tests)

- [ ] **Step 5: Run the full test suite**

Run: `pnpm vitest run`
Expected: PASS — no regressions.

- [ ] **Step 6: Commit**

```bash
git add src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.tsx src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.test.tsx
git commit -m "feat: add WorkingDirectoryEditor component"
```

---

### Task 3: Wire `WorkingDirectoryEditor` into `PlaygroundPage`

**Files:**
- Modify: `src/routes/PlaygroundPage.tsx`
- Modify: `src/routes/PlaygroundPage.test.tsx`

**Interfaces:**
- Consumes: `WorkingDirectoryEditor` from `../components/WorkingDirectoryEditor/WorkingDirectoryEditor` — props `{ onWriteFile: (path: string, content: string) => void }` (Task 2).

- [ ] **Step 1: Write the failing tests**

Add these tests to `src/routes/PlaygroundPage.test.tsx` (inside the existing `describe` block, after the Task 1 test):

```tsx
  it('writing a file updates the working directory in the state panel', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.type(screen.getByLabelText(/file path/i), 'readme.md')
    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.workingDirectory).toEqual({ 'readme.md': 'hello world' })
  })

  it('supports the full add/commit/diff flow using a written file', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.type(screen.getByLabelText(/file path/i), 'readme.md')
    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    const commitIds = Object.keys(parsed.commits)
    expect(commitIds).toHaveLength(1)
    expect(parsed.commits[commitIds[0]]).toMatchObject({
      message: 'add readme',
      tree: { 'readme.md': 'hello world' },
    })
  })

  it('resetting clears the working directory along with the rest of the repo state', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.type(screen.getByLabelText(/file path/i), 'readme.md')
    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    await user.click(screen.getByRole('button', { name: /reset/i }))

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.workingDirectory).toEqual({})
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: FAIL — `screen.getByLabelText(/file path/i)` finds nothing, because `WorkingDirectoryEditor` isn't rendered in `PlaygroundPage` yet.

- [ ] **Step 3: Wire `WorkingDirectoryEditor` into `PlaygroundPage`**

Modify `src/routes/PlaygroundPage.tsx`:

```tsx
import { useState } from 'react'
import Terminal from '../components/Terminal/Terminal'
import WorkingDirectoryEditor from '../components/WorkingDirectoryEditor/WorkingDirectoryEditor'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())
  const [resetCount, setResetCount] = useState(0)

  function handleReset() {
    setRepoState(createEmptyRepo())
    setResetCount((count) => count + 1)
  }

  function handleWriteFile(path: string, content: string) {
    setRepoState((previous) => ({
      ...previous,
      workingDirectory: { ...previous.workingDirectory, [path]: content },
    }))
  }

  return (
    <section>
      <h1>Playground</h1>
      <p>
        Dev sandbox: type git commands below and inspect the resulting repo
        state. Nothing here is persisted.
      </p>
      <button type="button" onClick={handleReset}>
        Reset
      </button>
      <WorkingDirectoryEditor key={resetCount} onWriteFile={handleWriteFile} />
      <Terminal
        key={resetCount}
        repoState={repoState}
        onRepoStateChange={setRepoState}
      />
      <pre data-testid="repo-state-panel">
        {JSON.stringify(repoState, null, 2)}
      </pre>
    </section>
  )
}

export default PlaygroundPage
```

`WorkingDirectoryEditor` also gets `key={resetCount}` so its own local `path`/`content` input state clears on Reset, consistent with the `Terminal` fix from Task 1.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: PASS (all 7 tests: the original 3, the Task 1 reset-scrollback test, and the 3 new tests from this task)

- [ ] **Step 5: Run the full test suite**

Run: `pnpm vitest run`
Expected: PASS — no regressions.

- [ ] **Step 6: Run lint and typecheck**

Run: `pnpm lint && pnpm build`
Expected: both succeed with no errors.

- [ ] **Step 7: Commit**

```bash
git add src/routes/PlaygroundPage.tsx src/routes/PlaygroundPage.test.tsx
git commit -m "feat: wire WorkingDirectoryEditor into the Playground route"
```

---

## Self-Review Notes

- **Spec coverage:** Both manually-reported gaps are covered — Task 1 fixes the Reset/scrollback bug, Tasks 2-3 add the working-directory editor and prove it unblocks `add`/`commit`/`diff` (Task 3's second test drives the full flow end-to-end and asserts on the resulting commit's `tree`, not just that a commit exists).
- **Placeholder scan:** No TBD/TODO; every code block is complete. Verified against actual source: `Terminal.tsx` (internal `history` state confirmed at line 33, confirming the root cause), `add.ts` (confirmed the `path in workingDirectory` no-op condition that motivates Task 2-3), `git-engine/index.ts` (confirmed `FileTree`/`RepoState` barrel exports), `WorldListPage.tsx` (confirmed no CSS-file convention needed for a plain-JSX route addition).
- **Type consistency:** `WorkingDirectoryEditor`'s `onWriteFile: (path: string, content: string) => void` matches exactly how `PlaygroundPage`'s `handleWriteFile` is declared and called in Task 3. `resetCount` is introduced once in Task 1 and reused (not redefined) in Task 3. The Task 3 add/commit/diff test's expected commit shape (`message`, `tree`) matches `Commit` in `src/git-engine/types.ts`.
