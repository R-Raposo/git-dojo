import { useState } from 'react'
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

function FileExplorer({ workingDirectory }: FileExplorerProps) {
  const [currentPath, setCurrentPath] = useState('')
  const [emptyFolderPaths] = useState<string[]>([])
  const [selection, setSelection] = useState<Selection | null>(null)

  const entries = listDirectoryEntries(workingDirectory, emptyFolderPaths, currentPath)
  const breadcrumbSegments = currentPath === '' ? [] : currentPath.split('/')

  function navigateTo(path: string) {
    setCurrentPath(path)
    setSelection(null)
  }

  return (
    <div className="file-explorer">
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
        {entries.length === 0 && (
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
      </ul>
    </div>
  )
}

export default FileExplorer
