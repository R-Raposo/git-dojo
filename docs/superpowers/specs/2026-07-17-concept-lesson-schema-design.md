# Concept Lesson Content Schema — Design Spec

**Date:** 2026-07-17
**Status:** Approved for planning
**Implements:** GitHub issue #6 ("Define Concept Lesson content schema")

## Summary

A structured TypeScript data schema for the "Concept Lesson" content unit defined in the project's design spec (`docs/superpowers/specs/2026-07-10-git-learning-game-design.md`): explainer + metaphor, guided walkthrough, and goal-state challenge. Lessons/worlds are addable later as data literals conforming to this schema, not new component code. This issue also locks in the function-signature contract that the future guided-walkthrough validator (#7) and goal-state validator (#8) will implement against, so those issues have a stable interface to build to.

## Goals

- Cover all four lesson beats (explainer, walkthrough, challenge, validation target) in one coherent schema.
- Represent walkthrough step matching in terms of the existing `command-parser` `ParsedCommand` type, not raw strings, so matching is robust to formatting.
- Represent the goal-state challenge's target as a structural descriptor (branch → tip file contents, HEAD position) rather than a full `RepoState` snapshot, since commit IDs are freshly generated per lesson run and can never be compared for equality against an authored target.
- Author one real example lesson (`git init`) against the schema, as a concrete usage reference and a fixture other issues can test against.
- Lock in validator function signatures (`ValidateWalkthroughStep`, `ValidateGoalState`) now, without implementing them, so #7/#8 build to a stable contract.

## Non-Goals (out of scope for this spec)

- Implementing the guided-walkthrough or goal-state validators (#7, #8) — signatures only.
- Authoring the other 11 MVP lessons — one example (`git init`) is sufficient per the issue's acceptance criteria.
- Multi-command step equivalence (e.g. `git checkout -b X` standing in for `git branch X` + `git checkout X`) — `branch`/`checkout` don't exist in `command-parser` yet (World 2, issue #16). The schema models each walkthrough step as accepting a list of single-command alternatives; extending to multi-command sequences is deferred until World 2 lands and a concrete case exists to design against.
- Lesson/world listing, routing, or unlock-progression wiring — that's issue #27 (`WorldListPage`) and #9 (persistence). This schema only defines the identity fields (`id`, `worldId`, `title`, `commandName`) those issues will need; it doesn't consume them.
- Illustration/metaphor rendering — `illustrationKey` is an optional opaque string a future UI component can map to an actual illustration; no illustration components exist yet and none are implied by this schema.

## Schema Design

### File structure

```
src/lesson-content/
  types.ts                    — ConceptLesson, WalkthroughStep, GoalStateChallenge, TargetStateDescriptor
  lessons/
    gitInitLesson.ts           — the one example lesson, authored against the schema
    gitInitLesson.test.ts      — shape/sanity test for the example lesson
  index.ts                     — barrel re-exporting types + gitInitLesson

src/validation/
  types.ts                     — ValidateWalkthroughStep, ValidateGoalState (type-only, no implementations)
  index.ts                     — barrel re-exporting the two types
```

This mirrors the existing `git-engine` (types at top level, barrel export) and `command-parser` (pure types/functions, barrel export) conventions.

### Core types (`src/lesson-content/types.ts`)

```ts
import type { ParsedCommand, SupportedCommandName } from '../command-parser'
import type { RepoState } from '../git-engine'

export interface ConceptLesson {
  id: string
  worldId: string
  title: string
  commandName: SupportedCommandName
  explainer: LessonExplainer
  walkthrough: WalkthroughStep[]
  challenge: GoalStateChallenge
}

export interface LessonExplainer {
  explainerText: string
  metaphorText: string
  illustrationKey?: string
}

export interface WalkthroughStep {
  narration: string
  accepted: ParsedCommand[]
}

export interface GoalStateChallenge {
  startingState: RepoState
  target: TargetStateDescriptor
}

export interface TargetStateDescriptor {
  branches: Record<string, TargetBranchDescriptor>
  head: TargetHeadDescriptor
}

export interface TargetBranchDescriptor {
  tree: Record<string, string>
}

export type TargetHeadDescriptor =
  | { type: 'branch'; branchName: string }
  | { type: 'detached' }
```

**Design notes:**
- `commandName: SupportedCommandName` ties a lesson to the single command it primarily teaches. This is an identity/categorization field, not a restriction on what the walkthrough/challenge can use — a later lesson (e.g. `commit`) may still require `add` in its walkthrough.
- `WalkthroughStep.accepted` is a non-empty list in practice (enforced by lesson authors, not the type system — no runtime validation is in scope here) of `ParsedCommand` alternatives that all satisfy this step. The "primary" expected command is simply `accepted[0]`; there's no separate `expected` field, since "the first accepted alternative" already captures that without a parallel structure to keep in sync.
- `GoalStateChallenge.startingState` is a literal `RepoState`, authored the same way as the `CommitGraph` test fixtures (hand-written object literals with author-chosen commit IDs — nothing needs those IDs to match anything later).
- `TargetStateDescriptor` deliberately omits commit messages, commit counts, and parent-chain shape — only tip file contents per branch and HEAD position. This is sufficient for all World 1 lessons (init/add/commit/status/log/diff), which only ever produce a single linear chain. Richer structural targets (parent-chain shape, commit count) are deferred until a World 2/3 lesson actually needs to distinguish "same files, different history shape" — no such case exists yet, so the type isn't designed for it blind.
- `TargetHeadDescriptor`'s `detached` variant intentionally carries no `commitId` — an authored target can't predict a runtime-generated commit ID, and "HEAD is detached" (vs. "HEAD is on a branch") is the only structural fact about detached HEAD that's knowable in advance for MVP's lesson set.

### Validator signatures (`src/validation/types.ts`)

```ts
import type { ParsedCommand } from '../command-parser'
import type { RepoState } from '../git-engine'
import type { TargetStateDescriptor, WalkthroughStep } from '../lesson-content'

export type ValidateWalkthroughStep = (
  step: WalkthroughStep,
  typedCommand: ParsedCommand,
) => boolean

export type ValidateGoalState = (
  repoState: RepoState,
  target: TargetStateDescriptor,
) => boolean
```

These are function *type* declarations only — no implementing function exists yet. Issue #7 implements a function conforming to `ValidateWalkthroughStep`; issue #8 implements one conforming to `ValidateGoalState`. Keeping them in `src/validation/` (not `src/lesson-content/`) reflects the design spec's separate "Validation layer" vs. "Content data" architecture sections — content and validation are different concerns that happen to share types.

### Example lesson (`src/lesson-content/lessons/gitInitLesson.ts`)

A complete `git init` lesson: explainer text/metaphor for the "empty repository" concept, a one-step walkthrough (`git init`, no accepted alternatives beyond the bare form since `-b` is a flag variant already handled inside `ParsedCommand`'s `init` variant).

The goal-state challenge needs a starting state genuinely distinguishable from its target — `init.ts` (`src/git-engine/operations/init.ts`) only ever resets `branches`/`commits`/`staging` and sets `head` to `{ type: 'branch', branchName }` (default `'main'`), preserving `workingDirectory`. Since `createEmptyRepo()`'s default is already `head: { type: 'branch', branchName: 'main' }`, a starting state built from a bare `createEmptyRepo()` would already equal the target, making the challenge trivially already-solved. To avoid that, the starting state uses a placeholder branch name that no `init` call would ever naturally produce (`'not-yet-initialized'`), representing "before the player has run `git init`":

```ts
startingState: { ...createEmptyRepo('not-yet-initialized'), workingDirectory: {} }
target: { branches: {}, head: { type: 'branch', branchName: 'main' } }
```

Typing plain `git init` (defaulting to `main`) is the only single step that satisfies the target.

`gitInitLesson.test.ts` asserts the object's shape at runtime — not re-deriving what the TS compiler already checks, but confirming the *content* is non-degenerate (explainer text non-empty, walkthrough has at least one step with at least one accepted command, challenge target has the expected branch) — and additionally asserts the starting state does NOT already equal the target's branch/head shape, guarding against the trivial-challenge mistake described above.

## Testing Approach

- `gitInitLesson.test.ts`: a handful of assertions on the one example lesson's shape and content, per above. No test suite for the schema types themselves — TypeScript strict mode is the enforcement mechanism for a type-only module; there's no runtime behavior to unit test.
- No tests for `src/validation/types.ts` — it contains no runtime code (type aliases only), so nothing executes to test. #7/#8 write the real tests when they implement functions against these signatures.

## Open Questions / Future Work

- Multi-command walkthrough-step equivalence (World 2's `checkout -b` case) — deferred, see Non-Goals.
- Richer `TargetStateDescriptor` (parent-chain shape, commit count, commit messages) — deferred until a concrete lesson needs it.
- Lesson/world registry (a collection of all `ConceptLesson`s keyed by world, for `WorldListPage`/routing) — issue #27's concern, not designed here.
