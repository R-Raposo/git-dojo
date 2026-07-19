# World 1 Remaining Lessons — Design (issues #12–#15)

## Goal

Author the four remaining World 1 Concept Lessons — `git commit` (#12),
`git status` (#13), `git log` (#14), `git diff` (#15) — as pure content
against the existing schema. No engine, parser, validation, or UI changes:
everything these lessons need already exists (including the `restore`/staging
work from issue #11).

## Shared decisions

- **Theme continuity**: all four lessons continue the café file theme
  (`menu.txt`, `recipes.txt`, `specials.txt`) introduced by the git add
  lesson, so returning players recognize the files.
- **Lesson order in `WORLDS[0].lessons`**: init, add, commit, status, log,
  diff — the pedagogical arc (make a repo → choose changes → save them →
  inspect state → inspect history → inspect changes).
- **Challenges**: `commit` and `status` get goal-state challenges. `log` and
  `diff` are read-only commands — a goal-state challenge can only test
  *other* commands' effects, so they are walkthrough-only (the issue-#30
  precedent). This is recorded per lesson below.
- **Commit-message matching**: the walkthrough validator compares commit
  messages exactly, so every walkthrough narration that asks for a commit
  states the exact message to type, quoted. Messages avoid non-ASCII
  characters. Challenge targets never check messages (the descriptor has no
  message field) — players may commit with any message.
- **Cumulative commands**: each lesson freely uses commands taught earlier
  in the world (status uses add/commit; log and diff use add/commit/status).
  Later-taught commands never appear earlier.

## Lesson designs

### git commit (#12)

- **Explainer**: staging chooses what goes into the snapshot; commit takes
  the snapshot — a permanent save point with a message describing it.
  **Metaphor** (spec seed): commits as save points in a game — once saved,
  you can always get back to it; the truck leaves the loading dock and the
  shipment is on the record.
- **Walkthrough** (starting state: no commits yet, `menu.txt` +
  `recipes.txt` already staged, working directory identical to staging):
  1. `git status` — two files sit staged, ready to ship.
  2. `git commit -m "First save"` — exact message stated in narration.
  3. `git log` — the save point is on the record.
- **Challenge**: starting state is an initialized repo, no commits, two
  untracked files (`menu.txt`, `specials.txt`), staging empty. Prompt: make
  your first save point containing both files, any message. Target: `main`
  tip tree = both files' contents, HEAD on `main`, no `stagingArea`
  assertion. Canonical solution: `git add .` then `git commit -m "..."`.

### git status (#13)

- **Explainer**: status is the answer to "where is everything right now?" —
  untracked (never added), modified (changed since last staged), staged
  (on the dock), or clean/committed (not listed).
  **Metaphor**: the packing checklist for the loading dock — before you
  ship, you check what's still in the workshop, what's on the dock, and
  what's new on the floor.
- **Walkthrough** (starting state: baseline commit of `menu.txt` +
  `prices.txt`; `menu.txt` modified in the working directory; `recipes.txt`
  newly staged, working copy identical; `specials.txt` untracked):
  1. `git status` — narration decodes the three listed states
     (`modified: menu.txt`, `staged: recipes.txt`,
     `untracked: specials.txt`) and notes clean `prices.txt` isn't listed.
  2. `git add menu.txt` — stage the modified file.
  3. `git status` — `menu.txt` moved to staged.
  4. `git commit -m "Ship the dock"` — everything staged ships.
  5. `git status` — only `untracked: specials.txt` remains.
- **Challenge** (diagnostic — uses the `stagingArea` descriptor): starting
  state has an unannounced mix (one modified file, one untracked file, one
  already-staged file). Prompt: use `git status` to find what's out of
  sync, then get *everything* saved so status reports a clean tree. Target:
  `main` tip tree = full updated contents, HEAD on `main`, `stagingArea` =
  that same tree (staging mirrors the commit — a clean tree).

### git log (#14)

- **Explainer**: log lists your save points, newest first — each entry is a
  commit with its message. **Metaphor** (spec seed): the history book — or
  the shipping ledger: every truck that ever left the dock, in order.
- **Walkthrough** (starting state: two existing commits; a third change —
  `specials.txt` — already staged; working directory identical to staging):
  1. `git log` — read the ledger: two entries, newest first.
  2. `git commit -m "Add the specials"` — write a new entry.
  3. `git log` — three entries now; the newest is yours.
- **Challenge**: none — `log` is read-only; a goal-state challenge could
  only test `commit` again. Walkthrough completes the lesson.

### git diff (#15)

- **Explainer**: diff shows exactly *what* changed, file by file — the
  difference between your workshop (working directory) and the dock
  (staging area). Status tells you *which* files differ; diff shows the
  content. **Metaphor**: holding the box up against the packing list —
  spot the difference before it ships.
- **Walkthrough** (starting state: baseline commit of `menu.txt` +
  `recipes.txt`, staging mirrors it, `menu.txt` modified in the working
  directory):
  1. `git diff` — one modification: `menu.txt` differs from the dock.
  2. `git add menu.txt` — put the new version on the dock.
  3. `git diff` — no changes: workshop matches dock.
  4. `git status` — but `menu.txt` is *staged*, not committed: a clean
     diff doesn't mean saved.
- **Challenge**: none — same read-only reasoning as `log`.

## Testing

Each lesson gets a content-integrity test file mirroring
`gitAddLesson.test.ts`: the canonical command sequence advances the
walkthrough to completion; replaying it against the starting state produces
the expected repo state; for lessons with challenges, the starting state
does not already satisfy the target and the canonical solution does.
`worlds.test.ts` invariants (unique ids, matching worldIds) cover
registration automatically.

## Non-goals

- No engine/parser/validation/UI changes of any kind.
- No new metaphor illustrations (`illustrationKey` unused, as everywhere).
- No lesson for `restore` (taught inside git add, stays that way).
