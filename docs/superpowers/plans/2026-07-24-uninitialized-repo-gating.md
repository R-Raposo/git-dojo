# Uninitialized-repo gating Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the engine and command layer distinguish "not yet a git repo" from "initialized repo," so that typing a git command other than `init` before `git init` fails with `error: not a git repository — run git init first`, matching real git — and wire this into the git-init lesson and Playground, the only two places that should ever start uninitialized.

**Architecture:** `RepoState` gains an optional `initialized?: boolean` field (present-only-when-relevant, same convention as `mergeConflict`). `executeCommand` gains a single guard before its `switch` that short-circuits every command except `init` when `repoState.initialized === false`. `createEmptyRepo()` itself is untouched (omitting the field means "initialized"), so every existing call site keeps working with no change. Only `gitInitLesson.ts`'s `walkthroughStartingState` and `PlaygroundPage.tsx`'s initial/reset state opt into `initialized: false`.

**Tech Stack:** TypeScript (strict), Vitest + React Testing Library + `@testing-library/user-event`.

## Global Constraints

- `createEmptyRepo()` (`src/git-engine/createEmptyRepo.ts`) must not change — it must keep omitting `initialized` so every other call site stays implicitly "initialized" with zero code changes.
- The error message text must be exactly: `error: not a git repository — run git init first` (matches the existing lowercase `error: ...` tone already used in `executeCommand.ts`).
- No git-engine operation (`status`, `add`, `commit`, etc.) may even be called when the repo is uninitialized — the gate must short-circuit before dispatch, not after.
- `init` must always run regardless of `initialized`, and its result must implicitly be "initialized" (i.e. built from `createEmptyRepo`, which omits the field) with no explicit reset code needed.
- No other lesson content changes — only `gitInitLesson.ts` and `PlaygroundPage.tsx` opt into `initialized: false`.
- `FileExplorer`/working-directory editing must remain ungated — only `Terminal`'s git-command dispatch (`executeCommand`) is gated.

---

### Task 1: Add `initialized` to `RepoState` and gate `executeCommand`

**Files:**
- Modify: `src/git-engine/types.ts`
- Modify: `src/command-parser/executeCommand.ts`
- Test: `src/command-parser/executeCommand.test.ts`

**Interfaces:**
- Consumes: `RepoState` (`src/git-engine/types.ts`), `ParsedCommand` (`src/command-parser/types.ts`, discriminated union with a `type` field — `{ type: 'init'; initialBranchName?: string }` is one variant).
- Produces: `RepoState.initialized?: boolean` (optional field, absent or `true` means a real repo, `false` means not yet `init`-ed) — consumed by Task 2 and Task 3.

- [ ] **Step 1: Write the failing tests for the gate**

Add this new `describe` block to the top of `src/command-parser/executeCommand.test.ts` (right after the imports, before the existing `describe('executeCommand — init', ...)` block):

```ts
describe('executeCommand — uninitialized repo gating', () => {
  it('blocks status with the not-a-git-repository error and leaves repoState unchanged', () => {
    const repo: RepoState = { ...createEmptyRepo(), initialized: false }
    const result = executeCommand(repo, { type: 'status' })
    expect(result.output).toEqual(['error: not a git repository — run git init first'])
    expect(result.repoState).toBe(repo)
  })

  it('blocks add with the not-a-git-repository error and leaves repoState unchanged', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      initialized: false,
      workingDirectory: { 'a.txt': 'hello' },
    }
    const result = executeCommand(repo, { type: 'add', filePaths: ['a.txt'] })
    expect(result.output).toEqual(['error: not a git repository — run git init first'])
    expect(result.repoState).toBe(repo)
  })

  it('blocks commit with the not-a-git-repository error and leaves repoState unchanged', () => {
    const repo: RepoState = { ...createEmptyRepo(), initialized: false }
    const result = executeCommand(repo, { type: 'commit', message: 'nope' })
    expect(result.output).toEqual(['error: not a git repository — run git init first'])
    expect(result.repoState).toBe(repo)
  })

  it('blocks log with the not-a-git-repository error and leaves repoState unchanged', () => {
    const repo: RepoState = { ...createEmptyRepo(), initialized: false }
    const result = executeCommand(repo, { type: 'log' })
    expect(result.output).toEqual(['error: not a git repository — run git init first'])
    expect(result.repoState).toBe(repo)
  })

  it('still allows init on an uninitialized repo, and unblocks the next command', () => {
    const repo: RepoState = { ...createEmptyRepo(), initialized: false }
    const afterInit = executeCommand(repo, { type: 'init' })
    expect(afterInit.output).toEqual(['Initialized empty Git repository'])
    expect(afterInit.repoState.initialized).toBeUndefined()

    const afterStatus = executeCommand(afterInit.repoState, { type: 'status' })
    expect(afterStatus.output).toEqual(['nothing to commit, working tree clean'])
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/command-parser/executeCommand.test.ts`
Expected: FAIL — `RepoState` has no `initialized` property (TS error surfaced as a test failure), or (once TS is satisfied) the status/add/commit/log tests fail because no gate exists yet and they return normal output instead of the error.

- [ ] **Step 3: Add the `initialized` field to `RepoState`**

In `src/git-engine/types.ts`, add the field to the `RepoState` interface, next to `mergeConflict`:

```ts
export interface RepoState {
  commits: CommitMap
  branches: BranchMap
  head: Head
  workingDirectory: FileTree
  stagingArea: FileTree
  remotes: Record<string, Remote>
  /** Remote-tracking refs, keyed like `"origin/main"`, updated by fetch/pull/clone/push without touching local branches. */
  remoteTrackingBranches: Record<string, CommitId>
  /** Set by a conflicted merge; cleared by the concluding commit or merge --abort. */
  mergeConflict?: MergeConflict
  /** Set to false only for a repo that hasn't run `git init` yet. Absent or true means a real repo. */
  initialized?: boolean
}
```

- [ ] **Step 4: Add the gate to `executeCommand`**

In `src/command-parser/executeCommand.ts`, add the guard as the first line inside the function body, before the `switch`:

```ts
export function executeCommand(repoState: RepoState, command: ParsedCommand): ExecuteResult {
  if (repoState.initialized === false && command.type !== 'init') {
    return { repoState, output: ['error: not a git repository — run git init first'] }
  }
  switch (command.type) {
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm vitest run src/command-parser/executeCommand.test.ts`
Expected: PASS — all new and existing tests green.

- [ ] **Step 6: Commit**

```bash
git add src/git-engine/types.ts src/command-parser/executeCommand.ts src/command-parser/executeCommand.test.ts
git commit -m "feat: gate git commands on an uninitialized repo"
```

---

### Task 2: Wire `initialized: false` into the git-init lesson

**Files:**
- Modify: `src/lesson-content/lessons/gitInitLesson.ts`
- Modify: `src/lesson-content/lessons/gitInitLesson.test.ts`

**Interfaces:**
- Consumes: `RepoState.initialized` (Task 1), `createEmptyRepo()` (`src/git-engine`, unchanged, omits `initialized`).
- Produces: no new exports — `gitInitLesson.walkthroughStartingState` is still the same field on the same `ConceptLesson` object, just with `initialized: false` set.

- [ ] **Step 1: Strengthen the existing test to assert the flag**

In `src/lesson-content/lessons/gitInitLesson.test.ts`, replace the `'has a walkthrough starting state that is not already initialized'` test with:

```ts
  it('has a walkthrough starting state that is not already initialized', () => {
    const { walkthroughStartingState } = gitInitLesson
    expect(walkthroughStartingState.head.type).toBe('branch')
    expect(walkthroughStartingState.branches).toEqual({})
    expect(walkthroughStartingState.initialized).toBe(false)
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run src/lesson-content/lessons/gitInitLesson.test.ts`
Expected: FAIL — `walkthroughStartingState.initialized` is `undefined`, not `false`.

- [ ] **Step 3: Update `gitInitLesson.ts`**

In `src/lesson-content/lessons/gitInitLesson.ts`, replace:

```ts
  walkthroughStartingState: createEmptyRepo('not-yet-initialized'),
```

with:

```ts
  walkthroughStartingState: { ...createEmptyRepo(), initialized: false },
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm vitest run src/lesson-content/lessons/gitInitLesson.test.ts`
Expected: PASS — all tests green.

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/lessons/gitInitLesson.ts src/lesson-content/lessons/gitInitLesson.test.ts
git commit -m "feat: start the git-init lesson from an honest uninitialized state"
```

---

### Task 3: Start Playground uninitialized

**Files:**
- Modify: `src/routes/PlaygroundPage.tsx`
- Modify: `src/routes/PlaygroundPage.test.tsx`

**Interfaces:**
- Consumes: `RepoState.initialized` (Task 1), `createEmptyRepo()` (unchanged), existing `PlaygroundPage` component shape (`src/routes/PlaygroundPage.tsx`, from the prior layout-redesign work — `useState<RepoState>`, `handleReset`, `handleWorkingDirectoryChange`, `Terminal`/`FileExplorer`/`CommitGraph`/`ResizablePanels` composition — unchanged).
- Produces: no new exports — `PlaygroundPage` remains the default export of `src/routes/PlaygroundPage.tsx`, used unchanged by `src/router.tsx`.

- [ ] **Step 1: Write the failing test**

Add this test to `src/routes/PlaygroundPage.test.tsx`, inside the existing `describe('PlaygroundPage', ...)` block (place it after the `'resets the repo to a fresh empty state when Reset is clicked'` test):

```ts
  it('blocks commands before git init and unblocks them after', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git status{Enter}')
    expect(
      screen.getByText('error: not a git repository — run git init first'),
    ).toBeInTheDocument()

    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git status{Enter}')
    expect(screen.getByText('nothing to commit, working tree clean')).toBeInTheDocument()
  })
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: FAIL — Playground currently starts already-initialized, so `git status` before `git init` returns `'nothing to commit, working tree clean'` instead of the error.

- [ ] **Step 3: Update `PlaygroundPage.tsx`**

In `src/routes/PlaygroundPage.tsx`, change the initial state:

```ts
  const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())
```

to:

```ts
  const [repoState, setRepoState] = useState<RepoState>({
    ...createEmptyRepo(),
    initialized: false,
  })
```

and change `handleReset`:

```ts
  function handleReset() {
    setRepoState(createEmptyRepo())
    setResetCount((count) => count + 1)
  }
```

to:

```ts
  function handleReset() {
    setRepoState({ ...createEmptyRepo(), initialized: false })
    setResetCount((count) => count + 1)
  }
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: PASS — all 12 tests green (the 11 existing plus the new one).

- [ ] **Step 5: Commit**

```bash
git add src/routes/PlaygroundPage.tsx src/routes/PlaygroundPage.test.tsx
git commit -m "feat: start Playground as an uninitialized repo"
```

---

### Task 4: Full verification pass

**Files:** none (verification only).

- [ ] **Step 1: Run the full test suite**

Run: `pnpm test`
Expected: PASS — no other test file assumes a `createEmptyRepo()`-derived starting state is uninitialized (every lesson besides `git-init` still omits the field and stays implicitly initialized, per the design's "no changes" section for other lesson content).

- [ ] **Step 2: Run lint**

Run: `pnpm lint`
Expected: PASS.

- [ ] **Step 3: Run the type checker**

Run: `pnpm exec tsc -b`
Expected: PASS — no type errors.

- [ ] **Step 4: Manually verify in the browser**

Run: `pnpm dev` and confirm:
- At `/playground`, typing `git status` (or any non-`init` command) before `git init` shows `error: not a git repository — run git init first` in the Terminal, and running `git init` first unblocks it.
- At `/learn/git-init`, the walkthrough step still accepts `git init` as its first (and only) command with no behavior change from a learner's perspective.
- Every other lesson (e.g. `/learn/git-add`) is unaffected — commands work immediately with no init-gate error.
