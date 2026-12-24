import { createEmptyRepo } from '../../git-engine'
import type { Commit, RepoState } from '../../git-engine'

const openCafe: Commit = {
  id: 'pg-1',
  parents: [],
  message: 'Open the café',
  timestamp: 1,
  tree: { 'menu.txt': 'Espresso\n' },
}

const addColdBrew: Commit = {
  id: 'pg-2',
  parents: [openCafe.id],
  message: 'Add cold brew',
  timestamp: 2,
  tree: { 'menu.txt': 'Espresso\nCold brew\n' },
}

const pizzaLatte: Commit = {
  id: 'pg-3',
  parents: [addColdBrew.id],
  message: 'Add pizza latte',
  timestamp: 3,
  tree: { 'menu.txt': 'Espresso\nCold brew\nPizza latte\n' },
}

/** The commands the preview shows, which lead to PLAYGROUND_PREVIEW_AFTER. */
export const PLAYGROUND_PREVIEW_COMMANDS = [
  'git checkout -b wild-idea',
  'git add .',
  'git commit -m "Add pizza latte"',
]

export const PLAYGROUND_PREVIEW_AFTER: RepoState = {
  ...createEmptyRepo(),
  commits: {
    [openCafe.id]: openCafe,
    [addColdBrew.id]: addColdBrew,
    [pizzaLatte.id]: pizzaLatte,
  },
  branches: { main: addColdBrew.id, 'wild-idea': pizzaLatte.id },
  head: { type: 'branch', branchName: 'wild-idea' },
  workingDirectory: { ...pizzaLatte.tree },
  stagingArea: { ...pizzaLatte.tree },
}

/** The slice of the graph drawing that holds every label above. */
export const PLAYGROUND_PREVIEW_WINDOW = { minX: 8, width: 272 }
