# `git commit --amend` Lesson — Plan (issue #50)

Content-only — engine (`src/git-engine/operations/amend.ts`) and command parser
(`{ type: 'commit-amend'; message?: string }`, dispatch in `executeCommand.ts`)
are already fully implemented and wired. This is the lightest lesson in the
whole backlog: pure content authoring, no code changes outside
`src/lesson-content/`.

## Also required by this issue: the Unit 1 split

Per #50's own scope, landing this lesson also splits `unit-1` into:
- `unit-1a` "Saving Your Work": `init`, `add`, `commit`, `status`, plus #48's
  `gitignore` (unchanged content, just re-tagged `unitId`).
- `unit-1b` "Working with History": `log`, `diff`, plus this lesson and #52's
  `tag` (below).

Mechanically: update each existing lesson file's `unitId` field (`gitLogLesson`,
`gitDiffLesson` move to `'unit-1b'`; the rest of today's `unit-1` lessons move to
`'unit-1a'`), and split `UNITS` in `src/lesson-content/units.ts` into two entries
in place of the current single `unit-1`. No lesson `id`s change, so
`LESSONS`/routing (`/learn/:lessonId`) and any saved progress (keyed by lesson
id, not unit id — see `src/progress/`) are unaffected. Existing per-lesson
content-integrity tests should still pass unchanged since none assert `unitId`
against a hardcoded literal beyond their own file (verify this assumption by
grepping test files for `unit-1` before making the change, in case one does).

## Metaphor seed

Correcting the last save point rather than making a new one — the beginner's
first "undo," scoped deliberately narrow (only the *most recent* commit, not
history in general) to avoid overlapping with Unit 4's `reset`/`rebase`, which
this lesson should explicitly *not* foreshadow (`unit-1b` is still
beginner-tier; amend is taught as "fix a typo in your last save," not as a
gateway to history rewriting).

## Walkthrough sketch

Starting state: one commit with a typo in its message (e.g. "Add mneu items"),
plus an unstaged fix to the file itself sitting in the working directory.

1. `git log` — see the typo'd message.
2. `git add <file>` — stage the fix (reinforces Unit 1a's `add`, not new).
3. `git commit --amend -m "Add menu items"` — narration: this doesn't create a
   second commit; it replaces the one that was there, new id, corrected
   message and content.
4. `git log` — still one commit, corrected.

## Challenge sketch

Prompt: "Your last commit message has a typo and you forgot to include a file
you meant to add. Fix both without creating a second commit." Target:
`branches.main` has exactly the corrected tree (message isn't checkable via
`TargetStateDescriptor` today — it only asserts trees/HEAD/staging, not commit
messages; this is fine, since the tree-content difference is the checkable
proxy for "the fix landed," matching how every other content-editing challenge
in this game is already validated). No new descriptor field needed.

## Open risks / decisions

- Commit *messages* are unchecked by goal-state validation everywhere in this
  game already (a pre-existing, roster-wide limitation, not specific to this
  lesson) — the challenge prompt should ask for a content fix, not just a
  message fix, so there's something the validator can actually verify.
- Verify no other file's tests hardcode `'unit-1'` before doing the split, per
  above.
