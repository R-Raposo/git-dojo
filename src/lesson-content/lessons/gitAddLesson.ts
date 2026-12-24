import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const BASELINE_MENU = 'Espresso\nFilter coffee\n'
const BASELINE_RECIPES = 'Espresso: 18g in, 36g out\n'
const UPDATED_MENU = 'Espresso\nFilter coffee\nFlat white\n'
const NEW_SPECIALS = "Today's special: cardamom bun\n"

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  workingDirectory: {
    'menu.txt': BASELINE_MENU,
    'recipes.txt': BASELINE_RECIPES,
  },
}

const baselineCommit: Commit = {
  id: 'baseline',
  parents: [],
  message: 'Open the café',
  timestamp: 1,
  tree: { 'menu.txt': BASELINE_MENU, 'recipes.txt': BASELINE_RECIPES },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: { ...baselineCommit.tree },
  workingDirectory: {
    'menu.txt': UPDATED_MENU,
    'recipes.txt': BASELINE_RECIPES,
    'specials.txt': NEW_SPECIALS,
    'scratch.txt': 'idea: lavender latte?\n',
  },
}

export const gitAddLesson: ConceptLesson = {
  id: 'git-add',
  unitId: 'unit-1a',
  title: 'git add',
  summary:
    'Choose exactly which files go into your next save point, and take one back out if you change your mind.',
  commandName: 'add',
  explainer: {
    explainerText:
      "A commit saves a snapshot of your project, but you choose what goes into it. `git add` copies a file's current contents into the staging area — the draft of your next save point. Files you don't add stay out of the next commit.",
    metaphorText:
      "Think of the staging area as a loading dock behind your workshop. `git add` carries a box onto the dock. Nothing ships until the truck leaves — that's a commit — and only what's on the dock goes with it. Put a box on by mistake? `git restore --staged` takes it back off, and the box itself is never damaged.",
  },
  commandReference: [
    { syntax: 'git add <file>', summary: 'Stage one file for the next commit.' },
    { syntax: 'git add .', summary: 'Stage every change at once.' },
    {
      syntax: 'git restore --staged <file>',
      summary: 'Unstage a file, keeping your edits.',
    },
    {
      syntax: 'git status',
      summary: "Show what's staged, changed, and untracked.",
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'Two new files are sitting in your working directory. See where they stand.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration: "Both are untracked: Git sees them but isn't tracking them yet. Stage the menu.",
      command: 'git add menu.txt',
      accepted: [{ type: 'add', filePaths: ['menu.txt'] }],
    },
    {
      narration: 'Look again.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'menu.txt is on the dock; recipes.txt is still untracked. Stage the rest — `git add .` stages everything in the working directory.',
      command: 'git add .',
      accepted: [
        { type: 'add', filePaths: ['.'] },
        { type: 'add', filePaths: ['recipes.txt'] },
        { type: 'add', filePaths: ['menu.txt', 'recipes.txt'] },
        { type: 'add', filePaths: ['recipes.txt', 'menu.txt'] },
      ],
    },
    {
      narration: 'Changed your mind about the recipes — take that box back off the dock.',
      command: 'git restore --staged recipes.txt',
      accepted: [{ type: 'restore', filePaths: ['recipes.txt'] }],
    },
    {
      narration:
        'One last look. recipes.txt is untracked again, and its contents were never touched.',
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've seen the full loop: `git status` to see what's out there, `git add` to load boxes onto the dock, and `git restore --staged` to take one back off without touching its contents. Now put it together yourself.",
    promptText:
      "The menu changed and today's specials are ready to publish. Stage the updated menu.txt and the new specials.txt for the next save — but leave scratch.txt out. Staged something by mistake? `git restore --staged <file>` takes it back off the dock.",
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: { 'menu.txt': BASELINE_MENU, 'recipes.txt': BASELINE_RECIPES },
        },
      },
      head: { type: 'branch', branchName: 'main' },
      stagingArea: {
        'menu.txt': UPDATED_MENU,
        'recipes.txt': BASELINE_RECIPES,
        'specials.txt': NEW_SPECIALS,
      },
    },
  },
}
