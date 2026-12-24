import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import DevCommitGraphPage from './DevCommitGraphPage'
import { DEV_COMMIT_GRAPH_FIXTURES } from './devCommitGraphFixtures'

describe('DevCommitGraphPage', () => {
  it('renders one heading per fixture, with its title', () => {
    render(<DevCommitGraphPage />)

    for (const fixture of DEV_COMMIT_GRAPH_FIXTURES) {
      expect(
        screen.getByRole('heading', { name: fixture.title }),
      ).toBeInTheDocument()
    }
  })

  it('renders one description per fixture', () => {
    render(<DevCommitGraphPage />)

    for (const fixture of DEV_COMMIT_GRAPH_FIXTURES) {
      expect(screen.getByText(fixture.description)).toBeInTheDocument()
    }
  })

  it('renders a CommitGraph svg for every non-empty fixture', () => {
    render(<DevCommitGraphPage />)

    const expectedSvgCount = DEV_COMMIT_GRAPH_FIXTURES.filter(
      (fixture) => Object.keys(fixture.repoState.commits).length > 0,
    ).length
    expect(screen.getAllByRole('group', { name: 'Commit graph' })).toHaveLength(
      expectedSvgCount,
    )
  })
})
