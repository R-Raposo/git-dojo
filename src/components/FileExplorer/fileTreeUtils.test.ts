import { describe, expect, it } from 'vitest'
import { deletePath, listDirectoryEntries, pathExists, renamePath } from './fileTreeUtils'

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

describe('pathExists', () => {
  it('is true for a tracked file', () => {
    expect(pathExists({ 'a.txt': '1' }, [], 'a.txt')).toBe(true)
  })

  it('is true for a folder derived from a tracked file', () => {
    expect(pathExists({ 'src/a.txt': '1' }, [], 'src')).toBe(true)
  })

  it('is true for a user-created empty folder', () => {
    expect(pathExists({}, ['assets'], 'assets')).toBe(true)
  })

  it('is false once a file has been deleted and no folder/empty-folder entry backs it', () => {
    expect(pathExists({}, [], 'a.txt')).toBe(false)
    expect(pathExists({ 'other.txt': '1' }, [], 'src')).toBe(false)
  })

  it('treats the root path as always existing', () => {
    expect(pathExists({}, [], '')).toBe(true)
  })
})
