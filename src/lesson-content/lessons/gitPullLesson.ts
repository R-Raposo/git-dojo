import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_BASE = 'Espresso\nFilter coffee\n'
const MENU_LOCAL = 'Espresso\nFilter coffee\nOat milk available\n'
const MENU_REMOTE = 'Espresso\nFilter coffee\nFlat white\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_BASE },
}

const localCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Note oat milk',
  timestamp: 2,
  tree: { 'menu.txt': MENU_LOCAL },
}

const remoteCommit: Commit = {
  id: 'r2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 3,
  tree: { 'menu.txt': MENU_REMOTE },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: localCommit },
  branches: { main: localCommit.id },
  stagingArea: { ...localCommit.tree },
  workingDirectory: { ...localCommit.tree },
  remoteTrackingBranches: { 'origin/main': baseCommit.id },
  remotes: {
    origin: {
      commits: { c1: baseCommit, r2: remoteCommit },
      branches: { main: remoteCommit.id },
    },
  },
}

const recipesBaseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_BASE, 'recipes.txt': 'Espresso: 18g in, 36g out\n' },
}

const challengeLocalCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add flat white',
  timestamp: 2,
  tree: { 'menu.txt': MENU_REMOTE, 'recipes.txt': 'Espresso: 18g in, 36g out\n' },
}

const challengeRemoteCommit: Commit = {
  id: 'r2',
  parents: ['c1'],
  message: 'Update espresso recipe',
  timestamp: 3,
  tree: {
    'menu.txt': MENU_BASE,
    'recipes.txt': 'Espresso: 18g in, 36g out, 27s\n',
  },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: recipesBaseCommit, c2: challengeLocalCommit },
  branches: { main: challengeLocalCommit.id },
  stagingArea: { ...challengeLocalCommit.tree },
  workingDirectory: { ...challengeLocalCommit.tree },
  remoteTrackingBranches: { 'origin/main': recipesBaseCommit.id },
  remotes: {
    origin: {
      commits: { c1: recipesBaseCommit, r2: challengeRemoteCommit },
      branches: { main: challengeRemoteCommit.id },
    },
  },
}

export const gitPullLesson: ConceptLesson = {
  id: 'git-pull',
  unitId: 'unit-3',
  title: 'git pull',
  summary:
    'Download new commits from the remote and merge them into your branch in one step.',
  commandName: 'pull',
  explainer: {
    explainerText:
      "`git pull` is fetch-and-merge in one command: it brings down what's new on the remote, then combines it into your branch exactly the way `git merge` would — fast-forward, a merge commit, or, if you and the remote both changed the same thing, a conflict you resolve the same way you would any other merge.",
    metaphorText:
      "It's checking the shared mailbox and folding whatever's new straight into your own notes — sometimes it slots right in, sometimes you have to reconcile it with what you already wrote.",
  },
  commandReference: [
    {
      syntax: 'git pull',
      summary: 'Fetch from the remote and merge into your branch.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        "You noted oat milk locally; head office added a flat white — both changed menu.txt since you last synced. `git status` won't show it coming, but this will.",
      command: 'git pull',
      accepted: [{ type: 'pull' }],
    },
    {
      narration: 'CONFLICT: same file, two different changes — exactly like a branch merge. Check it.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration: "Take head office's version.",
      command: 'git checkout --theirs menu.txt',
      accepted: [{ type: 'checkout-side', side: 'theirs', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Mark it resolved.',
      command: 'git add menu.txt',
      accepted: [
        { type: 'add', filePaths: ['menu.txt'] },
        { type: 'add', filePaths: ['.'] },
      ],
    },
    {
      narration: 'Finish the pull like any merge.',
      command: 'git commit -m "Merge origin/main"',
      accepted: [{ type: 'commit', message: 'Merge origin/main' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've pulled a conflicting change and resolved it the same way you'd resolve any merge conflict. This time try a pull that goes smoothly.",
    promptText:
      'Head office updated the espresso recipe while you updated the menu — different files, no conflict. Pull their change in.',
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: {
            'menu.txt': MENU_REMOTE,
            'recipes.txt': 'Espresso: 18g in, 36g out, 27s\n',
          },
        },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
