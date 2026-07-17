# Wire CommitGraph into Playground Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Render the `CommitGraph` component (issue #5, now implemented and reviewed on `feature/commit-graph-visualization`) inside `PlaygroundPage` so it can be exercised visually against real engine state, alongside the existing JSON state-inspector panel.

**Architecture:** `PlaygroundPage` already owns `repoState` via `useState<RepoState>`. Add `<CommitGraph repoState={repoState} />` to its render tree, next to (not replacing) the existing `<pre data-testid="repo-state-panel">` JSON panel — the JSON panel is asserted against by nine existing `PlaygroundPage.test.tsx` tests as the ground-truth view of engine state, so it stays. `CommitGraph` is presentation-only and re-renders reactively from the same `repoState` the JSON panel already reads, no new state or wiring needed.

**Tech Stack:** React 19 + TypeScript (strict), Vitest + React Testing Library — no new dependencies.

## Global Constraints

- No new npm dependencies.
- Do not remove or change the existing `data-testid="repo-state-panel"` JSON panel or any of its nine existing test assertions in `src/routes/PlaygroundPage.test.tsx` — it remains the ground-truth state inspector.
- Import `CommitGraph` as a default import from `../components/CommitGraph/CommitGraph`.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix commands:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: Render CommitGraph in PlaygroundPage

**Files:**
- Modify: `src/routes/PlaygroundPage.tsx`
- Modify: `src/routes/PlaygroundPage.test.tsx`
- Modify: `CLAUDE.md` (status note — CommitGraph is now wired into a route)

**Interfaces:**
- Consumes: `CommitGraph` component, default export, prop `{ repoState: RepoState }` (from `src/components/CommitGraph/CommitGraph.tsx`, already implemented).
- No new interfaces produced.

- [ ] **Step 1: Write the failing tests**

Add these two `it` blocks inside the existing `describe('PlaygroundPage', ...)` block in `src/routes/PlaygroundPage.test.tsx` (place them right after the first test):

```tsx
  it('shows the commit graph empty state before any commit exists', () => {
    render(<PlaygroundPage />)

    expect(screen.getByText('No commits yet.')).toBeInTheDocument()
  })

  it('renders a commit graph node after a commit is made', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.type(screen.getByLabelText(/file path/i), 'readme.md')
    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    expect(
      screen.getByRole('img', { name: 'Commit graph' }),
    ).toBeInTheDocument()
    expect(screen.getByText('add readme')).toBeInTheDocument()
  })
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `pnpm exec vitest run src/routes/PlaygroundPage.test.tsx`
Expected: FAIL — `screen.getByText('No commits yet.')` not found (CommitGraph isn't rendered in PlaygroundPage yet).

- [ ] **Step 3: Wire CommitGraph into PlaygroundPage**

Modify `src/routes/PlaygroundPage.tsx`:

```tsx
import { useState } from 'react'
import CommitGraph from '../components/CommitGraph/CommitGraph'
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
      <WorkingDirectoryEditor
        key={`editor-${resetCount}`}
        onWriteFile={handleWriteFile}
      />
      <Terminal
        key={`terminal-${resetCount}`}
        repoState={repoState}
        onRepoStateChange={setRepoState}
      />
      <CommitGraph repoState={repoState} />
      <pre data-testid="repo-state-panel">
        {JSON.stringify(repoState, null, 2)}
      </pre>
    </section>
  )
}

export default PlaygroundPage
```

The only changes from the current file: the new `CommitGraph` import, and the new `<CommitGraph repoState={repoState} />` line placed between `<Terminal>` and the `<pre>` JSON panel.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm exec vitest run src/routes/PlaygroundPage.test.tsx`
Expected: PASS (11 tests total: 9 existing + 2 new).

- [ ] **Step 5: Update CLAUDE.md status note**

In `CLAUDE.md`, find the paragraph starting `**In progress:** Issue #5 (commit graph visualization component)...` and replace it with:

```markdown
Issue #5 (commit graph visualization component) has also landed: `src/components/CommitGraph/computeGraphLayout.ts` (pure lane/depth layout from a `RepoState`) and `src/components/CommitGraph/CommitGraph.tsx` (the SVG component that renders it) exist, are tested, and are wired into `PlaygroundPage` (rendered alongside the existing JSON state-inspector panel, not replacing it) so the graph can be exercised against real engine state. Not yet wired into `LessonPage` — that's issue #26, which depends on this issue plus #6/#7/#8/#9.
```

- [ ] **Step 6: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites green.

Run: `pnpm exec eslint .`
Expected: no errors.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 7: Manually verify in the browser**

Run: `pnpm dev`, open the Playground route, type `git init`, write a file, `git add`, `git commit -m "..."` in the terminal, and confirm the commit graph renders a node with a visible, unclipped label. This is the manual check the original commit-graph plan deferred — do it now that the component is actually reachable in the running app.

- [ ] **Step 8: Commit**

```bash
git add src/routes/PlaygroundPage.tsx src/routes/PlaygroundPage.test.tsx CLAUDE.md
git commit -m "feat: render commit graph in the playground"
```

---

## Not in scope for this plan

- Wiring `CommitGraph` into `LessonPage` — issue #26, depends on #6/#7/#8/#9 in addition to #5.
- Any of the Minor polish items from the commit-graph final review (remote-tracking label styling, long-name overflow, lane zigzag ordering, commit-message overflow) — those are tracked separately and are not required for this wiring task.

## Verification

1. `pnpm exec vitest run` — all tests pass, including the 2 new `PlaygroundPage` tests.
2. `pnpm exec tsc -b` — no type errors.
3. `pnpm exec eslint .` — no lint errors.
4. Manual browser check in Step 7 confirms the graph renders correctly, not just that jsdom-based tests pass.
