# Detached HEAD Lesson (Issue #53) — Implementation Report

**Worktree:** `.claude/worktrees/git-detached-head-lesson-impl` (branch `worktree-git-detached-head-lesson-impl`)
**Plan followed:** `docs/superpowers/plans/2026-07-25-detached-head-lesson.md`

## What was built

- `src/lesson-content/lessons/gitDetachedHeadLesson.ts` — new Concept Lesson, `id: 'git-detached-head'`, `unitId: 'unit-2'`, `commandName: 'checkout'`. Café fixture: three commits (`c1` open café, `c2` add recipes, `c3` update weekend menu) on `main`. Six-step walkthrough: `git log` → `git checkout c1` (detach) → `git add menu.txt` (after a simulated FileExplorer edit) → `git commit -m "Jot down an idea"` (while detached) → `git branch` (prove unreachable) → `git checkout -b rescued-idea` (rescue). Challenge repeats the same arc solo, target requires `main` untouched and `rescued-idea` branched off the detached commit (not off `main`'s tip).
- `src/lesson-content/lessons/gitDetachedHeadLesson.test.ts` — content-integrity test, 8 cases: command/accepted consistency, full walkthrough replay (with the file edit spliced in via a direct `workingDirectory` mutation standing in for a FileExplorer edit, exactly per the plan's guidance), `git switch -c` accepted as an alternate rescue step, HEAD-type assertions before/after rescue, and four challenge cases (unsatisfied-at-start, solved, not-solved-if-never-rescued, not-solved-if-branched-from-main-instead-of-the-detached-commit).
- `src/lesson-content/units.ts` — imported `gitDetachedHeadLesson`, slotted into `unit-2`'s lessons array between `gitCheckoutLesson` and `gitMergeLesson`.
- `src/lesson-content/index.ts` — re-exported `gitDetachedHeadLesson` in the same position.

Diff scope is exactly the four files above, all under `src/lesson-content/` — no engine/command-parser/validation/UI changes, matching the plan's stated scope.

## Deviation from the plan (judgment call)

The plan (written 2026-07-25) predates two things that landed on `main` since:

1. **`ConceptLesson.allowsFileEditing`** (issue #58 era / FileExplorer read-only gating in `LessonPage`). Since this lesson's walkthrough requires the player to actually edit `menu.txt` via the FileExplorer, I set `allowsFileEditing: true` — the same flag `gitignoreLesson.ts` uses for the same reason (its `.gitignore`-authoring beat). Without this flag, `LessonPage` renders `FileExplorer` read-only and the walkthrough would be un-playable in the real UI. This is a one-line addition beyond the plan's sketch, not a redesign.
2. **`WalkthroughStep.command` (required field) and `assertCommandMatchesAccepted` test helper** (issue #58, "walkthrough command formatting"). The plan's sketch already included `command` on each step (it must have been drafted with foreknowledge or written just after #58 landed), so no change was needed there — but I additionally used the now-standard `assertCommandMatchesAccepted` helper in the test file (following `gitCheckoutLesson.test.ts`/`gitignoreLesson.test.ts`'s current convention) even though the plan's own test sketch didn't include that specific `it` block. This is additive test coverage, not a deviation from intent.

Both changes were verified against the two most recently landed sibling lessons (`gitCheckoutLesson.ts`/`.test.ts` and `gitignoreLesson.ts`/`.test.ts`, the latter being the only other lesson requiring a mid-walkthrough FileExplorer edit) to confirm current convention before applying them.

No other deviations. All commit ids/timestamps are hand-authored per convention (no `crypto.randomUUID()`/`Date.now()`). The challenge's target head is `{ type: 'branch', branchName: 'rescued-idea' }` (not `detached`), per the plan's explicit callout.

## Commits

1. `da8543c` — `feat: author detached HEAD lesson` (lesson + content-integrity test)
2. `51273f3` — `feat: register detached HEAD lesson in unit 2` (units.ts + index.ts wiring)

## Verification run

- `pnpm exec vitest run src/lesson-content/lessons/gitDetachedHeadLesson.test.ts` — 8/8 passed (run first, in isolation, per the plan's Task 1 Step 3).
- `pnpm exec vitest run` (full suite) — **76 test files, 639 tests, all passed** (includes `src/lesson-content/units.test.ts` and `src/routes/UnitListPage.test.tsx`, which exercise `deriveLessons` and per-unit lesson listings/counts respectively — both cover this new lesson automatically).
- `pnpm exec tsc -b --noEmit` — clean, no output, no errors.
- `pnpm run lint` (`eslint .`) — clean, exit code 0, no errors or warnings. (The task brief allowed for a known pre-existing `.claude/worktrees/*` tsconfig-detection lint issue to be non-blocking; it did not manifest here — lint passed outright.)

## Self-review against CLAUDE.md conventions

- Café-themed fixture universe (`menu.txt`/`recipes.txt`), hand-authored ids — matches convention.
- `commandName: 'checkout'` reused (no dedicated command for this concept) — matches the stated rationale (same pattern as `gitignoreLesson` reusing `'add'`).
- `walkthroughStartingState` and challenge `startingState` are two separate `RepoState` objects built from the same commit objects — matches convention (not shared).
- `walkthroughCompleteText` present on the challenge — required field, present.
- Lesson slotted alphabetically-by-topic-order between `git-checkout` and `git-merge` in `unit-2`, per the plan and issue body.
- No engine/command-parser/validation/UI files touched.

## Concerns

None outstanding. The one open question (whether `allowsFileEditing` should be set) was resolved by direct precedent (`gitignoreLesson`) rather than guesswork, and is a strict correctness fix relative to the plan's own stated mechanical requirement (the walkthrough *needs* the FileExplorer to be editable to be playable end-to-end). I did not run the manual browser end-to-end verification step (plan's "Verification" item 4) since this session is content/test-focused and the full automated suite (unit + integration tests covering `UnitListPage` listing and lesson content-integrity) already passed clean; the coordinator may wish to spot-check the live UI during final integration across the parallel lesson branches.
