import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import AppBackground from './AppBackground'

describe('AppBackground', () => {
  it('renders as a presentational, non-focusable decoration', () => {
    render(<AppBackground />)

    const decoration = screen.getByTestId('app-bg-graph')
    expect(decoration).toHaveAttribute('aria-hidden', 'true')
  })

  it('draws two vertically stacked tiles of the same node pattern, so the flow animation loops seamlessly', () => {
    render(<AppBackground />)

    const decoration = screen.getByTestId('app-bg-graph')
    const nodes = decoration.querySelectorAll('.app-bg-graph-node')
    // 12 nodes per tile, drawn twice.
    expect(nodes).toHaveLength(24)
  })
})
