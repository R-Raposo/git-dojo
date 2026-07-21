# Terminal Command History Navigation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add shell-style ArrowUp/ArrowDown command-history recall to the `Terminal` component's input, closing GitHub issue #33.

**Architecture:** `Terminal` already tracks a `history: HistoryEntry[]` transcript for rendering. Add a second, derived concern purely inside `Terminal.tsx`: a list of submitted command strings (`submittedCommands: string[]`, appended to on every successful `handleSubmit`, both for valid and invalid/error commands — a "submitted command" is anything the player pressed Enter on, matching real shell behavior where even a bad command lands in history) plus a `historyIndex` cursor (`null` when not currently navigating history) and a `draftInput` string that stashes whatever the player was mid-typing before their first ArrowUp press. A new `onKeyDown` handler on the `<input>` handles `ArrowUp`/`ArrowDown`, moves the cursor, and sets `inputValue` from `submittedCommands`. No new files, no new props — this is entirely internal `Terminal` state and a keyboard handler.

**Tech Stack:** React 18 + TypeScript (strict), Vitest + React Testing Library, `@testing-library/user-event` for keyboard simulation.

## Global Constraints

- ArrowUp steps backward through previously *submitted* command strings, most recent first; ArrowDown steps forward toward the present, landing on an empty (or restored draft) input past the most recent entry.
- Recalling a command only populates the input field — it must NOT re-execute it. Enter is still required to run it, and the player can edit the recalled text first.
- The player's in-progress, not-yet-submitted input must be preserved and restored when they arrow back down past the most recent history entry (standard shell behavior).
- History spans the full component lifetime (not reset per walkthrough step) but naturally resets when `Terminal` remounts (e.g. via `terminalResetKey` in `LessonPage`), because it's plain `useState` with no persistence.
- Existing typing/submit behavior (Enter to run, parse errors shown in transcript, `onCommandExecuted`/`onRepoStateChange` callbacks) must be unaffected — do not change `handleSubmit`'s existing logic, only append to the new `submittedCommands` list from within it.
- Do not touch `src/command-parser/` or `src/git-engine/` — this is a `Terminal`-component-only change.

---

## File Structure

- Modify: `src/components/Terminal/Terminal.tsx` — add `submittedCommands`, `historyIndex`, `draftInput` state and an `onKeyDown` handler.
- Modify: `src/components/Terminal/Terminal.test.tsx` — add tests for the new keyboard navigation.

No new files are needed; this is a small, self-contained addition to one existing component.

---

### Task 1: Add ArrowUp/ArrowDown command history navigation to Terminal

**Files:**
- Modify: `src/components/Terminal/Terminal.tsx`
- Test: `src/components/Terminal/Terminal.test.tsx`

**Interfaces:**
- Consumes: existing `Terminal` props (`repoState`, `onRepoStateChange`, `supportedCommands`, `onCommandExecuted`) — unchanged.
- Produces: no new exported interfaces. Internal state additions only: `submittedCommands: string[]`, `historyIndex: number | null`, `draftInput: string`.

- [ ] **Step 1: Write failing test — ArrowUp recalls the last submitted command**

Add to `src/components/Terminal/Terminal.test.tsx` (inside the existing `describe('Terminal', ...)` block, after the last `it`):

```tsx
  it('recalls the last submitted command with ArrowUp', async () => {
    const user = userEvent.setup()
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )

    const input: HTMLInputElement = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')
    await user.type(input, '{ArrowUp}')

    expect(input.value).toBe('git status')
  })
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm test -- Terminal.test.tsx -t "recalls the last submitted command"`
Expected: FAIL — `input.value` is `''` (no keyboard handling exists yet).

- [ ] **Step 3: Implement submittedCommands tracking and ArrowUp/ArrowDown handling**

In `src/components/Terminal/Terminal.tsx`, add state alongside the existing `history`/`inputValue` state (after line 36's `const [inputValue, setInputValue] = useState('')`):

```tsx
  const [submittedCommands, setSubmittedCommands] = useState<string[]>([])
  const [historyIndex, setHistoryIndex] = useState<number | null>(null)
  const [draftInput, setDraftInput] = useState('')
```

In `handleSubmit`, record every submitted command string (both the early-return invalid-parse branch and the success branch) and reset navigation state. Replace the body of `handleSubmit` (lines 44-77) with:

```tsx
  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = inputValue.trim()
    if (trimmed.length === 0) return

    const parseResult = parseCommand(trimmed, supportedCommands)
    if (!parseResult.ok) {
      setHistory((previous) => [
        ...previous,
        {
          id: crypto.randomUUID(),
          input: trimmed,
          output: [parseResult.error],
          isError: true,
        },
      ])
      setSubmittedCommands((previous) => [...previous, trimmed])
      setHistoryIndex(null)
      setDraftInput('')
      setInputValue('')
      return
    }

    const { repoState: nextRepoState, output } = executeCommand(
      repoState,
      parseResult.command,
    )
    if (nextRepoState !== repoState) {
      onRepoStateChange(nextRepoState)
    }
    onCommandExecuted?.(parseResult.command, { repoState: nextRepoState, output })
    setHistory((previous) => [
      ...previous,
      { id: crypto.randomUUID(), input: trimmed, output, isError: false },
    ])
    setSubmittedCommands((previous) => [...previous, trimmed])
    setHistoryIndex(null)
    setDraftInput('')
    setInputValue('')
  }
```

Add a new `handleKeyDown` function right after `handleSubmit` (before the `return` statement):

```tsx
  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    if (submittedCommands.length === 0) return
    event.preventDefault()

    if (event.key === 'ArrowUp') {
      const nextIndex =
        historyIndex === null
          ? submittedCommands.length - 1
          : Math.max(0, historyIndex - 1)
      if (historyIndex === null) {
        setDraftInput(inputValue)
      }
      setHistoryIndex(nextIndex)
      setInputValue(submittedCommands[nextIndex])
      return
    }

    // ArrowDown
    if (historyIndex === null) return
    const nextIndex = historyIndex + 1
    if (nextIndex >= submittedCommands.length) {
      setHistoryIndex(null)
      setInputValue(draftInput)
      return
    }
    setHistoryIndex(nextIndex)
    setInputValue(submittedCommands[nextIndex])
  }
```

Wire it onto the `<input>` (currently lines 108-116), adding `onKeyDown`:

```tsx
        <input
          ref={inputRef}
          id={inputId}
          value={inputValue}
          onChange={(event) => setInputValue(event.target.value)}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm test -- Terminal.test.tsx -t "recalls the last submitted command"`
Expected: PASS

- [ ] **Step 5: Write failing test — multi-step ArrowUp/ArrowDown navigation**

Add to `src/components/Terminal/Terminal.test.tsx`:

```tsx
  it('navigates multiple steps back and forward through history', async () => {
    const user = userEvent.setup()
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )

    const input: HTMLInputElement = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')
    await user.type(input, 'git status{Enter}')
    await user.type(input, 'git log{Enter}')

    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git log')

    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git status')

    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git init')

    // Already at oldest entry — stays put, does not go out of bounds.
    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git init')

    await user.type(input, '{ArrowDown}')
    expect(input.value).toBe('git status')

    await user.type(input, '{ArrowDown}')
    expect(input.value).toBe('git log')
  })
```

- [ ] **Step 6: Run test to verify it fails or passes**

Run: `pnpm test -- Terminal.test.tsx -t "navigates multiple steps back and forward"`
Expected: PASS already, since Step 3's implementation handles the general case — this step is verification, not new implementation. If it fails, re-inspect `handleKeyDown`'s bounds logic against this test before proceeding.

- [ ] **Step 7: Write failing test — in-progress draft input is preserved and restored**

Add to `src/components/Terminal/Terminal.test.tsx`:

```tsx
  it('preserves and restores in-progress input when arrowing past history bounds', async () => {
    const user = userEvent.setup()
    render(
      <Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />,
    )

    const input: HTMLInputElement = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    await user.type(input, 'git chec')
    expect(input.value).toBe('git chec')

    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git init')

    await user.type(input, '{ArrowDown}')
    expect(input.value).toBe('git chec')
  })
```

- [ ] **Step 8: Run test to verify it passes**

Run: `pnpm test -- Terminal.test.tsx -t "preserves and restores in-progress input"`
Expected: PASS (Step 3's `draftInput` handling covers this — this step verifies it).

- [ ] **Step 9: Write failing test — recalling a command does not execute it**

Add to `src/components/Terminal/Terminal.test.tsx`:

```tsx
  it('does not execute a recalled command until Enter is pressed', async () => {
    const user = userEvent.setup()
    const handleCommandExecuted = vi.fn()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        onCommandExecuted={handleCommandExecuted}
      />,
    )

    const input: HTMLInputElement = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')
    expect(handleCommandExecuted).toHaveBeenCalledTimes(1)

    await user.type(input, '{ArrowUp}')
    expect(input.value).toBe('git init')
    expect(handleCommandExecuted).toHaveBeenCalledTimes(1)

    await user.type(input, '{Enter}')
    expect(handleCommandExecuted).toHaveBeenCalledTimes(2)
  })
```

- [ ] **Step 10: Run full Terminal test suite**

Run: `pnpm test -- Terminal.test.tsx`
Expected: All tests PASS, including the four new ones and all pre-existing tests (no regressions).

- [ ] **Step 11: Run full project test suite and lint/typecheck**

Run: `pnpm test`
Expected: All tests PASS.

Run: `pnpm lint`
Expected: No errors.

Run: `pnpm exec tsc --noEmit` (or the project's configured typecheck script if different — check `package.json` `scripts` first)
Expected: No type errors.

- [ ] **Step 12: Commit**

```bash
git add src/components/Terminal/Terminal.tsx src/components/Terminal/Terminal.test.tsx
git commit -m "feat: support ArrowUp/ArrowDown command history navigation in Terminal"
```

---

## Self-Review Notes

- **Spec coverage:** All four acceptance criteria from issue #33 are covered — recall via ArrowUp (Step 1), multi-step back/forward (Step 5), draft-input preservation (Step 7), no re-execution on recall (Step 9). Full-session (not per-walkthrough-step) scope and remount-reset behavior fall out naturally from `submittedCommands` being plain component `useState`, matching how `history` already behaves — no separate test needed since it's the same mechanism already relied on elsewhere in this codebase (`terminalResetKey` remounts `Terminal` in `LessonPage`).
- **Placeholder scan:** none found — every step has concrete, runnable code.
- **Type consistency:** `submittedCommands: string[]`, `historyIndex: number | null`, `draftInput: string` are used consistently across all steps; no signature drift.
