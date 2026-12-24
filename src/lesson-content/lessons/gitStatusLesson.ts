import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const PRICES = 'Espresso: 2.50\nFilter coffee: 2.00\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'
const SPECIALS = "Today's special: cardamom bun\n"

const baselineCommit: Commit = {
  id: 'baseline',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'prices.txt': PRICES },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: {
    'menu.txt': MENU_V1,
    'prices.txt': PRICES,
    'recipes.txt': RECIPES,
  },
  workingDirectory: {
    'menu.txt': MENU_V2,
    'prices.txt': PRICES,
    'recipes.txt': RECIPES,
    'specials.txt': SPECIALS,
  },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: {
    'menu.txt': MENU_V1,
    'prices.txt': PRICES,
    'recipes.txt': RECIPES,
  },
  workingDirectory: {
    'menu.txt': MENU_V2,
    'prices.txt': PRICES,
    'recipes.txt': RECIPES,
    'specials.txt': SPECIALS,
  },
}

const CHALLENGE_CLEAN_TREE = {
  'menu.txt': MENU_V2,
  'prices.txt': PRICES,
  'recipes.txt': RECIPES,
  'specials.txt': SPECIALS,
}

export const gitStatusLesson: ConceptLesson = {
  id: 'git-status',
  unitId: 'unit-1a',
  title: 'git status',
  summary:
    'Check which files are untracked, modified or staged, so you always know what still needs saving.',
  commandName: 'status',
  explainer: {
    explainerText:
      '`git status` answers "where is everything right now?" Every file is in one of four states: untracked (Git has never been told about it), modified (changed since it was last staged), staged (on the dock, going into the next commit), or clean (identical to the last save — status stays quiet about those).',
    metaphorText:
      "It's the packing checklist for the loading dock: before anything ships, you check what's new on the workshop floor, what's been changed since you packed it, and what's already boxed up on the dock.",
  },
  commandReference: [
    {
      syntax: 'git status',
      summary: "Show what's staged, changed, and untracked.",
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'This repository is mid-workday. Read the checklist.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "Three states at once: menu.txt is modified (changed since it was staged), recipes.txt is staged (on the dock), specials.txt is untracked (new on the floor) — and prices.txt is clean, so it isn't listed at all. Put the new menu on the dock.",
      command: 'git add menu.txt',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Check the list again.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration: 'menu.txt moved to staged. Ship everything on the dock.',
      command: 'git commit -m "Ship the dock"',
      accepted: [{ type: 'commit', message: 'Ship the dock' }],
    },
    {
      narration:
        'One last check. Only untracked specials.txt is left; everything else is saved and clean.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've read the checklist through untracked, modified, staged, and clean files. Now use `git status` to work out what's out of sync here.",
    promptText:
      "Something's out of sync in this repository, but nobody will tell you what. Use `git status` to find out, then get every file saved — status should end up reporting a completely clean tree.",
    openReferenceSections: ['this-lesson', 'unit-1a'],
    startingState: challengeStartingState,
    target: {
      branches: { main: { tree: CHALLENGE_CLEAN_TREE } },
      head: { type: 'branch', branchName: 'main' },
      stagingArea: CHALLENGE_CLEAN_TREE,
    },
  },
}
