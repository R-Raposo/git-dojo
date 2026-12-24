import { useId, useState } from 'react'
import type { FileTree } from '../../git-engine'
import Modal from '../Modal/Modal'
import {
  deletePath,
  fileExists,
  folderExists,
  listDirectoryEntries,
  pathExists,
  renamePath,
} from './fileTreeUtils'
import type { FileExplorerEntry } from './fileTreeUtils'
import './FileExplorer.css'

interface FileExplorerProps {
  workingDirectory: FileTree
  onWorkingDirectoryChange: (next: FileTree) => void
  readOnly?: boolean
  /** False leaves just the file list, without the toolbar and breadcrumb. */
  showControls?: boolean
}

interface Selection {
  path: string
  isFolder: boolean
}

function FileExplorer({
  workingDirectory,
  onWorkingDirectoryChange,
  readOnly = false,
  showControls = true,
}: FileExplorerProps) {
  const [currentPath, setCurrentPath] = useState('')
  const [emptyFolderPaths, setEmptyFolderPaths] = useState<string[]>([])
  const [selection, setSelection] = useState<Selection | null>(null)
  const [creatingKind, setCreatingKind] = useState<'file' | 'folder' | null>(null)
  const [createDraft, setCreateDraft] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [renamingPath, setRenamingPath] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [editingFilePath, setEditingFilePath] = useState<string | null>(null)
  const [editingContent, setEditingContent] = useState('')
  const createInputId = useId()
  const renameInputId = useId()
  const editorInputId = useId()
  const [prevWorkingDirectory, setPrevWorkingDirectory] = useState(workingDirectory)

  // workingDirectory can change out from under this component (e.g. a `git
  // checkout`/`merge`/`pull` typed into the Terminal) — revalidate anything
  // that references a path so stale UI state never acts on a path that no
  // longer exists. This runs during render (the React-sanctioned way to
  // adjust state in response to a prop change) rather than in an effect, so
  // there's no stale-state flash on the frame the prop changes.
  if (workingDirectory !== prevWorkingDirectory) {
    setPrevWorkingDirectory(workingDirectory)
    setCurrentPath((previous) =>
      previous !== '' && !folderExists(workingDirectory, emptyFolderPaths, previous) ? '' : previous,
    )
    setSelection((previous) =>
      previous && !pathExists(workingDirectory, emptyFolderPaths, previous.path) ? null : previous,
    )
    setRenamingPath((previous) =>
      previous !== null && !pathExists(workingDirectory, emptyFolderPaths, previous) ? null : previous,
    )
    setEditingFilePath((previous) =>
      previous !== null && !fileExists(workingDirectory, previous) ? null : previous,
    )
  }

  const entries = listDirectoryEntries(workingDirectory, emptyFolderPaths, currentPath)
  const breadcrumbSegments = currentPath === '' ? [] : currentPath.split('/')

  function navigateTo(path: string) {
    setCurrentPath(path)
    setSelection(null)
    setCreatingKind(null)
    setRenamingPath(null)
  }

  function joinCurrentPath(name: string): string {
    return currentPath === '' ? name : `${currentPath}/${name}`
  }

  function startCreate(kind: 'file' | 'folder') {
    setCreatingKind(kind)
    setCreateDraft('')
    setCreateError(null)
  }

  function confirmCreate() {
    const name = createDraft.trim()
    if (name.length === 0) {
      setCreatingKind(null)
      setCreateError(null)
      return
    }
    const path = joinCurrentPath(name)
    if (pathExists(workingDirectory, emptyFolderPaths, path)) {
      setCreateError(`"${name}" already exists here.`)
      return
    }
    if (creatingKind === 'file') {
      onWorkingDirectoryChange({ ...workingDirectory, [path]: '' })
    } else if (creatingKind === 'folder') {
      setEmptyFolderPaths((previous) =>
        previous.includes(path) ? previous : [...previous, path],
      )
    }
    setCreatingKind(null)
    setCreateDraft('')
    setCreateError(null)
  }

  function handleDelete() {
    if (!selection) return
    const result = deletePath(workingDirectory, emptyFolderPaths, selection.path, selection.isFolder)
    onWorkingDirectoryChange(result.workingDirectory)
    setEmptyFolderPaths(result.emptyFolderPaths)
    setSelection(null)
  }

  function startRename(path: string, isFolder: boolean, name: string) {
    setSelection({ path, isFolder })
    setRenamingPath(path)
    setRenameDraft(name)
    setRenameError(null)
  }

  function confirmRename() {
    if (!selection || renamingPath === null) return
    const name = renameDraft.trim()
    if (name.length === 0) {
      setRenamingPath(null)
      setRenameError(null)
      return
    }
    const newPath = joinCurrentPath(name)
    if (newPath !== selection.path && pathExists(workingDirectory, emptyFolderPaths, newPath)) {
      setRenameError(`"${name}" already exists here.`)
      return
    }
    const result = renamePath(
      workingDirectory,
      emptyFolderPaths,
      selection.path,
      newPath,
      selection.isFolder,
    )
    onWorkingDirectoryChange(result.workingDirectory)
    setEmptyFolderPaths(result.emptyFolderPaths)
    setSelection({ path: newPath, isFolder: selection.isFolder })
    setRenamingPath(null)
    setRenameError(null)
  }

  function handleEntryKeyDown(event: React.KeyboardEvent, entry: FileExplorerEntry) {
    if (event.key === 'F2') {
      if (!readOnly) startRename(entry.path, entry.isFolder, entry.name)
    } else if (event.key === 'Enter') {
      if (entry.isFolder) {
        navigateTo(entry.path)
      } else if (!readOnly) {
        openEditor(entry.path)
      }
    }
  }

  function openEditor(path: string) {
    setEditingFilePath(path)
    setEditingContent(workingDirectory[path] ?? '')
  }

  function handleSaveEditor() {
    if (editingFilePath === null) return
    onWorkingDirectoryChange({ ...workingDirectory, [editingFilePath]: editingContent })
    setEditingFilePath(null)
    setEditingContent('')
  }

  function handleCancelEditor() {
    setEditingFilePath(null)
    setEditingContent('')
  }

  return (
    <div className="file-explorer">
      {showControls && (
        <>
          <div className="file-explorer-toolbar" role="toolbar" aria-label="File actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => startCreate('file')}
              disabled={readOnly}
            >
              + File
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => startCreate('folder')}
              disabled={readOnly}
            >
              + Folder
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleDelete}
              disabled={readOnly || !selection}
            >
              Delete
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => selection && startRename(selection.path, selection.isFolder, selection.path.split('/').pop() ?? '')}
              disabled={readOnly || !selection}
            >
              Rename
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => selection && !selection.isFolder && openEditor(selection.path)}
              disabled={readOnly || !selection || selection.isFolder}
            >
              Edit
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
        </>
      )}
      <Modal
        isOpen={editingFilePath !== null}
        onClose={handleCancelEditor}
        title={`Edit ${editingFilePath ?? ''}`}
      >
        <div className="file-explorer-editor">
          <textarea
            id={editorInputId}
            aria-label={`Editing ${editingFilePath ?? ''}`}
            value={editingContent}
            onChange={(event) => setEditingContent(event.target.value)}
          />
          <div className="file-explorer-editor-actions">
            <button type="button" className="btn btn-primary" onClick={handleSaveEditor}>
              Save
            </button>
          </div>
        </div>
      </Modal>
      <ul className="file-explorer-listing">
        {entries.length === 0 && creatingKind === null && (
          <li className="file-explorer-empty">This folder is empty.</li>
        )}
        {entries.map((entry) =>
          renamingPath === entry.path ? (
            <li key={entry.path}>
              <label htmlFor={renameInputId} className="sr-only">
                Rename {entry.name}
              </label>
              <input
                id={renameInputId}
                autoFocus
                value={renameDraft}
                onChange={(event) => {
                  setRenameDraft(event.target.value)
                  setRenameError(null)
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') confirmRename()
                  if (event.key === 'Escape') {
                    setRenamingPath(null)
                    setRenameError(null)
                  }
                }}
                onBlur={confirmRename}
              />
              {renameError && <p className="file-explorer-error">{renameError}</p>}
            </li>
          ) : (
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
                onClick={() => {
                  if (selection?.path === entry.path) {
                    if (entry.isFolder) {
                      navigateTo(entry.path)
                    } else if (!readOnly) {
                      openEditor(entry.path)
                    }
                  } else {
                    setSelection({ path: entry.path, isFolder: entry.isFolder })
                  }
                }}
                onDoubleClick={() => {
                  if (entry.isFolder) {
                    navigateTo(entry.path)
                  } else if (!readOnly) {
                    openEditor(entry.path)
                  }
                }}
                onKeyDown={(event) => handleEntryKeyDown(event, entry)}
              >
                {entry.name}
              </button>
            </li>
          ),
        )}
        {creatingKind && (
          <li>
            <label htmlFor={createInputId} className="sr-only">
              New {creatingKind} name
            </label>
            <input
              id={createInputId}
              autoFocus
              value={createDraft}
              onChange={(event) => {
                setCreateDraft(event.target.value)
                setCreateError(null)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') confirmCreate()
                if (event.key === 'Escape') {
                  setCreatingKind(null)
                  setCreateError(null)
                }
              }}
              onBlur={confirmCreate}
            />
            {createError && <p className="file-explorer-error">{createError}</p>}
          </li>
        )}
      </ul>
    </div>
  )
}

export default FileExplorer
