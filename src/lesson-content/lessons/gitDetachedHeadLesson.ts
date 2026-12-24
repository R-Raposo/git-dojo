import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_V2 = 'Espresso\nFilter coffee\nFlat white\n'
const MENU_V1_WITH_IDEA = 'Espresso\nFilter coffee\nIdea: oat milk cortado?\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'

const openCafe: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the café',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const addRecipes: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
}

const updateWeekendMenu: Commit = {
  id: 'c3',
  parents: ['c2'],
  message: 'Update the weekend menu',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES_V1 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: openCafe, c2: addRecipes, c3: updateWeekendMenu },
  branches: { main: updateWeekendMenu.id },
  stagingArea: { ...updateWeekendMenu.tree },
  workingDirectory: { ...updateWeekendMenu.tree },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: openCafe, c2: addRecipes, c3: updateWeekendMenu },
  branches: { main: updateWeekendMenu.id },
  stagingArea: { ...updateWeekendMenu.tree },
  workingDirectory: { ...updateWeekendMenu.tree },
}

export const gitDetachedHeadLesson: ConceptLesson = {
  id: 'git-detached-head',
  unitId: 'unit-2',
  title: 'Detached HEAD',
  summary:
    'Visit an old commit directly, and learn how to keep any work you do while you are there.',
  commandName: 'checkout',
  allowsFileEditing: true,
  explainer: {
    explainerText:
      'Checking out a commit id directly — instead of a branch name — points HEAD straight at that save point with no branch name attached to it. You can look around, edit files, even make new commits, exactly as normal. The catch: none of it is remembered by any branch. Walk away without creating one first, and that work becomes unreachable — invisible to `git log`, and eventually lost for good.',
    metaphorText:
      'Detached HEAD is a short side trip off the main road. You can wander, look around, even build something new right there. But nothing you do sticks to any of the marked routes unless you plant a new signpost — a branch — before you head back.',
  },
  commandReference: [
    {
      syntax: 'git checkout <commit>',
      summary: 'Visit a commit directly, detached from any branch.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'The café has three save points on main. See them.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        'Step back to opening day directly, by its save-point id. Read the confirmation carefully: it says "HEAD is now at c1", not "Switched to branch" — you\'ve stepped off every named timeline.',
      command: 'git checkout c1',
      accepted: [{ type: 'checkout', target: 'c1', createBranch: false }],
    },
    {
      narration:
        'Open menu.txt in the file explorer and jot down a new idea, then put it on the dock.',
      command: 'git add menu.txt',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration:
        'Ship it. Look at the confirmation this time: [detached HEAD]. No branch name — this save point belongs to nowhere yet.',
      command: 'git commit -m "Jot down an idea"',
      accepted: [{ type: 'commit', message: 'Jot down an idea' }],
    },
    {
      narration:
        "Check the timelines — main hasn't moved, and this new idea isn't listed under any name at all.",
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
    {
      narration:
        'Give it a name before you go anywhere else — this creates the branch right here and steps onto it in the same move.',
      command: 'git checkout -b rescued-idea',
      accepted: [
        { type: 'checkout', target: 'rescued-idea', createBranch: true },
      ],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      'You checked out a commit directly, edited and committed while detached, and branched off to keep the result before moving on. Now do the whole rescue yourself.',
    promptText:
      "The café's opening day (commit c1) is worth revisiting. Check it out directly by its id, jot a new idea onto menu.txt, commit it — and this time, save that idea under a branch named rescued-idea yourself before you go anywhere else. main must stay exactly where it is.",
    openReferenceSections: ['this-lesson', 'unit-1a', 'unit-2'],
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU_V2, 'recipes.txt': RECIPES_V1 } },
        'rescued-idea': { tree: { 'menu.txt': MENU_V1_WITH_IDEA } },
      },
      head: { type: 'branch', branchName: 'rescued-idea' },
    },
  },
}
