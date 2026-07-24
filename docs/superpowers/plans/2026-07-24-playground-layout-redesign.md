# Playground layout redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bring `PlaygroundPage` in line with `LessonPage`'s `ResizablePanels`-based layout (top bar + FileExplorer/Terminal/CommitGraph panels) and remove the raw `JSON.stringify(repoState)` debug dump entirely.

**Architecture:** `PlaygroundPage.tsx` is restructured to nest two `ResizablePanels` (outer horizontal: explorer+terminal column vs. CommitGraph; inner vertical: FileExplorer vs. Terminal), exactly mirroring the nesting already proven in `LessonPage.tsx`. `PlaygroundPage.css` is rewritten to mirror `LessonPage.css`'s sizing rules with a `playground-` prefix. `PlaygroundPage.test.tsx`'s eight JSON-panel-reading tests are rewritten to assert against the same visible UI (Terminal output lines, CommitGraph labels/text, FileExplorer entries) that `LessonPage.test.tsx` already asserts against. No git-engine, command-parser, Terminal, CommitGraph, or FileExplorer changes.

**Tech Stack:** React + TypeScript (strict), Vitest + React Testing Library + `@testing-library/user-event`, existing `ResizablePanels` component.

## Global Constraints

- No behavior changes to reset semantics, `RepoState` handling, or the Terminal/CommitGraph/FileExplorer components themselves.
- The JSON panel (`data-testid="repo-state-panel"`) is removed outright — no toggle, no collapsible replacement.
- No changes to `LessonPage.tsx`/`.css`/`.test.tsx` — this plan only touches `PlaygroundPage.tsx`/`.css`/`.test.tsx`.
- No lesson-content-equivalent text (metaphor/explainer copy, tips, instructions) is introduced. Playground stays content-free.
- No test is deleted outright — each of the existing 11 tests keeps its original intent, rewritten to observe visible UI instead of the JSON panel.

---

### Task 1: Redesign `PlaygroundPage` layout and rewrite its tests

**Files:**
- Modify: `src/routes/PlaygroundPage.tsx`
- Modify: `src/routes/PlaygroundPage.css`
- Modify: `src/routes/PlaygroundPage.test.tsx`

**Interfaces:**
- Consumes: `ResizablePanels` (`src/components/ResizablePanels/ResizablePanels.tsx`) — props `first: ReactNode`, `second: ReactNode`, `dividerLabel: string`, `orientation?: 'horizontal' | 'vertical'`, `defaultFirstPercent?: number`, `minFirstPercent?: number`. `FileExplorer` props `workingDirectory: FileTree`, `onWorkingDirectoryChange: (next: FileTree) => void`. `Terminal` props `repoState`, `onRepoStateChange`, `showCommandAccents?: boolean`. `CommitGraph` prop `repoState: RepoState`. All unchanged from current usage.
- Produces: No new exports — `PlaygroundPage` remains the default export of `src/routes/PlaygroundPage.tsx`, used unchanged by `src/router.tsx`.

- [ ] **Step 1: Replace `PlaygroundPage.tsx` with the panel-based layout**

Replace the full contents of `src/routes/PlaygroundPage.tsx` with:

```tsx
import { useState } from 'react'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import FileExplorer from '../components/FileExplorer/FileExplorer'
import ResizablePanels from '../components/ResizablePanels/ResizablePanels'
import Terminal from '../components/Terminal/Terminal'
import { createEmptyRepo } from '../git-engine'
import type { FileTree, RepoState } from '../git-engine'
import './PlaygroundPage.css'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())
  const [resetCount, setResetCount] = useState(0)

  function handleReset() {
    setRepoState(createEmptyRepo())
    setResetCount((count) => count + 1)
  }

  function handleWorkingDirectoryChange(next: FileTree) {
    setRepoState((previous) => ({ ...previous, workingDirectory: next }))
  }

  return (
    <section className="playground-page">
      <header className="playground-page-topbar">
        <h1>Playground</h1>
        <button
          type="button"
          className="btn btn-secondary playground-reset-button"
          onClick={handleReset}
        >
          Reset
        </button>
      </header>
      <ResizablePanels
        dividerLabel="Resize explorer/terminal and commit graph columns"
        defaultFirstPercent={70}
        minFirstPercent={60}
        first={
          <div className="playground-terminal">
            <ResizablePanels
              orientation="vertical"
              dividerLabel="Resize file explorer and terminal rows"
              defaultFirstPercent={35}
              first={
                <FileExplorer
                  key={`explorer-${resetCount}`}
                  workingDirectory={repoState.workingDirectory}
                  onWorkingDirectoryChange={handleWorkingDirectoryChange}
                />
              }
              second={
                <Terminal
                  key={`terminal-${resetCount}`}
                  repoState={repoState}
                  onRepoStateChange={setRepoState}
                  showCommandAccents={false}
                />
              }
            />
          </div>
        }
        second={
          <div className="playground-graph">
            <CommitGraph repoState={repoState} />
          </div>
        }
      />
    </section>
  )
}

export default PlaygroundPage
```

- [ ] **Step 2: Replace `PlaygroundPage.css` with the mirrored layout rules**

Replace the full contents of `src/routes/PlaygroundPage.css` with:

```css
.playground-page {
  max-width: 90rem;
  margin: 0 auto;
  width: 100%;
  height: calc(100vh - var(--layout-header-height) - (var(--space-6) * 2));
  display: flex;
  flex-direction: column;
  gap: var(--space-4);
}

.playground-page-topbar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: var(--space-2);
  border-bottom: 1px solid var(--color-border);
}

.playground-page-topbar h1 {
  margin: 0;
  font-size: 1.5rem;
}

.playground-page > .resizable-panels {
  flex: 1;
  min-height: 0;
}

.playground-terminal {
  height: 100%;
  display: flex;
  padding: 0 var(--space-2);
}

.playground-terminal > .resizable-panels {
  height: 100%;
  width: 100%;
}

.playground-terminal .terminal {
  height: 100%;
}

.playground-graph {
  height: 100%;
  padding: 0 var(--space-2);
  overflow: hidden;
}

.playground-graph .commit-graph {
  height: 100%;
  max-height: none;
}
```

This deletes the old `.playground-explorer` (fixed `24rem` box), `.playground-workspace` (flex row), and `.playground-repo-state` rules, matching the spec's styling section.

- [ ] **Step 3: Run the existing test suite to confirm it now fails on the removed panel**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: FAIL — every test that calls `screen.getByTestId('repo-state-panel')` throws `Unable to find an element by: [data-testid="repo-state-panel"]`. This confirms the old tests are correctly coupled to the removed markup before you replace them.

- [ ] **Step 4: Replace `PlaygroundPage.test.tsx` with UI-observed assertions**

Replace the full contents of `src/routes/PlaygroundPage.test.tsx` with:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import PlaygroundPage from './PlaygroundPage'

async function writeFileViaExplorer(
  user: ReturnType<typeof userEvent.setup>,
  path: string,
  content: string,
) {
  await user.click(screen.getByRole('button', { name: '+ File' }))
  await user.type(screen.getByLabelText(/new file name/i), `${path}{Enter}`)
  await user.click(screen.getByRole('button', { name: path }))
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  const editor = screen.getByLabelText(`Editing ${path}`)
  await user.type(editor, content)
  await user.click(screen.getByRole('button', { name: 'Save' }))
}

describe('PlaygroundPage', () => {
  it('renders the Terminal input and File Explorer for an empty repo', () => {
    render(<PlaygroundPage />)

    expect(screen.getByLabelText(/git command input/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '+ File' })).toBeInTheDocument()
  })

  it('shows the commit graph empty state before any commit exists', () => {
    render(<PlaygroundPage />)

    expect(screen.getByText('No commits yet.')).toBeInTheDocument()
  })

  it('renders a commit graph node after a commit is made', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    expect(
      screen.getByRole('img', { name: 'Commit graph' }),
    ).toBeInTheDocument()
    expect(screen.getByText('add readme')).toBeInTheDocument()
  })

  it('reflects a repo state change from a command in the commit graph', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    // -b picks a non-default branch name so the resulting head is
    // observably different from the initial empty-repo state.
    await user.type(commandInput, 'git init -b trunk{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    expect(screen.getByText('trunk')).toBeInTheDocument()
  })

  it('resets the repo to a fresh empty state when Reset is clicked', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init -b trunk{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')
    expect(screen.getByText('trunk')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.queryByText('trunk')).not.toBeInTheDocument()
    expect(screen.getByText('No commits yet.')).toBeInTheDocument()
  })

  it('clears the Terminal scrollback when Reset is clicked', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init -b trunk{Enter}')
    expect(screen.getByText('git init -b trunk')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.queryByText('git init -b trunk')).not.toBeInTheDocument()
  })

  it('shows a written file in the FileExplorer', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    expect(screen.getByRole('button', { name: 'readme.md' })).toBeInTheDocument()
  })

  it('supports the full add/commit flow using a written file', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')
    await user.type(commandInput, 'git log{Enter}')

    expect(screen.getByText(/^commit /)).toBeInTheDocument()
    expect(screen.getAllByText('add readme').length).toBeGreaterThan(0)
  })

  it('shows a modified file in git diff after editing a written, staged file', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')

    // Re-opening the same file's editor after staging changes workingDirectory
    // without touching stagingArea, giving git diff something to report.
    await user.click(screen.getByRole('button', { name: 'readme.md' }))
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const editor = screen.getByLabelText('Editing readme.md')
    await user.clear(editor)
    await user.type(editor, 'updated content')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await user.type(commandInput, 'git diff{Enter}')

    expect(screen.getByText('modified: readme.md')).toBeInTheDocument()
  })

  it('resetting clears the working directory along with the rest of the repo state', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')
    expect(screen.getByRole('button', { name: 'readme.md' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(
      screen.queryByRole('button', { name: 'readme.md' }),
    ).not.toBeInTheDocument()
  })

  it('does not duplicate the FileExplorer or Terminal when Reset is clicked repeatedly', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.click(screen.getByRole('button', { name: /reset/i }))
    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.getAllByRole('button', { name: '+ File' })).toHaveLength(1)
    expect(screen.getAllByLabelText(/git command input/i)).toHaveLength(1)
  })
})
```

- [ ] **Step 5: Run the rewritten test file and confirm it passes**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: PASS — all 11 tests green.

- [ ] **Step 6: Run the full test suite, lint, and typecheck**

Run: `pnpm test`
Expected: PASS — no other test file references `PlaygroundPage`'s old markup (confirm with a repo-wide search first if this fails).

Run: `pnpm lint`
Expected: PASS — no unused imports/vars left behind (e.g. no leftover unused CSS class references).

Run: `pnpm exec tsc -b`
Expected: PASS — no type errors.

- [ ] **Step 7: Manually verify in the browser**

Run: `pnpm dev`, open `/playground`, and confirm:
- Top bar shows "Playground" on the left and the Reset button on the right, no description paragraph.
- The outer split shows the FileExplorer/Terminal column on the left (~70%) and CommitGraph on the right (~30%), both draggable via their dividers.
- The FileExplorer/Terminal inner split defaults to ~35%/~65%.
- No JSON dump appears anywhere on the page.
- Typing `git init`, adding/editing a file, and committing all behave exactly as before.

- [ ] **Step 8: Commit**

```bash
git add src/routes/PlaygroundPage.tsx src/routes/PlaygroundPage.css src/routes/PlaygroundPage.test.tsx
git commit -m "refactor: redesign PlaygroundPage with ResizablePanels layout"
```
