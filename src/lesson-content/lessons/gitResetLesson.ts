import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'
const RECIPES = 'House blend: 18g in, 36g out, 28s.\n'
const SPECIALS_TYPO = 'Weeknd Special: Pumpkin Latte\n'
const SPECIALS_FIXED = 'Weekend Special: Pumpkin Latte\n'

const c1: Commit = {
  id: 'c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const c2: Commit = {
  id: 'c2',
  parents: ['c1'],
  message: 'Add recipes',
  timestamp: 2,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES },
}

const c3: Commit = {
  id: 'c3',
  parents: ['c2'],
  message: 'Add weekend specials (typo in name)',
  timestamp: 3,
  tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES, 'specials.txt': SPECIALS_TYPO },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1, c2, c3 },
  branches: { main: 'c3' },
  stagingArea: { ...c3.tree, 'specials.txt': SPECIALS_FIXED },
  workingDirectory: { ...c3.tree, 'specials.txt': SPECIALS_FIXED },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { c1, c2, c3 },
  branches: { main: 'c3' },
  stagingArea: { ...c3.tree },
  workingDirectory: { ...c3.tree },
}

export const gitResetLesson: ConceptLesson = {
  id: 'git-reset',
  unitId: 'unit-4',
  title: 'git reset',
  summary:
    'Move your branch back to an earlier commit, and choose what happens to the changes you had made since.',
  commandName: 'reset',
  allowsFileEditing: true,
  explainer: {
    explainerText:
      'Every commit is a save point. `git reset` moves your current branch back to an earlier one — you choose how much of the room you\'re standing in (the staging area, the working directory) gets rewound with it.',
    metaphorText:
      "Rewinding a save file. `--soft` only moves the save-point marker — the room stays exactly as you left it. `--mixed` (the default) also clears what's laid out on the loading dock (the staging area), but leaves the room itself untouched. `--hard` puts the room back exactly as it was at that save point too — the one mode that can lose work sitting out in the open.",
  },
  commandReference: [
    {
      syntax: 'git reset --soft <commit>',
      summary: 'Move the branch back; keep changes staged.',
    },
    {
      syntax: 'git reset --mixed <commit>',
      summary: 'Move the branch back; unstage but keep changes.',
    },
    {
      syntax: 'git reset --hard <commit>',
      summary: 'Move the branch back and discard changes.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'Three save points exist here, and a fix is already sitting on the loading dock.',
      command: 'git log',
      accepted: [{ type: 'log' }],
    },
    {
      narration:
        "Rewind the marker only. HEAD~1 means \"one save point before wherever HEAD is right now\" — the staged fix doesn't move with it.",
      command: 'git reset --soft HEAD~1',
      accepted: [{ type: 'reset', target: 'HEAD~1', mode: 'soft' }],
    },
    {
      narration: "Check the dock: the fix is still staged, untouched by the rewind.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        'Rewind again, this time clearing the dock too. HEAD~1 still means "one before HEAD" — but HEAD moved, so this targets a different save point than last time.',
      command: 'git reset --mixed HEAD~1',
      accepted: [{ type: 'reset', target: 'HEAD~1', mode: 'mixed' }],
    },
    {
      narration:
        "Check again: the fix's edits are still in the room, just no longer on the dock — and recipes.txt, which was part of that save point's tree, drops back to unstaged too.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've seen `--soft` and `--mixed` move the save marker while keeping different amounts of the room intact. Now put that to use.",
    promptText:
      "Your last commit accidentally got made before you finished editing — the specials file still needs work. Undo that commit, but keep your edits sitting out so you can finish them, then stage the real fix and commit properly.",
    openReferenceSections: ['this-lesson', 'unit-1a'],
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: { 'menu.txt': MENU, 'recipes.txt': RECIPES, 'specials.txt': SPECIALS_FIXED },
        },
      },
      stagingArea: { 'menu.txt': MENU, 'recipes.txt': RECIPES, 'specials.txt': SPECIALS_FIXED },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
