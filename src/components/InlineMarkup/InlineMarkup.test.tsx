import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import InlineMarkup from './InlineMarkup'

describe('InlineMarkup', () => {
  it('renders plain text with no backticks unchanged', () => {
    render(<InlineMarkup text="Two new files are sitting in your working directory." />)
    expect(
      screen.getByText('Two new files are sitting in your working directory.'),
    ).toBeInTheDocument()
  })

  it('renders a single backtick-delimited pair as inline code', () => {
    render(<InlineMarkup text="Use `git status` to check." />)
    const code = screen.getByText('git status')
    expect(code.tagName).toBe('CODE')
    expect(code).toHaveClass('inline-command')
  })

  it('renders multiple backtick-delimited pairs as separate code elements', () => {
    render(<InlineMarkup text="Try `git checkout -b` or `git switch -c`." />)
    expect(screen.getByText('git checkout -b').tagName).toBe('CODE')
    expect(screen.getByText('git switch -c').tagName).toBe('CODE')
  })

  it('falls back to plain text when a backtick is unpaired', () => {
    render(<InlineMarkup text="An unpaired ` backtick stays plain." />)
    expect(
      screen.getByText('An unpaired ` backtick stays plain.'),
    ).toBeInTheDocument()
  })
})
