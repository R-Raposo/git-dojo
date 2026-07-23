# File Explorer Component Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a self-contained `FileExplorer` component that lets a player browse, create, rename, delete, and edit the files/folders of `RepoState.workingDirectory` through a single-pane Windows-Explorer-style UI, then replace `WorkingDirectoryEditor` with it in `PlaygroundPage` and add it to `LessonPage`.

**Architecture:** A pure, dependency-free helper module (`fileTreeUtils.ts`) derives a folder's visible entries from `workingDirectory` (a flat `Record<FilePath, FileContent>`) plus an internal "empty folder paths" list, and computes the tree-rewrites needed for rename/delete. `FileExplorer.tsx` is a controlled component (`workingDirectory` in, `onWorkingDirectoryChange` out — same shape as `Terminal`/`CommitGraph`) that owns all UI-only state (current path, selection, rename/create/edit drafts, empty-folder set) internally. `ResizablePanels` gains an `orientation` prop so `LessonPage` can stack `FileExplorer` above `Terminal` in the same column.

**Tech Stack:** React 18 + TypeScript (strict), Vitest + React Testing Library + `@testing-library/user-event`, existing `.btn`/design-token CSS system in `src/index.css`.

**Reference spec:** `docs/superpowers/specs/2026-07-23-file-explorer-component-design.md` — read it before starting if anything below is ambiguous.

## Global Constraints

- No git-engine data model changes. `workingDirectory`/`stagingArea` stay `Record<FilePath, FileContent>`.
- No staging/committing/branching actions inside `FileExplorer` — it only ever calls `onWorkingDirectoryChange`.
- No command-parser changes. `FileExplorer` never produces a `ParsedCommand`.
- Drag-to-reposition / floating-window behavior is NOT built now, but `FileExplorer` must render its own self-contained "window chrome" (border, toolbar, breadcrumb, content area) sized via `width: 100%; height: 100%`, and must take no props about its position/size/container.
- Empty-folder tracking (`emptyFolderPaths`) is internal `FileExplorer` state only — never written to `RepoState`, never cleared by a branch checkout (checkout only ever replaces `workingDirectory`, which `FileExplorer` doesn't own).
- `src/components/WorkingDirectoryEditor/` is deleted once `FileExplorer` covers its capability.

---

### Task 1: Pure file-tree helpers (`fileTreeUtils.ts`)

**Files:**
- Create: `src/components/FileExplorer/fileTreeUtils.ts`
- Test: `src/components/FileExplorer/fileTreeUtils.test.ts`

**Interfaces:**
- Consumes: `FileTree` from `../../git-engine` (`Record<string, string>`).
- Produces (used by Task 2+):
  - `interface FileExplorerEntry { name: string; path: string; isFolder: boolean }`
  - `listDirectoryEntries(workingDirectory: FileTree, emptyFolderPaths: readonly string[], currentPath: string): FileExplorerEntry[]`
  - `renamePath(workingDirectory: FileTree, emptyFolderPaths: readonly string[], oldPath: string, newPath: string, isFolder: boolean): { workingDirectory: FileTree; emptyFolderPaths: string[] }`
  - `deletePath(workingDirectory: FileTree, emptyFolderPaths: readonly string[], path: string, isFolder: boolean): { workingDirectory: FileTree; emptyFolderPaths: string[] }`

- [ ] **Step 1: Write the failing tests**

```ts
// src/components/FileExplorer/fileTreeUtils.test.ts
import { describe, expect, it } from 'vitest'
import { deletePath, listDirectoryEntries, renamePath } from './fileTreeUtils'

describe('listDirectoryEntries', () => {
  it('lists files and inferred folders at the root', () => {
    const entries = listDirectoryEntries(
      { 'readme.md': 'hi', 'src/index.ts': 'code', 'src/lib/util.ts': 'x' },
      [],
      '',
    )
    expect(entries).toEqual([
      { name: 'src', path: 'src', isFolder: true },
      { name: 'readme.md', path: 'readme.md', isFolder: false },
    ])
  })

  it('lists the immediate children of a nested folder only', () => {
    const entries = listDirectoryEntries(
      { 'src/index.ts': 'code', 'src/lib/util.ts': 'x' },
      [],
      'src',
    )
    expect(entries).toEqual([
      { name: 'lib', path: 'src/lib', isFolder: true },
      { name: 'index.ts', path: 'src/index.ts', isFolder: false },
    ])
  })

  it('includes user-created empty folders not yet backed by any file', () => {
    const entries = listDirectoryEntries({}, ['assets'], '')
    expect(entries).toEqual([{ name: 'assets', path: 'assets', isFolder: true }])
  })

  it('dedupes an empty-folder entry once a file makes it a real folder', () => {
    const entries = listDirectoryEntries({ 'assets/logo.png': 'x' }, ['assets'], '')
    expect(entries).toEqual([{ name: 'assets', path: 'assets', isFolder: true }])
  })

  it('sorts folders before files, alphabetically within each group', () => {
    const entries = listDirectoryEntries(
      { 'b.txt': '1', 'a.txt': '1', 'zeta/x.txt': '1', 'alpha/x.txt': '1' },
      [],
      '',
    )
    expect(entries.map((e) => e.name)).toEqual(['alpha', 'zeta', 'a.txt', 'b.txt'])
  })
})

describe('renamePath', () => {
  it('renames a single file', () => {
    const result = renamePath({ 'a.txt': 'hi' }, [], 'a.txt', 'b.txt', false)
    expect(result.workingDirectory).toEqual({ 'b.txt': 'hi' })
    expect(result.emptyFolderPaths).toEqual([])
  })

  it('rewrites every file path under a renamed folder', () => {
    const result = renamePath(
      { 'src/a.txt': '1', 'src/lib/b.txt': '2', 'other.txt': '3' },
      [],
      'src',
      'lib2',
      true,
    )
    expect(result.workingDirectory).toEqual({
      'lib2/a.txt': '1',
      'lib2/lib/b.txt': '2',
      'other.txt': '3',
    })
  })

  it('renames a matching or nested empty-folder path', () => {
    const result = renamePath({}, ['assets', 'assets/icons'], 'assets', 'media', true)
    expect(result.emptyFolderPaths).toEqual(['media', 'media/icons'])
  })
})

describe('deletePath', () => {
  it('deletes a single file', () => {
    const result = deletePath({ 'a.txt': '1', 'b.txt': '2' }, [], 'a.txt', false)
    expect(result.workingDirectory).toEqual({ 'b.txt': '2' })
  })

  it('deletes every file under a folder prefix', () => {
    const result = deletePath(
      { 'src/a.txt': '1', 'src/lib/b.txt': '2', 'other.txt': '3' },
      [],
      'src',
      true,
    )
    expect(result.workingDirectory).toEqual({ 'other.txt': '3' })
  })

  it('removes a matching or nested empty-folder path', () => {
    const result = deletePath({}, ['assets', 'assets/icons', 'other'], 'assets', true)
    expect(result.emptyFolderPaths).toEqual(['other'])
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/FileExplorer/fileTreeUtils.test.ts`
Expected: FAIL — `fileTreeUtils.ts` does not exist yet.

- [ ] **Step 3: Implement `fileTreeUtils.ts`**

```ts
// src/components/FileExplorer/fileTreeUtils.ts
import type { FileTree } from '../../git-engine'

export interface FileExplorerEntry {
  name: string
  path: string
  isFolder: boolean
}

function joinPath(currentPath: string, name: string): string {
  return currentPath === '' ? name : `${currentPath}/${name}`
}

function immediateChildName(path: string, currentPath: string): string | undefined {
  const prefix = currentPath === '' ? '' : `${currentPath}/`
  if (!path.startsWith(prefix)) return undefined
  const rest = path.slice(prefix.length)
  if (rest.length === 0) return undefined
  return rest.split('/')[0]
}

export function listDirectoryEntries(
  workingDirectory: FileTree,
  emptyFolderPaths: readonly string[],
  currentPath: string,
): FileExplorerEntry[] {
  const entries = new Map<string, FileExplorerEntry>()

  for (const filePath of Object.keys(workingDirectory)) {
    const prefix = currentPath === '' ? '' : `${currentPath}/`
    const rest = filePath.startsWith(prefix) ? filePath.slice(prefix.length) : undefined
    const name = immediateChildName(filePath, currentPath)
    if (name === undefined || rest === undefined) continue
    const path = joinPath(currentPath, name)
    const isFolder = rest.includes('/')
    entries.set(path, { name, path, isFolder })
  }

  for (const folderPath of emptyFolderPaths) {
    const name = immediateChildName(folderPath, currentPath)
    if (name === undefined) continue
    const path = joinPath(currentPath, name)
    if (!entries.has(path)) {
      entries.set(path, { name, path, isFolder: true })
    }
  }

  return Array.from(entries.values()).sort((a, b) => {
    if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1
    return a.name.localeCompare(b.name)
  })
}

export function renamePath(
  workingDirectory: FileTree,
  emptyFolderPaths: readonly string[],
  oldPath: string,
  newPath: string,
  isFolder: boolean,
): { workingDirectory: FileTree; emptyFolderPaths: string[] } {
  const prefix = `${oldPath}/`

  const nextWorkingDirectory = Object.fromEntries(
    Object.entries(workingDirectory).map(([filePath, content]) => {
      if (!isFolder) {
        return [filePath === oldPath ? newPath : filePath, content]
      }
      if (filePath.startsWith(prefix)) {
        return [`${newPath}/${filePath.slice(prefix.length)}`, content]
      }
      return [filePath, content]
    }),
  )

  const nextEmptyFolderPaths = emptyFolderPaths.map((folderPath) => {
    if (!isFolder) return folderPath
    if (folderPath === oldPath) return newPath
    if (folderPath.startsWith(prefix)) {
      return `${newPath}/${folderPath.slice(prefix.length)}`
    }
    return folderPath
  })

  return { workingDirectory: nextWorkingDirectory, emptyFolderPaths: nextEmptyFolderPaths }
}

export function deletePath(
  workingDirectory: FileTree,
  emptyFolderPaths: readonly string[],
  path: string,
  isFolder: boolean,
): { workingDirectory: FileTree; emptyFolderPaths: string[] } {
  const prefix = `${path}/`

  const nextWorkingDirectory = Object.fromEntries(
    Object.entries(workingDirectory).filter(([filePath]) =>
      isFolder ? !filePath.startsWith(prefix) : filePath !== path,
    ),
  )

  const nextEmptyFolderPaths = emptyFolderPaths.filter((folderPath) =>
    isFolder ? folderPath !== path && !folderPath.startsWith(prefix) : folderPath !== path,
  )

  return { workingDirectory: nextWorkingDirectory, emptyFolderPaths: nextEmptyFolderPaths }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/components/FileExplorer/fileTreeUtils.test.ts`
Expected: PASS (all cases above).

- [ ] **Step 5: Commit**

```bash
git add src/components/FileExplorer/fileTreeUtils.ts src/components/FileExplorer/fileTreeUtils.test.ts
git commit -m "feat: add pure file-tree helpers for FileExplorer"
```

---

### Task 2: `FileExplorer` — navigation and listing

**Files:**
- Create: `src/components/FileExplorer/FileExplorer.tsx`
- Create: `src/components/FileExplorer/FileExplorer.css` (empty file for now — styled in Task 6)
- Test: `src/components/FileExplorer/FileExplorer.test.tsx`

**Interfaces:**
- Consumes: `listDirectoryEntries` from `./fileTreeUtils` (Task 1); `FileTree` from `../../git-engine`.
- Produces: `interface FileExplorerProps { workingDirectory: FileTree; onWorkingDirectoryChange: (next: FileTree) => void }`, default export `FileExplorer`.

- [ ] **Step 1: Write the failing tests**

```tsx
// src/components/FileExplorer/FileExplorer.test.tsx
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/FileExplorer/FileExplorer.test.tsx`
Expected: FAIL — `FileExplorer.tsx` does not exist yet.

- [ ] **Step 3: Implement `FileExplorer.tsx` (navigation/listing only)**

```tsx
// src/components/FileExplorer/FileExplorer.tsx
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
```

Create the empty CSS file so the import resolves:

```css
/* src/components/FileExplorer/FileExplorer.css */
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/components/FileExplorer/FileExplorer.test.tsx`
Expected: PASS (all 5 cases above).

- [ ] **Step 5: Commit**

```bash
git add src/components/FileExplorer/FileExplorer.tsx src/components/FileExplorer/FileExplorer.css src/components/FileExplorer/FileExplorer.test.tsx
git commit -m "feat: add FileExplorer navigation and listing"
```

---

### Task 3: `FileExplorer` — create file/folder

**Files:**
- Modify: `src/components/FileExplorer/FileExplorer.tsx`
- Modify: `src/components/FileExplorer/FileExplorer.test.tsx`

**Interfaces:**
- Consumes: nothing new from other modules.
- Produces: toolbar buttons named exactly `"+ File"` and `"+ Folder"`; an inline text input labeled `New file name` / `New folder name` (visually-hidden label, `sr-only`) that commits on Enter or blur.

- [ ] **Step 1: Write the failing tests**

```tsx
// append to describe blocks in FileExplorer.test.tsx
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/FileExplorer/FileExplorer.test.tsx`
Expected: FAIL — no `+ File`/`+ Folder` buttons exist yet.

- [ ] **Step 3: Add create support to `FileExplorer.tsx`**

Replace the component body with:

```tsx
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
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/components/FileExplorer/FileExplorer.test.tsx`
Expected: PASS (all prior + 3 new create cases).

- [ ] **Step 5: Commit**

```bash
git add src/components/FileExplorer/FileExplorer.tsx src/components/FileExplorer/FileExplorer.test.tsx
git commit -m "feat: add create-file/create-folder support to FileExplorer"
```

---

### Task 4: `FileExplorer` — delete and rename

**Files:**
- Modify: `src/components/FileExplorer/FileExplorer.tsx`
- Modify: `src/components/FileExplorer/FileExplorer.test.tsx`

**Interfaces:**
- Consumes: `deletePath`, `renamePath` from `./fileTreeUtils` (Task 1).
- Produces: toolbar buttons named exactly `"Delete"` and `"Rename"`, both `disabled` when nothing is selected; F2 on a focused entry also starts rename.

- [ ] **Step 1: Write the failing tests**

```tsx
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
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/FileExplorer/FileExplorer.test.tsx`
Expected: FAIL — no Delete/Rename buttons exist yet.

- [ ] **Step 3: Add delete/rename support**

Update the top-level imports and add the new state/handlers (full file shown; changed/added pieces relative to Task 3 are the `deletePath`/`renamePath` import, the two new state pairs, `handleDelete`/`startRename`/`confirmRename`/`handleEntryKeyDown`, the two new toolbar buttons, and swapping the entry `<button>` for a rename `<input>` when it's the one being renamed):

```tsx
import { useId, useState } from 'react'
import type { FileTree } from '../../git-engine'
import { deletePath, listDirectoryEntries, renamePath } from './fileTreeUtils'
import type { FileExplorerEntry } from './fileTreeUtils'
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
  const [renamingPath, setRenamingPath] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const createInputId = useId()
  const renameInputId = useId()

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
  }

  function confirmRename() {
    if (!selection || renamingPath === null) return
    const name = renameDraft.trim()
    if (name.length === 0) {
      setRenamingPath(null)
      return
    }
    const newPath = joinCurrentPath(name)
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
  }

  function handleEntryKeyDown(event: React.KeyboardEvent, entry: FileExplorerEntry) {
    if (event.key === 'F2') {
      startRename(entry.path, entry.isFolder, entry.name)
    }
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
        <button
          type="button"
          className="btn btn-secondary"
          onClick={handleDelete}
          disabled={!selection}
        >
          Delete
        </button>
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => selection && startRename(selection.path, selection.isFolder, selection.path.split('/').pop() ?? '')}
          disabled={!selection}
        >
          Rename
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
                onChange={(event) => setRenameDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') confirmRename()
                  if (event.key === 'Escape') setRenamingPath(null)
                }}
                onBlur={confirmRename}
              />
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
                onClick={() => setSelection({ path: entry.path, isFolder: entry.isFolder })}
                onDoubleClick={() => entry.isFolder && navigateTo(entry.path)}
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
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/components/FileExplorer/FileExplorer.test.tsx`
Expected: PASS (all prior + 5 new delete/rename cases).

- [ ] **Step 5: Commit**

```bash
git add src/components/FileExplorer/FileExplorer.tsx src/components/FileExplorer/FileExplorer.test.tsx
git commit -m "feat: add delete and rename (incl. F2) support to FileExplorer"
```

---

### Task 5: `FileExplorer` — file content editor

**Files:**
- Modify: `src/components/FileExplorer/FileExplorer.tsx`
- Modify: `src/components/FileExplorer/FileExplorer.test.tsx`

**Interfaces:**
- Consumes: nothing new.
- Produces: a `pencil`-equivalent toolbar button named exactly `"Edit"` (disabled unless a file is selected), opens a textarea labeled `"Editing <path>"` with `Save`/`Cancel` buttons; double-clicking a file entry opens the same editor.

- [ ] **Step 1: Write the failing tests**

```tsx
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

  it('discards changes and returns to the listing on Cancel', async () => {
    const user = userEvent.setup()
    const handleChange = vi.fn()
    render(
      <FileExplorer workingDirectory={{ 'a.txt': 'old' }} onWorkingDirectoryChange={handleChange} />,
    )

    await user.dblClick(screen.getByRole('button', { name: 'a.txt' }))
    await user.type(screen.getByLabelText('Editing a.txt'), ' more')
    await user.click(screen.getByRole('button', { name: 'Cancel' }))

    expect(handleChange).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'a.txt' })).toBeInTheDocument()
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/FileExplorer/FileExplorer.test.tsx`
Expected: FAIL — no Edit button/editor exists yet.

- [ ] **Step 3: Add the content editor**

Add editor state and an early return that swaps the whole pane for the editor, plus the `Edit` toolbar button. Only the additions relative to Task 4's file are shown — insert them in place:

```tsx
// new state, alongside the existing useState calls:
const [editingFilePath, setEditingFilePath] = useState<string | null>(null)
const [editingContent, setEditingContent] = useState('')

// new handlers, alongside the existing ones:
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
```

Change the folder-navigation double-click on a file entry to open the editor instead of doing nothing:

```tsx
onDoubleClick={() => (entry.isFolder ? navigateTo(entry.path) : openEditor(entry.path))}
```

Add the `Edit` button to the toolbar, right after `Delete`:

```tsx
<button
  type="button"
  className="btn btn-secondary"
  onClick={() => selection && !selection.isFolder && openEditor(selection.path)}
  disabled={!selection || selection.isFolder}
>
  Edit
</button>
```

Wrap the component's return in an editor/listing switch — replace `return (<div className="file-explorer">...` with:

```tsx
  if (editingFilePath !== null) {
    return (
      <div className="file-explorer">
        <div className="file-explorer-editor">
          <label htmlFor={editingFilePath}>Editing {editingFilePath}</label>
          <textarea
            id={editingFilePath}
            value={editingContent}
            onChange={(event) => setEditingContent(event.target.value)}
          />
          <div className="file-explorer-editor-actions">
            <button type="button" className="btn btn-primary" onClick={handleSaveEditor}>
              Save
            </button>
            <button type="button" className="btn btn-secondary" onClick={handleCancelEditor}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="file-explorer">
      {/* ...unchanged toolbar/breadcrumb/listing from Task 4, with the Edit button and
          openEditor-on-double-click wiring added above... */}
```

(Using the file path itself as the textarea's `id`/`htmlFor` is safe here since a file's `path` is unique within `workingDirectory` by construction, and simpler than threading a fourth `useId()` through — `getByLabelText('Editing a.txt')` matches the label text regardless of the underlying id value.)

- [ ] **Step 4: Run the tests to verify they pass**

Run: `pnpm vitest run src/components/FileExplorer/FileExplorer.test.tsx`
Expected: PASS (full suite — navigation, create, delete/rename, editor).

- [ ] **Step 5: Commit**

```bash
git add src/components/FileExplorer/FileExplorer.tsx src/components/FileExplorer/FileExplorer.test.tsx
git commit -m "feat: add file content editor to FileExplorer"
```

---

### Task 6: `FileExplorer` styling

**Files:**
- Modify: `src/components/FileExplorer/FileExplorer.css`

**Interfaces:** none — visual only, no behavior/markup changes (no new class names beyond what Tasks 2-5 already render: `.file-explorer`, `.file-explorer-toolbar`, `.file-explorer-breadcrumb`, `.file-explorer-listing`, `.file-explorer-entry(-folder|-file|-selected)`, `.file-explorer-empty`, `.file-explorer-editor(-actions)`).

- [ ] **Step 1: Write the CSS**

```css
/* src/components/FileExplorer/FileExplorer.css */
.file-explorer {
  display: flex;
  flex-direction: column;
  width: 100%;
  height: 100%;
  border: 1px solid var(--color-border);
  border-radius: 0.375rem;
  background: var(--color-surface);
  overflow: hidden;
}

.file-explorer-toolbar {
  display: flex;
  gap: var(--space-2);
  padding: var(--space-2);
  border-bottom: 1px solid var(--color-border);
  flex-shrink: 0;
}

.file-explorer-toolbar .btn {
  padding: var(--space-1) var(--space-3);
  font-size: 0.8125rem;
}

.file-explorer-breadcrumb {
  display: flex;
  align-items: center;
  gap: var(--space-1);
  padding: var(--space-2);
  font-size: 0.875rem;
  color: var(--color-text-muted);
  flex-shrink: 0;
}

.file-explorer-breadcrumb button {
  background: none;
  border: none;
  padding: 0 var(--space-1);
  cursor: pointer;
  color: inherit;
  font: inherit;
}

.file-explorer-breadcrumb button:hover {
  color: var(--color-text);
  text-decoration: underline;
}

.file-explorer-listing {
  list-style: none;
  margin: 0;
  padding: var(--space-2);
  overflow-y: auto;
  flex: 1;
  min-height: 0;
}

.file-explorer-listing li {
  display: flex;
}

.file-explorer-listing li + li {
  margin-top: var(--space-1);
}

.file-explorer-entry {
  width: 100%;
  text-align: left;
  background: none;
  border: 1px solid transparent;
  border-radius: 0.25rem;
  padding: var(--space-1) var(--space-2);
  cursor: pointer;
  font: inherit;
  color: var(--color-text);
}

.file-explorer-entry:hover {
  border-color: var(--color-border);
}

.file-explorer-entry-folder {
  font-weight: 600;
}

.file-explorer-entry-selected {
  background: var(--color-bg);
  border-color: var(--color-accent-rail);
}

.file-explorer-empty {
  color: var(--color-text-muted);
  font-size: 0.875rem;
  padding: var(--space-2);
}

.file-explorer-listing input {
  width: 100%;
  font: inherit;
  padding: var(--space-1) var(--space-2);
  border: 1px solid var(--color-accent-rail);
  border-radius: 0.25rem;
}

.file-explorer-editor {
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-2);
  height: 100%;
}

.file-explorer-editor label {
  font-size: 0.8125rem;
  color: var(--color-text-muted);
  font-family: var(--font-code);
}

.file-explorer-editor textarea {
  flex: 1;
  min-height: 0;
  font-family: var(--font-code);
  font-size: 0.875rem;
  padding: var(--space-2);
  border: 1px solid var(--color-border);
  border-radius: 0.25rem;
  resize: none;
}

.file-explorer-editor-actions {
  display: flex;
  gap: var(--space-2);
  flex-shrink: 0;
}
```

- [ ] **Step 2: Run the full FileExplorer test suite to confirm nothing broke**

Run: `pnpm vitest run src/components/FileExplorer`
Expected: PASS (styling only — no markup changed).

- [ ] **Step 3: Commit**

```bash
git add src/components/FileExplorer/FileExplorer.css
git commit -m "style: add FileExplorer visual styling"
```

---

### Task 7: `ResizablePanels` — vertical orientation

**Files:**
- Modify: `src/components/ResizablePanels/ResizablePanels.tsx`
- Modify: `src/components/ResizablePanels/ResizablePanels.css`
- Modify: `src/components/ResizablePanels/ResizablePanels.test.tsx`

**Interfaces:**
- Produces: new optional prop `orientation?: 'horizontal' | 'vertical'` (default `'horizontal'`, so every existing caller is unaffected). In vertical mode, panels stack top/bottom, sized by `height` instead of `width`, and the divider's `aria-orientation` becomes `"horizontal"` (a horizontal bar dividing two vertically-stacked panes) with a `row-resize` cursor, dragged via `clientY` instead of `clientX`.

- [ ] **Step 1: Write the failing tests**

```tsx
// append to ResizablePanels.test.tsx
describe('vertical orientation', () => {
  it('sizes columns by height instead of width', () => {
    render(
      <ResizablePanels
        orientation="vertical"
        first={<div data-testid="first-content">first</div>}
        second={<div data-testid="second-content">second</div>}
        dividerLabel="Resize top and bottom rows"
      />,
    )
    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ height: '50%' })
    expect(columns[1]).toHaveStyle({ height: '50%' })
  })

  it('exposes aria-orientation="horizontal" on the divider', () => {
    render(
      <ResizablePanels
        orientation="vertical"
        first={<div>first</div>}
        second={<div>second</div>}
        dividerLabel="Resize top and bottom rows"
      />,
    )
    expect(screen.getByLabelText('Resize top and bottom rows')).toHaveAttribute(
      'aria-orientation',
      'horizontal',
    )
  })

  it('resizes both rows when the divider is dragged vertically', () => {
    const { container } = render(
      <ResizablePanels
        orientation="vertical"
        first={<div>first</div>}
        second={<div>second</div>}
        dividerLabel="Resize top and bottom rows"
      />,
    )
    const containerEl = container.querySelector('.resizable-panels') as HTMLDivElement
    containerEl.getBoundingClientRect = () => ({ height: 1000 }) as DOMRect

    const divider = screen.getByLabelText('Resize top and bottom rows')
    fireEvent.mouseDown(divider, { clientY: 500 })
    fireEvent.mouseMove(window, { clientY: 600 })
    fireEvent.mouseUp(window)

    const columns = screen.getAllByTestId('resizable-panels-column')
    expect(columns[0]).toHaveStyle({ height: '60%' })
    expect(columns[1]).toHaveStyle({ height: '40%' })
  })
})
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `pnpm vitest run src/components/ResizablePanels/ResizablePanels.test.tsx`
Expected: FAIL — no `orientation` prop exists yet (existing horizontal tests still pass).

- [ ] **Step 3: Add the `orientation` prop**

```tsx
// src/components/ResizablePanels/ResizablePanels.tsx
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import './ResizablePanels.css'

interface ResizablePanelsProps {
  first: ReactNode
  second: ReactNode
  dividerLabel: string
  orientation?: 'horizontal' | 'vertical'
  defaultFirstPercent?: number
  minFirstPercent?: number
  maxFirstPercent?: number
}

const MIN_PERCENT = 30
const DEFAULT_FIRST_PERCENT = 50

function ResizablePanels({
  first,
  second,
  dividerLabel,
  orientation = 'horizontal',
  defaultFirstPercent = DEFAULT_FIRST_PERCENT,
  minFirstPercent = MIN_PERCENT,
  maxFirstPercent = 100 - MIN_PERCENT,
}: ResizablePanelsProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [firstPercent, setFirstPercent] = useState(defaultFirstPercent)
  const isVertical = orientation === 'vertical'

  function startDrag(startEvent: React.MouseEvent) {
    const containerEl = containerRef.current
    if (!containerEl) return
    const rect = containerEl.getBoundingClientRect()
    const containerSize = isVertical ? rect.height : rect.width
    const startPos = isVertical ? startEvent.clientY : startEvent.clientX
    const startFirst = firstPercent

    function handleMove(moveEvent: MouseEvent) {
      const pos = isVertical ? moveEvent.clientY : moveEvent.clientX
      const deltaPercent = ((pos - startPos) / containerSize) * 100
      setFirstPercent(
        Math.min(
          maxFirstPercent,
          Math.max(minFirstPercent, startFirst + deltaPercent),
        ),
      )
    }

    function handleUp() {
      window.removeEventListener('mousemove', handleMove)
      window.removeEventListener('mouseup', handleUp)
    }

    window.addEventListener('mousemove', handleMove)
    window.addEventListener('mouseup', handleUp)
  }

  const secondPercent = 100 - firstPercent
  const sizeProperty = isVertical ? 'height' : 'width'

  return (
    <div
      ref={containerRef}
      className={
        isVertical ? 'resizable-panels resizable-panels-vertical' : 'resizable-panels'
      }
    >
      <div
        data-testid="resizable-panels-column"
        className="resizable-panels-column"
        style={{ [sizeProperty]: `${firstPercent}%` }}
      >
        {first}
      </div>
      <div
        className="resizable-panels-divider"
        role="separator"
        aria-orientation={isVertical ? 'horizontal' : 'vertical'}
        aria-label={dividerLabel}
        onMouseDown={startDrag}
      />
      <div
        data-testid="resizable-panels-column"
        className="resizable-panels-column"
        style={{ [sizeProperty]: `${secondPercent}%` }}
      >
        {second}
      </div>
    </div>
  )
}

export default ResizablePanels
```

Add the vertical layout rule to the CSS:

```css
/* append to src/components/ResizablePanels/ResizablePanels.css */
.resizable-panels-vertical {
  flex-direction: column;
}

.resizable-panels-vertical > .resizable-panels-divider {
  cursor: row-resize;
}
```

- [ ] **Step 4: Run the full test file to verify everything passes**

Run: `pnpm vitest run src/components/ResizablePanels/ResizablePanels.test.tsx`
Expected: PASS — 8 pre-existing horizontal tests + 3 new vertical tests.

- [ ] **Step 5: Commit**

```bash
git add src/components/ResizablePanels/ResizablePanels.tsx src/components/ResizablePanels/ResizablePanels.css src/components/ResizablePanels/ResizablePanels.test.tsx
git commit -m "feat: add vertical orientation support to ResizablePanels"
```

---

### Task 8: Replace `WorkingDirectoryEditor` with `FileExplorer` in `PlaygroundPage`

**Files:**
- Modify: `src/routes/PlaygroundPage.tsx`
- Modify: `src/routes/PlaygroundPage.css`
- Modify: `src/routes/PlaygroundPage.test.tsx`
- Delete: `src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.tsx`
- Delete: `src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.test.tsx`

**Interfaces:**
- Consumes: `FileExplorer` (Task 2-6), `FileTree` from `../git-engine`.

- [ ] **Step 1: Delete `WorkingDirectoryEditor` and its test**

```bash
git rm src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.tsx src/components/WorkingDirectoryEditor/WorkingDirectoryEditor.test.tsx
```

- [ ] **Step 2: Rewrite `PlaygroundPage.test.tsx`'s file-writing helper to drive `FileExplorer`**

Replace every place the old tests typed into `/file path/i` / `/file content/i` and clicked "write file" with a shared helper that drives the new UI, and update the two assertion-only differences (`/write file/i` button no longer exists; the duplication-check test no longer has file-path/content labels to assert on since `FileExplorer` doesn't remount labeled inputs the same way — assert on the explorer's toolbar button count instead). Full replacement file:

```tsx
// src/routes/PlaygroundPage.test.tsx
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import PlaygroundPage from './PlaygroundPage'

async function writeFileViaExplorer(
  user: ReturnType<typeof userEvent.setup>,
  path: string,
  content: string,
) {
  await user.click(screen.getByRole('button', { name: '+ File' }))
  await user.type(screen.getByLabelText(/new file name/i), `${path}{Enter}`)
  await user.click(screen.getByRole('button', { name: path }))
  await user.click(screen.getByRole('button', { name: 'Edit' }))
  const editor = screen.getByLabelText(`Editing ${path}`)
  await user.type(editor, content)
  await user.click(screen.getByRole('button', { name: 'Save' }))
}

describe('PlaygroundPage', () => {
  it('renders the Terminal input and a state-inspector panel showing the empty repo', () => {
    render(<PlaygroundPage />)

    expect(screen.getByLabelText(/git command input/i)).toBeInTheDocument()
    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.head).toEqual({ type: 'branch', branchName: 'main' })
    expect(parsed.commits).toEqual({})
  })

  it('shows the commit graph empty state before any commit exists', () => {
    render(<PlaygroundPage />)

    expect(screen.getByText('No commits yet.')).toBeInTheDocument()
  })

  it('renders a commit graph node after a commit is made', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    expect(
      screen.getByRole('img', { name: 'Commit graph' }),
    ).toBeInTheDocument()
    expect(screen.getByText('add readme')).toBeInTheDocument()
  })

  it('updates the state-inspector panel when a command changes the repo state', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    // -b picks a non-default branch name so the resulting head is
    // observably different from the initial empty-repo state.
    await user.type(input, 'git init -b trunk{Enter}')

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.head).toEqual({ type: 'branch', branchName: 'trunk' })
  })

  it('resets the state-inspector panel to the empty repo when Reset is clicked', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init -b trunk{Enter}')

    const panelBeforeReset = screen.getByTestId('repo-state-panel')
    expect(JSON.parse(panelBeforeReset.textContent ?? '').head).toEqual({
      type: 'branch',
      branchName: 'trunk',
    })

    await user.click(screen.getByRole('button', { name: /reset/i }))

    const panelAfterReset = screen.getByTestId('repo-state-panel')
    expect(JSON.parse(panelAfterReset.textContent ?? '').head).toEqual({
      type: 'branch',
      branchName: 'main',
    })
  })

  it('clears the Terminal scrollback when Reset is clicked', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    const input = screen.getByLabelText(/git command input/i)
    await user.type(input, 'git init -b trunk{Enter}')
    expect(screen.getByText('git init -b trunk')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.queryByText('git init -b trunk')).not.toBeInTheDocument()
  })

  it('writing a file updates the working directory in the state panel', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.workingDirectory).toEqual({ 'readme.md': 'hello world' })
  })

  it('supports the full add/commit flow using a written file', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')
    await user.type(commandInput, 'git commit -m "add readme"{Enter}')

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    const commitIds = Object.keys(parsed.commits)
    expect(commitIds).toHaveLength(1)
    expect(parsed.commits[commitIds[0]]).toMatchObject({
      message: 'add readme',
      tree: { 'readme.md': 'hello world' },
    })
  })

  it('shows a modified file in git diff after editing a written, staged file', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    const commandInput = screen.getByLabelText(/git command input/i)
    await user.type(commandInput, 'git init{Enter}')
    await user.type(commandInput, 'git add readme.md{Enter}')

    // Re-opening the same file's editor after staging changes workingDirectory
    // without touching stagingArea, giving git diff something to report.
    await user.click(screen.getByRole('button', { name: 'readme.md' }))
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    const editor = screen.getByLabelText('Editing readme.md')
    await user.clear(editor)
    await user.type(editor, 'updated content')
    await user.click(screen.getByRole('button', { name: 'Save' }))

    await user.type(commandInput, 'git diff{Enter}')

    expect(screen.getByText('modified: readme.md')).toBeInTheDocument()

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.workingDirectory).toEqual({ 'readme.md': 'updated content' })
    expect(parsed.stagingArea).toEqual({ 'readme.md': 'hello world' })
  })

  it('resetting clears the working directory along with the rest of the repo state', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await writeFileViaExplorer(user, 'readme.md', 'hello world')

    await user.click(screen.getByRole('button', { name: /reset/i }))

    const panel = screen.getByTestId('repo-state-panel')
    const parsed = JSON.parse(panel.textContent ?? '')
    expect(parsed.workingDirectory).toEqual({})
  })

  it('does not duplicate the FileExplorer or Terminal when Reset is clicked repeatedly', async () => {
    const user = userEvent.setup()
    render(<PlaygroundPage />)

    await user.click(screen.getByRole('button', { name: /reset/i }))
    await user.click(screen.getByRole('button', { name: /reset/i }))

    expect(screen.getAllByRole('button', { name: '+ File' })).toHaveLength(1)
    expect(screen.getAllByLabelText(/git command input/i)).toHaveLength(1)
  })
})
```

- [ ] **Step 3: Run the tests to verify they fail**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: FAIL — `PlaygroundPage.tsx` still renders `WorkingDirectoryEditor`, and its "+ File" button doesn't exist yet.

- [ ] **Step 4: Update `PlaygroundPage.tsx`**

```tsx
// src/routes/PlaygroundPage.tsx
import { useState } from 'react'
import CommitGraph from '../components/CommitGraph/CommitGraph'
import FileExplorer from '../components/FileExplorer/FileExplorer'
import Terminal from '../components/Terminal/Terminal'
import { createEmptyRepo } from '../git-engine'
import type { FileTree, RepoState } from '../git-engine'
import './PlaygroundPage.css'

function PlaygroundPage() {
  const [repoState, setRepoState] = useState<RepoState>(createEmptyRepo())
  const [resetCount, setResetCount] = useState(0)

  function handleReset() {
    setRepoState(createEmptyRepo())
    setResetCount((count) => count + 1)
  }

  function handleWorkingDirectoryChange(next: FileTree) {
    setRepoState((previous) => ({ ...previous, workingDirectory: next }))
  }

  return (
    <section className="playground-page">
      <h1>Playground</h1>
      <p>
        Sandbox: type git commands below and inspect the resulting repo
        state. Nothing here is persisted.
      </p>
      <button
        type="button"
        className="btn btn-secondary playground-reset-button"
        onClick={handleReset}
      >
        Reset
      </button>
      <div className="playground-explorer">
        <FileExplorer
          key={`explorer-${resetCount}`}
          workingDirectory={repoState.workingDirectory}
          onWorkingDirectoryChange={handleWorkingDirectoryChange}
        />
      </div>
      <div className="playground-workspace">
        <Terminal
          key={`terminal-${resetCount}`}
          repoState={repoState}
          onRepoStateChange={setRepoState}
          showCommandAccents={false}
        />
        <CommitGraph repoState={repoState} />
      </div>
      <pre className="playground-repo-state" data-testid="repo-state-panel">
        {JSON.stringify(repoState, null, 2)}
      </pre>
    </section>
  )
}

export default PlaygroundPage
```

- [ ] **Step 5: Update `PlaygroundPage.css`**

Rename `.playground-editor`'s selector to `.playground-explorer` and give it an explicit height (`FileExplorer` fills `height: 100%` of its container):

```css
/* src/routes/PlaygroundPage.css — replace the .playground-editor rule */
.playground-explorer {
  height: 24rem;
  border: 1px solid var(--color-border);
  border-radius: 0.375rem;
}
```

- [ ] **Step 6: Run the tests to verify they pass**

Run: `pnpm vitest run src/routes/PlaygroundPage.test.tsx`
Expected: PASS (all 11 cases).

- [ ] **Step 7: Run the full test suite to confirm no other regressions**

Run: `pnpm vitest run`
Expected: PASS — in particular, no leftover references to `WorkingDirectoryEditor` anywhere.

- [ ] **Step 8: Commit**

```bash
git add src/routes/PlaygroundPage.tsx src/routes/PlaygroundPage.css src/routes/PlaygroundPage.test.tsx src/components/WorkingDirectoryEditor
git commit -m "refactor: replace WorkingDirectoryEditor with FileExplorer in PlaygroundPage"
```

---

### Task 9: Add `FileExplorer` to `LessonPage`

**Files:**
- Modify: `src/routes/LessonPage.tsx`
- Modify: `src/routes/LessonPage.css`
- Modify: `src/routes/LessonPage.test.tsx`

**Interfaces:**
- Consumes: `FileExplorer` (Task 2-6), `ResizablePanels` with `orientation="vertical"` (Task 7), `FileTree` from `../git-engine`.

- [ ] **Step 1: Write the failing test**

Add this test to `LessonPage.test.tsx` (it needs `gitInitLesson`, `screen`, `userEvent`, all already imported in the file):

```tsx
it('renders a FileExplorer above the Terminal, and a file created there is visible to git add', async () => {
  const user = userEvent.setup()
  renderLessonPage(gitInitLesson.id)

  await user.click(screen.getByRole('button', { name: '+ File' }))
  await user.type(screen.getByLabelText(/new file name/i), 'notes.txt{Enter}')

  expect(screen.getByRole('button', { name: 'notes.txt' })).toBeInTheDocument()

  const input = screen.getByLabelText(/git command input/i)
  await user.type(input, 'git init{Enter}')
  await user.type(input, 'git add notes.txt{Enter}')

  expect(screen.getByText('added: notes.txt')).toBeInTheDocument()
})
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `pnpm vitest run src/routes/LessonPage.test.tsx`
Expected: FAIL — no `+ File` button exists in `LessonPage` yet.

- [ ] **Step 3: Update `LessonPage.tsx`**

Add the import, the `FileTree` type import, and `handleWorkingDirectoryChange`, then replace the `second` slot of the inner `ResizablePanels` (currently just `<div className="lesson-page-terminal"><Terminal .../></div>`) with a nested vertical `ResizablePanels` stacking `FileExplorer` above `Terminal`:

```tsx
// src/routes/LessonPage.tsx — import additions
import FileExplorer from '../components/FileExplorer/FileExplorer'
import type { FileTree, RepoState } from '../git-engine'
```

```tsx
// new handler, alongside handleStartChallenge
function handleWorkingDirectoryChange(next: FileTree) {
  setRepoState((previous) => ({ ...previous, workingDirectory: next }))
}
```

```tsx
// replace the inner ResizablePanels' `second` prop value
second={
  <div className="lesson-page-terminal">
    <ResizablePanels
      orientation="vertical"
      dividerLabel="Resize file explorer and terminal rows"
      defaultFirstPercent={35}
      first={
        <FileExplorer
          workingDirectory={repoState.workingDirectory}
          onWorkingDirectoryChange={handleWorkingDirectoryChange}
        />
      }
      second={
        <Terminal
          key={terminalResetKey}
          repoState={repoState}
          onRepoStateChange={setRepoState}
          onCommandExecuted={handleCommandExecuted}
        />
      }
    />
  </div>
}
```

- [ ] **Step 4: Update `LessonPage.css`**

```css
/* append to src/routes/LessonPage.css */
.lesson-page-terminal > .resizable-panels {
  height: 100%;
  width: 100%;
}

.lesson-page-terminal .terminal {
  height: 100%;
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `pnpm vitest run src/routes/LessonPage.test.tsx`
Expected: PASS — all pre-existing cases plus the new `FileExplorer` integration case.

- [ ] **Step 6: Run the full test suite**

Run: `pnpm vitest run`
Expected: PASS across the whole project.

- [ ] **Step 7: Commit**

```bash
git add src/routes/LessonPage.tsx src/routes/LessonPage.css src/routes/LessonPage.test.tsx
git commit -m "feat: add FileExplorer to LessonPage, stacked above Terminal"
```

---

## Final verification

- [ ] Run `pnpm lint` — expect no errors.
- [ ] Run `pnpm build` (TypeScript strict-mode + Vite build) — expect success, confirming no leftover import of the deleted `WorkingDirectoryEditor` anywhere.
- [ ] Run `pnpm vitest run` one more time — full green suite.
- [ ] Manually smoke-test in the browser (`pnpm dev`): open `/playground`, create a folder, create a file inside it, edit its content, rename it, delete it, and confirm `git status`/`git add` in the Terminal see the result; then open any `/learn/:lessonId` route and confirm the same `FileExplorer` panel appears above the Terminal and behaves identically.
