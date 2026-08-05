# Detached HEAD Lesson — Plan (issue #53)

Content-only, per the issue's own body — `checkout(repoState, target)` already
fully supports checking out a raw commit id and entering
`{ type: 'detached', commitId }`, and `TargetHeadDescriptor` already has a
`detached` case. No engine or command-parser work. Slots into Unit 2
("Branching Out"), right after `checkout` and before `merge` — reuses
`commandName: 'checkout'` (no dedicated engine command, same precedent as
`gitignore` reusing `'add'`).

## Metaphor seed (from the issue, refined)

A short side trip off the main road: you can look around, even leave your own
marks (commits), but nothing you do is remembered by any named road (branch)
unless you build a new one before heading back. The "how do I not lose this"
beat is the emotional core of the lesson — detached HEAD's bad reputation comes
entirely from people panicking when they see "detached HEAD" in git's output,
not from the state itself being dangerous.

## Walkthrough sketch

Starting state: 3 commits on `main`.

1. `git log` — orient, note each commit's id.
2. `git checkout <c2-id>` (an older commit, not the tip) — narration: HEAD now
   names a commit directly, not `main`; `main` itself hasn't moved.
3. `git status` or the commit graph view — visual callout that HEAD is
   detached, separate from any branch label.
4. Make a commit here (`git add`/`git commit` on a small change) — a new commit
   is created, parented on `c2`, and HEAD (still detached) moves to it. `main`
   is untouched.
5. `git branch rescue-work` (or `git checkout -b rescue-work`, whichever the
   `branch`/`checkout` lessons already taught as the create-and-name idiom) —
   narration: now a real branch remembers this new commit; it's no longer an
   orphaned side trip.
6. `git checkout main` — back to the main line, narration confirms `main`'s own
   history is exactly as it was.

## Challenge sketch

Prompt: "Check out an older commit to see what the menu looked like before the
weekend specials were added, make a small correction there, and save that work
under a new branch before returning to main." Target: a new branch (name left
to the player, matched by tree content per how every other "create a branch
with this content" challenge in this game already validates — see
`gitBranchLesson`'s own challenge for the existing pattern of asserting the
new branch's tree without requiring a specific name if the prompt doesn't
specify one; if the prompt *does* name the branch, assert that name directly)
whose tree includes the correction, `main`'s tree unchanged from the starting
state, HEAD back on `main`. No new `TargetStateDescriptor` field needed — this
is a plain multi-branch tree/HEAD check, same shape as `git-branch`'s existing
challenge.

## Open risks / decisions

- Whether the walkthrough should also demonstrate the "lost forever" case (a
  commit made in detached HEAD, then checking out a branch without saving it
  first) as a cautionary aside — recommend a one-line narration warning rather
  than a scripted step, since actually losing the commit mid-walkthrough would
  contradict the lesson's own reassuring framing; the "how not to lose it" arc
  above already makes the point positively.
- Zero engine/parser work — purely content, same low-risk profile as the tag
  lesson.
