import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_WEEKEND = 'Espresso\nFilter coffee\nWeekend brunch\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const weekendCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add weekend brunch',
  timestamp: 2,
  tree: { 'menu.txt': MENU_WEEKEND },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: weekendCommit },
  branches: { main: weekendCommit.id, 'weekend-menu': weekendCommit.id },
  stagingArea: { ...weekendCommit.tree },
  workingDirectory: { ...weekendCommit.tree },
}

const challengeBaseCommit: Commit = {
  id: 'cb',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { cb: challengeBaseCommit },
  branches: { main: challengeBaseCommit.id, 'daily-special': challengeBaseCommit.id },
  stagingArea: { ...challengeBaseCommit.tree },
  workingDirectory: { ...challengeBaseCommit.tree },
}

export const gitBranchCleanupLesson: ConceptLesson = {
  id: 'git-branch-cleanup',
  unitId: 'unit-2',
  title: 'git branch -d / -m',
  summary:
    'Delete branches you have finished with, and rename ones whose name no longer fits.',
  commandName: 'branch',
  explainer: {
    explainerText:
      "Once a branch's work is folded into main (merged), the branch name itself is just clutter — `git branch -d <name>` deletes the label, not the history: every commit it pointed at is still reachable through main, since it's part of main's history now. git refuses to `-d` a branch with work main hasn't seen yet; `-D` forces it anyway. Renaming is a separate tool for a separate problem — `git branch -m <old-name> <new-name>` fixes a name chosen before the work took shape, and moves HEAD's label along with it if you're renaming the branch you're on.",
    metaphorText:
      "Deleting a merged branch is taking down a bookmark once you've copied out everything it marked — the pages themselves stay in the book. Renaming is just relabeling that bookmark's tab because you picked a bad name for it originally; nothing about the book changes either way.",
  },
  commandReference: [
    {
      syntax: 'git branch -d <name>',
      summary: "Delete a branch that's already merged.",
    },
    {
      syntax: 'git branch -D <name>',
      summary: "Delete a branch even if it isn't merged.",
    },
    { syntax: 'git branch -m <old-name> <new-name>', summary: 'Rename a branch.' },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        "weekend-menu's work already landed on main. See both timelines before cleaning up.",
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
    {
      narration:
        "Delete it — git refuses if main hadn't caught up yet (`git branch -D` would force it anyway), but here it's safe.",
      command: 'git branch -d weekend-menu',
      accepted: [{ type: 'branch-delete', branchName: 'weekend-menu' }],
    },
    {
      narration:
        'Confirm the cleanup. Only main is left — and its history still has everything weekend-menu added.',
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
    {
      narration: "Now the other tool: rename main itself to match the team's new convention.",
      command: 'git branch -m main trunk',
      accepted: [{ type: 'branch-rename', oldName: 'main', newName: 'trunk' }],
    },
    {
      narration: 'List once more. The new name shows up, star still on it — same commit, new label.',
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You deleted a merged branch with `git branch -d` and renamed the branch you were on with `git branch -m`. Now rename a branch you're not standing on.",
    promptText:
      "daily-special was renamed to seasonal-special to match the new branding. Update the branch name to match — but stay on main, don't switch onto it.",
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 } },
        'seasonal-special': { tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 } },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
