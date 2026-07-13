# Terminal Command Input Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement GitHub issue #4 — a terminal-style command input: a UI component that looks/feels like a terminal, parses a constrained subset of real git syntax (only the six World-1 commands landed in issue #3: `init`, `add`, `commit`, `status`, `log`, `diff`), and dispatches parsed commands to the git-engine, with unit tests covering valid and invalid parser input.

**Architecture:** Three layers, each independently testable, matching the design spec's engine/UI split:

1. **Parser** (`src/command-parser/parseCommand.ts`) — pure function `(input: string, supportedCommands?) -> ParseResult`. No React, no git-engine import. Tokenizes a raw string (handling quoted commit messages) and validates it into a typed `ParsedCommand`, or a helpful error string. Takes an optional allow-list of command names so a future "only commands relevant to unlocked lessons" restriction (referenced in the design spec) is just a prop the caller supplies — no lesson/unlock system exists yet to wire it to, so it defaults to all six implemented commands.
2. **Executor** (`src/command-parser/executeCommand.ts`) — pure function `(repoState: RepoState, command: ParsedCommand) -> { repoState, output }`. This is the actual "dispatch to git-engine" step: it calls the exported `init`/`add`/`commit`/`status`/`log`/`diff` functions from `src/git-engine` and formats their results into terminal-friendly output lines. Kept separate from the React component so command-execution logic (branch labels, commit log formatting, etc.) is unit-testable without rendering anything.
3. **Component** (`src/components/Terminal/Terminal.tsx`) — a controlled React component. Receives `repoState` + `onRepoStateChange` as props (it does not own git state itself — that will be wired up by whatever lesson/page embeds it, which is out of scope for this issue, same as issue #3's operations not being wired into any route yet). On submit it runs the input through `parseCommand` then `executeCommand`, appends a history entry (echoed input + output lines, or an error), and calls `onRepoStateChange` when a command actually changed state.

This plan does **not** wire the `Terminal` component into `LessonPage` or any route — no lesson content or unlock state exists yet (that's issues #6, #9, #10+), and CLAUDE.md's own description of prior issues shows this codebase building each layer standalone before content wiring happens. The component is fully usable and tested on its own via a `repoState`/`onRepoStateChange` prop pair.

**Tech Stack:** TypeScript (strict mode), React 19, Vitest + React Testing Library + `@testing-library/user-event` — all already configured, no new dependencies.

## Global Constraints

- Tech stack is React + TypeScript + Vite, pnpm-managed, TypeScript strict mode — already configured; this issue adds no new dependencies and touches no config files.
- `tsconfig.app.json` has `"erasableSyntaxOnly": true` — no TS `enum`s, parameter properties, or namespaces. Use string-literal union types and `as const` arrays instead.
- `tsconfig.app.json` has `"verbatimModuleSyntax": true` — any import/re-export that is types-only must use `import type` / `export type`.
- Prettier config (`.prettierrc.json`): no semicolons, single quotes. Match existing code style (see `src/git-engine/operations/*.ts`).
- `src/command-parser/` (parser + executor) must have **zero React import** — it's a plain TypeScript module, mirroring the "zero UI dependencies" constraint already enforced on `src/git-engine/`. Only `Terminal.tsx` imports React.
- The parser and executor never throw — invalid input always produces a `{ ok: false, error: string }` result (parser) or is filtered out before reaching the executor (the component only calls `executeCommand` after a successful parse). This mirrors the git-engine's own "no exceptions" convention from the issue #3 plan.
- Tests are colocated next to source (`Foo.ts` + `Foo.test.ts`, `Foo.tsx` + `Foo.test.tsx`), matching every existing file in `src/git-engine/` and `src/routes/`.
- Component tests use React Testing Library, querying by role/label like `src/routes/WorldListPage.test.tsx` does — no snapshot tests, no querying by CSS class or test-id.

---

### Task 1: Command-line tokenizer

**Files:**
- Create: `src/command-parser/tokenize.ts`
- Test: `src/command-parser/tokenize.test.ts`

**Interfaces:**
- Produces: `tokenize(input: string): string[]` — splits on whitespace, treating a `"..."` or `'...'` span as a single token (quotes stripped). Consumed by Task 2 (`parseCommand`).

- [ ] **Step 1: Write the failing test**

Create `src/command-parser/tokenize.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { tokenize } from './tokenize'

describe('tokenize', () => {
  it('splits plain whitespace-separated words', () => {
    expect(tokenize('git status')).toEqual(['git', 'status'])
  })

  it('collapses repeated whitespace', () => {
    expect(tokenize('git   add   a.txt')).toEqual(['git', 'add', 'a.txt'])
  })

  it('treats a double-quoted span as one token, stripping the quotes', () => {
    expect(tokenize('git commit -m "first commit"')).toEqual([
      'git',
      'commit',
      '-m',
      'first commit',
    ])
  })

  it('treats a single-quoted span as one token, stripping the quotes', () => {
    expect(tokenize("git commit -m 'first commit'")).toEqual([
      'git',
      'commit',
      '-m',
      'first commit',
    ])
  })

  it('returns an empty array for blank input', () => {
    expect(tokenize('')).toEqual([])
    expect(tokenize('   ')).toEqual([])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/command-parser/tokenize.test.ts
```

Expected: FAIL — `Failed to resolve import "./tokenize"`.

- [ ] **Step 3: Implement the tokenizer**

Create `src/command-parser/tokenize.ts`:

```ts
export function tokenize(input: string): string[] {
  const tokens: string[] = []
  const pattern = /"([^"]*)"|'([^']*)'|(\S+)/g
  let match: RegExpExecArray | null
  while ((match = pattern.exec(input)) !== null) {
    tokens.push(match[1] ?? match[2] ?? match[3])
  }
  return tokens
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
pnpm exec vitest run src/command-parser/tokenize.test.ts
```

Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/command-parser/tokenize.ts src/command-parser/tokenize.test.ts
git commit -m "feat: add command-line tokenizer for terminal input"
```

---

### Task 2: `parseCommand` — full parser with valid/invalid coverage

**Files:**
- Create: `src/command-parser/types.ts`
- Create: `src/command-parser/parseCommand.ts`
- Test: `src/command-parser/parseCommand.test.ts`

**Interfaces:**
- Consumes: `tokenize` from `./tokenize` (Task 1).
- Produces:
  - `type ParsedCommand` — discriminated union: `{ type: 'init'; initialBranchName?: string }`, `{ type: 'add'; filePaths: string[] }`, `{ type: 'commit'; message: string }`, `{ type: 'status' }`, `{ type: 'log' }`, `{ type: 'diff' }`.
  - `type ParseResult` — `{ ok: true; command: ParsedCommand } | { ok: false; error: string }`.
  - `const SUPPORTED_COMMAND_NAMES` — `readonly ['init', 'add', 'commit', 'status', 'log', 'diff']`.
  - `type SupportedCommandName` — `(typeof SUPPORTED_COMMAND_NAMES)[number]`.
  - `parseCommand(input: string, supportedCommands?: ReadonlySet<SupportedCommandName>): ParseResult`. Consumed by Task 4 (`Terminal` component).

- [ ] **Step 1: Write `types.ts`**

Create `src/command-parser/types.ts`:

```ts
export type ParsedCommand =
  | { type: 'init'; initialBranchName?: string }
  | { type: 'add'; filePaths: string[] }
  | { type: 'commit'; message: string }
  | { type: 'status' }
  | { type: 'log' }
  | { type: 'diff' }

export type ParseResult =
  | { ok: true; command: ParsedCommand }
  | { ok: false; error: string }

export const SUPPORTED_COMMAND_NAMES = [
  'init',
  'add',
  'commit',
  'status',
  'log',
  'diff',
] as const

export type SupportedCommandName = (typeof SUPPORTED_COMMAND_NAMES)[number]
```

- [ ] **Step 2: Write the failing test**

Create `src/command-parser/parseCommand.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { parseCommand } from './parseCommand'

describe('parseCommand — valid input', () => {
  it('parses "git init" with no args', () => {
    expect(parseCommand('git init')).toEqual({
      ok: true,
      command: { type: 'init' },
    })
  })

  it('parses "git init -b <branch>"', () => {
    expect(parseCommand('git init -b trunk')).toEqual({
      ok: true,
      command: { type: 'init', initialBranchName: 'trunk' },
    })
  })

  it('parses "git add <file>"', () => {
    expect(parseCommand('git add a.txt')).toEqual({
      ok: true,
      command: { type: 'add', filePaths: ['a.txt'] },
    })
  })

  it('parses "git add" with multiple files', () => {
    expect(parseCommand('git add a.txt b.txt')).toEqual({
      ok: true,
      command: { type: 'add', filePaths: ['a.txt', 'b.txt'] },
    })
  })

  it('parses "git add ."', () => {
    expect(parseCommand('git add .')).toEqual({
      ok: true,
      command: { type: 'add', filePaths: ['.'] },
    })
  })

  it('parses "git commit -m "<message>""', () => {
    expect(parseCommand('git commit -m "first commit"')).toEqual({
      ok: true,
      command: { type: 'commit', message: 'first commit' },
    })
  })

  it('parses "git status" with no args', () => {
    expect(parseCommand('git status')).toEqual({
      ok: true,
      command: { type: 'status' },
    })
  })

  it('parses "git log" with no args', () => {
    expect(parseCommand('git log')).toEqual({ ok: true, command: { type: 'log' } })
  })

  it('parses "git diff" with no args', () => {
    expect(parseCommand('git diff')).toEqual({ ok: true, command: { type: 'diff' } })
  })
})

describe('parseCommand — invalid input', () => {
  it('rejects blank input', () => {
    const result = parseCommand('')
    expect(result.ok).toBe(false)
  })

  it('rejects input not starting with "git"', () => {
    const result = parseCommand('status')
    expect(result).toEqual({
      ok: false,
      error: 'Unknown command "status". Commands must start with "git".',
    })
  })

  it('rejects "git" with no subcommand', () => {
    const result = parseCommand('git')
    expect(result.ok).toBe(false)
  })

  it('rejects an unrecognized git subcommand', () => {
    const result = parseCommand('git rebase')
    expect(result).toEqual({
      ok: false,
      error: 'Unknown git command "rebase".',
    })
  })

  it('rejects a recognized subcommand outside the supplied allow-list', () => {
    const result = parseCommand('git diff', new Set(['init', 'add', 'commit', 'status']))
    expect(result).toEqual({
      ok: false,
      error: '"git diff" isn\'t unlocked yet.',
    })
  })

  it('rejects "git add" with no file arguments', () => {
    const result = parseCommand('git add')
    expect(result.ok).toBe(false)
  })

  it('rejects "git commit" with no -m flag', () => {
    const result = parseCommand('git commit')
    expect(result.ok).toBe(false)
  })

  it('rejects "git commit -m" with no message', () => {
    const result = parseCommand('git commit -m')
    expect(result.ok).toBe(false)
  })

  it('rejects "git status" with unexpected arguments', () => {
    const result = parseCommand('git status --foo')
    expect(result.ok).toBe(false)
  })

  it('rejects "git init" with an unrecognized flag', () => {
    const result = parseCommand('git init --bogus')
    expect(result.ok).toBe(false)
  })
})
```

- [ ] **Step 3: Run the test to verify it fails**

```bash
pnpm exec vitest run src/command-parser/parseCommand.test.ts
```

Expected: FAIL — `Failed to resolve import "./parseCommand"`.

- [ ] **Step 4: Implement the parser**

Create `src/command-parser/parseCommand.ts`:

```ts
import { tokenize } from './tokenize'
import type { ParseResult, SupportedCommandName } from './types'
import { SUPPORTED_COMMAND_NAMES } from './types'

const ALL_SUPPORTED_COMMANDS = new Set<SupportedCommandName>(SUPPORTED_COMMAND_NAMES)

function isKnownCommandName(name: string): name is SupportedCommandName {
  return (SUPPORTED_COMMAND_NAMES as readonly string[]).includes(name)
}

function parseInit(args: string[]): ParseResult {
  if (args.length === 0) {
    return { ok: true, command: { type: 'init' } }
  }
  if ((args[0] === '-b' || args[0] === '--initial-branch') && args[1] !== undefined) {
    return { ok: true, command: { type: 'init', initialBranchName: args[1] } }
  }
  return { ok: false, error: 'Usage: git init [-b <branch-name>]' }
}

function parseAdd(args: string[]): ParseResult {
  if (args.length === 0) {
    return { ok: false, error: 'Usage: git add <file>... (or "git add .")' }
  }
  return { ok: true, command: { type: 'add', filePaths: args } }
}

function parseCommit(args: string[]): ParseResult {
  const flagIndex = args.indexOf('-m')
  if (flagIndex === -1) {
    return { ok: false, error: 'Usage: git commit -m "<message>"' }
  }
  const message = args[flagIndex + 1]
  if (message === undefined || message.length === 0) {
    return {
      ok: false,
      error: 'Commit message cannot be empty. Usage: git commit -m "<message>"',
    }
  }
  return { ok: true, command: { type: 'commit', message } }
}

function parseNoArgCommand(
  subcommand: 'status' | 'log' | 'diff',
  args: string[],
): ParseResult {
  if (args.length > 0) {
    return { ok: false, error: `"git ${subcommand}" doesn't take any arguments yet.` }
  }
  return { ok: true, command: { type: subcommand } }
}

export function parseCommand(
  input: string,
  supportedCommands: ReadonlySet<SupportedCommandName> = ALL_SUPPORTED_COMMANDS,
): ParseResult {
  const tokens = tokenize(input.trim())

  if (tokens.length === 0) {
    return { ok: false, error: 'Type a git command, e.g. "git status".' }
  }
  if (tokens[0] !== 'git') {
    return {
      ok: false,
      error: `Unknown command "${tokens[0]}". Commands must start with "git".`,
    }
  }

  const subcommand = tokens[1]
  if (subcommand === undefined) {
    return { ok: false, error: 'Missing a git subcommand, e.g. "git status".' }
  }
  if (!isKnownCommandName(subcommand)) {
    return { ok: false, error: `Unknown git command "${subcommand}".` }
  }
  if (!supportedCommands.has(subcommand)) {
    return { ok: false, error: `"git ${subcommand}" isn't unlocked yet.` }
  }

  const args = tokens.slice(2)
  switch (subcommand) {
    case 'init':
      return parseInit(args)
    case 'add':
      return parseAdd(args)
    case 'commit':
      return parseCommit(args)
    case 'status':
    case 'log':
    case 'diff':
      return parseNoArgCommand(subcommand, args)
  }
}
```

- [ ] **Step 5: Run the test to verify it passes**

```bash
pnpm exec vitest run src/command-parser/parseCommand.test.ts
```

Expected: PASS (19 tests).

- [ ] **Step 6: Commit**

```bash
git add src/command-parser/types.ts src/command-parser/parseCommand.ts src/command-parser/parseCommand.test.ts
git commit -m "feat: add git command parser for terminal input"
```

---

### Task 3: `executeCommand` — dispatch to git-engine + output formatting

**Files:**
- Create: `src/command-parser/executeCommand.ts`
- Test: `src/command-parser/executeCommand.test.ts`

**Interfaces:**
- Consumes: `ParsedCommand` from `./types` (Task 2); `init`, `add`, `commit`, `status`, `log`, `diff`, `createEmptyRepo`, and types `RepoState`, `StatusMap`, `Commit`, `FileDiff` from `../git-engine` (issues #2/#3, already exported from `src/git-engine/index.ts`).
- Produces: `interface ExecuteResult { repoState: RepoState; output: string[] }` and `executeCommand(repoState: RepoState, command: ParsedCommand): ExecuteResult`. Consumed by Task 4 (`Terminal` component).

- [ ] **Step 1: Write the failing test**

Create `src/command-parser/executeCommand.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand } from './executeCommand'
import { createEmptyRepo } from '../git-engine'
import type { RepoState } from '../git-engine'

describe('executeCommand — init', () => {
  it('initializes an empty repo on the default branch', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'init' })
    expect(result.repoState.branches).toEqual({})
    expect(result.repoState.head).toEqual({ type: 'branch', branchName: 'main' })
    expect(result.output).toEqual(['Initialized empty Git repository'])
  })

  it('initializes with a custom branch name', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'init', initialBranchName: 'trunk' })
    expect(result.repoState.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })
})

describe('executeCommand — add', () => {
  it('stages the given file from the working directory', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    const result = executeCommand(repo, { type: 'add', filePaths: ['a.txt'] })
    expect(result.repoState.stagingArea).toEqual({ 'a.txt': 'hello' })
    expect(result.output).toEqual([])
  })

  it('expands "." to every file in the working directory', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello', 'b.txt': 'world' },
    }
    const result = executeCommand(repo, { type: 'add', filePaths: ['.'] })
    expect(result.repoState.stagingArea).toEqual({ 'a.txt': 'hello', 'b.txt': 'world' })
  })
})

describe('executeCommand — commit', () => {
  it('commits staged changes and reports the branch and message', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
      stagingArea: { 'a.txt': 'hello' },
    }
    const result = executeCommand(repo, { type: 'commit', message: 'first commit' })
    expect(Object.keys(result.repoState.commits)).toHaveLength(1)
    expect(result.output).toEqual(['[main] first commit'])
  })

  it('reports nothing-to-commit as a no-op without throwing', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'commit', message: 'empty' })
    expect(result.repoState).toBe(repo)
    expect(result.output).toEqual(['nothing to commit, working tree clean'])
  })
})

describe('executeCommand — status', () => {
  it('reports a clean tree for an empty repo', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'status' })
    expect(result.repoState).toBe(repo)
    expect(result.output).toEqual(['nothing to commit, working tree clean'])
  })

  it('reports per-file status lines', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'hello' },
    }
    const result = executeCommand(repo, { type: 'status' })
    expect(result.output).toEqual(['untracked: a.txt'])
  })
})

describe('executeCommand — log', () => {
  it('reports "no commits yet" for an empty repo', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'log' })
    expect(result.output).toEqual(['no commits yet'])
  })

  it('reports one two-line entry per commit', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
    }
    const result = executeCommand(repo, { type: 'log' })
    expect(result.output).toEqual(['commit c1', '    first'])
  })
})

describe('executeCommand — diff', () => {
  it('reports "no changes" when staging matches the working directory', () => {
    const repo = createEmptyRepo()
    const result = executeCommand(repo, { type: 'diff' })
    expect(result.output).toEqual(['no changes'])
  })

  it('reports modified and removed files', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'changed' },
      stagingArea: { 'a.txt': 'original', 'b.txt': 'gone' },
    }
    const result = executeCommand(repo, { type: 'diff' })
    expect(result.output).toEqual(['modified: a.txt', 'removed: b.txt'])
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/command-parser/executeCommand.test.ts
```

Expected: FAIL — `Failed to resolve import "./executeCommand"`.

- [ ] **Step 3: Implement the executor**

Create `src/command-parser/executeCommand.ts`:

```ts
import { add, commit, diff, init, log, status } from '../git-engine'
import type { Commit, FileDiff, RepoState, StatusMap } from '../git-engine'
import type { ParsedCommand } from './types'

export interface ExecuteResult {
  repoState: RepoState
  output: string[]
}

function resolveBranchLabel(repoState: RepoState): string {
  return repoState.head.type === 'branch' ? repoState.head.branchName : 'detached HEAD'
}

function formatStatus(statusMap: StatusMap): string[] {
  const entries = Object.entries(statusMap)
  if (entries.length === 0) return ['nothing to commit, working tree clean']
  return entries.map(([path, fileStatus]) => `${fileStatus}: ${path}`)
}

function formatLog(commits: Commit[]): string[] {
  if (commits.length === 0) return ['no commits yet']
  return commits.flatMap((commitEntry) => [
    `commit ${commitEntry.id}`,
    `    ${commitEntry.message}`,
  ])
}

function formatDiff(diffs: FileDiff[]): string[] {
  if (diffs.length === 0) return ['no changes']
  return diffs.map((fileDiff) =>
    fileDiff.status === 'removed' ? `removed: ${fileDiff.path}` : `modified: ${fileDiff.path}`,
  )
}

export function executeCommand(repoState: RepoState, command: ParsedCommand): ExecuteResult {
  switch (command.type) {
    case 'init': {
      const nextRepoState = init(repoState, command.initialBranchName)
      return { repoState: nextRepoState, output: ['Initialized empty Git repository'] }
    }
    case 'add': {
      const filePaths = command.filePaths.includes('.')
        ? Object.keys(repoState.workingDirectory)
        : command.filePaths
      return { repoState: add(repoState, filePaths), output: [] }
    }
    case 'commit': {
      const nextRepoState = commit(repoState, command.message)
      if (nextRepoState === repoState) {
        return { repoState, output: ['nothing to commit, working tree clean'] }
      }
      return {
        repoState: nextRepoState,
        output: [`[${resolveBranchLabel(nextRepoState)}] ${command.message}`],
      }
    }
    case 'status':
      return { repoState, output: formatStatus(status(repoState)) }
    case 'log':
      return { repoState, output: formatLog(log(repoState)) }
    case 'diff':
      return { repoState, output: formatDiff(diff(repoState)) }
  }
}
```

- [ ] **Step 4: Run the test to verify it passes**

```bash
pnpm exec vitest run src/command-parser/executeCommand.test.ts
```

Expected: PASS (12 tests).

- [ ] **Step 5: Commit**

```bash
git add src/command-parser/executeCommand.ts src/command-parser/executeCommand.test.ts
git commit -m "feat: dispatch parsed terminal commands to the git-engine"
```

---

### Task 4: Command-parser barrel export

**Files:**
- Create: `src/command-parser/index.ts`

**Interfaces:**
- Produces: re-exports of everything Task 5 (`Terminal`) needs: `parseCommand`, `executeCommand`, and types `ParsedCommand`, `ParseResult`, `ExecuteResult`, `SupportedCommandName`, plus the `SUPPORTED_COMMAND_NAMES` constant.

- [ ] **Step 1: Create the barrel**

Create `src/command-parser/index.ts`:

```ts
export { parseCommand } from './parseCommand'
export { executeCommand } from './executeCommand'
export type { ExecuteResult } from './executeCommand'
export type { ParsedCommand, ParseResult, SupportedCommandName } from './types'
export { SUPPORTED_COMMAND_NAMES } from './types'
```

- [ ] **Step 2: Verify the whole command-parser test suite still passes through the barrel**

```bash
pnpm exec vitest run src/command-parser
```

Expected: PASS (all tests from Tasks 1–3, unchanged — this step only adds a new file, no behavior change).

- [ ] **Step 3: Commit**

```bash
git add src/command-parser/index.ts
git commit -m "feat: add command-parser barrel export"
```

---

### Task 5: `Terminal` React component

**Files:**
- Create: `src/components/Terminal/Terminal.tsx`
- Create: `src/components/Terminal/Terminal.css`
- Test: `src/components/Terminal/Terminal.test.tsx`

**Interfaces:**
- Consumes: `parseCommand`, `executeCommand`, `SUPPORTED_COMMAND_NAMES` and types `SupportedCommandName` from `../../command-parser` (Task 4); `RepoState`, `createEmptyRepo` from `../../git-engine` (issue #2, only used in the test file to build fixture state).
- Produces: default export `Terminal`, props `{ repoState: RepoState; onRepoStateChange: (next: RepoState) => void; supportedCommands?: ReadonlySet<SupportedCommandName> }`. No other module in this plan consumes it yet — it's ready for a future lesson-page issue to embed.

- [ ] **Step 1: Write the failing test**

Create `src/components/Terminal/Terminal.test.tsx`:

```tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Terminal from './Terminal'
import { createEmptyRepo } from '../../git-engine'

describe('Terminal', () => {
  it('renders a labeled command input', () => {
    render(<Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />)
    expect(screen.getByLabelText(/git command input/i)).toBeInTheDocument()
  })

  it('echoes a typed command into history and shows its output', async () => {
    const user = userEvent.setup()
    render(<Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(screen.getByText('git status')).toBeInTheDocument()
    expect(
      screen.getByText('nothing to commit, working tree clean'),
    ).toBeInTheDocument()
  })

  it('clears the input after submitting', async () => {
    const user = userEvent.setup()
    render(<Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />)

    const input: HTMLInputElement = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(input.value).toBe('')
  })

  it('calls onRepoStateChange with the updated repo state after a state-changing command', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(<Terminal repoState={createEmptyRepo()} onRepoStateChange={handleChange} />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init{Enter}')

    expect(handleChange).toHaveBeenCalledTimes(1)
    expect(handleChange.mock.calls[0][0].head).toEqual({
      type: 'branch',
      branchName: 'main',
    })
  })

  it('shows a helpful error for invalid input and does not call onRepoStateChange', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(<Terminal repoState={createEmptyRepo()} onRepoStateChange={handleChange} />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git rebase{Enter}')

    expect(screen.getByText('Unknown git command "rebase".')).toBeInTheDocument()
    expect(handleChange).not.toHaveBeenCalled()
  })

  it('never crashes on garbage input', async () => {
    const user = userEvent.setup()
    render(<Terminal repoState={createEmptyRepo()} onRepoStateChange={() => {}} />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, '!!! not a command at all{Enter}')

    expect(screen.getByLabelText(/git command input/i)).toBeInTheDocument()
  })

  it('respects a restricted supportedCommands allow-list', async () => {
    const user = userEvent.setup()
    render(
      <Terminal
        repoState={createEmptyRepo()}
        onRepoStateChange={() => {}}
        supportedCommands={new Set(['init'])}
      />,
    )

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git status{Enter}')

    expect(screen.getByText('"git status" isn\'t unlocked yet.')).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the test to verify it fails**

```bash
pnpm exec vitest run src/components/Terminal/Terminal.test.tsx
```

Expected: FAIL — `Failed to resolve import "./Terminal"`.

- [ ] **Step 3: Implement the component**

Create `src/components/Terminal/Terminal.css`:

```css
.terminal {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.75rem;
  border-radius: 0.375rem;
  background: #0d1117;
  color: #c9d1d9;
  font-family: 'Cascadia Code', 'Fira Code', Consolas, monospace;
  font-size: 0.875rem;
}

.terminal-line {
  white-space: pre-wrap;
  word-break: break-word;
}

.terminal-prompt {
  color: #c9d1d9;
}

.terminal-error {
  color: #ff7b72;
}

.terminal-prompt-marker {
  color: #58a6ff;
  margin-right: 0.375rem;
}

.terminal-input-row {
  display: flex;
  align-items: center;
}

.terminal-input-row input {
  flex: 1;
  background: transparent;
  border: none;
  outline: none;
  color: inherit;
  font: inherit;
}
```

Create `src/components/Terminal/Terminal.tsx`:

```tsx
import { useId, useState } from 'react'
import {
  executeCommand,
  parseCommand,
  SUPPORTED_COMMAND_NAMES,
} from '../../command-parser'
import type { SupportedCommandName } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import './Terminal.css'

interface TerminalProps {
  repoState: RepoState
  onRepoStateChange: (next: RepoState) => void
  supportedCommands?: ReadonlySet<SupportedCommandName>
}

interface HistoryEntry {
  id: string
  input: string
  output: string[]
  isError: boolean
}

const DEFAULT_SUPPORTED_COMMANDS = new Set<SupportedCommandName>(SUPPORTED_COMMAND_NAMES)

function Terminal({
  repoState,
  onRepoStateChange,
  supportedCommands = DEFAULT_SUPPORTED_COMMANDS,
}: TerminalProps) {
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [inputValue, setInputValue] = useState('')
  const inputId = useId()

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const trimmed = inputValue.trim()
    if (trimmed.length === 0) return

    const parseResult = parseCommand(trimmed, supportedCommands)
    if (!parseResult.ok) {
      setHistory((previous) => [
        ...previous,
        { id: crypto.randomUUID(), input: trimmed, output: [parseResult.error], isError: true },
      ])
      setInputValue('')
      return
    }

    const { repoState: nextRepoState, output } = executeCommand(repoState, parseResult.command)
    if (nextRepoState !== repoState) {
      onRepoStateChange(nextRepoState)
    }
    setHistory((previous) => [
      ...previous,
      { id: crypto.randomUUID(), input: trimmed, output, isError: false },
    ])
    setInputValue('')
  }

  return (
    <div className="terminal">
      <div>
        {history.map((entry) => (
          <div key={entry.id}>
            <div className="terminal-line terminal-prompt">
              <span className="terminal-prompt-marker">$</span>
              {entry.input}
            </div>
            {entry.output.map((line, index) => (
              <div
                key={index}
                className={entry.isError ? 'terminal-line terminal-error' : 'terminal-line'}
              >
                {line}
              </div>
            ))}
          </div>
        ))}
      </div>
      <form className="terminal-input-row" onSubmit={handleSubmit}>
        <span className="terminal-prompt-marker">$</span>
        <label htmlFor={inputId} className="sr-only">
          git command input
        </label>
        <input
          id={inputId}
          value={inputValue}
          onChange={(event) => setInputValue(event.target.value)}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </form>
    </div>
  )
}

export default Terminal
```

The `sr-only` class hides the label visually while keeping it in the accessibility tree (screen readers, and Testing Library's `getByLabelText`). Add it to `src/index.css` since it's a generic utility, not terminal-specific:

```css
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}
```

Append that block to the end of `src/index.css`.

- [ ] **Step 4: Run the test to verify it passes**

```bash
pnpm exec vitest run src/components/Terminal/Terminal.test.tsx
```

Expected: PASS (7 tests).

- [ ] **Step 5: Run the full test suite, lint, and typecheck**

```bash
pnpm test
pnpm lint
pnpm exec tsc -b
```

Expected: all PASS — no regressions in `src/git-engine` or `src/routes` tests, no lint errors, no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/components/Terminal/Terminal.tsx src/components/Terminal/Terminal.css src/components/Terminal/Terminal.test.tsx src/index.css
git commit -m "feat: add terminal-style command input component"
```

---

### Task 6: Update CLAUDE.md project status

**Files:**
- Modify: `CLAUDE.md`

**Interfaces:**
- None — documentation only.

- [ ] **Step 1: Add a paragraph documenting what landed**

In `CLAUDE.md`, after the paragraph ending "...those are issue #4 onward." (currently the last sentence of the "Project status" section's third paragraph), add a new paragraph:

```markdown

The terminal command-input layer (issue #4) has also landed: `src/command-parser/` holds three pure, UI-agnostic pieces — `tokenize` (quote-aware string splitting), `parseCommand` (raw string -> typed `ParsedCommand` or a helpful error, given an optional allow-list of command names for future lesson-unlock restrictions), and `executeCommand` (dispatches a `ParsedCommand` to the matching `git-engine` operation and formats its result into terminal output lines) — all re-exported from `src/command-parser/index.ts`. `src/components/Terminal/Terminal.tsx` is the React component: a controlled `repoState`/`onRepoStateChange` pair, an input, and a scrolling history of echoed commands and their output. It is not yet embedded in any route — that's for a future lesson-content issue to wire up, same as the git-engine operations from issue #3 aren't wired to any route yet either.
```

- [ ] **Step 2: Commit**

```bash
git add CLAUDE.md
git commit -m "docs: record terminal command-input layer in project status"
```

---

## Self-Review Notes

- **Spec coverage:** Acceptance criteria — "accepts typed input, shows command history" (Task 5), "parses supported commands into engine calls" (Tasks 2–3, wired in Task 5), "unsupported/invalid input shows a helpful error, never crashes" (Task 2 error paths + Task 5 tests asserting no crash and no `onRepoStateChange` call), "unit tests for the parser covering valid and invalid input" (Task 2's 19-case test file). Design spec's "only commands/flags relevant to unlocked lessons" — satisfied by the `supportedCommands` parameter threading through `parseCommand` -> `Terminal`, tested in Task 5's allow-list test.
- **No placeholders:** every step has complete, runnable code; no TODOs.
- **Type consistency:** `ParsedCommand`/`ParseResult` (Task 2) match the shapes consumed by `executeCommand` (Task 3) and `Terminal` (Task 5); `ExecuteResult` (Task 3) matches what `Terminal` destructures (`repoState`, `output`); `SupportedCommandName`/`SUPPORTED_COMMAND_NAMES` (Task 2) match the barrel (Task 4) and the `Terminal` prop type (Task 5).
