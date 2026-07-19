# git add Concept Lesson — Design (issue #11)

## Goal

Author the `git add` Concept Lesson against the existing content schema, teaching
the staging area through the design spec's "loading dock" metaphor — including
unstaging via `git restore --staged`, so the lesson's partial-staging challenge
has no unrecoverable stuck state.

## Scope summary

Four pieces of work, three of them enabling the fourth:

1. **Engine**: a new `restore` operation (staged-restore semantics only).
2. **Parser/dispatch**: `git restore --staged <file>...` support, with a
   deliberate, explained rejection of the plain (working-tree) form.
3. **Validation**: `TargetStateDescriptor` gains an optional `stagingArea`
   field so goal-state challenges can assert what is staged.
4. **Content**: `gitAddLesson` — explainer, 6-step walkthrough, and a
   partial-staging goal-state challenge — registered as World 1's second lesson.

## 1. Engine: `restore` operation

`src/git-engine/operations/restore.ts`, exported from the barrel:

```ts
restore(repoState: RepoState, filePaths: FilePath[]): RepoState
```

Implements `git restore --staged` semantics (staging area ← HEAD tree):

- For each path present in the HEAD commit's tree: staging entry reverts to
  that committed content.
- For each path *not* in the HEAD tree (a newly staged, previously untracked
  file): the staging entry is removed.
- Paths that are in neither the staging area nor the HEAD tree are a no-op,
  consistent with `add`'s treatment of unknown paths.
- The working directory is never touched.
- Same immutability contract as every other operation: fresh top-level object,
  shallow-copied `stagingArea`, structural sharing for untouched fields.

## 2. Parser and dispatch

- `'restore'` joins `SUPPORTED_COMMAND_NAMES`; `ParsedCommand` gains
  `{ type: 'restore'; filePaths: string[] }`.
- Only the `--staged` form parses: `git restore --staged <file>...`
  (also accepting `git restore --staged .`).
- **The plain form is deliberately rejected with an explanation.** Plain
  `git restore <file>` in real git overwrites the working-tree file from the
  index, permanently discarding uncommitted edits — one of the few everyday
  git commands that destroys work with no undo. A player who merely forgets
  `--staged` must not be punished with silent data loss, so the parser error
  says why, briefly:

  > `git restore` without `--staged` discards your uncommitted file changes,
  > and can't be undone — this game doesn't support it. To unstage a file,
  > use: git restore --staged <file>

  Bare `git restore` and bare `git restore --staged` (no paths) get the usage
  error: `Usage: git restore --staged <file>...`
- `executeCommand` dispatches to the engine `restore`, expanding `.` to all
  currently staged paths (mirroring `add`'s `.` expansion over the working
  directory). Successful restore produces no output lines, like `add`.
- `parsedCommandsEqual` in the walkthrough validator gains a `restore` case
  (ordered `filePaths` array equality, same as `add`).

## 3. Validation: staging-aware goal states

`TargetStateDescriptor` gains an optional field:

```ts
stagingArea?: Record<FilePath, FileContent>
```

When present, `validateGoalState` additionally requires the repo's staging
area to exactly match it (same `treesEqual` exact-match semantics as branch
tip trees). When absent, behavior is unchanged — existing lessons and tests
are untouched. The same field later serves the `status` (#13) and `diff`
(#15) lessons, whose commands are also staging/working-tree-centric.

## 4. Lesson content

`src/lesson-content/lessons/gitAddLesson.ts` exporting `gitAddLesson`
(`id: 'git-add'`, `worldId: 'world-1'`, `title: 'git add'`,
`commandName: 'add'`), inserted after `gitInitLesson` in `WORLDS[0].lessons`
(the `LESSONS` map derives automatically).

### Explainer

- **Explainer text**: a commit saves a snapshot, but you choose what goes
  into it. `git add` copies a file's current contents into the staging area —
  the draft of your next save point.
- **Metaphor text** (design-spec seed): the staging area is a loading dock.
  `git add` carries boxes from your workshop onto the dock; nothing ships
  until the truck leaves (that's a commit), and only what's on the dock goes
  with it. Put a box on by mistake? You can take it back off — the box itself
  is never damaged.

### Walkthrough (6 steps, café file theme)

Starting state: an already-initialized repo (HEAD on `main`, unborn — no
commits), working directory `{ 'menu.txt', 'recipes.txt' }` with fixed
contents, staging empty.

| # | Narration beat | Accepted commands |
|---|----------------|-------------------|
| 1 | See where things stand — Git sees both files but isn't tracking them yet | `git status` |
| 2 | Stage `menu.txt` | `git add menu.txt` |
| 3 | Look again — one staged, one still untracked | `git status` |
| 4 | Stage the rest | `git add .`, `git add recipes.txt`, `git add menu.txt recipes.txt`, `git add recipes.txt menu.txt` |
| 5 | Changed your mind — take `recipes.txt` back off the dock | `git restore --staged recipes.txt` |
| 6 | Check: it's untracked again, and its contents were never touched | `git status` |

`git status` steps appear before status's own lesson (#13) by design: the
commit graph doesn't render the staging area, so status output is the only
way the player can *see* what `add` did. Lesson #13 still goes deeper.

### Goal-state challenge (partial staging)

Starting state: one hand-authored baseline commit (fixed commit id and
timestamp — no `crypto.randomUUID()` in content fixtures) containing
`menu.txt` and `recipes.txt`; staging mirrors the commit tree (the index
model — `commit` leaves staging equal to the committed tree). Working
directory: `menu.txt` modified, `recipes.txt` unchanged, plus new untracked
`specials.txt` and `scratch.txt`.

Prompt: the menu changed and today's specials are ready — stage the updated
`menu.txt` and the new `specials.txt` for the next save, but leave
`scratch.txt` out. Staged something by mistake? `git restore --staged <file>`
takes it back off the dock.

Target descriptor:

- `branches`: `main` at the baseline tree (guards against committing).
- `head`: branch `main`.
- `stagingArea`: exactly `{ menu.txt: updated content, recipes.txt: original
  content, specials.txt: new content }`.

`git add .` is the wrong answer (it stages `scratch.txt`) — and is now
recoverable with `git restore --staged scratch.txt`, which teaches the
lesson's point better than never erring.

## Testing

- **Engine**: `restore.test.ts` — reverts a staged modification to HEAD
  content; removes a newly staged file; on an unborn branch (no HEAD commit)
  removes any staged path (the walkthrough's step-5 case); no-ops on paths
  in neither staging nor HEAD; working directory untouched; immutability
  (input state unchanged, untouched fields shared).
- **Parser**: `--staged` form with one/many files and `.`; plain-form
  rejection includes the "discards your uncommitted file changes"
  explanation; bare forms get usage errors.
- **Dispatch**: `executeCommand` restore case incl. `.` expansion over
  staged paths.
- **Walkthrough validator**: `restore` equality case.
- **Goal-state validator**: `stagingArea` present-and-matching,
  present-and-mismatched (extra staged file, missing file, wrong content),
  and absent (existing behavior unchanged).
- **Content integrity** (`gitAddLesson.test.ts`): every walkthrough step's
  accepted commands round-trip through `parseCommand`; replaying the
  walkthrough's canonical path against `walkthroughStartingState` executes
  cleanly; the challenge is solvable — executing
  `git add menu.txt specials.txt` against `challenge.startingState`
  satisfies `validateGoalState`; the `git add .` misstep followed by
  `git restore --staged scratch.txt` also satisfies it.
- **README**: `restore --staged` joins the supported command list.

## Non-goals

- Plain (working-tree) `git restore`, `--worktree`, `--source` — rejected at
  the parser with the explanation above. If discarding working-tree changes
  is ever taught, it gets its own lesson.
- `git reset <file>` as an unstaging alias — one blessed unstage command.
- A dedicated lesson for `restore` — it is taught inside this lesson only.
- Rendering the staging area in the commit graph or any new UI.
- Any locking/gating; `currentWorldId` stays unused.

## Notes

- This adds a 13th supported command beyond the design spec's "~12 command"
  MVP list. Accepted deliberately: the spec's explicit non-goals exclude
  rebase/reflog/cherry-pick/bisect/stash, not restore, and an unrecoverable
  stuck state in a lesson is worse than a small scope addition.
