import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import GitHubLink from './GitHubLink'

describe('GitHubLink', () => {
  it('links to the repository in a new tab', () => {
    render(<GitHubLink />)

    const link = screen.getByRole('link', {
      name: 'GitDojo on GitHub (opens in a new tab)',
    })
    expect(link).toHaveAttribute('href', 'https://github.com/R-Raposo/git-dojo')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
  })
})
