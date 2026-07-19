# git add Lesson Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement GitHub issue #11 — the `git add` Concept Lesson, including `git restore --staged` support (engine + parser) so the lesson's partial-staging challenge has no unrecoverable state, and a staging-aware goal-state validator.

**Architecture:** Four sequential tasks. Task 1 adds the `restore` engine operation. Task 2 wires `restore` through the command layer (parser types, `parseCommand`, `executeCommand`, walkthrough-step equality) — one task because the `ParsedCommand` union couples those files at compile time. Task 3 adds the optional `stagingArea` field to `TargetStateDescriptor` and teaches `validateGoalState` to check it. Task 4 authors `gitAddLesson`, registers it as World 1's second lesson, and updates the README.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies, no UI changes.

**Spec:** `docs/superpowers/specs/2026-07-19-git-add-lesson-design.md`

## Global Constraints

- No new npm dependencies. No UI/component changes — `LessonPage` renders the new lesson entirely from content data.
- Only the `--staged` form of `restore` exists anywhere. Plain `git restore <file>` must fail at parse with an error containing the phrase `discards your uncommitted file changes`.
- Engine immutability contract: fresh top-level object, shallow-copied `stagingArea`, structural sharing (`toBe`-identity) for untouched fields; the working directory is never modified by `restore`.
- Content fixtures use hand-authored commit ids/timestamps — never `crypto.randomUUID()` or `Date.now()` in lesson data.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: Engine `restore` operation

**Files:**
- Create: `src/git-engine/operations/restore.ts`
- Create: `src/git-engine/operations/restore.test.ts`
- Modify: `src/git-engine/index.ts` (one export line)

**Interfaces:**
- Consumes: `resolveHeadTree(repoState): FileTree` from `src/git-engine/operations/resolveHead.ts` (returns `{}` for an unborn branch); `FilePath`, `RepoState` from `src/git-engine/types.ts`.
- Produces (consumed by Task 2): `restore(repoState: RepoState, filePaths: FilePath[]): RepoState`, exported from the `src/git-engine` barrel.

- [ ] **Step 1: Write the failing tests**

Create `src/git-engine/operations/restore.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { restore } from './restore'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithBaselineCommit(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: {
        id: 'c1',
        parents: [],
        message: 'baseline',
        timestamp: 1,
        tree: { 'menu.txt': 'v1' },
      },
    },
    branches: { main: 'c1' },
    stagingArea: { 'menu.txt': 'v1' },
    workingDirectory: { 'menu.txt': 'v1' },
  }
}

describe('restore', () => {
  it('reverts a staged modification back to the HEAD content', () => {
    const repo: RepoState = {
      ...repoWithBaselineCommit(),
      stagingArea: { 'menu.txt': 'v2' },
      workingDirectory: { 'menu.txt': 'v2' },
    }
    const result = restore(repo, ['menu.txt'])
    expect(result.stagingArea).toEqual({ 'menu.txt': 'v1' })
  })

  it('removes a newly staged file that is not in the HEAD commit', () => {
    const repo: RepoState = {
      ...repoWithBaselineCommit(),
      stagingArea: { 'menu.txt': 'v1', 'specials.txt': 's1' },
      workingDirectory: { 'menu.txt': 'v1', 'specials.txt': 's1' },
    }
    const result = restore(repo, ['specials.txt'])
    expect(result.stagingArea).toEqual({ 'menu.txt': 'v1' })
  })

  it('removes any staged path when the branch has no commits yet', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'a' },
      stagingArea: { 'a.txt': 'a' },
    }
    const result = restore(repo, ['a.txt'])
    expect(result.stagingArea).toEqual({})
  })

  it('ignores a path that is in neither the staging area nor HEAD', () => {
    const repo = repoWithBaselineCommit()
    const result = restore(repo, ['missing.txt'])
    expect(result.stagingArea).toEqual({ 'menu.txt': 'v1' })
  })

  it('leaves the working directory untouched, by identity', () => {
    const repo: RepoState = {
      ...repoWithBaselineCommit(),
      stagingArea: { 'menu.txt': 'v2' },
      workingDirectory: { 'menu.txt': 'v3' },
    }
    const result = restore(repo, ['menu.txt'])
    expect(result.workingDirectory).toBe(repo.workingDirectory)
  })

  it('shares untouched fields with the input state', () => {
    const repo = repoWithBaselineCommit()
    const result = restore(repo, ['menu.txt'])
    expect(result.commits).toBe(repo.commits)
    expect(result.branches).toBe(repo.branches)
  })

  it('does not mutate the input repoState', () => {
    const repo: RepoState = {
      ...repoWithBaselineCommit(),
      stagingArea: { 'menu.txt': 'v2' },
    }
    const before = structuredClone(repo)
    restore(repo, ['menu.txt'])
    expect(repo).toEqual(before)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run src/git-engine/operations/restore.test.ts`
Expected: FAIL — `./restore` module does not exist.

- [ ] **Step 3: Write the implementation**

Create `src/git-engine/operations/restore.ts` with exactly:

```ts
import { resolveHeadTree } from './resolveHead'
import type { FilePath, RepoState } from '../types'

export function restore(repoState: RepoState, filePaths: FilePath[]): RepoState {
  const headTree = resolveHeadTree(repoState)
  const stagingArea = { ...repoState.stagingArea }
  for (const path of filePaths) {
    if (path in headTree) {
      stagingArea[path] = headTree[path]
    } else {
      delete stagingArea[path]
    }
  }
  return { ...repoState, stagingArea }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm exec vitest run src/git-engine/operations/restore.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Export from the barrel**

In `src/git-engine/index.ts`, after the line `export { add } from './operations/add'`, insert:

```ts
export { restore } from './operations/restore'
```

- [ ] **Step 6: Run the full test suite and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 7: Commit**

```bash
git add src/git-engine/operations/restore.ts src/git-engine/operations/restore.test.ts src/git-engine/index.ts
git commit -m "feat: add restore engine operation with staged-restore semantics"
```

---

## Task 2: Command-layer `restore` support

**Files:**
- Modify: `src/command-parser/types.ts`
- Modify: `src/command-parser/parseCommand.ts`
- Modify: `src/command-parser/executeCommand.ts`
- Modify: `src/validation/validateWalkthroughStep.ts`
- Modify: `src/command-parser/parseCommand.test.ts` (append)
- Modify: `src/command-parser/executeCommand.test.ts` (append)
- Modify: `src/validation/validateWalkthroughStep.test.ts` (append)

These four source files change together in one task because adding `'restore'` to the `ParsedCommand` union immediately breaks the exhaustive switches in `executeCommand` and `parsedCommandsEqual` — the code cannot compile with only part of this task done.

**Interfaces:**
- Consumes: `restore(repoState, filePaths)` from the `src/git-engine` barrel (Task 1).
- Produces (consumed by Task 4): `{ type: 'restore'; filePaths: string[] }` as a `ParsedCommand` variant; `'restore'` as a `SupportedCommandName`; `git restore --staged <file>...` parsing (`.` allowed as a path, expanded by `executeCommand` over the currently staged paths).

- [ ] **Step 1: Write the failing parser tests**

Append to the end of `src/command-parser/parseCommand.test.ts` (reuse the file's existing imports; it already imports `parseCommand`):

```ts
describe('parseCommand: restore', () => {
  it('parses git restore --staged with a single file', () => {
    expect(parseCommand('git restore --staged menu.txt')).toEqual({
      ok: true,
      command: { type: 'restore', filePaths: ['menu.txt'] },
    })
  })

  it('parses git restore --staged with multiple files', () => {
    expect(parseCommand('git restore --staged a.txt b.txt')).toEqual({
      ok: true,
      command: { type: 'restore', filePaths: ['a.txt', 'b.txt'] },
    })
  })

  it('parses git restore --staged .', () => {
    expect(parseCommand('git restore --staged .')).toEqual({
      ok: true,
      command: { type: 'restore', filePaths: ['.'] },
    })
  })

  it('rejects the plain working-tree form and explains why', () => {
    const result = parseCommand('git restore menu.txt')
    expect(result.ok).toBe(false)
    if (!result.ok) {
      expect(result.error).toContain('discards your uncommitted file changes')
      expect(result.error).toContain('git restore --staged <file>')
    }
  })

  it('rejects bare git restore with a usage error', () => {
    expect(parseCommand('git restore')).toEqual({
      ok: false,
      error: 'Usage: git restore --staged <file>...',
    })
  })

  it('rejects git restore --staged without files with a usage error', () => {
    expect(parseCommand('git restore --staged')).toEqual({
      ok: false,
      error: 'Usage: git restore --staged <file>...',
    })
  })
})
```

- [ ] **Step 2: Write the failing executeCommand tests**

Append to the end of `src/command-parser/executeCommand.test.ts` (the file already imports `executeCommand`, `createEmptyRepo`, and `RepoState` — reuse them):

```ts
describe('executeCommand: restore', () => {
  function repoWithStagedFiles(): RepoState {
    return {
      ...createEmptyRepo(),
      workingDirectory: { 'a.txt': 'a', 'b.txt': 'b' },
      stagingArea: { 'a.txt': 'a', 'b.txt': 'b' },
    }
  }

  it('unstages the named file and produces no output', () => {
    const result = executeCommand(repoWithStagedFiles(), {
      type: 'restore',
      filePaths: ['a.txt'],
    })
    expect(result.repoState.stagingArea).toEqual({ 'b.txt': 'b' })
    expect(result.output).toEqual([])
  })

  it('expands "." to every currently staged path', () => {
    const result = executeCommand(repoWithStagedFiles(), {
      type: 'restore',
      filePaths: ['.'],
    })
    expect(result.repoState.stagingArea).toEqual({})
  })
})
```

- [ ] **Step 3: Write the failing walkthrough-equality tests**

Append to the end of `src/validation/validateWalkthroughStep.test.ts` (the file already imports `validateWalkthroughStep`; if `WalkthroughStep` is not yet imported, add `import type { WalkthroughStep } from '../lesson-content'`):

```ts
describe('validateWalkthroughStep: restore', () => {
  const step: WalkthroughStep = {
    narration: 'Unstage recipes.txt.',
    accepted: [{ type: 'restore', filePaths: ['recipes.txt'] }],
  }

  it('accepts a matching restore command', () => {
    expect(
      validateWalkthroughStep(step, { type: 'restore', filePaths: ['recipes.txt'] }),
    ).toBe(true)
  })

  it('rejects a restore naming different files', () => {
    expect(
      validateWalkthroughStep(step, { type: 'restore', filePaths: ['menu.txt'] }),
    ).toBe(false)
  })

  it('rejects an add with the same file paths', () => {
    expect(
      validateWalkthroughStep(step, { type: 'add', filePaths: ['recipes.txt'] }),
    ).toBe(false)
  })
})
```

- [ ] **Step 4: Run the new tests to verify they fail**

Run: `pnpm exec vitest run src/command-parser src/validation/validateWalkthroughStep.test.ts`
Expected: FAIL — the `restore` tests fail (type errors for the unknown `'restore'` variant and/or `Unknown git command "restore"`).

- [ ] **Step 5: Implement the command layer**

In `src/command-parser/types.ts`, replace the `ParsedCommand` union and `SUPPORTED_COMMAND_NAMES` so the file reads:

```ts
export type ParsedCommand =
  | { type: 'init'; initialBranchName?: string }
  | { type: 'add'; filePaths: string[] }
  | { type: 'restore'; filePaths: string[] }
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
  'restore',
  'commit',
  'status',
  'log',
  'diff',
] as const

export type SupportedCommandName = (typeof SUPPORTED_COMMAND_NAMES)[number]
```

In `src/command-parser/parseCommand.ts`, after the `parseAdd` function, insert:

```ts
function parseRestore(args: string[]): ParseResult {
  if (args.length === 0 || (args[0] === '--staged' && args.length === 1)) {
    return { ok: false, error: 'Usage: git restore --staged <file>...' }
  }
  if (args[0] !== '--staged') {
    return {
      ok: false,
      error:
        "git restore without --staged discards your uncommitted file changes and can't be undone — this game doesn't support it. To unstage a file, use: git restore --staged <file>",
    }
  }
  return { ok: true, command: { type: 'restore', filePaths: args.slice(1) } }
}
```

and in the `switch (subcommand)` at the bottom, after `case 'add': return parseAdd(args)`, insert:

```ts
    case 'restore':
      return parseRestore(args)
```

In `src/command-parser/executeCommand.ts`, change the first import line to include `restore`:

```ts
import { add, commit, diff, init, log, restore, status } from '../git-engine'
```

and in the `switch (command.type)`, after the `case 'add'` block, insert:

```ts
    case 'restore': {
      const filePaths = command.filePaths.includes('.')
        ? Object.keys(repoState.stagingArea)
        : command.filePaths
      return { repoState: restore(repoState, filePaths), output: [] }
    }
```

In `src/validation/validateWalkthroughStep.ts`, in `parsedCommandsEqual`, replace the `case 'add':` line so `add` and `restore` share the array comparison:

```ts
    case 'add':
    case 'restore':
      return arraysEqual(a.filePaths, (b as typeof a).filePaths)
```

- [ ] **Step 6: Run the new tests to verify they pass**

Run: `pnpm exec vitest run src/command-parser src/validation/validateWalkthroughStep.test.ts`
Expected: PASS, including the 11 new tests.

- [ ] **Step 7: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites.

Run: `pnpm exec tsc -b`
Expected: no type errors.

Run: `pnpm exec eslint .`
Expected: no errors.

- [ ] **Step 8: Commit**

```bash
git add src/command-parser/types.ts src/command-parser/parseCommand.ts src/command-parser/executeCommand.ts src/validation/validateWalkthroughStep.ts src/command-parser/parseCommand.test.ts src/command-parser/executeCommand.test.ts src/validation/validateWalkthroughStep.test.ts
git commit -m "feat: support git restore --staged in the command layer"
```

---

## Task 3: Staging-aware goal-state validation

**Files:**
- Modify: `src/lesson-content/types.ts` (one field)
- Modify: `src/validation/validateGoalState.ts`
- Modify: `src/validation/validateGoalState.test.ts` (append)

**Interfaces:**
- Consumes: existing `TargetStateDescriptor` / `ValidateGoalState` contracts.
- Produces (consumed by Task 4): optional `stagingArea?: Record<string, string>` on `TargetStateDescriptor`; when present, `validateGoalState` requires the repo's staging area to match it exactly (same semantics as branch tip trees); when absent, behavior is unchanged.

- [ ] **Step 1: Write the failing tests**

Append to the end of `src/validation/validateGoalState.test.ts` (reuse the file's existing imports of `validateGoalState`, `createEmptyRepo`, and types; add any of these that are missing: `import type { RepoState } from '../git-engine'`, `import type { TargetStateDescriptor } from '../lesson-content'`):

```ts
describe('validateGoalState: stagingArea', () => {
  const baseTarget: TargetStateDescriptor = {
    branches: {},
    head: { type: 'branch', branchName: 'main' },
  }

  function repoWithStaging(stagingArea: Record<string, string>): RepoState {
    return { ...createEmptyRepo(), stagingArea }
  }

  it('passes when the staging area matches exactly', () => {
    expect(
      validateGoalState(repoWithStaging({ 'a.txt': 'a' }), {
        ...baseTarget,
        stagingArea: { 'a.txt': 'a' },
      }),
    ).toBe(true)
  })

  it('fails when a required file is missing from staging', () => {
    expect(
      validateGoalState(repoWithStaging({}), {
        ...baseTarget,
        stagingArea: { 'a.txt': 'a' },
      }),
    ).toBe(false)
  })

  it('fails when an extra file is staged', () => {
    expect(
      validateGoalState(repoWithStaging({ 'a.txt': 'a', 'extra.txt': 'x' }), {
        ...baseTarget,
        stagingArea: { 'a.txt': 'a' },
      }),
    ).toBe(false)
  })

  it('fails when a staged file has the wrong content', () => {
    expect(
      validateGoalState(repoWithStaging({ 'a.txt': 'wrong' }), {
        ...baseTarget,
        stagingArea: { 'a.txt': 'a' },
      }),
    ).toBe(false)
  })

  it('ignores the staging area when the target omits it', () => {
    expect(validateGoalState(repoWithStaging({ 'x.txt': 'y' }), baseTarget)).toBe(true)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm exec vitest run src/validation/validateGoalState.test.ts`
Expected: FAIL — `stagingArea` is not a known property of `TargetStateDescriptor` (type error), and the match/mismatch assertions fail.

- [ ] **Step 3: Implement**

In `src/lesson-content/types.ts`, add the optional field to `TargetStateDescriptor`:

```ts
export interface TargetStateDescriptor {
  branches: Record<string, TargetBranchDescriptor>
  head: TargetHeadDescriptor
  stagingArea?: Record<string, string>
}
```

In `src/validation/validateGoalState.ts`, insert before the final `return true`:

```ts
  if (target.stagingArea !== undefined && !treesEqual(repoState.stagingArea, target.stagingArea)) {
    return false
  }
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm exec vitest run src/validation/validateGoalState.test.ts`
Expected: PASS, including the 5 new tests.

- [ ] **Step 5: Run the full test suite and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites (the field is optional — nothing existing changes).

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 6: Commit**

```bash
git add src/lesson-content/types.ts src/validation/validateGoalState.ts src/validation/validateGoalState.test.ts
git commit -m "feat: allow goal-state targets to assert the staging area"
```

---

## Task 4: Author gitAddLesson and register it

**Files:**
- Create: `src/lesson-content/lessons/gitAddLesson.ts`
- Create: `src/lesson-content/lessons/gitAddLesson.test.ts`
- Modify: `src/lesson-content/worlds.ts` (import + one array entry)
- Modify: `src/lesson-content/index.ts` (one export line)
- Modify: `README.md` (command list sentence)

**Interfaces:**
- Consumes: `ConceptLesson` (Task 3's extended `TargetStateDescriptor`), `{ type: 'restore' }` commands (Task 2), `createEmptyRepo`, `Commit`, `RepoState` from `src/git-engine`.
- Produces: `gitAddLesson: ConceptLesson` — reachable at `/world/world-1/lesson/git-add` once listed in `WORLDS`.

- [ ] **Step 1: Write the lesson content**

Create `src/lesson-content/lessons/gitAddLesson.ts` with exactly:

```ts
import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const BASELINE_MENU = 'Espresso\nFilter coffee\n'
const BASELINE_RECIPES = 'Espresso: 18g in, 36g out\n'
const UPDATED_MENU = 'Espresso\nFilter coffee\nFlat white\n'
const NEW_SPECIALS = "Today's special: cardamom bun\n"

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  workingDirectory: {
    'menu.txt': BASELINE_MENU,
    'recipes.txt': BASELINE_RECIPES,
  },
}

const baselineCommit: Commit = {
  id: 'baseline',
  parents: [],
  message: 'Open the café',
  timestamp: 1,
  tree: { 'menu.txt': BASELINE_MENU, 'recipes.txt': BASELINE_RECIPES },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: { ...baselineCommit.tree },
  workingDirectory: {
    'menu.txt': UPDATED_MENU,
    'recipes.txt': BASELINE_RECIPES,
    'specials.txt': NEW_SPECIALS,
    'scratch.txt': 'idea: lavender latte?\n',
  },
}

export const gitAddLesson: ConceptLesson = {
  id: 'git-add',
  worldId: 'world-1',
  title: 'git add',
  commandName: 'add',
  explainer: {
    explainerText:
      "A commit saves a snapshot of your project, but you choose what goes into it. git add copies a file's current contents into the staging area — the draft of your next save point. Files you don't add stay out of the next commit.",
    metaphorText:
      "Think of the staging area as a loading dock behind your workshop. git add carries a box onto the dock. Nothing ships until the truck leaves — that's a commit — and only what's on the dock goes with it. Put a box on by mistake? git restore --staged takes it back off, and the box itself is never damaged.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        'Two new files are sitting in your working directory. See where they stand — run git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "Both are untracked: Git sees them but isn't tracking them yet. Stage the menu — run git add menu.txt.",
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Look again — run git status.',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'menu.txt is on the dock; recipes.txt is still untracked. Stage the rest — git add . stages everything in the working directory.',
      accepted: [
        { type: 'add', filePaths: ['.'] },
        { type: 'add', filePaths: ['recipes.txt'] },
        { type: 'add', filePaths: ['menu.txt', 'recipes.txt'] },
        { type: 'add', filePaths: ['recipes.txt', 'menu.txt'] },
      ],
    },
    {
      narration:
        'Changed your mind about the recipes — take that box back off the dock with git restore --staged recipes.txt.',
      accepted: [{ type: 'restore', filePaths: ['recipes.txt'] }],
    },
    {
      narration:
        'One last look — run git status. recipes.txt is untracked again, and its contents were never touched.',
      accepted: [{ type: 'status' }],
    },
  ],
  challenge: {
    promptText:
      "The menu changed and today's specials are ready to publish. Stage the updated menu.txt and the new specials.txt for the next save — but leave scratch.txt out. Staged something by mistake? git restore --staged <file> takes it back off the dock.",
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: { 'menu.txt': BASELINE_MENU, 'recipes.txt': BASELINE_RECIPES },
        },
      },
      head: { type: 'branch', branchName: 'main' },
      stagingArea: {
        'menu.txt': UPDATED_MENU,
        'recipes.txt': BASELINE_RECIPES,
        'specials.txt': NEW_SPECIALS,
      },
    },
  },
}
```

- [ ] **Step 2: Write the failing content-integrity tests**

Create `src/lesson-content/lessons/gitAddLesson.test.ts` with exactly:

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitAddLesson } from './gitAddLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

const canonicalWalkthroughInputs = [
  'git status',
  'git add menu.txt',
  'git status',
  'git add .',
  'git restore --staged recipes.txt',
  'git status',
]

describe('gitAddLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order', () => {
    let stepIndex = 0
    let complete = false
    for (const input of canonicalWalkthroughInputs) {
      const parsed = parseCommand(input)
      if (!parsed.ok) {
        throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      }
      const advance = advanceWalkthrough(
        gitAddLesson.walkthrough,
        stepIndex,
        parsed.command,
      )
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('leaves only menu.txt staged after replaying the canonical commands', () => {
    let state = gitAddLesson.walkthroughStartingState
    for (const input of canonicalWalkthroughInputs) {
      state = run(state, input)
    }
    expect(state.stagingArea).toEqual({
      'menu.txt': gitAddLesson.walkthroughStartingState.workingDirectory['menu.txt'],
    })
  })
})

describe('gitAddLesson challenge', () => {
  const challenge = gitAddLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitAddLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by staging exactly menu.txt and specials.txt', () => {
    const state = run(challenge.startingState, 'git add menu.txt specials.txt')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is recoverable after over-staging with git add .', () => {
    let state = run(challenge.startingState, 'git add .')
    expect(validateGoalState(state, challenge.target)).toBe(false)
    state = run(state, 'git restore --staged scratch.txt')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })
})
```

- [ ] **Step 3: Run the tests — content file exists, so they should already pass; verify**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitAddLesson.test.ts`
Expected: PASS (5 tests). If any fail, the lesson data (not the test) is wrong — fix `gitAddLesson.ts` until the integrity tests pass.

- [ ] **Step 4: Register the lesson**

In `src/lesson-content/worlds.ts`, add the import after the `gitInitLesson` import:

```ts
import { gitAddLesson } from './lessons/gitAddLesson'
```

and change world-1's `lessons` array to:

```ts
    lessons: [gitInitLesson, gitAddLesson],
```

In `src/lesson-content/index.ts`, after the `gitInitLesson` export line, insert:

```ts
export { gitAddLesson } from './lessons/gitAddLesson'
```

- [ ] **Step 5: Update the README command list**

In `README.md`, replace the sentence:

```
The MVP covers three worlds and ~12 core commands: `init`/`add`/`commit`/
`status`/`log`/`diff`, `branch`/`checkout`/`merge`, and `remote`/`clone`/
`push`/`pull`/`fetch`.
```

with:

```
The MVP covers three worlds and ~12 core commands: `init`/`add`/`commit`/
`status`/`log`/`diff` (plus `restore --staged` for unstaging), `branch`/
`checkout`/`merge`, and `remote`/`clone`/`push`/`pull`/`fetch`.
```

- [ ] **Step 6: Run the full test suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites — including `worlds.test.ts` (its derivation invariants now also cover `gitAddLesson`) and the `WorldListPage` tests (the new lesson link renders from content data).

Run: `pnpm exec eslint .`
Expected: no errors.

Run: `pnpm exec tsc -b`
Expected: no type errors.

- [ ] **Step 7: Commit**

```bash
git add src/lesson-content/lessons/gitAddLesson.ts src/lesson-content/lessons/gitAddLesson.test.ts src/lesson-content/worlds.ts src/lesson-content/index.ts README.md
git commit -m "feat: author git add lesson with unstage walkthrough and partial-staging challenge"
```

---

## Not in scope for this plan

- Plain (working-tree) `git restore`, `--worktree`, `--source` — parser-rejected by design.
- `git reset <file>` as an unstaging alias.
- A dedicated `restore` lesson, staging-area visualization, or any UI change.
- Lesson/world locking; `currentWorldId` stays unused.

## Verification

1. `pnpm exec vitest run` — all tests pass, including the new `restore.test.ts` (7), the command-layer additions (11), `validateGoalState` staging cases (5), and `gitAddLesson.test.ts` (5).
2. `pnpm exec tsc -b` — no type errors (strict mode).
3. `pnpm exec eslint .` — no lint errors.
4. End-to-end via the project verify skill (`.claude/skills/verify/SKILL.md`): from `/`, World 1 lists both lessons; open `git add`, play the 6-step walkthrough (including the `git restore --staged recipes.txt` beat); in the challenge, run `git add .` then `git restore --staged scratch.txt` and confirm "Lesson Complete!"; back on `/`, `git add` shows the ✓. Also confirm `git restore menu.txt` in the challenge prints the explanatory rejection.
