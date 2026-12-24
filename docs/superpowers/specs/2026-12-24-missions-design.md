# Missions: unit tests and scenarios

## Problem

Every challenge in the game sits inside a lesson and practises the command
that lesson has just taught. The player never has to work out which command a
situation calls for, or combine commands from several lessons. That is what
real git trouble demands.

## Goals

1. Each unit ends with a few small tests that apply what it taught.
2. A separate set of scenarios presents common git messes to diagnose and fix.
3. A mess checker looks at how the goal was reached. Harmful routes do not
   count as solved. Clumsy but safe routes pass with a tip.
4. Any valid solution is accepted. The checker judges the resulting repo, not
   the commands typed.

## Non-goals

- Locking or gating. Every mission is open from the start.
- Scores, timers or streaks.
- New git commands or changes to how existing ones behave.
- Scenarios that need stash, reflog, rebase or bisect. They can be added once
  those commands exist.
- A home page section for scenarios.

## Terms

A **mission** is either a **unit test** or a **scenario**. Both share one data
format, checker and page. "Unit test" here always means the player-facing
feature, not a Vitest test.

| | Unit test | Scenario |
| --- | --- | --- |
| Purpose | Apply what one unit taught | Diagnose and fix a realistic mess |
| Size | Small: two or three per unit, together covering its main commands | Larger, drawing on several units |
| Prompt | States the result to reach | Describes the symptom and the result to reach, not the cause |
| Mess rules | Only where the method matters | Wherever a bad route to the goal exists |
| Hints | None | Revealed one at a time |

## Decisions

| Decision | Choice | Rejected alternatives |
| --- | --- | --- |
| Judging the route | Named rules over the starting and final repo | Approved command lists (reject valid solutions); custom code per mission (hard to keep consistent) |
| Bad routes | Harmful fails, clumsy passes with a tip | Always pass; never pass |
| When to check | A "Check my work" button | After every command, as lessons do (can pass a half-finished fix, and tells the player when they are done) |
| Placement | Tests on the Learn page, scenarios on their own page | Everything on Learn; everything on a new page |

## Data model

New module `src/missions/`:

```ts
export interface Mission {
  id: string
  kind: 'unit-test' | 'scenario'
  /** A unit test has exactly one: the unit it closes. A scenario lists every unit it draws on. */
  unitIds: string[]
  title: string
  /** One sentence for the list pages. */
  summary: string
  promptText: string
  startingState: RepoState
  target: TargetStateDescriptor
  rules?: MessRule[]
  /** Ordered from vague to specific. Scenarios only. */
  hints?: string[]
  allowsFileEditing?: boolean
}

interface MessRuleBase {
  severity: 'harmful' | 'clumsy'
  /** Shown when the rule is broken: what happened and the better way. */
  message: string
}

export type MessRule = MessRuleBase &
  (
    | { type: 'keepsCommits'; ref: string; commitIds: CommitId[] }
    | { type: 'maxCommits'; ref: string; count: number }
    | { type: 'cleanWorkingTree' }
  )
```

`ref` is a local branch name, or `"origin/<branch>"` for the branch on the
simulated remote itself (not the local remote-tracking ref). This matches the
keys of `TargetStateDescriptor.remoteBranches`.

- **`keepsCommits`** holds when every listed commit is reachable from `ref`. A
  missing ref breaks it. Being present in the `commits` map is not enough: the
  engine never discards commits, so that would always hold.
- **`maxCommits`** holds when at most `count` commits are reachable from `ref`.
  A missing ref satisfies it.
- **`cleanWorkingTree`** holds when nothing is uncommitted. It uses the engine's
  `isWorkingTreeClean`, which needs exporting from the `git-engine` barrel.

The registry exports the ordered lists `UNIT_TESTS` and `SCENARIOS`, plus
`MISSIONS`, a lookup by id. Building the lookup throws on a duplicate id, an
unknown unit id, or a unit test with more or fewer than one unit.

### Changes to `TargetStateDescriptor`

- `head` becomes optional. Many missions do not care which branch the player
  ends on. Existing lessons keep theirs.
- New optional `deletedBranches?: string[]` asserts that local branches do not
  exist, mirroring `deletedRemoteBranches`.

## Checker

`checkMission(repoState, mission)` in `src/validation/` returns:

```ts
export type MissionResult =
  | { outcome: 'harmful'; messages: string[] }
  | { outcome: 'notYet' }
  | { outcome: 'solved'; tips: string[] }
```

It works in this order:

1. Any broken harmful rule gives `harmful`, with every such message. This comes
   before the goal, so the player learns about lost work even if the goal is
   also unmet.
2. An unfinished merge, cherry-pick or revert (`mergeConflict` is set), or an
   unmet goal, gives `notYet`.
3. Otherwise the result is `solved`, with the messages of broken clumsy rules
   as tips.

Because harmful rules are checked first, each one must hold in the mission's
starting state. A content test enforces this.

## Mission page

Routes: `/tests/:missionId` and `/scenarios/:missionId`. An unknown id, or an
id of the other kind, shows a "not found" message with a link back.

The page uses the same workspace as `LessonPage`: terminal, file explorer and
inspectable commit graph, with the resizable layout on desktop and tabs on
mobile. That layout moves out of `LessonPage` into a shared component which
both pages render. `LessonPage` behaves as before.

The mission panel holds the title, prompt, command reference, hints and:

- **Check my work.** Runs the checker and announces the result in a live region.
  `notYet` says the repo is not at the goal yet, without saying what is missing.
  The result clears when the repo next changes.
- **Start over.** Restores the starting repo and clears the terminal and result.
- After `harmful`, the player may keep fixing the same repo or start over.
- After `solved`, any tips are shown with links to the next mission in the same
  list, if there is one, and back to the list.

**Command reference.** Closed by default. A unit test offers commands up to and
including its unit. A scenario offers every command with every section
collapsed, so it does not point at the answer.

**Hints.** "Show a hint" reveals the next hint and keeps earlier ones visible.
Starting over does not hide them or reset the fact that they were used.

## Progress

`Progress` gains `completedMissionIds` and `unaidedMissionIds`, with a
`markMissionComplete(missionId, { unaided })` function. A scenario solved
without revealing a hint is unaided; the command reference does not count as
help. Unit tests have no hints, so they are recorded as completed only. Once
earned, the unaided mark is never removed. Replaying a scenario without hints
can add it; leaving and reopening the page counts as a fresh attempt.

Saved progress from before this change has neither field. It must load with
both as empty lists. If the validator rejected it, the store would switch to
its in-memory fallback and the player's completed lessons would disappear.

## List pages

**Learn page.** Each unit's branch ends with its tests, under a small "Tests"
label and with a marker that differs from the lesson dots by shape, not only
colour. Completed tests show a ✓. The unit's lesson count, the overall count,
the "Next" badge and the Start/Continue link still cover lessons only.

**Scenarios page.** `/scenarios`, with a "Scenarios" entry in the top menu
between Learning and Playground. It lists every scenario with its title,
summary, the units it draws on, and whether it is solved or solved without
hints.

## First unit tests

Titles and exact fixtures are settled during implementation, using the
existing café files. Coverage:

| Unit | Tests |
| --- | --- |
| Saving Your Work | Turn a folder into a repo and commit it; commit only one of two changed files; ignore a file and commit the rest |
| Working with History | Add a forgotten file to the last commit; commit a finished change and tag it |
| Branching Out | Make a change on a new branch and merge it; merge a finished branch and delete it; resolve a merge conflict |
| Working With Others | Clone, commit and push; pull a teammate's work, then push your own; delete a finished branch on the remote |
| Rewriting History | Undo the last unpushed commit; copy one commit from another branch |

The forgotten-file test uses `maxCommits` (clumsy), so a second commit instead
of an amend passes with a tip. `git log` and `git diff` change nothing, so no
test can check them directly.

## First scenarios

1. **Committed to the wrong branch.** New work was committed to `main` but
   belongs on a feature branch. Goal: the work is on the named branch and
   `main` has its old contents. Clumsy: `main` has extra commits because the
   work was reverted there (`maxCommits`), or changes are left uncommitted
   (`cleanWorkingTree`).
2. **Push rejected.** A teammate pushed first. Goal: `origin/main` has both
   people's changes. The two changes do not conflict. Harmful: the teammate's
   commit is no longer in `origin/main` (`keepsCommits`).
3. **Bad commit already pushed.** Goal: `origin/main` has the contents from
   before the bad commit. Harmful: the original commits are no longer in
   `origin/main` (`keepsCommits`).
4. **Commits on a detached HEAD.** Goal: the work is on a named branch and
   `main` is unchanged. Clumsy: the original commits were not kept and the work
   was redone by hand (`keepsCommits`). If the player switches away first, the
   commits leave the graph; "Start over" recovers until `git reflog` exists.
5. **Halfway through a conflicted merge.** The repo opens with a merge in
   progress. Goal: `main` has the agreed contents, which the prompt states
   exactly. Clumsy: the other branch's commit is not in `main`, because the
   merge was aborted and the result typed in by hand (`keepsCommits`).

In scenarios 2 and 3 the engine already rejects a push that would drop remote
commits, and it has no force push. The harmful route that remains is
`git push origin --delete main` followed by a fresh push.

The engine already refuses to conclude a conflicted merge while a staged file
has a line starting with `<<<<<<<`, and leftover markers of any kind miss the
exact-contents goal. Scenario 5 therefore needs no rule about markers.

## Testing

- **Checker:** each rule type holding and broken, for local and remote refs and
  missing refs; the order harmful, `notYet`, `solved`; an unfinished conflict.
- **Goal validator:** `deletedBranches`, and a target without `head`.
- **Every mission:** a shared test helper runs a reference solution (commands
  and file edits) and expects `solved` with no tips; the starting state gives
  `notYet`; every rule has a route that breaks it.
- **Progress:** saved data from before this change keeps its completed lessons;
  the unaided mark survives a later solve with hints.
- **Mission page:** each result, keep fixing, start over, hints, command
  reference scope, and unknown ids.
- **`LessonPage`:** its existing tests pass unchanged after the layout moves.
- **Playwright:** one scenario solved, and one taken by a harmful route and then
  restarted.

## Delivery

Four issues:

1. Mission format, registry, checker and `TargetStateDescriptor` changes.
2. Mission page, shared workspace, hints and progress. Needs 1.
3. Unit tests: content and Learn page. Needs 1 and 2.
4. Scenarios: content, list page and menu entry. Needs 1 and 2.

Issues 3 and 4 are independent of each other. Issue 2 changes `LessonPage`, as
does #77, so those two should not be built at the same time.
