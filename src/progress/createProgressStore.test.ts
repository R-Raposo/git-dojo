import { describe, expect, it } from 'vitest'
import { createProgressStore } from './createProgressStore'

function createMemoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value)
    },
    removeItem: (key: string) => {
      store.delete(key)
    },
    clear: () => {
      store.clear()
    },
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    get length() {
      return store.size
    },
  }
}

function createThrowingStorage(): Storage {
  const fail = (): never => {
    throw new Error('storage unavailable')
  }
  return {
    getItem: fail,
    setItem: fail,
    removeItem: fail,
    clear: fail,
    key: fail,
    length: 0,
  }
}

function createStorageReturning(rawValue: string): Storage {
  return {
    getItem: () => rawValue,
    setItem: () => {},
    removeItem: () => {},
    clear: () => {},
    key: () => null,
    length: 0,
  }
}

describe('createProgressStore', () => {
  it('persists completed lessons across a simulated reload (shared storage, fresh store instance)', () => {
    const storage = createMemoryStorage()
    const store1 = createProgressStore(storage)
    store1.markLessonComplete('git-init')

    const store2 = createProgressStore(storage)
    expect(store2.getProgress().completedLessonIds).toEqual(['git-init'])
  })

  it('does not add a duplicate entry when marking the same lesson complete twice', () => {
    const store = createProgressStore(createMemoryStorage())
    store.markLessonComplete('git-init')
    store.markLessonComplete('git-init')
    expect(store.getProgress().completedLessonIds).toEqual(['git-init'])
  })

  it('sets and overwrites currentWorldId without affecting completedLessonIds', () => {
    const store = createProgressStore(createMemoryStorage())
    store.markLessonComplete('git-init')
    store.setCurrentWorld('world-1')
    store.setCurrentWorld('world-2')
    expect(store.getProgress()).toEqual({
      completedLessonIds: ['git-init'],
      currentWorldId: 'world-2',
    })
  })

  it('falls back to in-memory tracking when storage is unavailable, without throwing', () => {
    const store = createProgressStore(createThrowingStorage())

    expect(() => store.getProgress()).not.toThrow()
    expect(store.getProgress()).toEqual({ completedLessonIds: [], currentWorldId: null })

    expect(() => store.markLessonComplete('git-init')).not.toThrow()
    expect(store.getProgress().completedLessonIds).toEqual(['git-init'])
  })

  it('falls back to in-memory tracking when stored data does not match the Progress shape', () => {
    const objectShapeStore = createProgressStore(createStorageReturning('{"foo":"bar"}'))
    expect(objectShapeStore.getProgress()).toEqual({ completedLessonIds: [], currentWorldId: null })
    objectShapeStore.markLessonComplete('git-init')
    expect(objectShapeStore.getProgress().completedLessonIds).toEqual(['git-init'])

    const primitiveShapeStore = createProgressStore(createStorageReturning('"just a string"'))
    expect(primitiveShapeStore.getProgress()).toEqual({ completedLessonIds: [], currentWorldId: null })
  })
})
