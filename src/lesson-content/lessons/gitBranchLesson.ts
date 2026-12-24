import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const RECIPES = 'Espresso: 18g in, 36g out\n'

const firstCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const secondCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const startingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: firstCommit, c2: secondCommit },
  branches: { main: secondCommit.id },
  stagingArea: { ...secondCommit.tree },
  workingDirectory: { ...secondCommit.tree },
}

export const gitBranchLesson: ConceptLesson = {
  id: 'git-branch',
  unitId: 'unit-2',
  title: 'git branch',
  summary:
    'Start a separate line of work without touching main.',
  commandName: 'branch',
  explainer: {
    explainerText:
      "A branch is just a movable name pointing at a commit. Creating one adds a second name for \"here\" — it doesn't switch you to it, doesn't copy anything, and costs nothing. Commits you make later move only the branch you're on.",
    metaphorText:
      'Think of it as starting an alternate save file: a parallel timeline that begins exactly where you are now. Your current timeline keeps its name; the new one waits until you decide to play it.',
  },
  commandReference: [
    { syntax: 'git branch', summary: 'List branches and mark the current one.' },
    {
      syntax: 'git branch <name>',
      summary: 'Create a branch here without switching to it.',
    },
  ],
  walkthroughStartingState: startingState,
  walkthrough: [
    {
      narration: 'Every repository starts with one timeline. See yours.',
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
    {
      narration:
        'One branch, and the star marks where you are. Start a parallel timeline for weekend experiments.',
      command: 'git branch weekend-menu',
      accepted: [{ type: 'branch', branchName: 'weekend-menu' }],
    },
    {
      narration:
        'List them again. Two names now, but the star never moved: creating a branch is not the same as switching to it.',
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've seen `git branch` list your timelines and `git branch <name>` start a new one without switching to it. Try it on your own.",
    promptText:
      'Create a branch named experiment for trying out a new menu layout. Stay on main — just create the timeline.',
    startingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES } },
        experiment: { tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES } },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
