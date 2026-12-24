import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'

const baselineCommit: Commit = {
  id: 'typo-commit',
  parents: [],
  message: 'Add mneu items',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: { 'menu.txt': MENU_V1 },
  workingDirectory: { 'menu.txt': MENU_V2 },
}

const openingCommit: Commit = {
  id: 'opening-commit',
  parents: [],
  message: 'Open teh cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [openingCommit.id]: openingCommit },
  branches: { main: openingCommit.id },
  stagingArea: { 'menu.txt': MENU_V1 },
  workingDirectory: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES },
}

export const gitCommitAmendLesson: ConceptLesson = {
  id: 'git-commit-amend',
  unitId: 'unit-1b',
  title: 'git commit --amend',
  summary:
    'Fix your latest commit, whether that is a typo in the message or a forgotten file, without adding a second one.',
  commandName: 'commit',
  explainer: {
    explainerText:
      'A fresh commit always adds a new save point. `git commit --amend` is different: it replaces your most recent save point instead of adding another one. Stage whatever fix you need first — a corrected file, a forgotten one — then amend; the commit gets a new id, but the one before it is gone as if it never happened. This only ever touches the tip of your current branch, never anything further back.',
    metaphorText:
      "It's not a new shipment leaving the dock — it's calling the truck back before it's gone anywhere else, swapping the crate, and sending it out again under the same slot in the schedule. One truck left, not two.",
  },
  commandReference: [
    {
      syntax: 'git commit --amend -m "<message>"',
      summary: 'Replace the last commit, adding anything staged.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: "Yesterday's save point has a typo in its note. Check the ledger.",
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        "The menu itself was incomplete too — flat white never made it in. It's already fixed in the working directory, just not staged yet. Stage the fix.",
      command: 'git add menu.txt',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration:
        'Now redo the save point instead of making a new one — corrected message, corrected contents, same slot in the ledger.',
      command: 'git commit --amend -m "Add menu items"',
      accepted: [{ type: 'commit-amend', message: 'Add menu items' }],
    },
    {
      narration: 'Check the ledger again: still one entry, and it reads right now.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You staged a fix and used `git commit --amend` to correct your last save point's message and contents in place, without adding a second entry to the ledger. Now do it yourself.",
    promptText:
      "Your last commit has a typo in its message, and recipes.txt never made it in even though it's sitting right there. Fix both — without creating a second commit.",
    openReferenceSections: ['this-lesson', 'unit-1a'],
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES } },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
