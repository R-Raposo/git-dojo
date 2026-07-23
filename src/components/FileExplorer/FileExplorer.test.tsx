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
