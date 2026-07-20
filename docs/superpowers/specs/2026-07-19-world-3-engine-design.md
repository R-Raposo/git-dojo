# World 3 Remote Engine & Command Layer — Design (issue #20)

## Goal

Implement the simulated-remote engine operations — `remote add`/list,
`clone`, `fetch`, `push`, `pull` — plus command-layer wiring and one
validation extension, so the World 3 lessons (#21–#25) are pure content.
Depends on the World 2 engine (merge machinery is reused for `pull`).

## Model decisions

- **Single remote, named `origin`** (MVP): `remoteAdd` can register any
  name, but `clone`/`fetch`/`push`/`pull` operate on `origin` only.
- A `Remote` stays what `types.ts` already defines: a bare
  `{ commits, branches }` — no HEAD/working/staging of its own.
- `remoteTrackingBranches` (`"origin/main" -> CommitId`) is the local,
  last-seen snapshot of the remote — updated by `clone`/`fetch`/`push`
  (for the pushed branch) and never by local commits.
- URLs are cosmetic: `git remote add origin <url>` accepts and discards
  the URL; `git clone <url>` likewise.

## Engine operations (`src/git-engine/operations/`)

- **`remoteAdd(repoState, name)`** — registers an empty remote
  `{ commits: {}, branches: {} }`. No-op if the name exists or is empty.
- **`listRemotes(repoState): string[]`** — sorted remote names.
- **`clone(repoState)`** — requires a truly empty local (no commits, no
  branches) and a non-empty `origin`. Copies origin's commits; local
  branches become `{ <default>: tip }` where default is `main` if origin
  has it, else the first branch name sorted; HEAD onto the default;
  working + staging = tip tree; `remoteTrackingBranches` set for every
  origin branch. No-op otherwise.
- **`fetch(repoState)`** — copies origin's commits into the local commit
  map (union) and updates `origin/<b>` tracking refs for every origin
  branch. Touches nothing else. No-op if `origin` is missing.
- **`push(repoState, branchName?)`** — branch defaults to the current
  one. Requires `origin`, and the branch to exist locally with a commit.
  Outcomes: remote branch absent or an ancestor of the local tip →
  origin's commit map gains the local commits (union), origin's branch
  and the `origin/<b>` tracking ref move to the local tip. Remote tip ==
  local tip → no-op ("everything up-to-date"). Remote tip unknown
  locally or not an ancestor → no-op (rejected — fetch/pull first;
  dispatch distinguishes via tracking/ancestry checks).
- **`pull(repoState)`** — `fetch`, then integrate `origin/<current>`
  into the current branch using the *same* merge machinery as `merge`
  (fast-forward, clean 3-way with a two-parent commit, or a conflict
  with markers + `mergeConflict`, resolvable by the World 2 arc and
  abortable by `git merge --abort`). Requires HEAD on a branch that
  origin knows; requires a clean tree for non-fast-forward outcomes.

### Refactor: shared merge core

`merge.ts` extracts its body into an internal
`mergeHeadWithCommit(repoState, theirsId, label, mergeMessage)` (not
barrel-exported): handles already-up-to-date (identity), fast-forward,
3-way, and conflict; `mergeConflict.theirBranchName` stores the *label*
(`'price-hike'` or `'origin/main'`). `merge(state, name)` becomes a
wrapper that also accepts a remote-tracking name: `theirsId` resolves
from `branches[name]` first, then `remoteTrackingBranches[name]` — so
`git merge origin/main` works after a fetch (the fetch lesson's payoff).

## Validation extension

`TargetStateDescriptor` gains an optional
`remoteBranches?: Record<string, TargetBranchDescriptor>` keyed
`"origin/<branch>"`. `validateGoalState` splits the key on the first
`/`, resolves the remote's branch tip commit *in the remote's own commit
map*, and exact-matches its tree — letting push/pull challenges assert
what the remote ended up with. Absent field = unchanged behavior.

## Command layer

New `ParsedCommand` variants (+ `remote`, `clone`, `fetch`, `push`,
`pull` in `SUPPORTED_COMMAND_NAMES`):

```ts
| { type: 'remote'; addName?: string }   // absent = list
| { type: 'clone' }
| { type: 'fetch' }
| { type: 'push'; branchName?: string }
| { type: 'pull' }
```

Parsing: `git remote` lists; `git remote add <name> [url]` adds; `git
clone [url]`; `git fetch [origin]`; `git push [origin [branch]]`;
`git pull [origin]`. Anything else → usage errors. Dispatch messages:

- remote: names one per line (list; empty = no output); add → no output;
  duplicate → `a remote named 'X' already exists`.
- clone → `Cloned from origin` + `Switched to branch '<default>'`; no
  origin → `error: no remote named origin`; non-empty local →
  `error: this repository already has history — clone into an empty one`.
- fetch → `Fetched from origin — remote-tracking branches updated`; no
  origin → `error: no remote named origin`.
- push → `Pushed <branch> to origin`; up-to-date → `Everything
  up-to-date`; rejected → `error: rejected — origin has commits you
  don't have. Fetch (or pull) first`; no origin / unborn branch →
  matching errors.
- pull → merge-style outputs (`Already up to date` / `Fast-forward` /
  `Merge branch 'origin/<b>'` / CONFLICT lines identical to merge); no
  origin / unknown branch on origin / dirty-tree → matching errors.
- `parsedCommandsEqual`: `remote` (addName), `push` (branchName),
  `clone`/`fetch`/`pull` (always-true singletons).

## Testing

Engine: per-op test files (clone happy/empty/no-origin; fetch
union+tracking; push new-branch/ff/up-to-date/rejected;
pull ff/3-way/conflict/no-tracking; remoteAdd/list) plus merge-extension
tests (`merge('origin/x')` after fetch). Immutability throughout —
remotes map deep-copied on write (a push must not mutate the input
state's remote object). Validation: `remoteBranches` match/mismatch/
absent. Command layer: parser and dispatch cases per form.

## Non-goals

- Multiple usable remotes, `git remote remove/rename`, refspecs,
  `push --force`, `push -u`/upstream config (push defaults to the
  current branch), `fetch --prune`, shallow clones.
- Remote visualization changes (CommitGraph already labels
  remote-tracking refs from state if it does; no new UI work either way).
- Auth, URLs as anything but flavor text.
