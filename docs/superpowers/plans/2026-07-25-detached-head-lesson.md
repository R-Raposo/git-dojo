# Detached HEAD Lesson (Issue #53) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Author a new Concept Lesson teaching detached HEAD, slotted into Unit 2 ("Branching Out") between `git-checkout` and `git-merge`. Content-only — `checkout(repoState, target)` already fully supports checking out a raw commit id into `{ type: 'detached', commitId }`, `commit.ts` already has the detached-HEAD branch that advances `head.commitId` instead of a branch ref, and `TargetHeadDescriptor` already has a `{ type: 'detached' }` case. No engine, command-parser, or validation changes are needed.

**Architecture:** One new lesson file (`gitDetachedHeadLesson.ts`) plus its content-integrity test, registered into `unit-2`'s lesson array between `gitCheckoutLesson` and `gitMergeLesson`. The lesson reuses the existing café fixture universe. Its core mechanical wrinkle — and the one genuinely new thing this lesson introduces to the content layer — is that the walkthrough's "make a commit while detached" beat requires the player to actually edit a file via `FileExplorer` between two terminal commands, something no walkthrough has needed before (every prior lesson pre-bakes all dirty state into `walkthroughStartingState` itself). This is unavoidable here: `checkout` always resets both `workingDirectory` and `stagingArea` to the target commit's exact tree (and refuses to run at all unless the working tree was already clean), so there is no way to arrive at a detached HEAD with anything already staged to commit. The content-integrity test therefore cannot use the simple "replay a flat list of command strings" loop every other lesson's test uses for this one section — it must splice in a direct `workingDirectory` mutation between the `checkout` and `add` steps, standing in for the FileExplorer edit a real player would perform in the UI.

**Tech Stack:** TypeScript (strict), Vitest — no new dependencies, no UI/engine/validation changes.

**Spec/prior art:** `docs/superpowers/plans/2026-07-19-world-2-lessons.md` (original World 2 lesson authoring conventions), `docs/superpowers/plans/2026-07-21-explicit-walkthrough-challenge-transition.md` (`walkthroughCompleteText` field this lesson must also supply).

## Global Constraints

- No new npm dependencies, no UI/component changes, no `git-engine`/`command-parser`/`validation` changes. This is purely additive content.
- Fixtures use hand-authored commit ids/timestamps — never `crypto.randomUUID()`/`Date.now()` — matching every other lesson file.
- `ConceptLesson.commandName` must be a `SupportedCommandName`; there is no dedicated "detached HEAD" command, so use `'checkout'` (the command that produces the state this lesson teaches about) — same reasoning already implicit in how `gitCheckoutLesson` owns both `checkout` and `switch` syntax.
- The challenge's target `head` must be `{ type: 'branch', branchName: ... }`, **not** `{ type: 'detached' }` — the pedagogical point is escaping detached HEAD safely, not staying in it. This also means the walkthrough and challenge solutions must end on `git checkout -b <name>` / `git switch -c <name>` (which both creates a branch at the current commit *and* switches onto it — see `executeCommand.ts`'s `checkout` case), not a bare `git branch <name>` (which would leave HEAD detached).
- On this machine, `node`/`pnpm` are not on PATH in tool shell sessions. Prefix every shell command:
  - Bash: `export PATH="/c/Program Files/nodejs:/c/Program Files/nodejs/node_modules/corepack/shims:$PATH"`
  - PowerShell: `$env:Path = "C:\Program Files\nodejs;C:\Program Files\nodejs\node_modules\corepack\shims;" + $env:Path`

---

## Task 1: Author `gitDetachedHeadLesson` and its content-integrity test

**Files:**
- Create: `src/lesson-content/lessons/gitDetachedHeadLesson.ts`
- Create: `src/lesson-content/lessons/gitDetachedHeadLesson.test.ts`

**Interfaces:**
- Consumes: `ConceptLesson`, `TargetHeadDescriptor`'s `detached`/`branch` cases (unchanged), `createEmptyRepo`, `Commit`, `RepoState` from `../../git-engine`, `parseCommand`/`executeCommand` from `../../command-parser`, `advanceWalkthrough`/`validateGoalState` from `../../validation`.
- Produces (consumed by Task 2): `gitDetachedHeadLesson: ConceptLesson` with `id: 'git-detached-head'`, `unitId: 'unit-2'`.

### Fixture design

Café history, all on `main`:

| id | parents | message | timestamp | tree |
|----|---------|---------|-----------|------|
| `c1` | `[]` | `Open the café` | `1` | `{ 'menu.txt': MENU_V1 }` |
| `c2` | `['c1']` | `Add recipes` | `2` | `{ 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 }` |
| `c3` | `['c2']` | `Update the weekend menu` | `3` | `{ 'menu.txt': MENU_V2, 'recipes.txt': RECIPES_V1 }` |

```ts
const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const MENU_V1_WITH_IDEA = 'Espresso\nFilter coffee\nIdea: oat milk cortado?\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'
```

`branches: { main: 'c3' }` in both `walkthroughStartingState` and `challengeStartingState` (two separate `RepoState` objects built from the same `c1`/`c2`/`c3` commit objects, per the existing convention of not sharing a single starting state between the two beats).

### Explainer

```ts
explainer: {
  explainerText:
    "Checking out a commit id directly — instead of a branch name — points HEAD straight at that save point with no branch name attached to it. You can look around, edit files, even make new commits, exactly as normal. The catch: none of it is remembered by any branch. Walk away without creating one first, and that work becomes unreachable — invisible to git log, and eventually lost for good.",
  metaphorText:
    "Detached HEAD is a short side trip off the main road. You can wander, look around, even build something new right there. But nothing you do sticks to any of the marked routes unless you plant a new signpost — a branch — before you head back.",
},
```

### Walkthrough (6 steps)

1. **Orient.** `'The café has three save points on main. See them — git log.'` — `accepted: [{ type: 'log' }]`.
2. **Detach.** `'Step back to opening day directly, by its save-point id — git checkout c1. Read the confirmation carefully: it says "HEAD is now at c1", not "Switched to branch" — you've stepped off every named timeline.'` — `accepted: [{ type: 'checkout', target: 'c1', createBranch: false }]`.
3. **Edit + stage.** `'Open menu.txt in the file explorer and jot down a new idea, then put it on the dock — git add menu.txt.'` — `accepted: [{ type: 'add', filePaths: ['menu.txt'] }]`. (Mechanically requires the player to have actually edited `menu.txt` first — see the "no-op guard" note below.)
4. **Commit while detached.** `'Ship it — git commit -m "Jot down an idea". Look at the confirmation this time: [detached HEAD] Jot down an idea. No branch name — this save point belongs to nowhere yet.'` — `accepted: [{ type: 'commit', message: 'Jot down an idea' }]`.
5. **Prove it's unreachable by name.** `"Check the timelines — git branch. main hasn't moved, and this new idea isn't listed under any name at all."` — `accepted: [{ type: 'branch' }]` (a query command, so `advanceWalkthrough`'s no-op guard doesn't apply here regardless of whether state changed).
6. **Rescue it.** `'Give it a name before you go anywhere else — git checkout -b rescued-idea (or git switch -c rescued-idea) creates the branch right here and steps onto it in the same move.'` — `accepted: [{ type: 'checkout', target: 'rescued-idea', createBranch: true }]`.

End state: `head: { type: 'branch', branchName: 'rescued-idea' }`, `branches: { main: 'c3', 'rescued-idea': <new commit id> }`.

**No-op guard note for step 3:** `advanceWalkthrough` rejects a matched-but-no-op command unless it's a query command or `allowNoOp` is set. `git add menu.txt` only changes state (and thus counts as progress) if `workingDirectory['menu.txt']` differs from what's already staged — which is only true if the file was actually edited first. This is correct and desired: it's the mechanism that forces the player to actually make the edit, not skip past step 3. Do **not** set `allowNoOp` on this step.

### Challenge

```ts
challenge: {
  walkthroughCompleteText:
    "You checked out a commit directly, edited and committed while detached, and branched off to keep the result before moving on. Now do the whole rescue yourself.",
  promptText:
    "The café's opening day (commit c1) is worth revisiting. Check it out directly by its id, jot a new idea onto menu.txt, commit it — and this time, save that idea under a branch named rescued-idea yourself before you go anywhere else. main must stay exactly where it is.",
  startingState: challengeStartingState,
  target: {
    branches: {
      main: { tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES_V1 } },
      'rescued-idea': { tree: { 'menu.txt': MENU_V1_WITH_IDEA } },
    },
    head: { type: 'branch', branchName: 'rescued-idea' },
  },
},
```

Note `rescued-idea`'s target tree has no `recipes.txt` key — correct, since it branches off `c1` (before recipes.txt existed), and `validateGoalState`'s per-branch tree comparison is exact, so this also rules out a player who solves it by branching off `c2`/`c3` instead of the actual detached commit.

- [ ] **Step 1: Write `gitDetachedHeadLesson.ts`** per the design above (fixture consts, three commits, two starting states, explainer, 6-step walkthrough, challenge).

- [ ] **Step 2: Write the content-integrity test**

Create `src/lesson-content/lessons/gitDetachedHeadLesson.test.ts`, following `gitCheckoutLesson.test.ts`'s shape but with the walkthrough replay split around the manual file edit at step 3 (it cannot use one flat string-array loop like every other lesson's test, since a plain `run()` never touches `workingDirectory` on its own):

```ts
import { describe, expect, it } from 'vitest'
import { executeCommand, parseCommand } from '../../command-parser'
import type { RepoState } from '../../git-engine'
import { advanceWalkthrough, validateGoalState } from '../../validation'
import { gitDetachedHeadLesson } from './gitDetachedHeadLesson'

function run(state: RepoState, input: string): RepoState {
  const parsed = parseCommand(input)
  if (!parsed.ok) {
    throw new Error(`"${input}" failed to parse: ${parsed.error}`)
  }
  return executeCommand(state, parsed.command).repoState
}

// Standing in for the player editing menu.txt in the FileExplorer between
// steps 2 (checkout) and 3 (add) of the walkthrough — checkout always resets
// workingDirectory to the target commit's exact tree, so there is no command
// that produces this edit; it's a direct working-tree mutation.
function jotIdeaOntoMenu(state: RepoState): RepoState {
  return {
    ...state,
    workingDirectory: {
      ...state.workingDirectory,
      'menu.txt': 'Espresso\nFilter coffee\nIdea: oat milk cortado?\n',
    },
  }
}

describe('gitDetachedHeadLesson walkthrough', () => {
  it('completes when the canonical commands are typed in order, with the file edit spliced in before step 3', () => {
    let state = gitDetachedHeadLesson.walkthroughStartingState
    let stepIndex = 0
    let complete = false

    const inputsBeforeEdit = ['git log', 'git checkout c1']
    for (const input of inputsBeforeEdit) {
      const parsed = parseCommand(input)
      if (!parsed.ok) throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitDetachedHeadLesson.walkthrough,
        stepIndex,
        parsed.command,
        nextState !== state,
      )
      state = nextState
      expect(advance.outcome).toBe('matched')
      if (advance.outcome === 'matched') stepIndex = advance.nextStepIndex
    }

    state = jotIdeaOntoMenu(state)

    const inputsAfterEdit = [
      'git add menu.txt',
      'git commit -m "Jot down an idea"',
      'git branch',
      'git checkout -b rescued-idea',
    ]
    for (const input of inputsAfterEdit) {
      const parsed = parseCommand(input)
      if (!parsed.ok) throw new Error(`"${input}" failed to parse: ${parsed.error}`)
      const nextState = executeCommand(state, parsed.command).repoState
      const advance = advanceWalkthrough(
        gitDetachedHeadLesson.walkthrough,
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

  it('accepts git switch -c as the rescue step too', () => {
    const viaSwitch = parseCommand('git switch -c rescued-idea')
    if (!viaSwitch.ok) throw new Error(viaSwitch.error)
    expect(
      advanceWalkthrough(gitDetachedHeadLesson.walkthrough, 5, viaSwitch.command, true)
        .outcome,
    ).toBe('matched')
  })

  it('ends detached before the rescue, and on a new branch after it', () => {
    let state = run(gitDetachedHeadLesson.walkthroughStartingState, 'git checkout c1')
    expect(state.head).toEqual({ type: 'detached', commitId: 'c1' })
    state = jotIdeaOntoMenu(state)
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Jot down an idea"')
    expect(state.head.type).toBe('detached')
    expect(state.branches['main']).toBe('c3') // untouched by the detached commit
    state = run(state, 'git checkout -b rescued-idea')
    expect(state.head).toEqual({ type: 'branch', branchName: 'rescued-idea' })
    expect(state.workingDirectory).toEqual({
      'menu.txt': 'Espresso\nFilter coffee\nIdea: oat milk cortado?\n',
    })
  })
})

describe('gitDetachedHeadLesson challenge', () => {
  const challenge = gitDetachedHeadLesson.challenge
  if (challenge === undefined) {
    throw new Error('gitDetachedHeadLesson must define a challenge')
  }

  it('is not already satisfied by the starting state', () => {
    expect(validateGoalState(challenge.startingState, challenge.target)).toBe(false)
  })

  it('is solved by checkout, edit, add, commit, then checkout -b', () => {
    let state = run(challenge.startingState, 'git checkout c1')
    state = jotIdeaOntoMenu(state)
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Jot down an idea"')
    state = run(state, 'git checkout -b rescued-idea')
    expect(validateGoalState(state, challenge.target)).toBe(true)
  })

  it('is not solved if the player never branches off before moving on', () => {
    let state = run(challenge.startingState, 'git checkout c1')
    state = jotIdeaOntoMenu(state)
    state = run(state, 'git add menu.txt')
    state = run(state, 'git commit -m "Jot down an idea"')
    // still detached — never rescued
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })

  it('is not solved by branching off main\'s tip instead of the detached commit', () => {
    const state = run(challenge.startingState, 'git checkout -b rescued-idea')
    expect(validateGoalState(state, challenge.target)).toBe(false)
  })
})
```

- [ ] **Step 3: Run the new test file**

Run: `pnpm exec vitest run src/lesson-content/lessons/gitDetachedHeadLesson.test.ts`
Expected: PASS. If any case fails, the lesson content (not the test) is wrong — adjust `gitDetachedHeadLesson.ts` until it does.

- [ ] **Step 4: Commit**

```bash
git add src/lesson-content/lessons/gitDetachedHeadLesson.ts src/lesson-content/lessons/gitDetachedHeadLesson.test.ts
git commit -m "feat: author detached HEAD lesson"
```

---

## Task 2: Register the lesson in Unit 2

**Files:**
- Modify: `src/lesson-content/units.ts`

**Interfaces:**
- Consumes: `gitDetachedHeadLesson` (Task 1).
- Produces: the lesson reachable at `/learn/git-detached-head` (and `/learn/git-detached-head/challenge`), listed in `UnitListPage`'s Unit 2 tile grid between `git-checkout` and `git-merge`.

- [ ] **Step 1: Add the import**

In `src/lesson-content/units.ts`, after `import { gitCheckoutLesson } from './lessons/gitCheckoutLesson'`, insert:

```ts
import { gitDetachedHeadLesson } from './lessons/gitDetachedHeadLesson'
```

- [ ] **Step 2: Slot it into unit-2's lessons array**

Change:

```ts
    lessons: [gitBranchLesson, gitCheckoutLesson, gitMergeLesson],
```

to:

```ts
    lessons: [gitBranchLesson, gitCheckoutLesson, gitDetachedHeadLesson, gitMergeLesson],
```

- [ ] **Step 3: Re-export from the lesson-content barrel**

Check `src/lesson-content/index.ts` for how other lessons are re-exported (e.g. `export { gitCheckoutLesson } from './lessons/gitCheckoutLesson'`) and add the matching line for `gitDetachedHeadLesson` in the same position (between the checkout and merge exports), if that barrel re-exports individual lessons rather than only `UNITS`/`LESSONS`.

- [ ] **Step 4: Run the full suite, lint, and typecheck**

Run: `pnpm exec vitest run`
Expected: PASS, all suites — including `units.test.ts` (if it exists; `deriveLessons`'s duplicate/misfiled-id checks now also cover this lesson) and any `UnitListPage` test asserting per-unit lesson counts/order.

Run: `pnpm exec tsc -b`
Expected: no type errors.

Run: `pnpm exec eslint .`
Expected: no errors.

- [ ] **Step 5: Commit**

```bash
git add src/lesson-content/units.ts src/lesson-content/index.ts
git commit -m "feat: register detached HEAD lesson in unit 2"
```

---

## Not in scope for this plan

- Any engine change — `checkout`, `commit`, and `TargetHeadDescriptor`'s `detached` case are already fully sufficient.
- Command gating or a dedicated `git log --all`/reflog-style "show unreachable commits" feature — out of MVP scope per the design spec's explicit non-goals (no reflog).
- Updating `CommitGraph` to render detached-HEAD commits any differently than it already does — issue #53 doesn't ask for this, and `computeGraphLayout` already lays out any commit reachable from HEAD or a branch tip without special-casing detachment.
- A README command-list update — detached HEAD isn't a new command, just a new mode of an existing one (`checkout`), so the "~12 core commands" count is unaffected.

## Verification

1. `pnpm exec vitest run` — all tests pass, including the new `gitDetachedHeadLesson.test.ts` (8 tests: 3 walkthrough, 3 challenge, per the sketch above — final count may shift slightly once authored).
2. `pnpm exec tsc -b` — no type errors (strict mode).
3. `pnpm exec eslint .` — no lint errors.
4. End-to-end via the project verify skill (`.claude/skills/verify/SKILL.md`): from `/learn`, Unit 2 lists `git-branch`, `git-checkout`, `git-detached-head`, `git-merge` in that order. Open `git-detached-head`, play the walkthrough — including editing `menu.txt` via the FileExplorer between the `checkout c1` and `add menu.txt` steps — through to "Lesson Complete!" (or "Start Challenge" if the challenge phase is reached first). In the challenge, verify checking out `c1`, editing, committing, and running `git checkout -b rescued-idea` all pass; verify stopping short of the final branch (still detached) does *not* complete the challenge. Back on `/learn`, `git-detached-head` shows the checkmark.
