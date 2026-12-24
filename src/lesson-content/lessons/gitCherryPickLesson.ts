import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_BASE = 'Espresso\nFilter coffee\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'
const SPECIALS_BRUNCH = 'Weekend Brunch Special: Avocado Toast\n'
const SPECIALS_HALF_DONE = 'Weekend Brunch Special: Avocado Toast\nTBD: seasonal soup\n'

const openCafeCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_BASE },
}

const addRecipesCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU_BASE, 'recipes.txt': RECIPES_V1 },
}

const weekendBrunchCommit: Commit = {
  id: 'w1',
  parents: ['c2'],
  message: 'Add weekend brunch special',
  timestamp: 3,
  tree: { 'menu.txt': MENU_BASE, 'recipes.txt': RECIPES_V1, 'specials.txt': SPECIALS_BRUNCH },
}

const weekendUnfinishedCommit: Commit = {
  id: 'w2',
  parents: ['w1'],
  message: 'WIP: start seasonal soup special',
  timestamp: 4,
  tree: {
    'menu.txt': MENU_BASE,
    'recipes.txt': RECIPES_V1,
    'specials.txt': SPECIALS_HALF_DONE,
  },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    c1: openCafeCommit,
    c2: addRecipesCommit,
    w1: weekendBrunchCommit,
    w2: weekendUnfinishedCommit,
  },
  branches: { main: addRecipesCommit.id, 'weekend-menu': weekendUnfinishedCommit.id },
  stagingArea: { ...addRecipesCommit.tree },
  workingDirectory: { ...addRecipesCommit.tree },
}

const challengeOpenCafeCommit: Commit = {
  id: 'd1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_BASE },
}

const challengeAddRecipesCommit: Commit = {
  id: 'd2',
  parents: ['d1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU_BASE, 'recipes.txt': RECIPES_V1 },
}

const challengeHotfixCommit: Commit = {
  id: 'e1',
  parents: ['d2'],
  message: 'Fix wrong espresso price on menu',
  timestamp: 3,
  tree: {
    'menu.txt': 'Espresso ($3)\nFilter coffee\n',
    'recipes.txt': RECIPES_V1,
  },
}

const challengeUnfinishedCommit: Commit = {
  id: 'e2',
  parents: ['e1'],
  message: 'WIP: draft new seasonal menu',
  timestamp: 4,
  tree: {
    'menu.txt': 'Espresso ($3)\nFilter coffee\nDraft: ???\n',
    'recipes.txt': RECIPES_V1,
  },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    d1: challengeOpenCafeCommit,
    d2: challengeAddRecipesCommit,
    e1: challengeHotfixCommit,
    e2: challengeUnfinishedCommit,
  },
  branches: { main: challengeAddRecipesCommit.id, experiment: challengeUnfinishedCommit.id },
  stagingArea: { ...challengeAddRecipesCommit.tree },
  workingDirectory: { ...challengeAddRecipesCommit.tree },
}

export const gitCherryPickLesson: ConceptLesson = {
  id: 'git-cherry-pick',
  unitId: 'unit-4',
  title: 'git cherry-pick',
  summary:
    'Copy a single commit from another branch without bringing the rest along.',
  commandName: 'cherry-pick',
  explainer: {
    explainerText:
      "Sometimes you want just *one* commit from another branch — not everything else that's happened there. `git cherry-pick` copies a single commit's change onto your current branch as a brand-new commit, leaving the original branch and everything else on it untouched.",
    metaphorText:
      "Copying one page out of someone else's notebook into yours, in your own handwriting. You take just that one entry's content, not their whole notebook — it becomes a new entry of your own with a new date. The original page in their notebook is untouched.",
  },
  commandReference: [
    {
      syntax: 'git cherry-pick <commit>',
      summary: 'Copy one commit onto the current branch.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        "The weekend-menu branch has two commits main doesn't: a finished brunch special, and an unfinished WIP soup idea. Switch onto it to see them.",
      command: 'git checkout weekend-menu',
      accepted: [{ type: 'checkout', target: 'weekend-menu', createBranch: false }],
    },
    {
      narration:
        "That's the brunch special commit — id `w1` — and the unfinished one after it, `w2`. Only `w1` is ready; note that id, you'll need it in a moment.",
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration: "Switch back to main — you'll bring over just the brunch special commit.",
      command: 'git checkout main',
      accepted: [{ type: 'checkout', target: 'main', createBranch: false }],
    },
    {
      narration:
        'Copy just the brunch special commit onto main, by its id (`w1`, from the log you just ran) — leaving the unfinished soup work behind on weekend-menu.',
      command: 'git cherry-pick w1',
      accepted: [{ type: 'cherry-pick', target: 'w1' }],
    },
    {
      narration:
        "A new commit appeared on main with the same message and change, but a new id and a new parent — main's own history, not weekend-menu's. Confirm the soup WIP never came along.",
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You just copied one finished commit from another branch onto main, leaving that branch's unfinished work behind. Now do the same thing again, from scratch.",
    promptText:
      "A hotfix commit landed on the experiment branch by mistake — it should also be on main right now, without pulling in experiment's other, unfinished commit.",
    openReferenceSections: ['this-lesson', 'unit-1a', 'unit-2'],
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: { 'menu.txt': 'Espresso ($3)\nFilter coffee\n', 'recipes.txt': RECIPES_V1 },
        },
        experiment: {
          tree: challengeUnfinishedCommit.tree,
        },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
