import { createEmptyRepo } from '../git-engine'
import type { Commit, RepoState } from '../git-engine'

const MENU_V1 = 'Espresso\n'
const MENU_V2 = 'Espresso\nCold brew\n'
const SPECIALS_V1 = 'Pumpkin spice latte\n'

const openCafe: Commit = {
  id: 'wig-1',
  parents: [],
  message: 'Open the café',
  timestamp: 1,
  tree: { 'menu.txt': MENU_V1 },
}

const addColdBrew: Commit = {
  id: 'wig-2',
  parents: [openCafe.id],
  message: 'Add cold brew',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V2 },
}

const addSeasonalLatte: Commit = {
  id: 'wig-3',
  parents: [openCafe.id],
  message: 'Add seasonal latte',
  timestamp: 2,
  tree: { 'menu.txt': MENU_V1, 'specials.txt': SPECIALS_V1 },
}

const mergeSeasonalMenu: Commit = {
  id: 'wig-4',
  parents: [addColdBrew.id, addSeasonalLatte.id],
  message: 'Merge seasonal-menu',
  timestamp: 3,
  tree: { 'menu.txt': MENU_V2, 'specials.txt': SPECIALS_V1 },
}

/**
 * A looping 5-frame sequence illustrating init -> commit -> branch/diverge ->
 * merge, driving an auto-playing CommitGraph demo on WhatIsGitPage.
 */
export const WHAT_IS_GIT_DEMO_FRAMES: RepoState[] = [
  {
    ...createEmptyRepo(),
  },
  {
    ...createEmptyRepo(),
    commits: { [openCafe.id]: openCafe },
    branches: { main: openCafe.id },
    workingDirectory: { ...openCafe.tree },
    stagingArea: { ...openCafe.tree },
  },
  {
    ...createEmptyRepo(),
    commits: { [openCafe.id]: openCafe, [addColdBrew.id]: addColdBrew },
    branches: { main: addColdBrew.id },
    workingDirectory: { ...addColdBrew.tree },
    stagingArea: { ...addColdBrew.tree },
  },
  {
    ...createEmptyRepo(),
    commits: {
      [openCafe.id]: openCafe,
      [addColdBrew.id]: addColdBrew,
      [addSeasonalLatte.id]: addSeasonalLatte,
    },
    branches: { main: addColdBrew.id, 'seasonal-menu': addSeasonalLatte.id },
    workingDirectory: { ...addColdBrew.tree },
    stagingArea: { ...addColdBrew.tree },
  },
  {
    ...createEmptyRepo(),
    commits: {
      [openCafe.id]: openCafe,
      [addColdBrew.id]: addColdBrew,
      [addSeasonalLatte.id]: addSeasonalLatte,
      [mergeSeasonalMenu.id]: mergeSeasonalMenu,
    },
    branches: {
      main: mergeSeasonalMenu.id,
      'seasonal-menu': addSeasonalLatte.id,
    },
    workingDirectory: { ...mergeSeasonalMenu.tree },
    stagingArea: { ...mergeSeasonalMenu.tree },
  },
]
