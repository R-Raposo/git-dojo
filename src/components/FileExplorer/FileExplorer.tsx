import { useId, useState } from 'react'
import type { FileTree } from '../../git-engine'
import { listDirectoryEntries } from './fileTreeUtils'
import './FileExplorer.css'

interface FileExplorerProps {
  workingDirectory: FileTree
  onWorkingDirectoryChange: (next: FileTree) => void
}

interface Selection {
  path: string
  isFolder: boolean
}

function FileExplorer({ workingDirectory, onWorkingDirectoryChange }: FileExplorerProps) {
  const [currentPath, setCurrentPath] = useState('')
  const [emptyFolderPaths, setEmptyFolderPaths] = useState<string[]>([])
  const [selection, setSelection] = useState<Selection | null>(null)
  const [creatingKind, setCreatingKind] = useState<'file' | 'folder' | null>(null)
  const [createDraft, setCreateDraft] = useState('')
  const createInputId = useId()

  const entries = listDirectoryEntries(workingDirectory, emptyFolderPaths, currentPath)
  const breadcrumbSegments = currentPath === '' ? [] : currentPath.split('/')

  function navigateTo(path: string) {
    setCurrentPath(path)
    setSelection(null)
    setCreatingKind(null)
  }

  function joinCurrentPath(name: string): string {
    return currentPath === '' ? name : `${currentPath}/${name}`
  }

  function startCreate(kind: 'file' | 'folder') {
    setCreatingKind(kind)
    setCreateDraft('')
  }

  function confirmCreate() {
    const name = createDraft.trim()
    if (name.length === 0) {
      setCreatingKind(null)
      return
    }
    const path = joinCurrentPath(name)
    if (creatingKind === 'file') {
      onWorkingDirectoryChange({ ...workingDirectory, [path]: '' })
    } else if (creatingKind === 'folder') {
      setEmptyFolderPaths((previous) =>
        previous.includes(path) ? previous : [...previous, path],
      )
    }
    setCreatingKind(null)
    setCreateDraft('')
  }

  return (
    <div className="file-explorer">
      <div className="file-explorer-toolbar">
        <button type="button" className="btn btn-secondary" onClick={() => startCreate('file')}>
          + File
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => startCreate('folder')}
        >
          + Folder
        </button>
      </div>
      <nav className="file-explorer-breadcrumb" aria-label="Current folder">
        <button type="button" onClick={() => navigateTo('')}>
          …
        </button>
        {breadcrumbSegments.map((segment, index) => {
          const path = breadcrumbSegments.slice(0, index + 1).join('/')
          return (
            <button key={path} type="button" onClick={() => navigateTo(path)}>
              {segment}
            </button>
          )
        })}
      </nav>
      <ul className="file-explorer-listing">
        {entries.length === 0 && creatingKind === null && (
          <li className="file-explorer-empty">This folder is empty.</li>
        )}
        {entries.map((entry) => (
          <li key={entry.path}>
            <button
              type="button"
              className={[
                'file-explorer-entry',
                entry.isFolder ? 'file-explorer-entry-folder' : 'file-explorer-entry-file',
                selection?.path === entry.path ? 'file-explorer-entry-selected' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              onClick={() => setSelection({ path: entry.path, isFolder: entry.isFolder })}
              onDoubleClick={() => entry.isFolder && navigateTo(entry.path)}
            >
              {entry.name}
            </button>
          </li>
        ))}
        {creatingKind && (
          <li>
            <label htmlFor={createInputId} className="sr-only">
              New {creatingKind} name
            </label>
            <input
              id={createInputId}
              autoFocus
              value={createDraft}
              onChange={(event) => setCreateDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') confirmCreate()
                if (event.key === 'Escape') setCreatingKind(null)
              }}
              onBlur={confirmCreate}
            />
          </li>
        )}
      </ul>
    </div>
  )
}

export default FileExplorer
