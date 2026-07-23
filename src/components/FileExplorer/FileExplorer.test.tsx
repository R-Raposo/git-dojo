import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import FileExplorer from './FileExplorer'

describe('FileExplorer navigation and listing', () => {
  it('lists root files and folders, folders first', () => {
    render(
      <FileExplorer
        workingDirectory={{ 'readme.md': 'hi', 'src/index.ts': 'code' }}
        onWorkingDirectoryChange={() => {}}
      />,
    )

    const listing = screen.getByRole('list')
    const items = within(listing).getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('src')
    expect(items[1]).toHaveTextContent('readme.md')
  })

  it('shows an empty-folder message when the current folder has no children', () => {
    render(<FileExplorer workingDirectory={{}} onWorkingDirectoryChange={() => {}} />)
    expect(screen.getByText(/this folder is empty/i)).toBeInTheDocument()
  })

  it('navigates into a folder on double-click and updates the breadcrumb', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'src/index.ts': 'code' }}
        onWorkingDirectoryChange={() => {}}
      />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'src' }))

    expect(screen.getByRole('button', { name: 'index.ts' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'src' })).toBeInTheDocument() // now a breadcrumb crumb
  })

  it('double-clicking a file does not navigate (no folder entries appear)', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'readme.md': 'hi' }}
        onWorkingDirectoryChange={() => {}}
      />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'readme.md' }))

    expect(screen.getByRole('button', { name: 'readme.md' })).toBeInTheDocument()
  })

  it('the root breadcrumb crumb navigates back to the root', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'src/index.ts': 'code' }}
        onWorkingDirectoryChange={() => {}}
      />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'src' }))
    await user.click(screen.getByRole('button', { name: '…' }))

    expect(screen.getByRole('button', { name: 'src' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'index.ts' })).not.toBeInTheDocument()
  })
})

describe('FileExplorer create', () => {
  it('creates a new empty file in the current folder and calls onWorkingDirectoryChange', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(<FileExplorer workingDirectory={{}} onWorkingDirectoryChange={handleChange} />)

    await user.click(screen.getByRole('button', { name: '+ File' }))
    await user.type(screen.getByLabelText(/new file name/i), 'notes.txt{Enter}')

    expect(handleChange).toHaveBeenCalledWith({ 'notes.txt': '' })
  })

  it('creates a new empty folder that immediately appears in the listing', async () => {
    const user = userEvent.setup()
    render(<FileExplorer workingDirectory={{}} onWorkingDirectoryChange={() => {}} />)

    await user.click(screen.getByRole('button', { name: '+ Folder' }))
    await user.type(screen.getByLabelText(/new folder name/i), 'assets{Enter}')

    expect(screen.getByRole('button', { name: 'assets' })).toBeInTheDocument()
  })

  it('discards the create input when left blank', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(<FileExplorer workingDirectory={{}} onWorkingDirectoryChange={handleChange} />)

    await user.click(screen.getByRole('button', { name: '+ File' }))
    await user.keyboard('{Enter}')

    expect(handleChange).not.toHaveBeenCalled()
    expect(screen.queryByLabelText(/new file name/i)).not.toBeInTheDocument()
  })
})
