import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import CommandReferenceToggle from './CommandReferenceToggle'

describe('CommandReferenceToggle', () => {
  it('is an icon that still names its action, as a label and a tooltip', () => {
    const { rerender } = render(
      <CommandReferenceToggle
        isOpen={false}
        panelId="panel"
        onToggle={() => {}}
      />,
    )
    const button = screen.getByRole('button', { name: 'Show commands' })
    expect(button).toHaveAttribute('title', 'Show commands')
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveAttribute('aria-controls', 'panel')
    expect(button).toHaveTextContent('')

    rerender(
      <CommandReferenceToggle isOpen panelId="panel" onToggle={() => {}} />,
    )
    expect(button).toHaveAccessibleName('Hide commands')
    expect(button).toHaveAttribute('aria-expanded', 'true')
  })

  it('reports clicks', async () => {
    const onToggle = vi.fn()
    render(
      <CommandReferenceToggle
        isOpen={false}
        panelId="panel"
        onToggle={onToggle}
      />,
    )
    await userEvent.setup().click(screen.getByRole('button'))
    expect(onToggle).toHaveBeenCalledOnce()
  })
})
