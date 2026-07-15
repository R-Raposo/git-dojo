import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import WorkingDirectoryEditor from './WorkingDirectoryEditor'

describe('WorkingDirectoryEditor', () => {
  it('renders a path input, a content input, and a submit button', () => {
    render(<WorkingDirectoryEditor onWriteFile={() => {}} />)

    expect(screen.getByLabelText(/file path/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/file content/i)).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: /write file/i }),
    ).toBeInTheDocument()
  })

  it('calls onWriteFile with the entered path and content on submit', async () => {
    const user = userEvent.setup()
    const handleWriteFile = vi.fn()
    render(<WorkingDirectoryEditor onWriteFile={handleWriteFile} />)

    await user.type(screen.getByLabelText(/file path/i), 'readme.md')
    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    expect(handleWriteFile).toHaveBeenCalledTimes(1)
    expect(handleWriteFile.mock.calls[0]).toEqual(['readme.md', 'hello world'])
  })

  it('clears the path and content inputs after a successful write', async () => {
    const user = userEvent.setup()
    render(<WorkingDirectoryEditor onWriteFile={() => {}} />)

    const pathInput: HTMLInputElement = screen.getByLabelText(/file path/i)
    const contentInput: HTMLTextAreaElement =
      screen.getByLabelText(/file content/i)
    await user.type(pathInput, 'readme.md')
    await user.type(contentInput, 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    expect(pathInput.value).toBe('')
    expect(contentInput.value).toBe('')
  })

  it('does not call onWriteFile when the path is empty', async () => {
    const user = userEvent.setup()
    const handleWriteFile = vi.fn()
    render(<WorkingDirectoryEditor onWriteFile={handleWriteFile} />)

    await user.type(screen.getByLabelText(/file content/i), 'hello world')
    await user.click(screen.getByRole('button', { name: /write file/i }))

    expect(handleWriteFile).not.toHaveBeenCalled()
  })
})
