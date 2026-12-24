import { createEmptyRepo } from '../../git-engine'
import type { RepoState } from '../../git-engine'
import type { ConceptLesson } from '../types'

const walkthroughStartingState: RepoState = createEmptyRepo()

const challengeStartingState: RepoState = createEmptyRepo()

export const gitRemoteLesson: ConceptLesson = {
  id: 'git-remote',
  unitId: 'unit-3',
  title: 'git remote',
  summary:
    'Connect your repository to a shared copy that lives somewhere else.',
  commandName: 'remote',
  explainer: {
    explainerText:
      "A remote is just a name for another copy of the repository living somewhere else. This game simulates one called origin. `git remote` lists the remotes you know about; `git remote add` introduces a new one. Nothing is copied yet — that's a job for `clone` or `fetch`.",
    metaphorText:
      "Think of origin as a shared mailbox: a drop point every location's laptop can read from and write to, separate from what's sitting on any one desk.",
  },
  commandReference: [
    { syntax: 'git remote', summary: "List the remotes you've registered." },
    {
      syntax: 'git remote add <name> <url>',
      summary: 'Register a remote under a name.',
    },
  ],
  walkthroughStartingState,
  walkthrough: [
    {
      narration: 'A fresh repository knows about no remotes. Check.',
      command: 'git remote',
      accepted: [{ type: 'remote' }],
    },
    {
      narration: "Register head office's mailbox.",
      command: 'git remote add origin https://cafe.example/menu.git',
      accepted: [{ type: 'remote', addName: 'origin' }],
    },
    {
      narration: 'List again. origin is there, ready to sync with.',
      command: 'git remote',
      accepted: [{ type: 'remote' }],
    },
  ],
  challenge: {
    walkthroughCompleteText:
      "You've listed remotes with `git remote` and registered one with `git remote add`. Now do the same for a real mailbox address.",
    promptText:
      "Head office's mailbox is reachable at https://cafe.example/menu.git. Register it as origin.",
    startingState: challengeStartingState,
    target: {
      branches: {},
      head: { type: 'branch', branchName: 'main' },
      remotes: ['origin'],
    },
  },
}
