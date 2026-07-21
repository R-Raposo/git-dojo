import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const MENU = 'Espresso\nFilter coffee\n'

const walkthroughStartingState: RepoState = createEmptyRepo()

const originCommit: Commit = {
  id: 'origin-c1',
  parents: [],
  message: 'Open the cafe',
  timestamp: 1,
  tree: { 'menu.txt': MENU },
}

const challengeStartingState: RepoState = {
  ...createEmptyRepo(),
  remotes: {
    origin: {
      commits: { [originCommit.id]: originCommit },
      branches: { main: originCommit.id },
    },
  },
}

export const gitRemoteLesson: ConceptLesson = {
  id: 'git-remote',
  worldId: 'world-3',
  title: 'git remote',
  commandName: 'remote',
  explainer: {
    explainerText:
      "A remote is just a name for another copy of the repository living somewhere else. This game simulates one called origin. git remote lists the remotes you know about; git remote add introduces a new one. Nothing is copied yet — that's a job for clone or fetch.",
    metaphorText:
      "Think of origin as a shared mailbox: a drop point every location's laptop can read from and write to, separate from what's sitting on any one desk.",
  },
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'A fresh repository knows about no remotes. Check — git remote.',
      accepted: [{ type: 'remote' }],
    },
    {
      narration:
        "Register head office's mailbox — git remote add origin https://cafe.example/menu.git.",
      accepted: [{ type: 'remote', addName: 'origin' }],
    },
    {
      narration: 'List again — git remote. origin is there, ready to sync with.',
      accepted: [{ type: 'remote' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've listed remotes with git remote and registered one with git remote add. Now register a remote and get its history for yourself.",
    promptText:
      "Head office's mailbox is reachable at https://cafe.example/menu.git and already has history. Register it as origin, then bring that history down so your repository matches it.",
    startingState: challengeStartingState,
    target: {
      branches: { main: { tree: { 'menu.txt': MENU } } },
      head: { type: 'branch', branchName: 'main' },
    },
  },
}
