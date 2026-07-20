# World 3 Lessons — Design (issues #21–#25)

## Goal

Author the five World 3 Concept Lessons — `git remote` (#21), `git clone`
(#22), `git push` (#23), `git pull` (#24), `git fetch` (#25) — as pure
content on top of the World 3 remote engine (issue #20 /
`2026-07-19-world-3-engine-design.md`). Requires that engine work first.

## Shared decisions

- Café theme continues; the remote represents "head office" — a shared
  copy of the café's records that every location's laptop syncs with.
  URL used everywhere: `https://cafe.example/menu.git` (cosmetic only).
- Lesson order in `WORLDS[2].lessons`: remote → clone → push → pull →
  fetch — introduce the concept, get a copy, send work, receive others'
  work by integrating, then the read-only "just look" variant.
- Every starting state that needs an origin constructs one by hand
  (`remotes: { origin: { commits, branches } }`) rather than by chaining
  engine calls, for fixture clarity and stability.
- All five lessons get goal-state challenges: push/pull/fetch mutate
  state the extended validator (`remoteBranches`) can fully see; remote
  and clone challenges use ordinary branch/HEAD targets.

## Lesson designs

### git remote (#21)

- **Explainer**: a remote is a name for another copy of the repository
  somewhere else — this game simulates one called `origin`. `git remote`
  lists the remotes you know about; `git remote add` introduces a new
  one. Nothing is copied yet — that's `clone`/`fetch`.
  **Metaphor** (spec seed): the shared mailbox — a drop point every
  location's laptop can read from and write to, distinct from anyone's
  own desk.
- **Walkthrough** (empty local repo, no remotes registered):
  1. `git remote` — nothing yet.
  2. `git remote add origin https://cafe.example/menu.git` — register
     head office's mailbox.
  3. `git remote` — `origin` is listed.
- **Challenge**: starting state has no remotes; add one named `origin`
  (target: a `remoteBranches`-free assertion isn't expressible for "a
  remote exists", so the challenge instead also requires cloning it —
  see design note below). *Design note*: since `TargetStateDescriptor`
  has no "remote exists" assertion, the git-remote challenge folds in a
  clone: origin starts pre-loaded with one commit; prompt asks to
  register `origin` **and** bring its history down. Target: local `main`
  tip tree matches origin's tree, HEAD on `main`. This keeps the
  challenge honestly checkable and previews `clone`, which is next.

### git clone (#22)

- **Explainer**: clone downloads a remote's entire history into a brand
  new, empty local repository in one step — register the remote, copy
  every commit, and check out its default branch, all at once. It only
  works into a truly empty repository. **Metaphor**: bringing a full
  photocopy of head office's ledger back to a brand-new desk.
- **Walkthrough** (empty local repo; origin pre-loaded with two commits
  on `main`):
  1. `git remote add origin https://cafe.example/menu.git` — register it
     (clone needs a remote to clone *from*).
  2. `git clone` — copies history, checks out `main`.
  3. `git log` — both of head office's save points are now yours.
- **Challenge**: same shape, different content (three commits, a
  `recipes.txt` file). Target: local `main` tip tree matches origin's
  `main` tip tree, HEAD on `main`.

### git push (#23)

- **Explainer**: push sends your local commits to the remote, moving its
  branch to match yours — the remote learns about work it didn't have.
  It only succeeds if the remote is a strict ancestor of (or equal to)
  what you're sending; otherwise it's rejected and you fetch/pull first.
  **Metaphor**: dropping a filled-in ledger page in the shared mailbox
  for head office to file.
- **Walkthrough** (already-cloned repo; one new local commit not yet on
  origin):
  1. `git status` — clean; the new commit is only local.
  2. `git push` — ships it; narration confirms origin's `main` now
     matches.
  3. `git push` again — `Everything up-to-date`: nothing left to send.
- **Challenge**: starting state has two new local commits not on origin.
  Push them. Target: `remoteBranches['origin/main']` tree = the local
  tip tree.

### git pull (#24)

- **Explainer**: pull is fetch-and-merge in one command: bring down
  what's new on the remote, then combine it into your branch the same
  way `git merge` would — fast-forward, a merge commit, or (if you and
  the remote both changed the same thing) a conflict you resolve exactly
  like any other merge. **Metaphor**: checking the shared mailbox and
  folding whatever's new into your own notes — sometimes it slots right
  in, sometimes you have to reconcile it with what you already wrote.
- **Walkthrough** (cloned repo; origin has gained a commit since the
  clone — a clean fast-forward case):
  1. `git pull` — Fast-forward; narration: nothing local to reconcile,
     you just catch up.
  2. `git log` — head office's new save point is now yours.

  Second walkthrough beat (state resets mid-lesson via a second starting
  snapshot is not supported by the schema, so this is folded into one
  continuous narrative instead): starting fresh state where *both* local
  and origin changed `menu.txt` since the last common point:
  3. `git pull` — CONFLICT; narration ties it directly back to the merge
     lesson: same markers, same fix.
  4. `git status` — conflicted.
  5. `git checkout --theirs menu.txt` — take head office's version.
  6. `git add menu.txt` — resolved.
  7. `git commit -m "Merge origin/main"` — concludes the pull.

  *Implementation note*: since `ConceptLesson` has one
  `walkthroughStartingState`, steps 1–2 and 3–7 cannot both run against
  the same fixture (the ff case would already be resolved by the time
  the conflict case needs to start). The plan below uses a single
  starting state where the *first* pull is the conflict case directly —
  reordering so the walkthrough opens with `git status` to show the
  divergence, then the conflict `git pull`, then resolution. This keeps
  the lesson to one fixture, matching every other lesson in the game.
- **Challenge**: origin gained a commit changing `recipes.txt`; local
  has an unrelated new commit changing `menu.txt` (clean 3-way, not a
  conflict, to give the challenge a different flavor from the
  walkthrough). Pull. Target: local `main` tip tree = both changes
  combined; `remoteBranches` unspecified (push isn't required).

### git fetch (#25)

- **Explainer**: fetch downloads what's new on the remote without
  touching your branches or working directory at all — it only updates
  the remote-tracking ref (`origin/main`), a bookmark for "where origin
  was as of your last look." You inspect it, then decide: `git merge
  origin/main` (or `git pull`, which does both steps for you).
  **Metaphor**: peeking in the mailbox without taking anything out yet —
  you now know what's there, but your own desk hasn't changed.
- **Walkthrough** (cloned repo; origin has gained a commit):
  1. `git fetch` — narration: nothing on your branch moved.
  2. `git log` — still shows only your own history; fetch didn't merge.
  3. `git merge origin/main` — now bring it in explicitly; narration
     contrasts this with `pull` having done both steps at once.
- **Challenge**: origin has gained two commits. Fetch only (do **not**
  merge or pull). Target: `remoteBranches` is not the right tool here
  (nothing to assert about the remote) — instead this challenge is
  validated purely on local state: local `main` unchanged from the
  starting tree, HEAD unchanged. *Design note*: this is a
  "prove-a-negative" challenge (don't advance `main`), which the
  existing exact-match target descriptor already expresses naturally —
  the target's `branches.main.tree` is simply the starting tree.

## Testing

Per-lesson content-integrity tests as in prior worlds. `pull`'s test
suite in particular replays the divergent-conflict opening through full
resolution and separately verifies the challenge's clean 3-way path
stays distinct from the walkthrough's conflict path (different fixture).
`fetch`'s challenge test explicitly asserts `remoteTrackingBranches`
advanced while `branches` did not — the whole point of the lesson.

## Non-goals

- Multiple remotes, `push --force`, upstream tracking config, rebase-based
  pull, shallow/partial clone.
- Engine/parser/validation/UI changes beyond what issue #20 lands.
