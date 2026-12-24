import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU_V1 = 'Espresso\nFilter coffee\n'
const RECIPES_V1 = 'Espresso: 18g in, 36g out\n'
const SPECIALS = "Today's special: cardamom bun\n"
const SHIFT_LOG = 'Opened at 7am, quiet morning.\n'
const GITIGNORE_CONTENT = '*.log\n'
const SEASONAL_MENU = 'Pumpkin spice latte\nMulled cider\n'
const TILL_REPORT = 'Till balanced at close.\n'

const baselineCommit: Commit = {
  id: 'baseline',
  parents: [],
  message: 'Open the café',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
}

const walkthroughStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
  workingDirectory: {
    'menu.txt': MENU_V1,
    'recipes.txt': RECIPES_V1,
    'specials.txt': SPECIALS,
    'shift-notes.log': SHIFT_LOG,
  },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  commits: { [baselineCommit.id]: baselineCommit },
  branches: { main: baselineCommit.id },
  stagingArea: { 'menu.txt': MENU_V1, 'recipes.txt': RECIPES_V1 },
  workingDirectory: {
    'menu.txt': MENU_V1,
    'recipes.txt': RECIPES_V1,
    'seasonal-menu.txt': SEASONAL_MENU,
    'till-report.log': TILL_REPORT,
  },
}

export const gitignoreLesson: ConceptLesson = {
  id: 'gitignore',
  unitId: 'unit-1a',
  title: '.gitignore',
  summary:
    'Tell Git which files to leave alone, so logs and scratch notes stay out of your save points.',
  commandName: 'add',
  allowsFileEditing: true,
  explainer: {
    explainerText:
      "`git status` and `git add .` both have to decide what counts as \"new\" — but some files are never meant to be tracked at all: scratch notes, logs, anything regenerated every time. A .gitignore file is a do-not-track list: one pattern per line. A file matching a pattern stops showing up as untracked in `git status`, and `git add .` stops picking it up automatically. Naming that file exactly still works though — .gitignore only affects auto-selection, never an explicit `git add <file>`.",
    metaphorText:
      "Think of .gitignore as a note taped to the loading dock: \"don't bother bringing these up.\" The workshop floor can still be covered in them — they're just invisible to the checklist and the automatic sweep. Anyone who really wants to ship one can still carry it up by name.",
  },
  commandReference: [],
  walkthroughStartingState,
  walkthrough: [
    {
      narration:
        "Two new files have shown up since yesterday's commit: specials.txt (today's specials) and shift-notes.log (whoever opened jotted a quick note). Check the checklist.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "Both are untracked. shift-notes.log is barista scratch — there'll be a new one every shift, and none belong in a commit. Open the file explorer, create a file named .gitignore, and put *.log on its own line. Then check the checklist again.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        "shift-notes.log dropped off the list entirely. specials.txt is still untracked (rightly so), and .gitignore itself shows up too — it's a normal tracked file, never exempted from its own rules. Stage everything that's left.",
      command: 'git add .',
      accepted: [
        { type: 'add', filePaths: ['.'] },
        { type: 'add', filePaths: ['specials.txt', '.gitignore'] },
        { type: 'add', filePaths: ['.gitignore', 'specials.txt'] },
      ],
    },
    {
      narration: 'Ship it.',
      command: 'git commit -m "Add specials, ignore log scratch files"',
      accepted: [
        { type: 'commit', message: 'Add specials, ignore log scratch files' },
      ],
    },
    {
      narration:
        "One more check. shift-notes.log is still sitting right there in the working directory, but since it's both ignored and untracked, status stays completely quiet: a clean tree.",
      command: 'git status',
      accepted: [{ type: 'status' }],
    },
    {
      narration:
        '.gitignore is a suggestion, not a lock: naming a file exactly always overrides it. Prove it — stage it by name anyway.',
      command: 'git add shift-notes.log',
      accepted: [{ type: 'add', filePaths: ['shift-notes.log'] }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You wrote a .gitignore pattern to keep noisy files out of both `git status` and `git add .` automatically, committed it alongside real work, watched status stay quiet even with an ignored file still sitting in the working directory, and proved that naming a file exactly still force-adds it despite the pattern. Now set the whole thing up yourself.",
    promptText:
      "Another log file has turned up: till-report.log, and there'll be a new one every night. Create a .gitignore whose only line reads *.log — type it and press Enter so the line is properly terminated — so files like it stop cluttering `git status` and `git add .` for good, then save today's seasonal menu. Leave the till report out of the commit entirely.",
    openReferenceSections: ['unit-1a'],
    startingState: challengeStartingState,
    target: {
      branches: {
        main: {
          tree: {
            'menu.txt': MENU_V1,
            'recipes.txt': RECIPES_V1,
            'seasonal-menu.txt': SEASONAL_MENU,
            '.gitignore': GITIGNORE_CONTENT,
          },
        },
      },
      head: { type: 'branch', branchName: 'main' },
      stagingArea: {
        'menu.txt': MENU_V1,
        'recipes.txt': RECIPES_V1,
        'seasonal-menu.txt': SEASONAL_MENU,
        '.gitignore': GITIGNORE_CONTENT,
      },
    },
  },
}
