import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const MENU_WEEKEND = 'Espresso\nFilter coffee\nWeekend brunch\n'
const MENU_WINTER = 'Espresso\nFilter coffee\nHot chocolate\n'
const MENU_HOLIDAY = 'Espresso\nFilter coffee\nMulled wine\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'
const RECIPES_V2 = 'Espresso: 18g in, 36g out, 27s\n'
const RECIPES_V3 = 'Espresso: 20g in, 40g out\n'

const baseCommit: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
}

const recipesUpdateCommit: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Dial in the espresso timing',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V2 },
}

const weekendMenuCommit: Commit = {
  id: 'c3',
  parents: ['c1'],
  message: 'Add weekend brunch',
  timestamp: 3,
  tree: { 'menu.txt': MENU_WEEKEND, 'recipes.txt': RECIPES_V1 },
}

const priceHikeCommit: Commit = {
  id: 'c4',
  parents: ['c1'],
  message: 'Bigger doses',
  timestamp: 4,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V3 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    c1: baseCommit,
    c2: recipesUpdateCommit,
    c3: weekendMenuCommit,
    c4: priceHikeCommit,
  },
  branches: {
    main: baseCommit.id,
    'recipes-update': recipesUpdateCommit.id,
    'weekend-menu': weekendMenuCommit.id,
    'price-hike': priceHikeCommit.id,
  },
  stagingArea: { ...baseCommit.tree },
  workingDirectory: { ...baseCommit.tree },
}

const challengeBaseCommit: Commit = {
  id: 'cb',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const challengeWinterCommit: Commit = {
  id: 'cw',
  parents: ['cb'],
  message: 'Winter menu',
  timestamp: 2,
  tree: { 'menu.txt': MENU_WINTER },
}

const challengeHolidayCommit: Commit = {
  id: 'ch',
  parents: ['cb'],
  message: 'Holiday menu',
  timestamp: 3,
  tree: { 'menu.txt': MENU_HOLIDAY },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: {
    cb: challengeBaseCommit,
    cw: challengeWinterCommit,
    ch: challengeHolidayCommit,
  },
  branches: { main: challengeWinterCommit.id, 'holiday-menu': challengeHolidayCommit.id },
  stagingArea: { ...challengeWinterCommit.tree },
  workingDirectory: { ...challengeWinterCommit.tree },
}

export const gitMergeLesson: ConceptLesson = {
  id: 'git-merge',
  unitId: 'unit-2',
  title: 'git merge',
  summary:
    "Bring another branch's work into yours, and settle the conflict when both sides changed the same thing.",
  commandName: 'merge',
  explainer: {
    explainerText:
      "`git merge` brings another branch's work into yours. Three things can happen: a fast-forward (your branch was simply behind, so it catches up), a merge commit (both sides changed different things — git combines them into a commit with two parents), or a conflict (both sides changed the same thing — git stops and asks you to choose).",
    metaphorText:
      'Merging is weaving two timelines back into one rope. A conflict is two writers editing the same sentence of the story — git refuses to guess, and someone has to pick the final wording.',
  },
  commandReference: [
    {
      syntax: 'git merge <branch>',
      summary: "Bring another branch's work into this one.",
    },
    { syntax: 'git merge --abort', summary: 'Cancel a conflicted merge.' },
    {
      syntax: 'git checkout --ours <file>',
      summary: "Resolve a conflict with your branch's version.",
    },
    {
      syntax: 'git checkout --theirs <file>',
      summary: 'Resolve a conflict with the incoming version.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'Three branches split off main while you were away. Start easy.',
      command: 'git merge recipes-update',
      accepted: [{ type: 'merge', branchName: 'recipes-update' }],
    },
    {
      narration: 'Fast-forward: main was simply behind, so it caught up — no new commit. Check it.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration: 'Now a real weave: weekend-menu changed a different file than we did.',
      command: 'git merge weekend-menu',
      accepted: [{ type: 'merge', branchName: 'weekend-menu' }],
    },
    {
      narration:
        'A merge commit with two parents appeared — git combined both changes itself. One branch left.',
      command: 'git merge price-hike',
      accepted: [{ type: 'merge', branchName: 'price-hike' }],
    },
    {
      narration:
        'CONFLICT: both timelines rewrote recipes.txt. Git wrote both versions into the file between <<<<<<< and >>>>>>> markers. See where things stand.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'recipes.txt is conflicted. Keep our espresso timing (`git checkout --theirs` would take the other side instead).',
      command: 'git checkout --ours recipes.txt',
      accepted: [{ type: 'checkout-side', side: 'ours', filePaths: ['recipes.txt'] }],
    },
    {
      narration: 'Mark it resolved by staging it.',
      command: 'git add recipes.txt',
      accepted: [
        { type: 'add', filePaths: ['recipes.txt'] },
        { type: 'add', filePaths: ['.'] },
      ],
    },
    {
      narration:
        'Finish the weave. (If a merge ever goes sideways, `git merge --abort` rewinds to before it started.)',
      command: 'git commit -m "Merge price-hike"',
      accepted: [{ type: 'commit', message: 'Merge price-hike' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've seen all three merge outcomes: fast-forward, a clean merge commit, and a conflict resolved with `git checkout --ours`/`--theirs`, `git add`, then `git commit`. Now weave one together yourself.",
    promptText:
      'The holiday-menu branch and main have both rewritten menu.txt since they split. Merge holiday-menu into main and resolve the conflict keeping the holiday version, then finish the merge with any commit message. If it goes wrong, `git merge --abort` resets the attempt.',
    openReferenceSections: ['this-lesson', 'unit-1a'],
    startingState: challengeStartingState,
    target: {
      branches: {
        main: { tree: { 'menu.txt': MENU_HOLIDAY } },
        'holiday-menu': { tree: { 'menu.txt': MENU_HOLIDAY } },
      },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
