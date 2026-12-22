# On-demand command reference panel (issue #37)

## Problem

The original design spec (`2026-07-10-git-learning-game-design.md`,
goal-state-challenge beat) says "a command reference panel is available on
demand but not forced." No such panel exists. All 20 challenges are pure
free typing, and `/learn/:lessonId/challenge` lets a player skip the
walkthrough that introduces the commands entirely.

## Goals

1. During a challenge, a player can open a list of the commands taught so
   far, each with brief syntax and a one-line summary.
2. The list is closed by default and never interrupts the challenge.
3. The terminal stays visible (desktop) and usable while the list is open.
4. The list never shows a command first taught in a later lesson.

## Non-goals

- Full git documentation, syntax highlighting, or terminal autocomplete.
- Clicking an entry to type or run it.
- Command gating of any kind. `Terminal` still accepts everything.
- Showing the reference during the walkthrough.
- Changes to `git-engine`, `command-parser`, `validation`, or `progress`.

## Decisions

| Decision | Choice | Rejected alternatives |
| --- | --- | --- |
| Placement | Inline in the lesson panel, below the challenge prompt | `Modal` (covers the terminal); slide-over drawer (hides the graph, needs a new layout component) |
| Content source | Entries authored on each lesson | Central map keyed by `commandName` (too coarse: `commit` and `commit --amend` share a name); derived from walkthrough steps (literal examples, no explanation) |

## Data model

In `src/lesson-content/types.ts`:

```ts
export interface CommandReferenceEntry {
  /** Placeholder syntax without backticks, e.g. `git restore --staged <file>`. */
  syntax: string
  /** One line saying what it does. May contain backtick inline markup. */
  summary: string
}
```

`ConceptLesson` gains a required `commandReference: CommandReferenceEntry[]`.
It is required so a new lesson cannot silently omit it. An empty array is
valid, for a lesson that teaches no new command.

A lesson lists the commands it introduces, including variants its prose
explains. It may repeat an entry from an earlier lesson when that command is
the lesson's own subject (e.g. `git status`). A repeated `syntax` must keep
the same `summary`. One syntax form goes in each entry; `[optional]` notation
is not used.

## Lookup helper

`src/lesson-content/commandReference.ts`:

```ts
export interface CommandReferenceGroups {
  current: CommandReferenceEntry[]
  earlier: CommandReferenceEntry[]
}

export function getCommandReference(
  lessonId: string,
  units: Unit[] = UNITS,
): CommandReferenceGroups
```

- Flattens `units` in order. `current` is the matching lesson's entries;
  `earlier` is every preceding lesson's entries, in teaching order.
- Deduplicates by `syntax`: `current` wins over `earlier`, and within
  `earlier` the first occurrence wins.
- An unknown `lessonId` returns two empty arrays.
- Order comes from the registry, not from the player's progress.

The function and both types are exported from the lesson-content barrel.

## Component

`src/components/CommandReference/CommandReference.tsx` (plus `.css` and
`.test.tsx`), with props `current` and `earlier`. It knows nothing about
lessons, units, or phases.

- A real `<button type="button">` using the shared button style, labelled
  "Show commands" or "Hide commands", with `aria-expanded` and
  `aria-controls`.
- Open state is local and starts `false`.
- When open: a "This lesson" group, then an "Earlier lessons" group, each an
  `<h3>` and a list. An empty group is omitted, heading included.
- Each entry shows `syntax` in a monospace `<code>` and `summary` through
  `InlineMarkup`. Long syntax wraps rather than overflowing the panel.
- If both groups are empty, the component renders nothing.
- Colors, fonts, and spacing use existing design tokens, so both themes work.

## Integration

`LessonPage` renders `CommandReference` in the `phase === 'challenge'` block,
directly after the prompt, passing `getCommandReference(lesson.id)`.

- Both ways into a challenge (the "Start Challenge" button and the direct
  challenge route) reach that block, so both are covered.
- The panel unmounts on completion and starts closed in each new challenge.
- `.lesson-page-content` already scrolls, so no layout change is needed.
- On mobile it appears in the Lesson tab. Players switch to Workspace to
  type; `MobileTabs` keeps panels mounted, so the list stays open.

## Playground

Added after the first build, at the user's request.

- `getCommandReferenceByUnit(units = UNITS)` returns every command grouped as
  `{ heading, entries }` under the unit that first teaches it. Repeats are
  dropped and units that introduce no command are omitted.
- `CommandReferenceList` renders headed groups and is shared by
  `CommandReference` and `PlaygroundPage`.
- Desktop: a "Show commands" button beside the page title toggles a scrolling side
  panel left of the workspace. The panel stays mounted and is `hidden` when
  closed, so toggling never remounts `Terminal` or loses its history. Reset
  does not close it.
- Mobile: a "Commands" tab replaces the button.

## Collapsible sections

Added after the first build, at the user's request. **This supersedes the
`current`/`earlier` split described under "Lookup helper", "Component", and
"Integration" above.**

- `getCommandReference(lessonId)` now returns a list of
  `{ id, heading, entries }` groups: `this-lesson` first (omitted if empty),
  then earlier commands grouped by unit, with the unit id as the group id.
  Ordering, deduplication, and the no-later-commands rule are unchanged.
- `CommandReferenceList` renders each group as a native `<details>` card with
  a header bar, arrow, and command count. Sections toggle independently.
- `openSections` sets which groups start expanded. It only seeds the state;
  the player's own toggling survives re-renders.
- `GoalStateChallenge.openReferenceSections?: string[]` configures this per
  challenge, replacing the default of `['this-lesson']`. Set it when solving
  the challenge leans on earlier commands.
- `PlaygroundPage` starts with `unit-1a` expanded.
- A content test checks that every challenge opens at least one section and
  names only sections that exist for that lesson.

| Challenge | Sections open at first |
| --- | --- |
| `git-commit`, `git-status`, `git-commit-amend`, `git-merge`, `git-reset`, `git-revert` | `this-lesson`, `unit-1a` |
| `gitignore` (no commands of its own) | `unit-1a` |
| `git-detached-head`, `git-cherry-pick` | `this-lesson`, `unit-1a`, `unit-2` |
| all others | `this-lesson` (default) |

## Icon toggle and layout

Added after the first build, at the user's request. **Supersedes the text
button described above.**

- `CommandReferenceToggle` is a 2rem book-icon button. Its accessible name and
  tooltip are "Show commands" / "Hide commands". It sits beside the "Your
  Challenge" heading in `LessonPage` and beside the title in `PlaygroundPage`.
- The combined `CommandReference` component is gone. Each page owns the open
  state and places the toggle and `CommandReferenceList` itself.
- `--layout-page-padding` (0.75rem) in `src/index.css` is the one source for
  page and header padding, and for the fixed-height page calculations.
- `LessonPage` and `PlaygroundPage` have no maximum width.
- `e2e/command-reference.spec.ts` checks that the open list never makes the
  page itself scroll.

## Content

| Lesson | Syntax | Summary |
| --- | --- | --- |
| `git-init` | `git init` | Turn the current folder into a repository. |
| `git-add` | `git add <file>` | Stage one file for the next commit. |
| | `git add .` | Stage every change at once. |
| | `git restore --staged <file>` | Unstage a file, keeping your edits. |
| | `git status` | Show what's staged, changed, and untracked. |
| `git-commit` | `git commit -m "<message>"` | Save everything staged as a new commit. |
| | `git log` | List the commits that led to where you are. |
| `git-status` | `git status` | Show what's staged, changed, and untracked. |
| `gitignore` | (none) | |
| `git-log` | `git log` | List the commits that led to where you are. |
| `git-diff` | `git diff` | Show changes you haven't staged yet. |
| `git-commit-amend` | `git commit --amend -m "<message>"` | Replace the last commit, adding anything staged. |
| `git-tag` | `git tag` | List all tags. |
| | `git tag <name>` | Put a permanent label on the current commit. |
| `git-branch` | `git branch` | List branches and mark the current one. |
| | `git branch <name>` | Create a branch here without switching to it. |
| `git-checkout` | `git checkout <branch>` | Switch to another branch. |
| | `git checkout -b <name>` | Create a branch and switch to it. |
| | `git switch <branch>` | Switch branches (the newer spelling). |
| | `git switch -c <name>` | Create a branch and switch to it (the newer spelling). |
| `git-detached-head` | `git checkout <commit>` | Visit a commit directly, detached from any branch. |
| `git-merge` | `git merge <branch>` | Bring another branch's work into this one. |
| | `git merge --abort` | Cancel a conflicted merge. |
| | `git checkout --ours <file>` | Resolve a conflict with your branch's version. |
| | `git checkout --theirs <file>` | Resolve a conflict with the incoming version. |
| `git-branch-cleanup` | `git branch -d <name>` | Delete a branch that's already merged. |
| | `git branch -D <name>` | Delete a branch even if it isn't merged. |
| | `git branch -m <old-name> <new-name>` | Rename a branch. |
| `git-remote` | `git remote` | List the remotes you've registered. |
| | `git remote add <name> <url>` | Register a remote under a name. |
| `git-clone` | `git clone` | Copy the remote's whole history here. |
| `git-push` | `git push` | Send your branch's new commits to the remote. |
| `git-push-delete` | `git push origin --delete <branch>` | Delete a branch on the remote. |
| `git-pull` | `git pull` | Fetch from the remote and merge into your branch. |
| `git-fetch` | `git fetch` | Download the remote's news without merging it. |
| | `git merge origin/main` | Merge what you fetched into your branch. |
| `git-reset` | `git reset --soft <commit>` | Move the branch back; keep changes staged. |
| | `git reset --mixed <commit>` | Move the branch back; unstage but keep changes. |
| | `git reset --hard <commit>` | Move the branch back and discard changes. |
| `git-revert` | `git revert <commit>` | Add a new commit that undoes an earlier one. |
| `git-cherry-pick` | `git cherry-pick <commit>` | Copy one commit onto the current branch. |

## Testing

- **Helper:** teaching order, `current`/`earlier` split across unit
  boundaries, both deduplication rules, no leak from later lessons, first
  lesson, unknown id. Uses fixture units passed as an argument.
- **Component:** closed by default, toggles with correct `aria-expanded`,
  omits an empty group, renders nothing when both are empty.
- **`LessonPage`:** absent during the walkthrough and after completion;
  present and closed in a challenge by both entry paths; opening it leaves
  terminal history intact.
- **Content integrity**, over every lesson in `UNITS`: each `syntax` parses
  with `parseCommand` once `<placeholders>` are replaced by a sample word;
  no duplicate `syntax` within a lesson; repeated `syntax` across lessons
  has an identical `summary`; every summary is non-empty.
- Lesson fixtures in `units.test.ts`, `LessonPage.test.tsx`, and
  `UnitListPage.test.tsx` gain the new required field.
- **Manual check in a real browser:** desktop and mobile widths, light and
  dark themes, using the longest list (the `git-cherry-pick` challenge).
