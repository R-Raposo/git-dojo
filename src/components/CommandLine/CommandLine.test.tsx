import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import CommandLine from './CommandLine'

describe('CommandLine', () => {
  it('renders the command text inside a monospace code element', () => {
    render(<CommandLine command="git status" />)
    const code = screen.getByText('git status')
    expect(code.tagName).toBe('CODE')
  })

  it('wraps the code element in its own command-line container', () => {
    render(<CommandLine command="git add ." />)
    expect(screen.getByText('git add .').closest('.command-line')).not.toBeNull()
  })
})
