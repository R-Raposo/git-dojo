# Remote Branch Delete Lesson — Plan (issue #57)

Content-only — engine (`deleteRemoteBranch.ts`) and command parser are already
implemented and wired (confirmed in `executeCommand.ts`). Slots into Unit 3
("Working With Others"), after `push`.

## Metaphor seed

Telling the shared mailbox to stop keeping a copy of a line of work that's
finished — the local copy of that branch (if the player still has one) is
unaffected; this only reaches into the simulated remote and removes *its*
copy of the name.

## Walkthrough sketch

Starting state: reuse the existing `push`-lesson-style fixture — `origin`
registered, a `feature` branch already pushed to it (present in
`remotes.origin.branches` / `remoteTrackingBranches`), its work already merged
into `main` and also pushed.

1. `git branch -a` (or however the existing remote lessons already surface
   remote-tracking branches — check `gitFetchLesson`/`gitPushLesson` for the
   established idiom rather than inventing a new listing form) — orient: local
   `feature` still exists, and `origin/feature` is visible too.
2. `git push origin --delete feature` — narration: the remote's copy of
   `feature` is gone; local `feature` (if it still exists) and `main` are
   untouched.
3. ~~`git fetch` to prune the stale `origin/feature` tracking ref~~ — **cut
   from the walkthrough**: checked `src/git-engine/operations/fetch.ts`
   directly — it only ever *adds/updates* entries in `remoteTrackingBranches`
   from `origin.branches`, it never removes one that's disappeared from the
   remote. So after a remote delete, `fetch` today leaves a stale
   `origin/feature` entry behind indefinitely, which doesn't match real git's
   actual pruning behavior (real `git fetch` prunes by default only with
   `--prune`/`fetch.prune` config, but the common mental model players should
   get is "fetch stays in sync"). Either (a) accept the staleness as a known
   simplification and don't demonstrate `fetch` in this walkthrough at all, or
   (b) extend `fetch` to delete any `remoteTrackingBranches` entry whose remote
   counterpart no longer exists (a small, self-contained addition — loop over
   existing `origin/*` keys in `remoteTrackingBranches` and drop any not present
   in `origin.branches`). Recommend (b): it's cheap and makes the lesson's
   "shared mailbox stays truthful" metaphor actually hold.
4. Local `git branch -d feature` (reusing the #55 lesson's command, taught
   earlier in Unit 2) to clean up the local copy too, closing the loop.

## Challenge sketch

Prompt: "The `experiment` branch's work has landed and it's pushed to origin —
remove it from the shared remote now that it's done." Target:
`remoteBranches` (the existing `TargetStateDescriptor` field, keyed
`"origin/<branch>"`) simply omits `origin/experiment`.

**Confirmed validator gap** (checked `src/validation/validateGoalState.ts`'s
`remoteBranches` loop directly, same shape as the local-branch check in the
#55 plan): it only iterates `Object.entries(target.remoteBranches)` and
asserts each *listed* entry exists with a matching tree — never checks for
absence of anything unlisted. So this challenge as scoped **cannot verify
`origin/experiment` was actually deleted**. Needs a parallel
`deletedRemoteBranches?: string[]` field on `TargetStateDescriptor` (checked
by asserting `repoState.remotes[remoteName]?.branches[branchName] ===
undefined`) — a separate field from #55's proposed `deletedBranches`, since
local and remote branch maps are different namespaces in `RepoState`
(`repoState.branches` vs. `repoState.remotes.origin.branches`).

## Open risks / decisions

- **Needs its own small validation-layer addition** (`deletedRemoteBranches`),
  parallel to but distinct from #55's `deletedBranches` — see above. Not
  blocking for the walkthrough (which doesn't need goal-state validation).
- `fetch` needs a small pruning addition before this lesson's walkthrough can
  demonstrate the remote-tracking ref disappearing — see the cut step 3 above.
  Without it, the lesson still works by dropping that step and relying on
  `git push origin --delete` alone to make the teaching point.
