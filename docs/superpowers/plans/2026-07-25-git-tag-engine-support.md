# Git Tag Engine Support — Design + Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement issue #51 — add a `tags` concept to the git-engine data model, `tag`/`listTags` operations, command-layer wiring, a goal-state-challenge existence check, and `CommitGraph` tag-label rendering. No lesson content is in scope (no World 2/3 lesson currently teaches `git tag`; this is pure engine/viz groundwork, same as #16/#20 bundled engine+viz ahead of content).

**Architecture:** Four tasks, sequential. Task 1: data model + `tag`/`listTags` operations. Task 2: `TargetStateDescriptor.tags` + `validateGoalState` existence check. Task 3: command-parser + dispatch (`git tag <name>`, `git tag` to list) + walkthrough-equality wiring. Task 4: `computeGraphLayout`/`CommitGraph` tag-label rendering.

**Tech Stack:** TypeScript (strict), Vitest, React — no new dependencies.

## Design decisions

### 1. `RepoState.tags` is optional, not a required `Record<string, string>`

The issue text says `tags: Record<string, string>` but also says to follow "the same present-when-relevant convention as `mergeConflict`/`initialized`" — those are both **optional** fields (`mergeConflict?: MergeConflict`, `initialized?: boolean`), present only when they carry information, absent otherwise. That convention exists specifically so that adding them doesn't require touching every existing `RepoState` fixture across the codebase (unlike `branches`/`remotes`, which are required and therefore `createEmptyRepo()`-owned).

`tags` is a name-to-commit-id map like `branches`, so a required field would be the naive choice — but it would force every hand-authored fixture in every operation test, lesson `walkthroughStartingState`/`startingState`, and `PlaygroundPage` initial state to add `tags: {}`. That's exactly the churn the issue's phrasing is steering away from.

**Decision:** `tags?: Record<TagName, CommitId>` on `RepoState`, absent by default. `createEmptyRepo()` is **not** changed (mirrors how it already omits `mergeConflict`/`initialized`). Every read site treats "absent" as "no tags" (`repoState.tags ?? {}`). The `tag()` operation creates the field on first use; it's never deleted once created (no delete/move operation exists — see decision 3 — so there's no path back to `undefined`, which is fine and consistent with how `mergeConflict` only ever gets explicitly deleted by its own two operations, an unneeded complication here).

### 2. Tag/branch namespace collision

Real git actually stores branches and tags in separate ref namespaces (`refs/heads/` vs `refs/tags/`) and permits a branch and a tag to share a name, even though it creates ambiguity for some plain-name lookups. The simplest **and** most faithful choice for this simplified engine is to mirror that: **tags are a fully separate namespace from branches — no collision check against `repoState.branches` anywhere.** `tag(repoState, 'main')` when a `main` branch also exists is allowed and unremarkable. This keeps `tag()`'s no-op rules symmetric with `branch()`'s (only checks its own namespace) and avoids inventing ambiguity-resolution rules (e.g. for `checkout`) that no lesson needs.

### 3. No delete/move — creation + listing only

Matches the issue's literal scope (`tag`/`listTags` only). `tag()` is a no-op if the name already exists (mirrors `branch()`'s "no-op if branch exists" rather than real git's `-f` overwrite semantics) — reinforces that a tag, once created, is immutable in this engine, consistent with there being no delete/move operation at all.

### 4. `tag(repoState, tagName, target?)` — optional target, defaulting to HEAD

Mirrors `branch()`'s implicit "tag the current HEAD commit" behavior when `target` is omitted, via the same `resolveHeadCommitId` helper. When `target` **is** given, resolve it the same way `checkout()` resolves its target: first check if it's a known branch name (use that branch's tip), otherwise check if it's a known commit id directly. Unknown target -> no-op. This keeps the engine function capable of real git's `git tag <name> <commit-ish>` form even though:

- The command-parser (Task 3) only wires up the no-target form (`git tag <name>`), since that's all the issue asks for and no lesson needs to tag an arbitrary non-HEAD commit yet.
- `listTags`'s output ordering: alphabetical by tag name, matching `listBranches`'s convention exactly.

### 5. `TargetStateDescriptor.tags?: string[]` — existence-only, mirroring `remotes`

Exactly like `remotes?: string[]` (added by the git-remote-lesson scoped-down-challenge work): a listed tag name must exist in `repoState.tags` — the commit it points at is never inspected. This keeps a future git-tag lesson's challenge solvable with just `git tag <name>`, with no forward reference to what commit "should" be tagged.

## Global Constraints

- Engine conventions as everywhere: pure functions, invalid input = no-op (identity return, `===` the input), fresh top-level object + shallow-copied changed containers + structural sharing on success.
- No `crypto.randomUUID()`/`Date.now()` needed — `tag`/`listTags` don't create commits.
- Dispatch (not the engine) is responsible for user-facing messages; the engine never throws.
- PATH prefix for every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`

---

## Task 1: Data model + `tag`/`listTags` operations

**Files:**
- Modify: `src/git-engine/types.ts`
- Create: `src/git-engine/operations/tag.ts`
- Create: `src/git-engine/operations/tag.test.ts`
- Create: `src/git-engine/operations/listTags.ts`
- Create: `src/git-engine/operations/listTags.test.ts`
- Modify: `src/git-engine/index.ts`

**Interfaces:**
- Produces: `RepoState.tags?: Record<string, string>`; `tag(repoState, tagName: string, target?: string): RepoState`; `listTags(repoState): TagListEntry[]` with `TagListEntry = { name: string; commitId: string }`. All barrel-exported (types as type-exports).

- [ ] **Step 1: Extend the types**

In `src/git-engine/types.ts`, in `RepoState`, after `initialized?: boolean`, add:

```ts
  /** Tag name -> commit id. Absent means no tags exist yet; a separate namespace from branches (real git keeps them separate too). */
  tags?: Record<BranchName, CommitId>
```

(Reuse `BranchName`/`CommitId` as the key/value types — a tag name has the same shape as a branch name, and introducing a distinct `TagName` alias buys nothing.)

- [ ] **Step 2: Write the failing tests**

Create `src/git-engine/operations/tag.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { tag } from './tag'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

function repoWithTwoCommits(): RepoState {
  return {
    ...createEmptyRepo(),
    commits: {
      c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a' } },
      c2: { id: 'c2', parents: ['c1'], message: 'second', timestamp: 2, tree: { 'a.txt': 'b' } },
    },
    branches: { main: 'c2', other: 'c1' },
    stagingArea: { 'a.txt': 'b' },
    workingDirectory: { 'a.txt': 'b' },
  }
}

describe('tag', () => {
  it('tags the current HEAD commit when no target is given', () => {
    const repo = repoWithTwoCommits()
    const result = tag(repo, 'v1')
    expect(result.tags).toEqual({ v1: 'c2' })
  })

  it('tags a specific commit id when given as the target', () => {
    const repo = repoWithTwoCommits()
    const result = tag(repo, 'v0', 'c1')
    expect(result.tags).toEqual({ v0: 'c1' })
  })

  it('resolves a branch name target to that branch\'s tip commit', () => {
    const repo = repoWithTwoCommits()
    const result = tag(repo, 'stable', 'other')
    expect(result.tags).toEqual({ stable: 'c1' })
  })

  it('is additive across multiple tags', () => {
    let repo = tag(repoWithTwoCommits(), 'v1')
    repo = tag(repo, 'v0', 'c1')
    expect(repo.tags).toEqual({ v1: 'c2', v0: 'c1' })
  })

  it('allows a tag name that collides with a branch name (separate namespaces)', () => {
    const repo = repoWithTwoCommits()
    const result = tag(repo, 'main')
    expect(result.tags).toEqual({ main: 'c2' })
    expect(result.branches).toEqual({ main: 'c2', other: 'c1' })
  })

  it('is a no-op when the tag already exists', () => {
    const repo = tag(repoWithTwoCommits(), 'v1')
    expect(tag(repo, 'v1', 'c1')).toBe(repo)
  })

  it('is a no-op for an empty name', () => {
    const repo = repoWithTwoCommits()
    expect(tag(repo, '')).toBe(repo)
  })

  it('is a no-op for an unresolvable target', () => {
    const repo = repoWithTwoCommits()
    expect(tag(repo, 'v1', 'nope')).toBe(repo)
  })

  it('is a no-op before the first commit', () => {
    const repo = createEmptyRepo()
    expect(tag(repo, 'v1')).toBe(repo)
  })

  it('is a no-op during a merge conflict', () => {
    const repo: RepoState = {
      ...repoWithTwoCommits(),
      mergeConflict: { theirBranchName: 'x', theirCommitId: 'c1', conflictedPaths: [] },
    }
    expect(tag(repo, 'v1')).toBe(repo)
  })

  it('shares untouched fields and does not mutate the input', () => {
    const repo = repoWithTwoCommits()
    const before = structuredClone(repo)
    const result = tag(repo, 'v1')
    expect(result.commits).toBe(repo.commits)
    expect(result.branches).toBe(repo.branches)
    expect(result.workingDirectory).toBe(repo.workingDirectory)
    expect(repo).toEqual(before)
  })
})
```

Create `src/git-engine/operations/listTags.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { listTags } from './listTags'
import { createEmptyRepo } from '../createEmptyRepo'
import type { RepoState } from '../types'

describe('listTags', () => {
  it('lists tags sorted by name', () => {
    const repo: RepoState = { ...createEmptyRepo(), tags: { v2: 'c2', v1: 'c1' } }
    expect(listTags(repo)).toEqual([
      { name: 'v1', commitId: 'c1' },
      { name: 'v2', commitId: 'c2' },
    ])
  })

  it('returns an empty list when tags is absent', () => {
    expect(listTags(createEmptyRepo())).toEqual([])
  })
})
```

- [ ] **Step 3: Run to verify failure**

Run: `pnpm exec vitest run src/git-engine/operations/tag.test.ts src/git-engine/operations/listTags.test.ts`
Expected: FAIL — modules do not exist.

- [ ] **Step 4: Implement**

Create `src/git-engine/operations/tag.ts`:

```ts
import { resolveHeadCommitId } from './resolveHead'
import type { RepoState } from '../types'

export function tag(repoState: RepoState, tagName: string, target?: string): RepoState {
  if (tagName.length === 0) return repoState
  if (repoState.mergeConflict !== undefined) return repoState
  if (repoState.tags !== undefined && tagName in repoState.tags) return repoState

  let commitId: string | undefined
  if (target === undefined) {
    commitId = resolveHeadCommitId(repoState)
  } else if (target in repoState.branches) {
    commitId = repoState.branches[target]
  } else if (target in repoState.commits) {
    commitId = target
  }
  if (commitId === undefined) return repoState

  return {
    ...repoState,
    tags: { ...repoState.tags, [tagName]: commitId },
  }
}
```

Create `src/git-engine/operations/listTags.ts`:

```ts
import type { RepoState } from '../types'

export interface TagListEntry {
  name: string
  commitId: string
}

export function listTags(repoState: RepoState): TagListEntry[] {
  const tags = repoState.tags ?? {}
  return Object.keys(tags)
    .sort()
    .map((name) => ({ name, commitId: tags[name] }))
}
```

In `src/git-engine/index.ts`: add `tags` to the `RepoState`-adjacent type-export line if it's surfaced as its own type (it isn't — `tags` is inline on `RepoState`, no new exported type needed there), and after the `listBranches` exports add:

```ts
export { tag } from './operations/tag'
export { listTags } from './operations/listTags'
export type { TagListEntry } from './operations/listTags'
```

- [ ] **Step 5: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass (12 new tests).

```bash
git add src/git-engine/types.ts src/git-engine/operations/tag.ts src/git-engine/operations/tag.test.ts src/git-engine/operations/listTags.ts src/git-engine/operations/listTags.test.ts src/git-engine/index.ts
git commit -m "feat: add tags data model and tag/listTags operations"
```

---

## Task 2: `TargetStateDescriptor.tags` + `validateGoalState` existence check

**Files:**
- Modify: `src/lesson-content/types.ts`
- Modify: `src/validation/validateGoalState.ts`
- Modify: `src/validation/validateGoalState.test.ts` (append)

**Interfaces:**
- Produces: `TargetStateDescriptor.tags?: string[]`; `validateGoalState` fails if any listed tag name is missing from `repoState.tags`.

- [ ] **Step 1: Append the failing tests**

Append to `src/validation/validateGoalState.test.ts`:

```ts
describe('validateGoalState: tags', () => {
  function baseRepo(): RepoState {
    let repo = init(createEmptyRepo())
    repo = { ...repo, workingDirectory: { 'readme.md': 'hello' } }
    repo = add(repo, ['readme.md'])
    return commit(repo, 'add readme')
  }

  function baseTarget(): TargetStateDescriptor {
    return {
      branches: { main: { tree: { 'readme.md': 'hello' } } },
      head: { type: 'branch', branchName: 'main' },
    }
  }

  it('passes when every listed tag exists, regardless of what it points at', () => {
    const commitId = Object.keys(baseRepo().commits)[0]
    const repo: RepoState = { ...baseRepo(), tags: { v1: commitId } }
    const target: TargetStateDescriptor = { ...baseTarget(), tags: ['v1'] }
    expect(validateGoalState(repo, target)).toBe(true)
  })

  it('fails when a listed tag does not exist', () => {
    const repo = baseRepo()
    const target: TargetStateDescriptor = { ...baseTarget(), tags: ['v1'] }
    expect(validateGoalState(repo, target)).toBe(false)
  })

  it('ignores tags not listed in the target', () => {
    const commitId = Object.keys(baseRepo().commits)[0]
    const repo: RepoState = { ...baseRepo(), tags: { unrelated: commitId } }
    expect(validateGoalState(repo, baseTarget())).toBe(true)
  })
})
```

(Note: `baseRepo()` is called multiple times in each `it` — same pattern the existing file already uses elsewhere in this test file to build independent repo instances per assertion, since `commit`'s `crypto.randomUUID()` id makes each call's commit id different; using `Object.keys(...)[0]` on the *same* `baseRepo()` call whose result is reused is what avoids id mismatches, exactly as written above.)

- [ ] **Step 2: Run to verify failure**

Run: `pnpm exec vitest run src/validation/validateGoalState.test.ts`
Expected: FAIL on the new block (`tags` not yet a valid field / check not implemented).

- [ ] **Step 3: Implement**

In `src/lesson-content/types.ts`, in `TargetStateDescriptor`, after `remotes?: string[]`, add:

```ts
  /** Names that must exist in repoState.tags; existence only — which commit it points at is not checked. */
  tags?: string[]
```

In `src/validation/validateGoalState.ts`, after the `target.remotes` block, add:

```ts
  if (target.tags !== undefined) {
    const tags = repoState.tags ?? {}
    for (const name of target.tags) {
      if (tags[name] === undefined) return false
    }
  }
```

- [ ] **Step 4: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass.

```bash
git add src/lesson-content/types.ts src/validation/validateGoalState.ts src/validation/validateGoalState.test.ts
git commit -m "feat: add tags existence check to goal-state validation"
```

---

## Task 3: Command layer (`git tag`)

**Files:**
- Modify: `src/command-parser/types.ts`
- Modify: `src/command-parser/parseCommand.ts`
- Modify: `src/command-parser/executeCommand.ts`
- Modify: `src/validation/validateWalkthroughStep.ts`
- Modify: `src/command-parser/parseCommand.test.ts` (append)
- Modify: `src/command-parser/executeCommand.test.ts` (append)
- Modify: `src/validation/validateWalkthroughStep.test.ts` (append)

**Interfaces:**
- Produces: `ParsedCommand` variant `{ type: 'tag'; tagName?: string }` (mirrors `branch`'s optional-name-means-list shape); command name `tag` added to `SUPPORTED_COMMAND_NAMES`; dispatch messages below.
- Scope: only the no-target form (`git tag <name>` / bare `git tag` to list) is wired through the command layer — per decision 4, tagging an arbitrary non-HEAD commit is an engine capability not currently exposed to players, since no lesson needs it.

- [ ] **Step 1: Append the failing parser tests**

Append to `src/command-parser/parseCommand.test.ts`:

```ts
describe('parseCommand: tag', () => {
  it('parses git tag (list) and git tag <name> (create)', () => {
    expect(parseCommand('git tag')).toEqual({ ok: true, command: { type: 'tag' } })
    expect(parseCommand('git tag v1')).toEqual({
      ok: true,
      command: { type: 'tag', tagName: 'v1' },
    })
  })

  it('rejects malformed forms with a usage error', () => {
    expect(parseCommand('git tag a b').ok).toBe(false)
    expect(parseCommand('git tag -f v1').ok).toBe(false)
  })
})
```

- [ ] **Step 2: Append the failing dispatch tests**

Append to `src/command-parser/executeCommand.test.ts`:

```ts
describe('executeCommand: tag', () => {
  function taggedRepo(): RepoState {
    return {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: { 'a.txt': 'a' } },
      },
      branches: { main: 'c1' },
      stagingArea: { 'a.txt': 'a' },
      workingDirectory: { 'a.txt': 'a' },
    }
  }

  it('lists tags sorted by name', () => {
    const repo: RepoState = { ...taggedRepo(), tags: { v2: 'c1', v1: 'c1' } }
    expect(executeCommand(repo, { type: 'tag' }).output).toEqual(['v1', 'v2'])
  })

  it('reports no tags when there are none', () => {
    expect(executeCommand(taggedRepo(), { type: 'tag' }).output).toEqual(['no tags yet'])
  })

  it('creates a tag at HEAD silently and reports duplicates', () => {
    const created = executeCommand(taggedRepo(), { type: 'tag', tagName: 'v1' })
    expect(created.repoState.tags).toEqual({ v1: 'c1' })
    expect(created.output).toEqual([])
    const dup = executeCommand(created.repoState, { type: 'tag', tagName: 'v1' })
    expect(dup.output).toEqual(["a tag named 'v1' already exists"])
  })

  it('reports being unable to tag before the first commit', () => {
    const result = executeCommand(createEmptyRepo(), { type: 'tag', tagName: 'v1' })
    expect(result.output).toEqual(['cannot create a tag before the first commit'])
  })
})
```

- [ ] **Step 3: Append the failing equality test**

Append to `src/validation/validateWalkthroughStep.test.ts`:

```ts
describe('validateWalkthroughStep: tag', () => {
  it('matches tag commands on tagName', () => {
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'tag', tagName: 'v1' }] },
        { type: 'tag', tagName: 'v1' },
      ),
    ).toBe(true)
    expect(
      validateWalkthroughStep(
        { narration: '', accepted: [{ type: 'tag' }] },
        { type: 'tag', tagName: 'v1' },
      ),
    ).toBe(false)
  })
})
```

- [ ] **Step 4: Run to verify failure**

Run: `pnpm exec vitest run src/command-parser src/validation/validateWalkthroughStep.test.ts`
Expected: FAIL on the new blocks.

- [ ] **Step 5: Implement**

In `src/command-parser/types.ts`: add to the `ParsedCommand` union (after the `pull` variant):

```ts
  | { type: 'tag'; tagName?: string }
```

and append `'tag'` to `SUPPORTED_COMMAND_NAMES` (after `'pull'`).

In `src/command-parser/parseCommand.ts`, after the existing parse helpers add:

```ts
function parseTag(args: string[]): ParseResult {
  if (args.length === 0) return { ok: true, command: { type: 'tag' } }
  if (args.length === 1 && !args[0].startsWith('-')) {
    return { ok: true, command: { type: 'tag', tagName: args[0] } }
  }
  return { ok: false, error: 'Usage: git tag [<tag-name>]' }
}
```

and extend the bottom `switch` with:

```ts
    case 'tag':
      return parseTag(args)
```

In `src/command-parser/executeCommand.ts`: extend the git-engine import with `listTags, tag` (alphabetical, matching the existing import-sort convention), and add a case after `case 'pull':`:

```ts
    case 'tag': {
      if (command.tagName === undefined) {
        const entries = listTags(repoState)
        return {
          repoState,
          output: entries.length === 0 ? ['no tags yet'] : entries.map((entry) => entry.name),
        }
      }
      if (repoState.tags !== undefined && command.tagName in repoState.tags) {
        return { repoState, output: [`a tag named '${command.tagName}' already exists`] }
      }
      const next = tag(repoState, command.tagName)
      if (next === repoState) {
        return { repoState, output: ['cannot create a tag before the first commit'] }
      }
      return { repoState: next, output: [] }
    }
```

In `src/validation/validateWalkthroughStep.ts`, add to `parsedCommandsEqual`'s switch (alongside the `branch`/`merge` cases):

```ts
    case 'tag':
      return a.tagName === (b as typeof a).tagName
```

- [ ] **Step 6: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass.

```bash
git add src/command-parser/types.ts src/command-parser/parseCommand.ts src/command-parser/executeCommand.ts src/validation/validateWalkthroughStep.ts src/command-parser/parseCommand.test.ts src/command-parser/executeCommand.test.ts src/validation/validateWalkthroughStep.test.ts
git commit -m "feat: wire git tag through the command layer"
```

---

## Task 4: `CommitGraph` tag-label rendering

**Files:**
- Modify: `src/components/CommitGraph/computeGraphLayout.ts`
- Modify: `src/components/CommitGraph/computeGraphLayout.test.ts` (append)
- Modify: `src/components/CommitGraph/CommitGraph.tsx` (only if a new label kind needs distinct styling — see Step 3)
- Modify: `src/components/CommitGraph/CommitGraph.css`

**Interfaces:**
- Produces: `GraphLabelKind` gains `'tag'`; `computeGraphLayout` emits one `GraphLabel` per tag, same shape as branch/remote-tracking labels.

- [ ] **Step 1: Append the failing layout test**

Append to `src/components/CommitGraph/computeGraphLayout.test.ts` (read the existing file first to match its exact fixture-building helpers before writing this — it already has a `repoState`-building pattern for branch/remote-tracking label assertions; mirror it rather than reinventing one):

```ts
describe('computeGraphLayout: tag labels', () => {
  it('emits a label for each tag, sorted by name, pointing at its commit', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: {
        c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: {} },
      },
      branches: { main: 'c1' },
      tags: { v2: 'c1', v1: 'c1' },
    }
    const layout = computeGraphLayout(repo)
    const tagLabels = layout.labels.filter((label) => label.kind === 'tag')
    expect(tagLabels.map((label) => label.text)).toEqual(['v1', 'v2'])
    expect(tagLabels.every((label) => label.commitId === 'c1')).toBe(true)
  })

  it('emits no tag labels when tags is absent', () => {
    const repo: RepoState = {
      ...createEmptyRepo(),
      commits: { c1: { id: 'c1', parents: [], message: 'first', timestamp: 1, tree: {} } },
      branches: { main: 'c1' },
    }
    const layout = computeGraphLayout(repo)
    expect(layout.labels.some((label) => label.kind === 'tag')).toBe(false)
  })
})
```

- [ ] **Step 2: Run to verify failure**

Run: `pnpm exec vitest run src/components/CommitGraph/computeGraphLayout.test.ts`
Expected: FAIL — no `'tag'` labels are emitted yet (and `'tag'` isn't a valid `GraphLabelKind`).

- [ ] **Step 3: Implement**

In `src/components/CommitGraph/computeGraphLayout.ts`:

Change the `GraphLabelKind` union:

```ts
export type GraphLabelKind = 'branch' | 'head' | 'remote-tracking' | 'tag'
```

Destructure `tags` too:

```ts
  const { commits, branches, head, remoteTrackingBranches, tags } = repoState
```

A tag can point at a commit that's no longer reachable from any branch (e.g. its branch was later deleted) — the same situation `remoteTrackingBranches` already handles by being pushed into the `tips` array so its commit stays reachable/rendered. Mirror that exactly for tags: add tag commit ids into the same `tips` array construction, sorted by tag name, positioned last (lowest priority among ref kinds, after remote-tracking):

```ts
  for (const name of Object.keys(tags ?? {}).sort()) {
    tips.push((tags ?? {})[name])
  }
```

(Insert this loop after the existing remote-tracking-branches loop, before the reachability computation.)

Then, alongside the existing label-emitting loops (after the remote-tracking-branches label loop, at the end before `return`), add:

```ts
  for (const name of Object.keys(tags ?? {}).sort()) {
    const commitId = (tags ?? {})[name]
    labels.push({ text: name, commitId, kind: 'tag', lane: lanes.get(commitId)! })
  }
```

- [ ] **Step 4: Style the new label kind**

`CommitGraph.tsx` needs **no changes** — it already renders every `GraphLabel` generically via `className={`commit-graph-label commit-graph-label-${label.kind}`}` and `fill={laneColor(label.lane)}`, so a new `kind` value flows through automatically.

In `src/components/CommitGraph/CommitGraph.css`, add a rule so tag labels are visually distinct from branch/HEAD/remote-tracking labels (e.g. italic, the way git CLI tools often render tag refs distinctly):

```css
.commit-graph-label-tag {
  font-style: italic;
}
```

- [ ] **Step 5: Verify and commit**

Run: `pnpm exec vitest run && pnpm exec tsc -b && pnpm exec eslint .`
Expected: all pass.

```bash
git add src/components/CommitGraph/computeGraphLayout.ts src/components/CommitGraph/computeGraphLayout.test.ts src/components/CommitGraph/CommitGraph.css
git commit -m "feat: render tag labels in CommitGraph"
```

---

## Not in scope

- Lesson content (`WalkthroughStep`/`ConceptLesson` for a `git-tag` unit) — no unit currently references `tag` in `UNITS`/`LESSONS`; authoring one is separate content work, same split as #16/#20 (engine+viz) vs. the lesson-content plans that followed them (`2026-07-19-world-2-lessons.md`, `2026-07-19-world-3-lessons.md`).
- Tag delete/move/rename (`git tag -d`, `git tag -f`) — explicitly out per decision 3.
- Annotated tags (message/tagger metadata) — this engine's tags are lightweight-only, matching the "conceptually faithful, not byte-for-byte" scope of the rest of the engine.
- `git tag <name> <commit-ish>` at the command layer — the engine function supports it (decision 4) but no player-facing command surfaces it yet.
- `DevCommitGraphPage` fixture additions to show off tag labels — nice-to-have, not required by the issue; leave for whoever authors the eventual git-tag lesson content to add a fixture there if useful.

## Verification

1. `pnpm exec vitest run` / `pnpm exec tsc -b` / `pnpm exec eslint .` — clean, no regressions.
2. Manually in `PlaygroundPage` (`/playground`): `git init`, `git commit -m "..."` (via the FileExplorer + terminal), `git tag v1`, `git tag` — lists `v1`; `CommitGraph` shows an italic `v1` label alongside the branch/HEAD labels on the same commit.
3. `git tag v1` again reports `a tag named 'v1' already exists` and leaves state untouched.
