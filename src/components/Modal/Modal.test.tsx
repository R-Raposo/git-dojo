import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import Modal from './Modal'

describe('Modal', () => {
  it('is not in the document when isOpen is false', () => {
    render(
      <Modal isOpen={false} onClose={() => {}} title="Test modal">
        <p>Content</p>
      </Modal>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('renders as a dialog with the given accessible name when open', () => {
    render(
      <Modal isOpen onClose={() => {}} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )

    expect(screen.getByRole('dialog', { name: 'Editing a.txt' })).toBeInTheDocument()
    expect(screen.getByText('Content')).toBeInTheDocument()
  })

  it('calls onClose when the close button is clicked', async () => {
    const user = userEvent.setup()
    const handleClose = vi.fn()
    render(
      <Modal isOpen onClose={handleClose} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )

    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(handleClose).toHaveBeenCalledTimes(1)
  })

  it('calls onClose when the backdrop (the dialog element itself) is clicked', () => {
    const handleClose = vi.fn()
    render(
      <Modal isOpen onClose={handleClose} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )

    fireEvent.click(screen.getByRole('dialog'))

    expect(handleClose).toHaveBeenCalledTimes(1)
  })

  it('does not call onClose when clicking inside the modal content', async () => {
    const user = userEvent.setup()
    const handleClose = vi.fn()
    render(
      <Modal isOpen onClose={handleClose} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )

    await user.click(screen.getByText('Content'))

    expect(handleClose).not.toHaveBeenCalled()
  })

  it('closes when the isOpen prop flips to false', () => {
    const { rerender } = render(
      <Modal isOpen onClose={() => {}} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )
    expect(screen.getByRole('dialog')).toBeInTheDocument()

    rerender(
      <Modal isOpen={false} onClose={() => {}} title="Editing a.txt">
        <p>Content</p>
      </Modal>,
    )

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})
