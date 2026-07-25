# .gitignore Lesson (Issue #48) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Author a new Concept Lesson teaching `.gitignore`, slotted into Unit 1 ("Saving Your Work") immediately after `git-status` and before `git-log` — per issue #48, `status` is what reveals the "why does this untracked file keep showing up" problem `.gitignore` solves. Content-only — issue #47 (`isIgnored`/`isIgnoredAndUntracked`, `status`'s untracked-listing exclusion, and `git add .`'s wildcard-skip) already fully landed and needs no further engine, command-parser, or validation changes.

**Architecture:** One new lesson file (`gitignoreLesson.ts`) plus its content-integrity test, registered into `unit-1`'s lesson array between `gitStatusLesson` and `gitLogLesson`. The lesson reuses the existing café fixture universe (`menu.txt`/`recipes.txt`, hand-authored commit ids/timestamps). Its one mechanical wrinkle — shared with the already-landed `git-detached-head` lesson — is that creating a `.gitignore` file is a `FileExplorer` action, not a terminal command, so it can't appear as a `WalkthroughStep`'s `accepted` command; the walkthrough narrates it as an instruction between two `git status` steps, and the content-integrity test splices a direct `workingDirectory` mutation in at that same point (standing in for the FileExplorer edit a real player performs), exactly like `gitDetachedHeadLesson.test.ts` already does for its own file edit.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies, no UI/engine/command-parser/validation changes.

## Global Constraints

- No new npm dependencies, no UI/engine/command-parser/validation changes. This is purely additive content, exactly like every other lesson-content-only issue in this repo.
- Fixtures use hand-authored commit ids/timestamps — never `crypto.randomUUID()`/`Date.now()` — matching every other lesson file.
- `ConceptLesson.commandName` must be a `SupportedCommandName` (`src/command-parser/types.ts`'s `SUPPORTED_COMMAND_NAMES`). There is no dedicated "gitignore" command, so use `'add'` — the command whose behavior this lesson's central new mechanic (wildcard-add auto-skipping ignored files) actually changes. This mirrors how `gitDetachedHeadLesson` reuses `'checkout'` (the command that produces the state being taught) rather than inventing a new `SupportedCommandName`.
- The engine's exact `.gitignore` semantics (all already landed, do not re-verify or re-implement — just write content consistent with them):
  - Supported pattern shapes: exact filename/path match, a `*.ext` glob, and a `dir/` prefix (see `src/git-engine/operations/isIgnored.ts`'s header comment). This lesson only ever uses a `*.ext` glob (`*.log`) — the simplest, most common real-world case, and the one issue #48's "do not track list" metaphor reads most naturally against.
  - `status` excludes an ignored path only when it would otherwise be classified `untracked` — an ignored file that's already staged/committed still shows up. `.gitignore` itself is never ignorable by its own rules.
  - `git add .`'s wildcard expansion skips a path only when it is both ignored AND untracked (`isIgnoredAndUntracked`); an exact, explicitly-named `git add <ignored-file>` still force-adds it, matching real git's default (no `-f` flag modeling exists or is needed).
- No `TargetStateDescriptor`/`validateGoalState` changes needed — `validateGoalState`'s per-branch tree comparison (`src/validation/validateGoalState.ts`) is already exact-key-count, so requiring `.gitignore`'s presence (and exact content) in a challenge's target tree is just an ordinary tree entry, nothing new.
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: Author `gitignoreLesson` and its content-integrity test

**Files:**
- Create: `src/lesson-content/lessons/gitignoreLesson.ts`
- Create: `src/lesson-content/lessons/gitignoreLesson.test.ts`

**Interfaces:**
- Consumes: `ConceptLesson` from `../types` (its `TargetStateDescriptor.branches`/`TargetBranchDescriptor` shape is used structurally via a plain object literal, same as every other lesson file — no explicit import needed); `createEmptyRepo`, `Commit`, `RepoState` from `../../git-engine`; `parseCommand`/`executeCommand` from `../../command-parser`; `advanceWalkthrough`/`validateGoalState` from `../../validation`.
- Produces (consumed by Task 2): `gitignoreLesson: ConceptLesson` with `id: 'gitignore'`, `unitId: 'unit-1'`.

### Fixture design

Café history, all on `main`:

```ts
const MENU_V1 = 'Espresso\nFilter coffee\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'
const SPECIALS = "Today's special: cardamom bun\n"
const SHIFT_LOG = 'Opened at 7am, quiet morning.\n'
const GITIGNORE_CONTENT = '*.log\n'
```

`baselineCommit` (id `'baseline'`, parents `[]`, message `'Open the café'`, timestamp `1`, tree `{ 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 }`) is shared by both starting states, per the existing per-lesson convention of not sharing a single `RepoState` object between the walkthrough and the challenge.

The top-level `ConceptLesson` object's non-content fields (assembled around the `explainer`/`walkthrough`/`challenge` pieces defined below):

```ts
export const gitignoreLesson: ConceptLesson = {
  id: 'gitignore',
  unitId: 'unit-1',
  title: '.gitignore',
  commandName: 'add',
  explainer: { /* see Explainer below */ },
  walkthroughStartingState,
  walkthrough: [ /* see Walkthrough below */ ],
  challenge: { /* see Challenge below */ },
}
```

`walkthroughStartingState`:

```ts
const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
  workingDirectory: {
    'menu.txt': MENU_V1,
    'recipes.txt': RECIPES_V1,
    'specials.txt': SPECIALS,
    'shift-notes.log': SHIFT_LOG,
  },
}
```

Two new files sit in the working directory: `specials.txt` (today's real specials — should end up tracked) and `shift-notes.log` (a barista's personal scratch note — there'll be a new one every shift, and none of them belong in a commit).

### Explainer

```ts
explainer: {
  explainerText:
    "git status and git add . both have to decide what counts as \"new\" — but some files are never meant to be tracked at all: scratch notes, logs, anything regenerated every time. A .gitignore file is a do-not-track list: one pattern per line. A file matching a pattern stops showing up as untracked in git status, and git add . stops picking it up automatically. Naming that file exactly still works though — .gitignore only affects auto-selection, never an explicit git add <file>.",
  metaphorText:
    "Think of .gitignore as a note taped to the loading dock: \"don't bother bringing these up.\" The workshop floor can still be covered in them — they're just invisible to the checklist and the automatic sweep. Anyone who really wants to ship one can still carry it up by name.",
},
```

### Walkthrough (6 steps)

1. **See the clutter.** `'Two new files have shown up since yesterday's commit: specials.txt (today's specials) and shift-notes.log (whoever opened jotted a quick note). Check the checklist — git status.'` — `accepted: [{ type: 'status' }]`.
2. **Write the do-not-track list.** `'Both are untracked. shift-notes.log is barista scratch — there'll be a new one every shift, and none belong in a commit. Open the file explorer, create a file named .gitignore, and put *.log on its own line. Then check the checklist again — git status.'` — `accepted: [{ type: 'status' }]`. (Mechanically requires the player to have actually created `.gitignore` first — see the "no forcing function, and that's fine" note below.)
3. **Stage what's left.** `'shift-notes.log dropped off the list entirely. specials.txt is still untracked (rightly so), and .gitignore itself shows up too — it's a normal tracked file, never exempted from its own rules. Stage everything that's left — git add .'` — `accepted: [{ type: 'add', filePaths: ['.'] }, { type: 'add', filePaths: ['specials.txt', '.gitignore'] }, { type: 'add', filePaths: ['.gitignore', 'specials.txt'] }]` (three equivalent orderings, matching `gitAddLesson`'s convention for `git add .`-equivalents).
4. **Ship it.** `'Ship it — git commit -m "Add specials, ignore log scratch files".'` — `accepted: [{ type: 'commit', message: 'Add specials, ignore log scratch files' }]`.
5. **Prove the tree is clean.** `'One more check — git status. shift-notes.log is still sitting right there in the working directory, but since it's both ignored and untracked, status stays completely quiet: a clean tree.'` — `accepted: [{ type: 'status' }]`.
6. **Override on purpose.** `'.gitignore is a suggestion, not a lock: naming a file exactly always overrides it. Prove it — git add shift-notes.log stages it anyway.'` — `accepted: [{ type: 'add', filePaths: ['shift-notes.log'] }]`.

End state: `head: { type: 'branch', branchName: 'main' }`, `branches: { main: <commit with tree { menu.txt, recipes.txt, specials.txt, .gitignore } > }`, `stagingArea` additionally has `shift-notes.log` staged (force-added in step 6, never committed).

**No forcing function for step 2, and that's fine:** `git status` is a query command (`advanceWalkthrough.ts`'s `isQueryCommand` returns `true` for `'status'`), so it always advances regardless of whether the repo state actually changed — the same is already true of every other status-driven step in `gitStatusLesson`/`gitAddLesson`. A player who skips creating `.gitignore` and just re-runs `git status` will still "progress" past step 2 narratively, but step 3's `git add .` won't skip `shift-notes.log` for them (since it's still genuinely untracked-and-not-ignored), so the mismatch surfaces naturally later rather than being blocked at step 2. This is consistent with how every other query-command step in this codebase already works — no new mechanism is needed or should be added.

### Challenge

```ts
challenge: {
  walkthroughCompleteText:
    "You wrote a .gitignore pattern to keep noisy files out of both git status and git add . automatically, committed it alongside real work, watched status stay quiet even with an ignored file still sitting in the working directory, and proved that naming a file exactly still force-adds it despite the pattern. Now set the whole thing up yourself.",
  promptText:
    "Another log file has turned up: till-report.log, and there'll be a new one every night. Create a .gitignore containing exactly the line *.log so files like it stop cluttering git status and git add . for good, then save today's seasonal menu — leave the till report out of the commit entirely.",
  startingState: challengeStartingState,
  target: {
    branches: {
      main: {
        tree: {
          'menu.txt': MENU_V1,
          'recipes.txt': RECIPES_V1,
          'seasonal-menu.txt': SEASONAL_MENU,
          '.gitignore': GITIGNORE_CONTENT,
        },
      },
    },
    head: { type: 'branch', branchName: 'main' },
    stagingArea: {
      'menu.txt': MENU_V1,
      'recipes.txt': RECIPES_V1,
      'seasonal-menu.txt': SEASONAL_MENU,
      '.gitignore': GITIGNORE_CONTENT,
    },
  },
},
```

with:

```ts
const SEASONAL_MENU = 'Pumpkin spice latte\nMulled cider\n'
const TILL_REPORT = 'Till balanced at close.\n'

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
  workingDirectory: {
    'menu.txt': MENU_V1,
    'recipes.txt': RECIPES_V1,
    'seasonal-menu.txt': SEASONAL_MENU,
    'till-report.log': TILL_REPORT,
  },
}
```

`validateGoalState`'s per-branch tree comparison is exact-key-count (`treesEqual` in `src/validation/validateGoalState.ts`), so requiring `.gitignore` in the target tree with its exact expected content (`GITIGNORE_CONTENT`) forces the player to have actually authored and committed it — a player who only hand-picks `git add menu.txt recipes.txt seasonal-menu.txt` without ever creating `.gitignore` fails validation because `.gitignore` is simply absent from their committed tree, and a player who runs `git add .` before creating `.gitignore` fails because `till-report.log` ends up committed (an unexpected extra tree key). Both failure modes are covered by the content-integrity tests below.

- [ ] **Step 1: Write `gitignoreLesson.ts`** per the design above (fixture consts, one commit, two starting states, explainer, 6-step walkthrough, challenge).

- [ ] **Step 2: Write the content-integrity test**

Create `src/lesson-content/lessons/gitignoreLesson.test.ts`, following `gitDetachedHeadLesson.test.ts`'s shape (the walkthrough replay is split around the manual `.gitignore` creation at step 2, since a plain `run()` never touches `workingDirectory` on its own):

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitignoreLesson } from './gitignoreLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

// Standing in for the player creating .gitignore in the FileExplorer between
// the two `git status` steps of the walkthrough — there's no command that
// produces this; it's a direct working-tree mutation.
function createGitignore(state: RepoState): RepoState {
  return {
    ...state,
    workingDirectory: { ...state.workingDirectory, '.gitignore': '*.log\n' },
  }
}

describe('gitignoreLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order, with .gitignore creation spliced in before step 2', () => {
    let state = gitignoreLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false

    const inputsBeforeGitignore = ['git status']
    for (const input of inputsBeforeGitignore) {
      const parsed = parseCommand(input)
      if (!parsed.ok) throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitignoreLesson.walkthrough,
        stepIndex,
        parsed.command,
        nextState !== state,
      )
      state = nextState
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') stepIndex = advance.nextStepIndex
    }

    state = createGitignore(state)

    const inputsAfterGitignore = [
      'git status',
      'git add .',
      'git commit -m "Add specials, ignore log scratch files"',
      'git status',
      'git add shift-notes.log',
    ]
    for (const input of inputsAfterGitignore) {
      const parsed = parseCommand(input)
      if (!parsed.ok) throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitignoreLesson.walkthrough,
        stepIndex,
        parsed.command,
        nextState !== state,
      )
      state = nextState
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') {
        stepIndex = advance.nextStepIndex
        complete = advance.complete
      }
    }
    expect(complete).toBe(true)
  })

  it('leaves shift-notes.log force-staged but not committed after replaying the canonical commands', () => {
    let state = gitignoreLesson.walkthroughStartingState
    state = run(state, 'git status')
    state = createGitignore(state)
    state = run(state, 'git status')
    state = run(state, 'git add .')
    state = run(state, 'git commit -m "Add specials, ignore log scratch files"')
    state = run(state, 'git status')
    state = run(state, 'git add shift-notes.log')

    const committedTree = state.commits[state.branches['main']].tree
    expect(committedTree).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\n',
      'recipes.txt': 'Espresso: 18g in, 36g out\n',
      'specials.txt': "Today's special: cardamom bun\n",
      '.gitignore': '*.log\n',
    })
    expect(state.stagingArea).toEqual({
      ...committedTree,
      'shift-notes.log': 'Opened at 7am, quiet morning.\n',
    })
  })
})

describe('gitignoreLesson challenge', () => {
  const challenge = gitignoreLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitignoreLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by creating .gitignore before staging and committing', () => {
    let state = createGitignore(challenge.startingState)
    state = run(state, 'git add .')
    state = run(state, 'git commit -m "Add seasonal menu, ignore logs"')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved if the player commits without ever creating a .gitignore', () => {
    let state = run(challenge.startingState, 'git add .')
    state = run(state, 'git commit -m "Add seasonal menu"')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })

  it('is not solved if till-report.log gets staged before .gitignore exists', () => {
    // git add . before .gitignore exists stages till-report.log too; creating
    // .gitignore and re-running git add . afterward doesn't retroactively
    // un-stage it — isIgnoredAndUntracked only skips paths still untracked.
    let state = run(challenge.startingState, 'git add .')
    state = createGitignore(state)
    state = run(state, 'git add .')
    state = run(state, 'git commit -m "Add seasonal menu, ignore logs"')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
```

- [ ] **Step 3: Run the new test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitignoreLesson.test.ts`
Expected: PASS. If any case fails, the lesson content (not the test) is wrong — adjust `gitignoreLesson.ts` until it does.

- [ ] **Step 4: Commit**

```bash
git add src/lesson-content/lessons/gitignoreLesson.ts src/lesson-content/lessons/gitignoreLesson.test.ts
git commit -m "feat: author .gitignore lesson"
```

---

## Task 2: Register the lesson in Unit 1

**Files:**
- Modify: `src/lesson-content/units.ts`
- Modify: `src/lesson-content/index.ts`

**Interfaces:**
- Consumes: `gitignoreLesson` (Task 1).
- Produces: the lesson reachable at `/learn/gitignore` (and `/learn/gitignore/challenge`), listed in `UnitListPage`'s Unit 1 tile grid between `git-status` and `git-log`.

- [ ] **Step 1: Add the import**

In `src/lesson-content/units.ts`, after `import { gitStatusLesson } from './lessons/gitStatusLesson'`, insert:

```ts
import { gitignoreLesson } from './lessons/gitignoreLesson'
```

- [ ] **Step 2: Slot it into unit-1's lessons array**

Change:

```ts
    lessons: [
      gitInitLesson,
      gitAddLesson,
      gitCommitLesson,
      gitStatusLesson,
      gitLogLesson,
      gitDiffLesson,
    ],
```

to:

```ts
    lessons: [
      gitInitLesson,
      gitAddLesson,
      gitCommitLesson,
      gitStatusLesson,
      gitignoreLesson,
      gitLogLesson,
      gitDiffLesson,
    ],
```

- [ ] **Step 3: Re-export from the lesson-content barrel**

In `src/lesson-content/index.ts`, after `export { gitStatusLesson } from './lessons/gitStatusLesson'`, add:

```ts
export { gitignoreLesson } from './lessons/gitignoreLesson'
```

- [ ] **Step 4: Run the full suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites — including `units.test.ts` (`deriveLessons`'s duplicate/misfiled-id checks now also cover this lesson) and `UnitListPage.test.tsx`.

Run: `pnpm exec tsc -b`
Expected: no type errors.

Run: `pnpm exec eslint .`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/units.ts src/lesson-content/index.ts
git commit -m "feat: register .gitignore lesson in unit 1"
```

---

## Not in scope for this plan

- Any engine, command-parser, or validation change — `isIgnored`, `isIgnoredAndUntracked`, `status`, and `git add .`'s wildcard skip are already fully sufficient (issue #47, landed).
- A directory-prefix (`dir/`) or exact-path pattern example — the lesson deliberately sticks to one `*.ext` glob (`*.log`) for the simplest, most common real-world case; a future lesson revision could add more pattern variety but isn't required by issue #48.
- Any `Terminal`/`CommitGraph`/UI change — nothing about `.gitignore` needs a new visualization; the working tree already renders through `FileExplorer` and staged/untracked state already renders through `Terminal`'s existing `git status` output formatting.
- A README command-list update — `.gitignore` isn't a new command, just new file content the already-existing `add`/`status` commands react to.

## Verification

1. `pnpm exec vitest run` — all tests pass, including the new `gitignoreLesson.test.ts` (6 tests per the sketch above: 2 walkthrough, 4 challenge — final count may shift slightly once authored).
2. `pnpm exec tsc -b` — no type errors (strict mode).
3. `pnpm exec eslint .` — no lint errors.
4. End-to-end via the project verify skill (`.claude/skills/verify/SKILL.md`): from `/learn`, Unit 1 lists `git-init`, `git-add`, `git-commit`, `git-status`, `gitignore`, `git-log`, `git-diff` in that order. Open the `.gitignore` lesson, play the walkthrough — including creating `.gitignore` via the FileExplorer between the two `git status` steps — through to "Lesson Complete!" or "Start Challenge". In the challenge, verify that creating `.gitignore` with `*.log` before running `git add .` and committing solves it; verify that running `git add .` before creating `.gitignore` does *not* solve it (till-report.log ends up committed). Back on `/learn`, the `.gitignore` lesson shows the checkmark.
