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

export function fileExists(workingDirectory: FileTree, path: string): boolean {
  return Object.hasOwn(workingDirectory, path)
}

export function folderExists(
  workingDirectory: FileTree,
  emptyFolderPaths: readonly string[],
  path: string,
): boolean {
  if (path === '') return true
  if (emptyFolderPaths.includes(path)) return true
  const prefix = `${path}/`
  return Object.keys(workingDirectory).some((filePath) => filePath.startsWith(prefix))
}

export function pathExists(
  workingDirectory: FileTree,
  emptyFolderPaths: readonly string[],
  path: string,
): boolean {
  return fileExists(workingDirectory, path) || folderExists(workingDirectory, emptyFolderPaths, path)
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
