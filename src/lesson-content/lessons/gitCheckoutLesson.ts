import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_WEEKEND = 'Espresso\nFilter coffee\nWeekend brunch\n'
const MENU_HOLIDAY = 'Espresso\nFilter coffee\nMulled wine\n'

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
  message: 'Try a weekend menu',
  timestamp: 2,
  tree: { 'menu.txt': MENU_WEEKEND },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c2: weekendCommit },
  branches: { main: baseCommit.id, 'weekend-menu': weekendCommit.id },
  stagingArea: { ...baseCommit.tree },
  workingDirectory: { ...baseCommit.tree },
}

const holidayCommit: Commit = {
  id: 'c3',
  parents: ['c1'],
  message: 'Draft the holiday menu',
  timestamp: 3,
  tree: { 'menu.txt': MENU_HOLIDAY },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1: baseCommit, c3: holidayCommit },
  branches: { main: baseCommit.id, 'holiday-menu': holidayCommit.id },
  stagingArea: { ...baseCommit.tree },
  workingDirectory: { ...baseCommit.tree },
}

export const gitCheckoutLesson: ConceptLesson = {
  id: 'git-checkout',
  unitId: 'unit-2',
  title: 'git checkout / git switch',
  summary:
    'Move between branches, and create a new one and step onto it in a single command.',
  commandName: 'checkout',
  explainer: {
    explainerText:
      "`git checkout` moves HEAD — your \"you are here\" marker — to another branch, and your working directory reshapes itself to that timeline's contents. `git switch` is the modern, branches-only spelling of the same move, and `checkout -b` (or `switch -c`) creates a new branch and steps onto it in one go.",
    metaphorText:
      'Switching branches is stepping through a door into the alternate workshop: same building, but the benches rearrange themselves to exactly how that timeline left them.',
  },
  commandReference: [
    { syntax: 'git checkout <branch>', summary: 'Switch to another branch.' },
    {
      syntax: 'git checkout -b <name>',
      summary: 'Create a branch and switch to it.',
    },
    {
      syntax: 'git switch <branch>',
      summary: 'Switch branches (the newer spelling).',
    },
    {
      syntax: 'git switch -c <name>',
      summary: 'Create a branch and switch to it (the newer spelling).',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'Two timelines exist here. See them.',
      command: 'git branch',
      accepted: [{ type: 'branch' }],
    },
    {
      narration:
        'Step into the other one. Watch the HEAD label move in the graph, and menu.txt change under you.',
      command: 'git checkout weekend-menu',
      accepted: [{ type: 'checkout', target: 'weekend-menu', createBranch: false }],
    },
    {
      narration: 'This timeline has a save point main never made. See it.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration: 'Walk back with the modern spelling. Same move, newer door.',
      command: 'git switch main',
      accepted: [{ type: 'checkout', target: 'main', createBranch: false }],
    },
    {
      narration:
        'Now do both at once: create a timeline and step onto it (or use the newer `git switch -c` form).',
      command: 'git checkout -b espresso-experiments',
      accepted: [
        { type: 'checkout', target: 'espresso-experiments', createBranch: true },
      ],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've stepped between timelines with `git checkout`, tried the modern `git switch` spelling, and created-and-switched in one move with `checkout -b`. Now combine what you know.",
    promptText:
      "The holiday-menu branch has a draft you want to build on — but not on that branch directly. End up on a new branch named spring-menu that starts from holiday-menu's latest save point. main must stay where it is.",
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU_V1 } },
        'holiday-menu': { tree: { 'menu.txt': MENU_HOLIDAY } },
        'spring-menu': { tree: { 'menu.txt': MENU_HOLIDAY } },
      },
      head: { type: 'branch', branchName: 'spring-menu' },
    },
  },
}
