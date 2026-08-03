import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import MobileTabs from './MobileTabs'

function renderTabs() {
  return render(
    <MobileTabs
      defaultTabId="a"
      tabs={[
        { id: 'a', label: 'Tab A', content: <div data-testid="content-a">A content</div> },
        { id: 'b', label: 'Tab B', content: <div data-testid="content-b">B content</div> },
      ]}
    />,
  )
}

describe('MobileTabs', () => {
  it("shows the default tab's content and hides the others", () => {
    renderTabs()
    expect(screen.getByTestId('content-a')).toBeVisible()
    expect(screen.getByTestId('content-b')).not.toBeVisible()
  })

  it('keeps every tab panel mounted in the DOM so switching tabs preserves component state', () => {
    renderTabs()
    expect(screen.getByTestId('content-a')).toBeInTheDocument()
    expect(screen.getByTestId('content-b')).toBeInTheDocument()
  })

  it('switches the visible panel when a different tab is clicked', async () => {
    const user = userEvent.setup()
    renderTabs()

    await user.click(screen.getByRole('tab', { name: 'Tab B' }))

    expect(screen.getByTestId('content-a')).not.toBeVisible()
    expect(screen.getByTestId('content-b')).toBeVisible()
  })

  it('marks the active tab with aria-selected="true" and others "false"', async () => {
    const user = userEvent.setup()
    renderTabs()

    expect(screen.getByRole('tab', { name: 'Tab A' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Tab B' })).toHaveAttribute('aria-selected', 'false')

    await user.click(screen.getByRole('tab', { name: 'Tab B' }))

    expect(screen.getByRole('tab', { name: 'Tab A' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('tab', { name: 'Tab B' })).toHaveAttribute('aria-selected', 'true')
  })
})
