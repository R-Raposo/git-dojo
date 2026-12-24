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

  it('shows only the file list when showControls is false', () => {
    render(
      <FileExplorer
        workingDirectory={{ 'readme.md': 'hi' }}
        onWorkingDirectoryChange={() => {}}
        readOnly
        showControls={false}
      />,
    )

    expect(screen.getByRole('button', { name: 'readme.md' })).toBeInTheDocument()
    expect(screen.queryByRole('toolbar')).not.toBeInTheDocument()
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument()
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

  it('double-clicking a file opens the content editor rather than navigating', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'readme.md': 'hi' }}
        onWorkingDirectoryChange={() => {}}
      />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'readme.md' }))

    expect(screen.getByLabelText('Editing readme.md')).toBeInTheDocument()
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

  it('navigates into a folder via Enter on a focused entry', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'src/index.ts': 'code' }}
        onWorkingDirectoryChange={() => {}}
      />,
    )

    const folderEntry = screen.getByRole('button', { name: 'src' })
    folderEntry.focus()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('button', { name: 'index.ts' })).toBeInTheDocument()
  })

  it('opens the content editor via Enter on a focused file entry', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'readme.md': 'hi' }}
        onWorkingDirectoryChange={() => {}}
      />,
    )

    const fileEntry = screen.getByRole('button', { name: 'readme.md' })
    fileEntry.focus()
    await user.keyboard('{Enter}')

    expect(screen.getByLabelText('Editing readme.md')).toBeInTheDocument()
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

describe('FileExplorer delete and rename', () => {
  it('disables Delete and Rename when nothing is selected', () => {
    render(<FileExplorer workingDirectory={{ 'a.txt': '1' }} onWorkingDirectoryChange={() => {}} />)
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Rename' })).toBeDisabled()
  })

  it('deletes the selected file', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <FileExplorer
        workingDirectory={{ 'a.txt': '1', 'b.txt': '2' }}
        onWorkingDirectoryChange={handleChange}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'a.txt' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(handleChange).toHaveBeenCalledWith({ 'b.txt': '2' })
  })

  it('deletes every file under a selected folder', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <FileExplorer
        workingDirectory={{ 'src/a.txt': '1', 'other.txt': '2' }}
        onWorkingDirectoryChange={handleChange}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'src' }))
    await user.click(screen.getByRole('button', { name: 'Delete' }))

    expect(handleChange).toHaveBeenCalledWith({ 'other.txt': '2' })
  })

  it('renames the selected file via the Rename button', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <FileExplorer workingDirectory={{ 'a.txt': '1' }} onWorkingDirectoryChange={handleChange} />,
    )

    await user.click(screen.getByRole('button', { name: 'a.txt' }))
    await user.click(screen.getByRole('button', { name: 'Rename' }))
    const input = screen.getByDisplayValue('a.txt')
    await user.clear(input)
    await user.type(input, 'b.txt{Enter}')

    expect(handleChange).toHaveBeenCalledWith({ 'b.txt': '1' })
  })

  it('renames the selected entry via F2', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <FileExplorer workingDirectory={{ 'a.txt': '1' }} onWorkingDirectoryChange={handleChange} />,
    )

    const entry = screen.getByRole('button', { name: 'a.txt' })
    await user.click(entry)
    await user.type(entry, '{F2}')
    const input = screen.getByDisplayValue('a.txt')
    await user.clear(input)
    await user.type(input, 'renamed.txt{Enter}')

    expect(handleChange).toHaveBeenCalledWith({ 'renamed.txt': '1' })
  })
})

describe('FileExplorer content editor', () => {
  it('disables Edit when a folder (or nothing) is selected', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'src/a.txt': '1' }}
        onWorkingDirectoryChange={() => {}}
      />,
    )
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'src' }))
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled()
  })

  it('opens the editor via double-click and saves edited content', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <FileExplorer workingDirectory={{ 'a.txt': 'old' }} onWorkingDirectoryChange={handleChange} />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'a.txt' }))
    const editor = screen.getByLabelText('Editing a.txt')
    expect(editor).toHaveValue('old')
    await user.clear(editor)
    await user.type(editor, 'new content')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    expect(handleChange).toHaveBeenCalledWith({ 'a.txt': 'new content' })
  })

  it('opens the editor via the Edit toolbar button for the selected file', async () => {
    const user = userEvent.setup()
    render(<FileExplorer workingDirectory={{ 'a.txt': 'old' }} onWorkingDirectoryChange={() => {}} />)

    await user.click(screen.getByRole('button', { name: 'a.txt' }))
    await user.click(screen.getByRole('button', { name: 'Edit' }))

    expect(screen.getByLabelText('Editing a.txt')).toBeInTheDocument()
  })

  it('discards changes when the modal is dismissed via the Close button', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <FileExplorer workingDirectory={{ 'a.txt': 'old' }} onWorkingDirectoryChange={handleChange} />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'a.txt' }))
    await user.type(screen.getByLabelText('Editing a.txt'), ' more')
    await user.click(screen.getByRole('button', { name: 'Close' }))

    expect(handleChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('keeps the toolbar and breadcrumb visible while the editor is open', async () => {
    const user = userEvent.setup()
    render(<FileExplorer workingDirectory={{ 'a.txt': 'old' }} onWorkingDirectoryChange={() => {}} />)

    await user.dblClick(screen.getByRole('button', { name: 'a.txt' }))

    expect(screen.getByRole('toolbar', { name: /file actions/i })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: /current folder/i })).toBeInTheDocument()
  })
})

describe('FileExplorer live sync with external workingDirectory changes', () => {
  it('clears a selection whose path no longer exists after an external change (e.g. a checkout)', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <FileExplorer workingDirectory={{ 'a.txt': '1' }} onWorkingDirectoryChange={() => {}} />,
    )

    await user.click(screen.getByRole('button', { name: 'a.txt' }))
    expect(screen.getByRole('button', { name: 'Delete' })).toBeEnabled()

    rerender(<FileExplorer workingDirectory={{ 'other.txt': '2' }} onWorkingDirectoryChange={() => {}} />)

    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
  })

  it('navigates back to the root when the current folder no longer exists', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <FileExplorer workingDirectory={{ 'src/a.txt': '1' }} onWorkingDirectoryChange={() => {}} />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'src' }))
    expect(screen.getByRole('button', { name: 'a.txt' })).toBeInTheDocument()

    rerender(<FileExplorer workingDirectory={{ 'other.txt': '2' }} onWorkingDirectoryChange={() => {}} />)

    expect(screen.queryByRole('button', { name: 'a.txt' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'other.txt' })).toBeInTheDocument()
  })

  it('closes the content editor if the file it was editing no longer exists', async () => {
    const user = userEvent.setup()
    const { rerender } = render(
      <FileExplorer workingDirectory={{ 'a.txt': 'old' }} onWorkingDirectoryChange={() => {}} />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'a.txt' }))
    expect(screen.getByLabelText('Editing a.txt')).toBeInTheDocument()

    rerender(<FileExplorer workingDirectory={{}} onWorkingDirectoryChange={() => {}} />)

    expect(screen.queryByLabelText('Editing a.txt')).not.toBeInTheDocument()
  })
})

describe('FileExplorer readOnly mode', () => {
  it('disables all toolbar buttons regardless of selection', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'a.txt': '1' }}
        onWorkingDirectoryChange={() => {}}
        readOnly
      />,
    )

    await user.click(screen.getByRole('button', { name: 'a.txt' }))

    expect(screen.getByRole('button', { name: '+ File' })).toBeDisabled()
    expect(screen.getByRole('button', { name: '+ Folder' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Rename' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled()
  })

  it('does not open the content editor on double-click', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'a.txt': 'old' }}
        onWorkingDirectoryChange={() => {}}
        readOnly
      />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'a.txt' }))

    expect(screen.queryByLabelText('Editing a.txt')).not.toBeInTheDocument()
  })

  it('does not open the content editor via Enter on a focused file entry', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'a.txt': 'old' }}
        onWorkingDirectoryChange={() => {}}
        readOnly
      />,
    )

    screen.getByRole('button', { name: 'a.txt' }).focus()
    await user.keyboard('{Enter}')

    expect(screen.queryByLabelText('Editing a.txt')).not.toBeInTheDocument()
  })

  it('does not start a rename via F2', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'a.txt': '1' }}
        onWorkingDirectoryChange={() => {}}
        readOnly
      />,
    )

    const entry = screen.getByRole('button', { name: 'a.txt' })
    await user.click(entry)
    await user.type(entry, '{F2}')

    expect(screen.queryByDisplayValue('a.txt')).not.toBeInTheDocument()
  })

  it('still allows navigating into folders via double-click', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'src/index.ts': 'code' }}
        onWorkingDirectoryChange={() => {}}
        readOnly
      />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'src' }))

    expect(screen.getByRole('button', { name: 'index.ts' })).toBeInTheDocument()
  })
})

describe('FileExplorer name collisions', () => {
  it('rejects creating a file whose name collides with an existing sibling', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <FileExplorer workingDirectory={{ 'a.txt': 'keep me' }} onWorkingDirectoryChange={handleChange} />,
    )

    await user.click(screen.getByRole('button', { name: '+ File' }))
    await user.type(screen.getByLabelText(/new file name/i), 'a.txt{Enter}')

    expect(handleChange).not.toHaveBeenCalled()
    expect(screen.getByText(/already exists/i)).toBeInTheDocument()
  })

  it('rejects renaming a file onto an existing sibling name', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <FileExplorer
        workingDirectory={{ 'a.txt': '1', 'b.txt': '2' }}
        onWorkingDirectoryChange={handleChange}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'a.txt' }))
    await user.click(screen.getByRole('button', { name: 'Rename' }))
    const input = screen.getByDisplayValue('a.txt')
    await user.clear(input)
    await user.type(input, 'b.txt{Enter}')

    expect(handleChange).not.toHaveBeenCalled()
    expect(screen.getByText(/already exists/i)).toBeInTheDocument()
  })
})

describe('tap-to-open (touch-friendly single-tap-twice)', () => {
  it('a single click on an unselected entry only selects it, without opening', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer workingDirectory={{ 'readme.md': 'hi' }} onWorkingDirectoryChange={() => {}} />,
    )

    await user.click(screen.getByRole('button', { name: 'readme.md' }))

    expect(screen.queryByLabelText('Editing readme.md')).not.toBeInTheDocument()
  })

  it('opens a folder on a second click after it is already selected', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'src/index.ts': 'code' }}
        onWorkingDirectoryChange={() => {}}
      />,
    )

    const folderButton = screen.getByRole('button', { name: 'src' })
    await user.click(folderButton)
    await user.click(folderButton)

    expect(screen.getByRole('button', { name: 'index.ts' })).toBeInTheDocument()
  })

  it("opens a file's editor on a second click after it is already selected", async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer workingDirectory={{ 'readme.md': 'hi' }} onWorkingDirectoryChange={() => {}} />,
    )

    const fileButton = screen.getByRole('button', { name: 'readme.md' })
    await user.click(fileButton)
    await user.click(fileButton)

    expect(screen.getByLabelText('Editing readme.md')).toBeInTheDocument()
  })

  it('does not open a read-only file on a second click', async () => {
    const user = userEvent.setup()
    render(
      <FileExplorer
        workingDirectory={{ 'readme.md': 'hi' }}
        onWorkingDirectoryChange={() => {}}
        readOnly
      />,
    )

    const fileButton = screen.getByRole('button', { name: 'readme.md' })
    await user.click(fileButton)
    await user.click(fileButton)

    expect(screen.queryByLabelText('Editing readme.md')).not.toBeInTheDocument()
  })
})
