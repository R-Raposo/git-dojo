import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import {
  executeCommand,
  parseCommand,
  SUPPORTED_COMMAND_NAMES,
} from '../../command-parser'
import PlaygroundSection from './PlaygroundSection'
import {
  PLAYGROUND_PREVIEW_AFTER,
  PLAYGROUND_PREVIEW_COMMANDS,
} from './playgroundPreview'

describe('PlaygroundSection', () => {
  it('links to the playground', () => {
    render(<PlaygroundSection id="playground" />, { wrapper: MemoryRouter })

    expect(
      screen.getByRole('region', { name: /safe place to experiment/i }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /open the playground/i }),
    ).toHaveAttribute('href', '/playground')
  })

  it('previews a graph its commands really produce', () => {
    const { commits, branches, workingDirectory } = PLAYGROUND_PREVIEW_AFTER
    const { [branches['wild-idea']]: added, ...earlierCommits } = commits
    const before = commits[branches.main]

    // Start one commit earlier, on main, with the new recipe not yet staged.
    let state = {
      ...PLAYGROUND_PREVIEW_AFTER,
      commits: earlierCommits,
      branches: { main: before.id },
      head: { type: 'branch' as const, branchName: 'main' },
      workingDirectory: { ...before.tree },
      stagingArea: { ...before.tree },
    }
    const supported = new Set(SUPPORTED_COMMAND_NAMES)
    PLAYGROUND_PREVIEW_COMMANDS.forEach((input, index) => {
      const parsed = parseCommand(input, supported)
      if (!parsed.ok) throw new Error(parsed.error)
      state = executeCommand(state, parsed.command).repoState as typeof state
      if (index === 0) state = { ...state, workingDirectory }
    })

    const tip =
      state.commits[(state.branches as Record<string, string>)['wild-idea']]
    expect(tip).toMatchObject({
      message: added.message,
      parents: added.parents,
      tree: added.tree,
    })
    expect(state.branches.main).toBe(before.id)
    expect(state.head).toEqual(PLAYGROUND_PREVIEW_AFTER.head)
  })
})
