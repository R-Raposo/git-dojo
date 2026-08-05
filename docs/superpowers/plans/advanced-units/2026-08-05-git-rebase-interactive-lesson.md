# `git rebase -i` (Interactive Rebase) Lesson — Design & Plan

Unit 4 ("Rewriting History"), lesson 5 (last in the unit). Depends on plain
`rebase` (previous lesson) landing first — this lesson reuses its replay engine
and its `rebaseInProgress` state, adding editable steps on top. See
`docs/superpowers/specs/2026-08-05-advanced-units-scope.md` for roster context,
including the flag that this is the roster's highest UI-risk item and a
candidate to drop if the cost doesn't pay off.

## Metaphor seed

Before setting your branch down at its new starting point (plain rebase), you
get to edit your own notebook pages first: reorder them, merge two entries into
one, throw a page away entirely, or rewrite an entry's caption — then the whole
edited stack gets replayed onto the new foundation.

## Why this is genuinely different from every other lesson so far

Every existing lesson (all 15 shipped MVP lessons, and all four other Unit 4
lessons above) teaches a *command the player types on one line*. Real
interactive rebase's UX is fundamentally not that: `git rebase -i HEAD~3` opens
an editable multi-line "todo list" in `$EDITOR`:

```
pick a1b2c3 Add recipes
squash d4e5f6 Fix recipe typo
pick 7890ab Add specials
```

...which the player edits (reorder lines, change `pick` to `squash`/`drop`/
`reword`/`edit`, delete lines) and saves to make it happen. There is no terminal
one-liner equivalent of this — trying to force it into `Terminal`'s single-line
input (e.g. a contrived flag syntax like `git rebase -i --squash=2,3`) would
teach a fake command that doesn't transfer to real git, defeating the whole
point of the game.

## Proposed approach: a dedicated small UI piece, not a Terminal feature

Recommend a new component, `src/components/RebaseTodoEditor/` — shown in
`LessonPage` (and reusable in `PlaygroundPage` later) in place of `Terminal`
*only* for the duration of an interactive rebase, the same way this game already
swaps in `FileExplorer`/`Modal` UI for other non-terminal-shaped tasks. Rough
shape:

- Triggered by typing `git rebase -i <target>` in `Terminal` (still a real typed
  command — that part *is* terminal-shaped and should stay one).
- Renders one row per commit in the affected range (oldest first, matching real
  git's todo-list order), each with: commit message, short id, and a per-row
  action selector (`pick` / `squash` / `drop` / `reword`, as a small button
  group or `<select>` — not free-text, to keep validation trivial and avoid
  teaching git's literal todo-list *syntax* when the point is the *concept*).
  Rows are drag-reorderable (reordering rows is itself one of the four things
  real interactive rebase teaches).
- A `reword` row reveals an inline text input for the new message (pre-filled
  with the original).
- A single "Start rebase" button submits the edited plan; `LessonPage` then
  drives the engine (below) and shows the result the same way every other
  lesson shows a command's output.
- This is new, real UI surface — it needs its own design-spec-style writeup
  before implementation (structure, keyboard accessibility, mobile layout given
  the project's existing `2026-08-03-mobile-responsive-rework-design.md` effort)
  rather than being fully speced in this content-planning pass. This plan file
  intentionally stops at "here's the shape and why," not full component API.

## Engine changes (`src/git-engine/operations/rebaseInteractive.ts`)

```ts
export type RebaseTodoAction = 'pick' | 'squash' | 'drop' | 'reword'

export interface RebaseTodoStep {
  commitId: CommitId
  action: RebaseTodoAction
  /** Only meaningful when action === 'reword'. */
  newMessage?: string
}

export function rebaseInteractive(
  repoState: RepoState,
  onto: CommitId,
  todo: RebaseTodoStep[],
): RepoState
```

- Reuses plain `rebase`'s replay loop and `RebaseInProgress`/conflict/`--continue`/
  `--abort` machinery entirely unchanged — the only difference is *which* commits
  get replayed and how, computed up front from `todo` before the loop starts:
  - `drop` rows are excluded from the replay list entirely.
  - `pick` rows replay normally (identical to plain `rebase`'s per-commit step).
  - `reword` rows replay normally but the resulting commit's message is
    `newMessage` instead of the original.
  - `squash` rows replay their diff *combined into the previous row's commit*
    instead of producing a new commit — i.e. two consecutive replayed trees
    merge into one commit whose parent is whatever came before the pair, message
    is the *previous* row's message (real git's default; asking the player to
    also compose a combined message is an `-i`-of-an-`-i` complexity not worth
    adding — if the previous row is itself a `squash`, chain forward, combining
    all consecutive `squash` rows into the nearest preceding `pick`/`reword`).
    A `squash` on the very first row (nothing before it to combine into) is
    invalid input — reject before starting the rebase, don't silently reinterpret
    it as `pick`.
- Validation before starting: `todo` must list every commit in the affected
  range exactly once (real git rejects a todo list that drops a commit's line
  entirely without an explicit `drop` — same principle applies here to prevent
  silent data loss via a UI bug rather than player intent).
- Conflict/continue/abort behavior: identical to plain `rebase` — no new state
  shape needed beyond what that lesson's plan already proposes.

## Command parser

```ts
| { type: 'rebase-interactive-start'; onto: string }
```

`git rebase -i <target>` parses to this and hands off to `LessonPage`/
`PlaygroundPage` to open the `RebaseTodoEditor` rather than dispatching straight
to the engine the way every other `ParsedCommand` does — this is a deliberate,
narrow exception to "Terminal always just dispatches," scoped to this one
command. The actual `rebaseInteractive` engine call happens when the editor's
"Start rebase" button fires, not from `executeCommand`. `rebase --continue`/
`--abort` reuse the exact same `ParsedCommand` variants the plain-rebase lesson
already defined (no duplication — a rebase in progress is a rebase in progress
regardless of which command started it).

## Walkthrough sketch

Starting state: `feature` branch with three commits, one of which is a small
"typo fix" that should obviously be squashed into the commit before it, and one
whose message is embarrassingly bad and should be reworded — deliberately built
so the walkthrough exercises `squash` and `reword` in one pass without needing
`drop` or reordering yet (save those for the challenge, matching this project's
established "walkthrough teaches the core shape, challenge adds the rest"
pattern).

1. `git log feature` — three commits, narration calls out the typo-fix commit
   and the bad message by name.
2. `git rebase -i main` — narration explains the editor that appears is a *plan*,
   not an execution; nothing happens to the repo until submitted.
3. In the editor: mark the typo-fix commit's row `squash`, change the bad
   message's row to `reword` with better text, then submit.
4. `git log` — two commits now instead of three, the reworded message visible,
   the typo fix nowhere to be seen as its own entry (folded in).

## Challenge sketch

Prompt: "Clean up `experiment` before it's ready to share: drop the debug-only
commit, combine the two `.gitignore` fix-up commits into one, and put the
`README` update commit first since it should have been the starting point."
Exercises `drop`, `squash`, and reordering together — the three things the
walkthrough didn't cover. Target: `branches.experiment.tree` matches the fully
cleaned-up result; commit count isn't itself checkable via
`TargetStateDescriptor` today (it only compares tip trees, not full history
shape) — note this as a possible descriptor gap (see below).

## Open risks / decisions

- **Biggest open question in this whole roster**: is a full drag-reorderable
  todo-list UI worth building for one lesson? Recommend building plain `rebase`
  first, shipping it, and treating this lesson as an explicitly optional
  stretch goal — cut it without any regret if `RebaseTodoEditor`'s cost proves
  too high relative to the rest of the backlog.
- `TargetStateDescriptor` only asserts final tip trees, not intermediate commit
  count/order/parent-chain shape — fine for `squash`'s *content* result, but a
  challenge that specifically wants to verify "you actually combined two commits
  into one" (as opposed to arriving at the same tree some other way) has no way
  to check that today. If this matters, it needs a new descriptor field (e.g.
  `commitCount` on a branch target) — flagged here, not designed, since it may
  not be worth the complexity for one lesson.
- Squash-chaining rule (consecutive squashes fold into the nearest preceding
  non-squash row) should be unit-tested thoroughly given its "what if" branching
  — this is exactly the kind of hand-rolled-engine edge case the project's
  testing philosophy calls out for heavy investment.
