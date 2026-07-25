# .gitignore Pattern-Matching Support (Issue #47) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the engine a concept of ignored files, driven by a `.gitignore` file that is itself just a regular tracked file in `workingDirectory`. Files matched by its patterns must (a) be excluded from `status`'s untracked-file listing, and (b) be skipped by `git add .` / `git add <dir>` wildcard adds — while an exact-path `git add <ignored-file>` can still force-add it, matching real git's default behavior (no `-f` flag modeling needed).

**Architecture:** A new pure, non-exported helper `src/git-engine/operations/isIgnored.ts` reads `.gitignore` out of `repoState.workingDirectory`, parses it into a small pattern list, and answers `isIgnored(repoState, path): boolean`. `status.ts` consumes it to keep matched untracked paths out of the returned `StatusMap` entirely. `add.ts` consumes it only for the wildcard-expansion case (`git add .`/`git add <dir>`), which is expanded in `executeCommand.ts` today, not in `add()` itself — so the actual skip has to happen at the `executeCommand.ts` call site, with `add()` itself staying a dumb "stage exactly these paths" function that force-adds anything passed to it explicitly. This preserves the existing exact-path force-add behavior for free: `add()` never consults ignore rules, only the wildcard-expansion step does.

**Tech Stack:** TypeScript (strict), Vitest.

## Global Constraints

- Follow the existing convention of internal, non-barrel-exported helpers (`resolveHead.ts` is the precedent) — `isIgnored.ts` is imported directly from sibling files in `src/git-engine/operations/`, never added to `src/git-engine/index.ts`.
- `.gitignore` matching only ever excludes files from being *auto-selected* by wildcard operations (`status` untracked listing, `git add .`/`<dir>` expansion). It must never block an exact, explicitly-named `git add <file>` — that's real git's default (no `-f`), and the issue explicitly calls this out.
- Keep the pattern language intentionally small — this engine is "conceptually faithful, not byte-for-byte." Support exactly three pattern shapes:
  1. **Exact filename/path match** — `secrets.txt`, `notes/draft.txt` (compared against the full path, matching real git's behavior for a pattern containing no wildcard).
  2. **Extension glob** — `*.ext` (matches any path whose final segment ends with `.ext`).
  3. **Directory prefix** — a pattern ending in `/` (e.g. `build/`) matches any path with that directory as a prefix segment (e.g. `build/output.txt`, `build/nested/x.txt`).
  - Explicitly **not** supported: `**`, `!`-negation, mid-pattern `*`/`?` wildcards, anchored-vs-unanchored distinction (real git treats a pattern with no `/` as matching at any depth by basename; to keep this simple, exact and glob patterns match by comparing against the path's final segment, not just full-path equality — see Task 1 for the precise algorithm), comments (`#`), and blank-line/whitespace edge cases beyond a plain `.trim()` + skip-empty-lines.
  - Justification: these three shapes cover the overwhelming majority of real-world `.gitignore` content (single extensions, generated-output directories, specific files) a learner would plausibly type, while keeping the parser and matcher each under ~20 lines with no regex-glob library dependency.
- `.gitignore` itself is never ignored by its own rules (it must always be visible/addable so a learner can edit and commit it).
- No changes to `TargetStateDescriptor` or `validateGoalState` — ignored files never enter `stagingArea` or a commit `tree` through the paths this issue touches, so nothing about goal-state shape changes. (A file matching `.gitignore` that a lesson author explicitly force-adds by exact path still ends up staged/committed exactly like any other file today — validation doesn't need to know *why* a file is staged.)
- No CommitGraph/visualization changes.
- No lesson content changes in this issue — this is engine-only. (A future issue could add a dedicated `.gitignore` lesson; out of scope here.)

---

### Task 1: Add the `isIgnored` helper

**Files:**
- Add: `src/git-engine/operations/isIgnored.ts`
- Add: `src/git-engine/operations/isIgnored.test.ts`

**Interfaces:**
- Consumes: `RepoState.workingDirectory` (`src/git-engine/types.ts`) — reads the `.gitignore` key if present.
- Produces: `isIgnored(repoState: RepoState, path: FilePath): boolean`, plus an internal (unexported, but tested indirectly through `isIgnored`) pattern-parsing step. Consumed by Task 2 (`status.ts`) and Task 3 (`executeCommand.ts`'s wildcard-add expansion).

- [ ] **Step 1: Write the failing tests**

Create `src/git-engine/operations/isIgnored.test.ts`:

```typescript
import { describe, expect, it } from 'vitest'
import { isIgnored } from './isIgnored'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithGitignore(gitignoreContent: string, extraFiles: Record<string, string> = {}) {
  const repo: RepoState = {
    ...createEmptyRepo(),
    workingDirectory: { '.gitignore': gitignoreContent, ...extraFiles },
  }
  return repo
}

describe('isIgnored', () => {
  it('returns false when there is no .gitignore in the working directory', () => {
    const repo: RepoState = { ...createEmptyRepo(), workingDirectory: { 'a.txt': 'hi' } }
    expect(isIgnored(repo, 'a.txt')).toBe(false)
  })

  it('matches an exact filename pattern', () => {
    const repo = repoWithGitignore('secrets.txt\n')
    expect(isIgnored(repo, 'secrets.txt')).toBe(true)
    expect(isIgnored(repo, 'other.txt')).toBe(false)
  })

  it('matches an exact path pattern by basename at any depth', () => {
    const repo = repoWithGitignore('secrets.txt\n')
    expect(isIgnored(repo, 'nested/secrets.txt')).toBe(true)
  })

  it('matches a *.ext glob pattern', () => {
    const repo = repoWithGitignore('*.log\n')
    expect(isIgnored(repo, 'debug.log')).toBe(true)
    expect(isIgnored(repo, 'nested/debug.log')).toBe(true)
    expect(isIgnored(repo, 'debug.log.txt')).toBe(false)
  })

  it('matches a directory-prefix pattern', () => {
    const repo = repoWithGitignore('build/\n')
    expect(isIgnored(repo, 'build/output.txt')).toBe(true)
    expect(isIgnored(repo, 'build/nested/output.txt')).toBe(true)
    expect(isIgnored(repo, 'notbuild/output.txt')).toBe(false)
  })

  it('supports multiple patterns, one per line', () => {
    const repo = repoWithGitignore('*.log\nbuild/\nsecrets.txt\n')
    expect(isIgnored(repo, 'debug.log')).toBe(true)
    expect(isIgnored(repo, 'build/x.txt')).toBe(true)
    expect(isIgnored(repo, 'secrets.txt')).toBe(true)
    expect(isIgnored(repo, 'menu.txt')).toBe(false)
  })

  it('skips blank lines when parsing patterns', () => {
    const repo = repoWithGitignore('*.log\n\n\nbuild/\n')
    expect(isIgnored(repo, 'debug.log')).toBe(true)
    expect(isIgnored(repo, 'build/x.txt')).toBe(true)
  })

  it('never ignores .gitignore itself, even if it would self-match', () => {
    const repo = repoWithGitignore('.gitignore\n')
    expect(isIgnored(repo, '.gitignore')).toBe(false)
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/git-engine/operations/isIgnored.test.ts`
Expected: FAIL — `./isIgnored` doesn't exist yet.

- [ ] **Step 3: Implement `isIgnored.ts`**

```typescript
import type { FilePath, RepoState } from '../types'

const GITIGNORE_PATH = '.gitignore'

function parsePatterns(gitignoreContent: string): string[] {
  return gitignoreContent
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
}

function basename(path: FilePath): string {
  const segments = path.split('/')
  return segments[segments.length - 1]
}

function matchesPattern(path: FilePath, pattern: string): boolean {
  if (pattern.endsWith('/')) {
    const dir = pattern.slice(0, -1)
    const segments = path.split('/')
    return segments.slice(0, -1).includes(dir)
  }
  if (pattern.startsWith('*.')) {
    const extension = pattern.slice(1) // ".ext"
    return basename(path).endsWith(extension)
  }
  return basename(path) === pattern || path === pattern
}

/** Whether `path` is matched by a pattern in the working directory's `.gitignore`, if one exists. `.gitignore` itself is never considered ignored. */
export function isIgnored(repoState: RepoState, path: FilePath): boolean {
  if (path === GITIGNORE_PATH) return false
  const gitignoreContent = repoState.workingDirectory[GITIGNORE_PATH]
  if (gitignoreContent === undefined) return false
  const patterns = parsePatterns(gitignoreContent)
  return patterns.some((pattern) => matchesPattern(path, pattern))
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/git-engine/operations/isIgnored.test.ts`
Expected: PASS — all cases green.

- [ ] **Step 5: Commit**

```bash
git add src/git-engine/operations/isIgnored.ts src/git-engine/operations/isIgnored.test.ts
git commit -m "feat: add isIgnored .gitignore pattern-matching helper"
```

---

### Task 2: Exclude ignored files from `status`'s untracked listing

**Files:**
- Modify: `src/git-engine/operations/status.ts`
- Modify: `src/git-engine/operations/status.test.ts`

**Interfaces:**
- Consumes: `isIgnored` (Task 1).
- Produces: no new exports — `status`'s signature and `StatusMap` shape are unchanged; only which paths appear in the result changes.

- [ ] **Step 1: Write the failing tests**

Add to `src/git-engine/operations/status.test.ts` (new `describe` block after the existing one, still importing `RepoState`/`createEmptyRepo`/`add`/`commit`/`status` already at the top of the file):

```typescript
describe('status: .gitignore', () => {
  it('excludes an untracked file matched by .gitignore', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { '.gitignore': '*.log\n', 'debug.log': 'oops', 'menu.txt': 'latte' },
    }
    expect(status(repo)).toEqual({
      '.gitignore': 'untracked',
      'menu.txt': 'untracked',
    })
  })

  it('still reports an ignored-pattern file if it was already staged or committed', () => {
    let repo: RepoState = {
      ...createEmptyRepo(),
      workingDirectory: { 'debug.log': 'v1' },
    }
    repo = add(repo, ['debug.log'])
    repo = commit(repo, 'force-added before .gitignore existed')
    repo = {
      ...repo,
      workingDirectory: { ...repo.workingDirectory, '.gitignore': '*.log\n', 'debug.log': 'v2' },
    }
    expect(status(repo)).toEqual({ '.gitignore': 'untracked', 'debug.log': 'modified' })
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/git-engine/operations/status.test.ts`
Expected: FAIL — `status` currently reports `debug.log` as `untracked` in the first case (no ignore filtering yet).

- [ ] **Step 3: Implement the exclusion in `status.ts`**

Update `src/git-engine/operations/status.ts`: import `isIgnored`, and skip a path only when it would otherwise be classified `untracked` (an ignored file that's already staged/committed/modified must still show up — matches real git, which only hides *untracked* ignored files, never ones already under version control):

```typescript
import { resolveHeadTree } from './resolveHead'
import { isIgnored } from './isIgnored'
import type { FileStatus, RepoState, StatusMap } from '../types'

export function status(repoState: RepoState): StatusMap {
  const committedTree = resolveHeadTree(repoState)
  const { workingDirectory, stagingArea } = repoState
  const allPaths = new Set([
    ...Object.keys(committedTree),
    ...Object.keys(stagingArea),
    ...Object.keys(workingDirectory),
  ])

  const result: StatusMap = {}
  for (const path of allPaths) {
    const workingContent = workingDirectory[path]
    const stagedContent = stagingArea[path]
    const committedContent = committedTree[path]

    let fileStatus: FileStatus
    if (workingContent !== stagedContent) {
      fileStatus =
        stagedContent === undefined && committedContent === undefined
          ? 'untracked'
          : 'modified'
    } else if (stagedContent !== committedContent) {
      fileStatus = 'staged'
    } else {
      fileStatus = 'committed'
    }

    if (fileStatus === 'untracked' && isIgnored(repoState, path)) continue
    result[path] = fileStatus
  }

  const conflict = repoState.mergeConflict
  if (conflict !== undefined) {
    for (const path of conflict.conflictedPaths) {
      if (stagingArea[path] === undefined) {
        result[path] = 'conflicted'
      }
    }
  }

  return result
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/git-engine/operations/status.test.ts`
Expected: PASS — all cases including the two new ones.

- [ ] **Step 5: Commit**

```bash
git add src/git-engine/operations/status.ts src/git-engine/operations/status.test.ts
git commit -m "feat: exclude .gitignore-matched files from status's untracked listing"
```

---

### Task 3: Skip ignored files in wildcard `git add .` / `git add <dir>`

**Files:**
- Modify: `src/command-parser/executeCommand.ts`
- Modify: `src/command-parser/executeCommand.test.ts`

**Interfaces:**
- Consumes: `isIgnored` (Task 1) — note this requires `executeCommand.ts` to import directly from `../git-engine/operations/isIgnored` (or add a deliberate, still-non-barrel re-export path) since `isIgnored` is not in the `src/git-engine/index.ts` barrel by design (see Global Constraints). Precedent: `executeCommand.ts` currently only imports from the barrel (`'../git-engine'`), so this is the one new exception — call it out explicitly in the import comment so a future reader doesn't "fix" it by adding `isIgnored` to the barrel.
- Produces: no new exports — behavior-only change to the existing `case 'add':` branch.

- [ ] **Step 1: Decide and confirm today's wildcard-add expansion behavior**

Current code in `executeCommand.ts` (`case 'add':`):

```typescript
case 'add': {
  const filePaths = command.filePaths.includes('.')
    ? Object.keys(repoState.workingDirectory)
    : command.filePaths
  return { repoState: add(repoState, filePaths), output: [] }
}
```

Today, `git add .` expands to *every* working-directory path and passes it straight to `add()`. There is currently no directory-scoped `git add <dir>` expansion distinct from `.` — `parseAdd` (`src/command-parser/parseCommand.ts`) treats every non-`.` argument as a literal file path passed through as-is (see `parseAdd`: `args.length === 0` is the only special case; otherwise `filePaths: args` verbatim). **Note for implementer:** confirm this by re-reading `parseAdd` and `executeCommand`'s `add` case before writing code — if a `<dir>`-prefix expansion already exists elsewhere it must be found and updated too; if (as this plan assumes) only literal `.` is special-cased today, this task only needs to change the `.` branch, and true directory-argument wildcard-add (`git add somedir`) is out of scope for this issue (the issue body says "git add . /<dir>" but the engine doesn't yet expand directory args distinctly from `.` — filing that gap is out of scope here; this task future-proofs by filtering ignored paths out of *whatever* set gets expanded from `.`, so if directory-arg expansion lands later it can reuse the same filter).

- [ ] **Step 2: Write the failing tests**

Add to `src/command-parser/executeCommand.test.ts`, in the existing `describe('executeCommand — add', ...)` block (or a new one immediately after it, matching whichever grouping convention the file already uses):

```typescript
it('skips .gitignore-matched files when wildcard-adding with "git add ."', () => {
  const repo: RepoState = {
    ...createEmptyRepo(),
    workingDirectory: { '.gitignore': '*.log\n', 'debug.log': 'oops', 'menu.txt': 'latte' },
  }
  const result = executeCommand(repo, { type: 'add', filePaths: ['.'] })
  // .gitignore itself is never ignored (Task 1), so a bare "git add ." still
  // stages it alongside menu.txt, while debug.log is skipped.
  expect(result.repoState.stagingArea).toEqual({ '.gitignore': '*.log\n', 'menu.txt': 'latte' })
})

it('still force-adds an ignored file when it is named exactly', () => {
  const repo: RepoState = {
    ...createEmptyRepo(),
    workingDirectory: { '.gitignore': '*.log\n', 'debug.log': 'oops' },
  }
  const result = executeCommand(repo, { type: 'add', filePaths: ['debug.log'] })
  expect(result.repoState.stagingArea).toEqual({ 'debug.log': 'oops' })
})
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `pnpm vitest run src/command-parser/executeCommand.test.ts`
Expected: FAIL — the wildcard-add case currently stages `debug.log` too.

- [ ] **Step 4: Implement the filter in `executeCommand.ts`**

Add the import (with an explanatory comment marking the deliberate barrel exception) and update the `add` case:

```typescript
// Deliberately imported directly, not from '../git-engine': isIgnored is an
// internal helper (same convention as resolveHead) and is not barrel-exported.
import { isIgnored } from '../git-engine/operations/isIgnored'
```

```typescript
case 'add': {
  const filePaths = command.filePaths.includes('.')
    ? Object.keys(repoState.workingDirectory).filter((path) => !isIgnored(repoState, path))
    : command.filePaths
  return { repoState: add(repoState, filePaths), output: [] }
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm vitest run src/command-parser/executeCommand.test.ts`
Expected: PASS — all cases including the two new ones.

- [ ] **Step 6: Commit**

```bash
git add src/command-parser/executeCommand.ts src/command-parser/executeCommand.test.ts
git commit -m "feat: skip .gitignore-matched files in wildcard git add ."
```

---

### Task 4: Full verification pass and close out issue #47

**Files:** none (verification and bookkeeping only).

- [ ] **Step 1: Run the full test suite**

Run: `pnpm test`
Expected: PASS — no other test assumed `git add .` stages every working-directory path unconditionally in a way that conflicts with the new filter (no existing lesson/fixture currently uses a `.gitignore`-named file, so this should be a clean addition).

- [ ] **Step 2: Run lint and the type checker**

Run: `pnpm lint` and `pnpm exec tsc -b`
Expected: PASS.

- [ ] **Step 3: Manually verify in Playground**

Run: `pnpm dev`, go to `/playground`, `git init`, use `FileExplorer` to create `.gitignore` with content `*.log`, create `debug.log` and `menu.txt`. Confirm:
- `git status` lists only `.gitignore` and `menu.txt` as untracked, not `debug.log`.
- `git add .` stages `.gitignore` and `menu.txt` but not `debug.log`.
- `git add debug.log` (exact path) does stage it.

- [ ] **Step 4: Confirm acceptance criteria against the issue body**

- `status` excludes `.gitignore`-matched untracked files — Task 2.
- `git add .`/`git add <dir>` (to the extent directory-arg expansion exists — see Task 3 Step 1's note) skips ignored files — Task 3.
- Exact-path `git add <ignored-file>` still force-adds — Task 3, verified by its second test and the manual check.
- No `-f` flag modeling — confirmed, none added.

- [ ] **Step 5: Close the issue**

Run: `gh issue close 47 --comment "Landed: a new internal isIgnored helper (src/git-engine/operations/isIgnored.ts, exact-filename/*.ext-glob/directory-prefix patterns only) is consumed by status (excludes ignored untracked files) and executeCommand's git add . wildcard expansion (skips ignored files); exact-path git add <file> still force-adds, matching real git's no -f default."`
