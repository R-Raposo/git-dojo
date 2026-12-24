import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_WITH_LATTE = 'Espresso\nFilter coffee\nPumpkin spice latte\n'
const MENU_NO_LATTE = 'Espresso\nFilter coffee\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'
const MENU_UPDATED = 'Espresso\nFilter coffee\nOat milk flat white\n'

const openCafeCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_WITH_LATTE },
}

const addRecipesCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU_WITH_LATTE, 'recipes.txt': RECIPES_V1 },
}

const removeLatteCommit: Commit = {
  id: 'c3',
  parents: ['c2'],
  message: 'Remove seasonal latte',
  timestamp: 3,
  tree: { 'menu.txt': MENU_NO_LATTE, 'recipes.txt': RECIPES_V1 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    c1: openCafeCommit,
    c2: addRecipesCommit,
    c3: removeLatteCommit,
  },
  branches: { main: removeLatteCommit.id },
  stagingArea: { ...removeLatteCommit.tree },
  workingDirectory: { ...removeLatteCommit.tree },
}

const challengeOpenCafeCommit: Commit = {
  id: 'd1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_WITH_LATTE },
}

const challengeAddRecipesCommit: Commit = {
  id: 'd2',
  parents: ['d1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU_WITH_LATTE, 'recipes.txt': RECIPES_V1 },
}

const challengeRemoveRecipesCommit: Commit = {
  id: 'd3',
  parents: ['d2'],
  message: 'Remove recipes file',
  timestamp: 3,
  tree: { 'menu.txt': MENU_WITH_LATTE },
}

const challengeUpdateMenuCommit: Commit = {
  id: 'd4',
  parents: ['d3'],
  message: 'Update menu',
  timestamp: 4,
  tree: { 'menu.txt': MENU_UPDATED },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    d1: challengeOpenCafeCommit,
    d2: challengeAddRecipesCommit,
    d3: challengeRemoveRecipesCommit,
    d4: challengeUpdateMenuCommit,
  },
  branches: { main: challengeUpdateMenuCommit.id },
  stagingArea: { ...challengeUpdateMenuCommit.tree },
  workingDirectory: { ...challengeUpdateMenuCommit.tree },
}

export const gitRevertLesson: ConceptLesson = {
  id: 'git-revert',
  unitId: 'unit-4',
  title: 'git revert',
  summary:
    'Safely undo an old commit by adding a new one that reverses it, leaving history intact.',
  commandName: 'revert',
  explainer: {
    explainerText:
      "Sometimes you want to undo a commit without erasing it — especially once other people may already have it. `git revert` makes a *new* commit that does the opposite of an old one, leaving the original fully intact in history.",
    metaphorText:
      'Crossing out a mistake in a paper logbook instead of tearing the page out. The original entry is still there, still readable — a new entry right after it says "undo the above." History only grows forward; nothing already written is erased. That\'s exactly why `revert` (unlike `reset --hard`) is safe on a branch other people have already pulled — you never make their copy of history stop matching yours.',
  },
  commandReference: [
    {
      syntax: 'git revert <commit>',
      summary: 'Add a new commit that undoes an earlier one.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        'Three commits on main, and the last one is a mistake: it dropped the seasonal latte from the menu. See the history first.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        'Undo it — without touching anything that already happened.',
      command: 'git revert HEAD',
      accepted: [{ type: 'revert', target: 'HEAD' }],
    },
    {
      narration:
        'Four commits now. The mistake is still right there, unchanged — a new commit was added on top that undoes it. Compare this to what `git reset --hard HEAD~1` would have done: erased the mistake from main entirely, as if it never happened. `revert` keeps it, and adds to the story instead. Open menu.txt in the file explorer to confirm the latte is really back.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      'You just saw `revert` add a new commit that undoes an old one, keeping both visible in history. Now try it on a commit that isn\'t the most recent one.',
    promptText:
      "A teammate's commit accidentally deleted the recipes file, and someone else has already committed on top of that mistake. Undo just the deletion, without touching anything committed after it.",
    openReferenceSections: ['this-lesson', 'unit-1a'],
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: { 'menu.txt': MENU_UPDATED, 'recipes.txt': RECIPES_V1 },
        },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
